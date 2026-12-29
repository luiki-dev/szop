// Purpose: changes the names a workspace started with to another language, and
// tells how many of them would change.
// Logic: a starting name is one the user has not renamed: the row came with the
// catalog and still has one of its names there. Such a name changes unless the
// new one is used by a row that keeps its own. Items on lists and templates
// follow their product. All of it is one transaction. A user without a
// workspace has nothing to change.
// Exports: `startingLanguageRoutes`, the plugin registered by app.ts.

import {
  languages,
  sameNameKey,
  startingChangedSchema,
  startingLanguageSchema,
  updateLanguageSchema,
  type Language,
} from "@szop/shared";
import { and, eq, sql } from "drizzle-orm";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  findOwnWorkspace,
  type Executor,
  type WorkspaceContext,
} from "../access/workspace.ts";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import {
  categories,
  listItems,
  products,
  templateItems,
  units,
} from "../db/schema.ts";
import { sendError } from "../errors.ts";
import { lockWorkspace } from "./categories.ts";
import { readCatalog } from "./repository.ts";
import { startingNames, type Names, type Seed } from "./seed.ts";

interface Change {
  id: string;
  from: string;
  to: string;
  names: Names;
}

// The rows whose name changes. `placeOf` tells apart the rows that may share a
// name: categories under different parents. A name that would meet one that
// stays is left as it is, and then stays itself, so it may stop another.
function changesOf<Row extends { id: string; name: string }>(
  seed: Seed,
  language: Language,
  rows: Row[],
  // Stryker disable next-line ArrowFunction: undefined and null make the same key
  placeOf: (row: Row) => string | null = () => null,
): Change[] {
  const key = (row: Row, name: string) =>
    JSON.stringify([placeOf(row), sameNameKey(name)]);
  const changes = new Map<Row, Change>();
  for (const row of rows) {
    const names = startingNames(seed, row);
    if (names && names[language] !== row.name) {
      changes.set(row, {
        id: row.id,
        from: row.name,
        to: names[language],
        names,
      });
    }
  }
  for (;;) {
    const staying = new Set(
      rows.filter((row) => !changes.has(row)).map((row) => key(row, row.name)),
    );
    const blocked = [...changes].filter(([row, { to }]) =>
      staying.has(key(row, to)),
    );
    if (blocked.length === 0) return [...changes.values()];
    for (const [row] of blocked) changes.delete(row);
  }
}

async function readChanges(
  db: Executor,
  context: WorkspaceContext,
  seed: Seed,
  language: Language,
) {
  const catalog = await readCatalog(db, context);
  return {
    units: changesOf(seed, language, catalog.units),
    categories: changesOf(
      seed,
      language,
      catalog.categories,
      (category) => category.parentId,
    ),
    products: changesOf(seed, language, catalog.products),
  };
}

// The language most of the names are in, the first of the languages on a tie; a
// name that two languages share counts for both.
function mostly(changes: Change[]): Language {
  const inLanguage = (language: Language) =>
    changes.filter(({ from, names }) => names[language] === from).length;
  return languages.reduce((most, language) =>
    inLanguage(language) > inLanguage(most) ? language : most,
  );
}

// Two rows may trade names, which a unique index refuses halfway, so each takes
// its ID for a name first. `updated_at` keeps its value: the import takes a row
// changed later than it was made for the guest's own.
async function renameRows(
  tx: Executor,
  table: typeof units | typeof categories | typeof products,
  workspaceId: string,
  changes: Change[],
): Promise<void> {
  const ids = sql.param(changes.map(({ id }) => id));
  const names = sql.param(changes.map(({ to }) => to));
  for (const name of [sql`${table.id}::text`, sql`renamed.name`]) {
    await tx
      .update(table)
      .set({ name, updatedAt: sql`${table.updatedAt}` })
      .from(sql`unnest(${ids}::uuid[], ${names}::text[]) AS renamed(id, name)`)
      .where(
        and(eq(table.workspaceId, workspaceId), eq(table.id, sql`renamed.id`)),
      );
  }
}

// An item holds its product's name and no reference to it, so it is found by
// the name. One statement for all, so that none is renamed twice.
async function renameItems(
  tx: Executor,
  table: typeof listItems | typeof templateItems,
  workspaceId: string,
  changes: Change[],
): Promise<void> {
  const from = sql.param(changes.map((change) => change.from));
  const to = sql.param(changes.map((change) => change.to));
  await tx
    .update(table)
    .set({ name: sql`renamed.new` })
    .from(sql`unnest(${from}::text[], ${to}::text[]) AS renamed(old, new)`)
    .where(
      and(
        eq(table.workspaceId, workspaceId),
        sql`lower(${table.name}) = lower(renamed.old)`,
      ),
    );
}

export function startingLanguageRoutes(
  app: FastifyInstance,
  { db, auth, catalog }: { db: Database; auth: Auth; catalog: Seed },
): void {
  app.addHook("preHandler", sessionHook(auth, db));
  const typed = app.withTypeProvider<ZodTypeProvider>();

  // 204 [No Content] when no name would change.
  typed.get(
    "/catalog/starting-language",
    {
      schema: {
        querystring: updateLanguageSchema,
        // Stryker disable next-line ObjectLiteral: the schema only documents and strips, and the handler returns exactly its fields
        response: { 200: startingLanguageSchema, 204: z.void() },
      },
    },
    async (request, reply) => {
      const context = await findOwnWorkspace(db, request.user);
      if (context === null) return reply.code(204).send();
      const changes = Object.values(
        await readChanges(db, context, catalog, request.query.language),
      ).flat();
      if (changes.length === 0) return reply.code(204).send();
      return { from: mostly(changes), count: changes.length };
    },
  );

  typed.post(
    "/catalog/starting-language",
    {
      schema: {
        body: updateLanguageSchema,
        // Stryker disable next-line ObjectLiteral: the schema only documents and strips, and the handler returns exactly its fields
        response: { 200: startingChangedSchema },
      },
    },
    async (request, reply) => {
      if (request.user === null) {
        return sendError(reply, 401, "unauthorized", "Sign-in required");
      }
      const context = await findOwnWorkspace(db, request.user);
      if (context === null) return { changed: 0 };
      const { workspaceId } = context;
      return db.transaction(async (tx) => {
        await lockWorkspace(tx, workspaceId);
        const changes = await readChanges(
          tx,
          context,
          catalog,
          request.body.language,
        );
        await renameRows(tx, units, workspaceId, changes.units);
        await renameRows(tx, categories, workspaceId, changes.categories);
        await renameRows(tx, products, workspaceId, changes.products);
        await renameItems(tx, listItems, workspaceId, changes.products);
        await renameItems(tx, templateItems, workspaceId, changes.products);
        return { changed: Object.values(changes).flat().length };
      });
    },
  );
}
