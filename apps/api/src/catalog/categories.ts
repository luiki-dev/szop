// Purpose: the routes and queries of the category tree, under
// /api/catalog/categories: create, rename, move, order and delete a category,
// and count the list and template items a delete would uncategorize.
// Logic: every write makes the workspace, locks its row, reads the
// workspace's categories and checks them with the rules of the shared tree,
// so two writes of one workspace run one after the other and no two moves
// make a loop. A repeated ID answers the stored category. A new category or a
// moved one goes to the end of its level. A category's icon is stored only when
// the user chose one (null: back to the default), a change of the icon alone is
// a change, and an answer adds the icon the category came with. A taken name, a sixth level, a move
// inside itself and a full quota are 409 [Conflict]. An order must list the
// parent's children exactly, and the positions of a saved order every
// category, else 409 order_stale. A delete takes the subtree
// with it; the usage count is a read and takes no lock.
// Exports: `categoryRoutes`, the plugin registered by app.ts, and
// `lockWorkspace`, the lock every category write takes first.

import {
  catalogCategorySchema,
  categoryPositionsSchema,
  createCategorySchema,
  createRefusal,
  moveRefusal,
  orderCategoriesSchema,
  sameNameKey,
  subtreeOf,
  updateCategorySchema,
  type CatalogCategory,
} from "@szop/shared";
import { and, count, eq, inArray, sql } from "drizzle-orm";
import type { FastifyInstance, FastifyReply } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import { withStartingIcons, type Seed } from "./seed.ts";
import { ownWorkspace, type Executor } from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import {
  categories,
  listItems,
  templateItems,
  workspaces,
} from "../db/schema.ts";
import { sendError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import type { Limits } from "../limits/limits.ts";
import { checkCategoryQuota } from "../limits/quotas.ts";
import { isNameTaken } from "./repository.ts";

export interface CategoryRoutesOptions {
  db: Database;
  auth: Auth;
  catalog: Seed;
  limits: Limits;
}

const columns = {
  id: categories.id,
  parentId: categories.parentId,
  position: categories.position,
  name: categories.name,
  icon: categories.icon,
};

// A category write takes this first: writes of one workspace queue, and a
// check never sees a tree another write is changing. "No key update", as in
// quotas.ts, so the inserts' foreign keys do not wait for each other.
export async function lockWorkspace(
  tx: Executor,
  workspaceId: string,
): Promise<void> {
  await tx
    .select()
    .from(workspaces)
    .where(eq(workspaces.id, workspaceId))
    .for("no key update");
}

const readCategories = (tx: Executor, workspaceId: string) =>
  tx
    .select(columns)
    .from(categories)
    .where(eq(categories.workspaceId, workspaceId));

// The message of a refusal; the stored name of the category in the way and of
// the parent come from the rows read inside the lock.
function refusalMessage(
  refusal: "too_deep" | "name_taken" | "inside_itself",
  all: CatalogCategory[],
  parentId: string | null,
  name: string,
): string {
  if (refusal === "too_deep") {
    return i18n._({ id: "Categories can be nested at most 5 levels deep." });
  }
  if (refusal === "inside_itself") {
    return i18n._({
      id: "A category can't go inside itself or its subcategories.",
    });
  }
  const stored =
    // Stryker disable next-line OptionalChaining: name_taken means a sibling holds the name, so the find always finds it
    all.find(
      (c) =>
        c.parentId === parentId && sameNameKey(c.name) === sameNameKey(name),
    )?.name ?? name;
  const parent = all.find((c) => c.id === parentId);
  return parent
    ? i18n._({
        id: "{parent} already has a category named {name}.",
        values: { parent: parent.name, name: stored },
      })
    : i18n._({
        id: "There is already a top-level category named {name}.",
        values: { name: stored },
      });
}

// The position after the last category under parentId, or 0.
const endOf = (all: CatalogCategory[], parentId: string | null) =>
  Math.max(
    -1,
    ...all.filter((c) => c.parentId === parentId).map((c) => c.position),
  ) + 1;

type Refused = {
  refusal: "too_deep" | "name_taken" | "inside_itself";
  message: string;
};

const idParams = z.object({ id: z.string() });

export function categoryRoutes(
  app: FastifyInstance,
  { db, auth, catalog, limits }: CategoryRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  typed.post(
    "/catalog/categories",
    {
      schema: {
        body: createCategorySchema,
        // Stryker disable next-line ObjectLiteral: the schema only documents and strips, and the handler returns exactly its fields
        response: { 200: catalogCategorySchema, 201: catalogCategorySchema },
      },
    },
    async (request, reply) => {
      const { id, name, parentId, icon } = request.body;
      let result:
        { category: CatalogCategory; created: boolean } | Refused | null;
      try {
        result = await db.transaction(async (tx) => {
          const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
          await lockWorkspace(tx, workspaceId);
          const all = await readCategories(tx, workspaceId);
          const stored = all.find((c) => c.id === id);
          if (stored) return { category: stored, created: false };
          if (parentId !== null && !all.some((c) => c.id === parentId))
            return null;
          const refusal = createRefusal(parentId, name, all);
          if (refusal) {
            return {
              refusal,
              message: refusalMessage(refusal, all, parentId, name),
            };
          }
          const position = endOf(all, parentId);
          const [category] = await tx
            .insert(categories)
            // The real time, as `insertProduct` does: the import tells a
            // workspace's own rows from its seed copy by it.
            .values({
              workspaceId,
              id,
              parentId,
              position,
              name,
              icon,
              createdAt: sql`clock_timestamp()`,
            })
            .returning(columns);
          // Stryker disable next-line ConditionalExpression: unreachable, an insert returns its row
          // Stryker disable next-line StringLiteral: unreachable, an insert returns its row
          // Stryker disable next-line CallExpression: unreachable, an insert returns its row
          if (!category) throw new Error("Category not stored");
          await checkCategoryQuota(tx, workspaceId, limits.categories);
          return { category, created: true };
        });
      } catch (error) {
        return nameTaken(error, reply, name);
      }
      if (result === null) return notFound(reply);
      if ("refusal" in result) return refused(reply, result);
      return reply
        .code(result.created ? 201 : 200)
        .send(answered(result.category));
    },
  );

  typed.patch(
    "/catalog/categories/:id",
    {
      schema: {
        params: idParams,
        body: updateCategorySchema,
        // Stryker disable next-line ObjectLiteral: the schema only documents and strips, and the handler returns exactly its fields
        response: { 200: catalogCategorySchema },
      },
    },
    async (request, reply) => {
      const id = z.uuid().toLowerCase().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: a malformed ID matches no category either, so the lookup answers 404 too
      if (!id.success) return notFound(reply);
      const { name, parentId, icon } = request.body;
      let result: CatalogCategory | Refused | null;
      // The name the 23505 net names when a move comes without one.
      let currentName: string | undefined;
      try {
        result = await db.transaction(async (tx) => {
          const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
          await lockWorkspace(tx, workspaceId);
          const all = await readCategories(tx, workspaceId);
          const current = all.find((c) => c.id === id.data);
          if (!current) return null;
          currentName = current.name;
          const parent = parentId === undefined ? current.parentId : parentId;
          if (parent !== null && !all.some((c) => c.id === parent)) return null;
          const moved = parent !== current.parentId;
          const repainted = icon !== undefined && icon !== current.icon;
          if (name === undefined && !moved && !repainted) return current;
          const newName = name ?? current.name;
          const refusal = moveRefusal(current.id, parent, newName, all);
          if (refusal) {
            return {
              refusal,
              message: refusalMessage(refusal, all, parent, newName),
            };
          }
          const [row] = await tx
            .update(categories)
            .set({
              name: newName,
              ...(repainted && { icon }),
              ...(moved && {
                parentId: parent,
                position: endOf(all, parent),
              }),
            })
            .where(
              and(
                eq(categories.workspaceId, workspaceId),
                eq(categories.id, current.id),
              ),
            )
            .returning(columns);
          return row ?? null;
        });
      } catch (error) {
        return nameTaken(error, reply, name ?? currentName);
      }
      if (result === null) return notFound(reply);
      if ("refusal" in result) return refused(reply, result);
      return answered(result);
    },
  );

  typed.put(
    "/catalog/categories/order",
    { schema: { body: orderCategoriesSchema } },
    async (request, reply) => {
      const { parentId, ids } = request.body;
      const result = await db.transaction(async (tx) => {
        const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
        await lockWorkspace(tx, workspaceId);
        const all = await readCategories(tx, workspaceId);
        if (parentId !== null && !all.some((c) => c.id === parentId))
          return "not_found";
        const children = all.filter((c) => c.parentId === parentId);
        if (
          children.length !== ids.length ||
          !children.every((c) => ids.includes(c.id))
        )
          return "order_stale";
        // shortcut: one update per child, at most 300; upgrade to one
        // statement if reordering shows up as slow.
        for (const [position, id] of ids.entries()) {
          await tx
            .update(categories)
            .set({ position })
            .where(
              and(
                eq(categories.workspaceId, workspaceId),
                eq(categories.id, id),
              ),
            );
        }
      });
      if (result === "not_found") return notFound(reply);
      if (result === "order_stale") return orderStale(reply);
      return reply.code(204).send();
    },
  );

  // Every position at once, for loading a saved order (CAT-4.2).
  typed.put(
    "/catalog/categories/positions",
    { schema: { body: categoryPositionsSchema } },
    async (request, reply) => {
      const { positions } = request.body;
      const stale = await db.transaction(async (tx) => {
        const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
        await lockWorkspace(tx, workspaceId);
        const all = await readCategories(tx, workspaceId);
        const given = new Set(positions.map((p) => p.id));
        if (all.length !== given.size || !all.every((c) => given.has(c.id)))
          return true;
        // shortcut: one update per category, at most 300; upgrade to one
        // statement if loading an order shows up as slow.
        for (const { id, position } of positions) {
          await tx
            .update(categories)
            .set({ position })
            .where(
              and(
                eq(categories.workspaceId, workspaceId),
                eq(categories.id, id),
              ),
            );
        }
        return false;
      });
      return stale ? orderStale(reply) : reply.code(204).send();
    },
  );

  typed.delete(
    "/catalog/categories/:id",
    // Stryker disable next-line ObjectLiteral: the parameter is a string either way, and the handler checks it is a UUID
    { schema: { params: idParams } },
    async (request, reply) => {
      const id = z.uuid().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: a malformed ID matches no category either, so the lookup answers 404 too
      if (!id.success) return notFound(reply);
      const found = await db.transaction(async (tx) => {
        const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
        await lockWorkspace(tx, workspaceId);
        // The foreign keys delete the subtree and null the products' and
        // items' category.
        const deleted = await tx
          .delete(categories)
          .where(
            and(
              eq(categories.workspaceId, workspaceId),
              eq(categories.id, id.data),
            ),
          )
          .returning({ id: categories.id });
        return deleted.length > 0;
      });
      return found ? reply.code(204).send() : notFound(reply);
    },
  );

  typed.get(
    "/catalog/categories/:id/usage",
    // Stryker disable next-line ObjectLiteral: the parameter is a string either way, and the handler checks it is a UUID
    { schema: { params: idParams } },
    async (request, reply) => {
      const id = z.uuid().toLowerCase().safeParse(request.params.id);
      // Stryker disable next-line ConditionalExpression: a malformed ID matches no category either, so the lookup answers 404 too
      if (!id.success) return notFound(reply);
      const items = await db.transaction(async (tx) => {
        const { workspaceId } = await ownWorkspace(tx, request.user, catalog);
        const all = await readCategories(tx, workspaceId);
        if (!all.some((c) => c.id === id.data)) return null;
        const subtree = [...subtreeOf(id.data, all)];
        const [row] = await tx
          .select({ n: count() })
          .from(listItems)
          .where(
            and(
              eq(listItems.workspaceId, workspaceId),
              inArray(listItems.categoryId, subtree),
            ),
          );
        const [templateRow] = await tx
          .select({ n: count() })
          .from(templateItems)
          .where(
            and(
              eq(templateItems.workspaceId, workspaceId),
              inArray(templateItems.categoryId, subtree),
            ),
          );
        // Stryker disable next-line OptionalChaining: a count with no GROUP BY always answers one row
        return (row?.n ?? 0) + (templateRow?.n ?? 0);
      });
      return items === null ? notFound(reply) : { items };
    },
  );

  function answered(category: CatalogCategory) {
    const [row = category] = withStartingIcons(catalog, [category]);
    return row;
  }

  function nameTaken(
    error: unknown,
    reply: FastifyReply,
    name: string | undefined,
  ) {
    if (!isNameTaken(error)) throw error;
    // Stryker disable next-line ConditionalExpression: a taken name comes only from the insert or the update, after the name is known
    if (name === undefined) throw error;
    return sendError(
      reply,
      409,
      "name_taken",
      i18n._({
        id: "A category named {name} already exists there.",
        values: { name },
      }),
    );
  }
}

function refused(reply: FastifyReply, { refusal, message }: Refused) {
  return sendError(reply, 409, refusal, message);
}

function orderStale(reply: FastifyReply) {
  return sendError(
    reply,
    409,
    "order_stale",
    i18n._({ id: "The categories changed meanwhile. Try again." }),
  );
}

function notFound(reply: FastifyReply) {
  return sendError(reply, 404, "not_found", "Not found");
}
