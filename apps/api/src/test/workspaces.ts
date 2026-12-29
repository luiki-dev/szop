// Purpose: test helper: guests with and without a workspace, to prove that one
// cannot reach the other's data, and a guest on another's list.
// Logic: signs them in and creates the workspaces; puts a person on a list by
// writing the membership's row.
// Exports: `twoWorkspaces` and the type `Guest`, used by the tests of the
// catalog, lists and items routes and of the quotas; `newVisitor` with the
// type `Visitor`, and `addMember`, used by the tests of shared lists.

import type {
  FastifyInstance,
  InjectOptions,
  LightMyRequestResponse,
} from "fastify";
import type { Seed } from "../catalog/seed.ts";
import { ownWorkspace, type WorkspaceContext } from "../access/workspace.ts";
import type { Database } from "../db/database.ts";
import { listMembers } from "../db/schema.ts";
import { sameOrigin, signIn } from "./auth.ts";

// A signed-in guest without a workspace.
export interface Visitor {
  cookie: string;
  user: { id: string };
  // Sends a request as this guest: adds the cookie and the same-origin headers.
  inject(options: InjectOptions): Promise<LightMyRequestResponse>;
}

// A signed-in guest with a workspace, for tests that need two of them.
export interface Guest extends Visitor {
  context: WorkspaceContext;
}

export async function newVisitor(app: FastifyInstance): Promise<Visitor> {
  const cookie = await signIn(app);
  const session = await app.inject({
    method: "GET",
    url: "/api/auth/get-session",
    headers: { cookie },
  });
  const user = { id: session.json<{ user: { id: string } }>().user.id };
  return {
    cookie,
    user,
    inject: (options) =>
      app.inject({
        ...options,
        headers: { ...sameOrigin, cookie, ...options.headers },
      }),
  };
}

async function guest(
  app: FastifyInstance,
  db: Database,
  catalog: Seed,
): Promise<Guest> {
  const visitor = await newVisitor(app);
  return {
    ...visitor,
    context: await ownWorkspace(db, visitor.user, catalog),
  };
}

// Puts a person on the owner's list.
export async function addMember(
  db: Database,
  owner: Guest,
  listId: string,
  { user }: Visitor,
  role: "editor" | "shopper",
  more: Partial<typeof listMembers.$inferInsert> = {},
): Promise<void> {
  await db.insert(listMembers).values({
    userId: user.id,
    workspaceId: owner.context.workspaceId,
    listId,
    role,
    ...more,
  });
}

// Two guests, each with a workspace holding a copy of the catalog.
export async function twoWorkspaces(
  app: FastifyInstance,
  db: Database,
  catalog: Seed,
): Promise<[Guest, Guest]> {
  return [await guest(app, db, catalog), await guest(app, db, catalog)];
}
