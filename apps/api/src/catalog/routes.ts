// Purpose: the routes of the catalog, under /api/catalog: read it, and create,
// change and delete a product.
// Logic: reading answers the user's own catalog with how often each product is
// listed, or the default one in the language of the request (its units in name
// order, its currency the one chosen at registration, else the language's) when
// there is no workspace yet, and never creates a workspace; each category comes
// with its starting icon. Writing makes the workspace first, looks everything
// up inside it, checks the product quota in the same transaction and turns a
// taken name into a 409 [Conflict] outside the transaction it ended, unless the
// name is taken by the same product, sent twice at once: that is a 200 [OK].
// Exports: `catalogRoutes`, the plugin registered by app.ts, and its options
// `CatalogRoutesOptions`.

import {
  catalogProductSchema,
  catalogResponseSchema,
  compareNames,
  createProductSchema,
  currencyFor,
  updateProductSchema,
} from "@szop/shared";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  chosenCurrency,
  findOwnWorkspace,
  ownWorkspace,
} from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import { sendError } from "../errors.ts";
import { i18n, requestLanguage } from "../i18n/i18n.ts";
import type { Limits } from "../limits/limits.ts";
import { checkProductQuota } from "../limits/quotas.ts";
import {
  deleteProduct,
  findProduct,
  insertProduct,
  isNameTaken,
  readCatalog,
  readCurrency,
  readTimesListed,
  storedNameOf,
  updateProduct,
} from "./repository.ts";
import { catalogIn, withStartingIcons, type Seed } from "./seed.ts";

export interface CatalogRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limits: Limits;
}

const idParams = z.object({ id: z.string() });

// The catalog API (PH-16b and PH-26 specs). The response schema serializes the
// body, so a catalog that breaks the contract fails with a generic 500 and
// never reaches the page. A foreign or missing product, category or unit is
// one 404.
export function catalogRoutes(
  app: FastifyInstance,
  { db, auth, catalog, limits }: CatalogRoutesOptions,
): void {
  // A stale cookie gives request.user = null: GET gives it the seed, the
  // writes a 401 [Unauthorized].
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // Read-only; it creates nothing and sets no cookie of its own, but a
  // refreshed session's Set-Cookie is passed on by `sessionHook`.
  typed.get(
    "/catalog",
    { schema: { response: { 200: catalogResponseSchema } } },
    async (request) => {
      const context = await findOwnWorkspace(db, request.user);
      if (!context) {
        const seed = catalogIn(catalog, requestLanguage());
        const [chosen] = request.user
          ? await chosenCurrency(db, request.user.id)
          : [];
        return {
          ...seed,
          categories: withStartingIcons(catalog, seed.categories),
          // In the order `readCatalog` gives.
          units: seed.units.toSorted((a, b) => compareNames(a.name, b.name)),
          timesListed: {},
          currency: chosen?.currency ?? currencyFor(requestLanguage()),
        };
      }
      const own = await readCatalog(db, context);
      return {
        ...own,
        categories: withStartingIcons(catalog, own.categories),
        timesListed: await readTimesListed(db, context),
        currency: await readCurrency(db, context),
      };
    },
  );

  typed.post(
    "/catalog/products",
    {
      schema: {
        body: createProductSchema,
        response: { 200: catalogProductSchema, 201: catalogProductSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const input = request.body;
      let result;
      try {
        result = await db.transaction(async (tx) => {
          const context = await ownWorkspace(tx, request.user, catalog);
          const stored = await insertProduct(tx, context, input);
          if (stored?.created) {
            await checkProductQuota(tx, context.workspaceId, limits.products);
          }
          return stored;
        });
      } catch (error) {
        // Two creates with one ID at once: the second may fail on the name's
        // index before the key's, and the first has committed by then.
        const context = isNameTaken(error)
          ? await findOwnWorkspace(db, request.user)
          : null;
        const stored = context && (await findProduct(db, context, input.id));
        if (stored) return reply.code(200).send(stored);
        return nameTaken(error, reply, request.user, input.name);
      }
      if (result === null) return notFound(reply);
      return reply.code(result.created ? 201 : 200).send(result.product);
    },
  );

  typed.patch(
    "/catalog/products/:id",
    {
      schema: {
        params: idParams,
        body: updateProductSchema,
        response: { 200: catalogProductSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const id = z.uuid().safeParse(request.params.id);
      if (!id.success) return notFound(reply);
      const fields = request.body;
      let product;
      try {
        product = await db.transaction(async (tx) => {
          const context = await ownWorkspace(tx, request.user, catalog);
          return updateProduct(tx, context, id.data, fields);
        });
      } catch (error) {
        return nameTaken(error, reply, request.user, fields.name);
      }
      return product ?? notFound(reply);
    },
  );

  typed.delete(
    "/catalog/products/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      if (request.user === null) return unauthorized(reply);
      const id = z.uuid().safeParse(request.params.id);
      if (!id.success) return notFound(reply);
      const deleted = await db.transaction(async (tx) => {
        const context = await ownWorkspace(tx, request.user, catalog);
        return deleteProduct(tx, context, id.data);
      });
      return deleted ? reply.code(204).send() : notFound(reply);
    },
  );

  // The failed transaction is over, so the stored name is read outside it. The
  // user is signed in here: a write answers 401 before it can fail.
  async function nameTaken(
    error: unknown,
    reply: FastifyReply,
    user: { id: string },
    name: string | undefined,
  ): Promise<FastifyReply> {
    if (!isNameTaken(error) || name === undefined) throw error;
    const context = await findOwnWorkspace(db, user);
    const stored = (context && (await storedNameOf(db, context, name))) ?? name;
    return sendError(
      reply,
      409,
      "name_taken",
      i18n._({
        id: "{name} is already in the catalog.",
        values: { name: stored },
      }),
    );
  }
}

function unauthorized(reply: FastifyReply) {
  return sendError(reply, 401, "unauthorized", "Sign-in required");
}

function notFound(reply: FastifyReply) {
  return sendError(reply, 404, "not_found", "Not found");
}
