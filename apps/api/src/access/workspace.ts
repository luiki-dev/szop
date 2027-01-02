// Purpose: the access layer: the one place that decides which workspace and
// which list a user may touch.
// Logic: finds the user's workspace, or creates it on the first write with its
// own copy of the catalog, in the language of the request and in the currency
// chosen at registration, else the language's; that creation
// answers 401 [Unauthorized] without a user. The check of a list looks for the
// user's own list first, then for one shared with them. It answers 404 [Not
// found] when there is neither, or no user; 403 [Forbidden] when the user's
// level is too low for what the route does; and 409 [Conflict] list_archived
// for a change of an archived list. The check of a template answers the same
// 404.
// Exports:
// - `Executor`: the database or an open transaction, taken by every repository
// - `WorkspaceContext`: the user with their workspace, which the repositories
//   demand instead of a bare ID
// - `ListContext`: the user with one list they are on, their own or shared,
//   which the functions of one list and of its items demand
// - `chosenCurrency`: the currency the user chose at registration, for a
//   workspace not made yet
// - `findOwnWorkspace`, `ownWorkspace`: look the workspace up, or also create
//   it; used by the catalog, lists and import code
// - `requireListAccess`: the check before every read or write of one list
// - `refuseSharedLists`: the check of the routes that take only my own lists,
//   the bulk ones, a duplicate and a template of a list
// - `requireTemplateAccess`: the same check for one template
// - `requireAccount`: refuses a guest what takes an account, sharing and
//   contacts
// - `httpError`: an error with its status, for a refusal by the sharing routes

import {
  currencyFor,
  type CurrencyCode,
  type ListRole,
  type Template,
} from "@szop/shared";
import { and, eq, inArray, notExists, sql } from "drizzle-orm";
import { insertCatalog } from "../catalog/repository.ts";
import { catalogIn, type Seed } from "../catalog/seed.ts";
import { listMembers, lists, users, workspaces } from "../db/schema.ts";
import type { Database } from "../db/database.ts";
import { ClientError } from "../errors.ts";
import { i18n, requestLanguage } from "../i18n/i18n.ts";
import { findList, type ListWithNote } from "../lists/repository.ts";
import { findTemplate } from "../templates/repository.ts";
import type { SessionUser } from "../auth/session.ts";

// The database or a transaction on it.
export type Executor =
  Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

// The user's own workspace, all of it.
export interface WorkspaceContext {
  user: Pick<SessionUser, "id">;
  workspaceId: string;
  role: "owner";
}

// One list the user is on. The workspace is the list owner's, so it is not a
// `WorkspaceContext`: TypeScript refuses it where a whole workspace is read or
// written, as `role` may be a collaborator's.
export interface ListContext {
  user: Pick<SessionUser, "id">;
  workspaceId: string;
  listId: string;
  role: ListRole;
}

export function httpError(statusCode: number, message: string): Error {
  return Object.assign(new Error(message), { statusCode });
}

export async function findOwnWorkspace(
  db: Executor,
  user: Pick<SessionUser, "id"> | null,
): Promise<WorkspaceContext | null> {
  if (user === null) return null;
  const [row] = await db
    .select({ id: workspaces.id })
    .from(workspaces)
    .where(eq(workspaces.userId, user.id));
  return row ? { user, workspaceId: row.id, role: "owner" } : null;
}

// 401 without a session, 403 [Forbidden] for a guest. Before anything is read.
export function requireAccount(user: SessionUser | null): SessionUser {
  if (user === null) {
    throw new ClientError(401, "unauthorized", "Sign-in required");
  }
  if (user.isAnonymous) {
    throw new ClientError(
      403,
      "account_required",
      i18n._({ id: "Sharing needs an account." }),
    );
  }
  return user;
}

// What registration chose for this user; no row value before that.
export function chosenCurrency(db: Executor, userId: string) {
  return db
    .select({ currency: users.currency })
    .from(users)
    .where(eq(users.id, userId));
}

// The user's workspace, created on first use with a copy of the catalog.
// Concurrent first calls end in one row: the unique user_id makes the loser's
// insert do nothing, and only the winner copies. Run it inside a transaction
// when it may create the workspace, so a failed copy leaves no workspace.
export async function ownWorkspace(
  db: Executor,
  user: Pick<SessionUser, "id"> | null,
  catalog: Seed,
): Promise<WorkspaceContext> {
  if (user === null) throw httpError(401, "Sign-in required");
  // Stryker disable next-line ObjectLiteral: the target only names the constraint; any conflict here is the userId one, so `{}` does the same
  const onUserConflict = { target: workspaces.userId };
  // What registration chose, read inside the insert so that a write to an
  // existing workspace costs no extra query.
  const chosen = chosenCurrency(db, user.id);
  const [created] = await db
    .insert(workspaces)
    .values({
      userId: user.id,
      currency: sql<CurrencyCode>`coalesce(${chosen}, ${currencyFor(requestLanguage())})`,
    })
    .onConflictDoNothing(onUserConflict)
    .returning({ id: workspaces.id });
  if (created) {
    const context: WorkspaceContext = {
      user,
      workspaceId: created.id,
      role: "owner",
    };
    await insertCatalog(db, context, catalogIn(catalog, requestLanguage()));
    return context;
  }
  const context = await findOwnWorkspace(db, user);
  // Stryker disable next-line ConditionalExpression,StringLiteral: unreachable after the insert; a defensive guard
  if (context === null) throw httpError(500, "Workspace missing");
  return context;
}

// The levels that may do what a route does (SHR-4.1 to SHR-4.3).
const levels = {
  read: ["owner", "editor", "shopper"],
  shop: ["owner", "editor", "shopper"],
  edit: ["owner", "editor"],
  own: ["owner"],
} as const satisfies Record<string, readonly ListRole[]>;

export type ListNeed = keyof typeof levels;

// The user's own list, else one shared with them, with the list as they see
// it. A list's ID is unique only in its workspace, so the two may meet.
async function findListAccess(
  db: Executor,
  user: Pick<SessionUser, "id">,
  listId: string,
): Promise<{ context: ListContext; list: ListWithNote } | null> {
  const own = await findOwnWorkspace(db, user);
  // Stryker disable next-line ConditionalExpression: without a workspace no list is found, so it only saves a query
  if (own) {
    const context = { ...own, listId };
    const list = await findList(db, context);
    if (list) return { context, list };
  }
  const [member] = await db
    .select({ workspaceId: listMembers.workspaceId, role: listMembers.role })
    .from(listMembers)
    .where(
      and(eq(listMembers.userId, user.id), eq(listMembers.listId, listId)),
    );
  // Stryker disable next-line ConditionalExpression: without a membership no list is found, so it only saves a query
  if (!member) return null;
  const context = { user, listId, ...member };
  const list = await findList(db, context);
  return list && { context, list };
}

// The only door to one list. Missing and foreign lists answer alike, so an ID
// reveals nothing; a level too low is told before an archived list. The list
// is read here, once, so a route that shows it needs no second query.
// `archived` "refuse" is for a change (LST-3.3).
export async function requireListAccess(
  db: Executor,
  user: Pick<SessionUser, "id"> | null,
  listId: string,
  need: ListNeed,
  archived: "refuse" | "allow",
): Promise<{ context: ListContext; list: ListWithNote }> {
  const access = user && (await findListAccess(db, user, listId));
  if (!access) throw httpError(404, "Not found");
  const allowed: readonly ListRole[] = levels[need];
  if (!allowed.includes(access.context.role)) throw httpError(403, "Forbidden");
  if (archived === "refuse" && access.list.archivedAt !== null) {
    throw new ClientError(
      409,
      "list_archived",
      i18n._({ id: "This list is archived. Unarchive it to change it." }),
    );
  }
  return access;
}

// 403 when one of the lists is shared with the user, for what only its owner
// does. The user's own list with the same ID passes, and so does an ID that is
// neither. Call it before the first change.
export async function refuseSharedLists(
  db: Executor,
  user: Pick<SessionUser, "id">,
  listIds: string[],
): Promise<void> {
  const own = db
    .select()
    .from(lists)
    .innerJoin(workspaces, eq(workspaces.id, lists.workspaceId))
    .where(
      and(eq(workspaces.userId, user.id), eq(lists.id, listMembers.listId)),
    );
  const shared = await db
    .select(
      // Stryker disable next-line ObjectLiteral: only whether a row exists is read
      { id: listMembers.listId },
    )
    .from(listMembers)
    .where(
      and(
        eq(listMembers.userId, user.id),
        inArray(listMembers.listId, listIds),
        notExists(own),
      ),
    );
  if (shared.length > 0) throw httpError(403, "Forbidden");
}

// A missing or foreign template is one 404, as for a list.
export async function requireTemplateAccess(
  db: Executor,
  user: Pick<SessionUser, "id"> | null,
  templateId: string,
): Promise<{ context: WorkspaceContext; template: Template }> {
  const context = await findOwnWorkspace(db, user);
  if (context === null) throw httpError(404, "Not found");
  const template = await findTemplate(db, context, templateId);
  if (template === null) throw httpError(404, "Not found");
  return { context, template };
}
