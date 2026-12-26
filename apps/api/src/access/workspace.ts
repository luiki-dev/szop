// Purpose: the access layer: the one place that decides which workspace and
// which list a user may touch.
// Logic: finds the user's workspace, or creates it on the first write with its
// own copy of the catalog, in the language of the request; that creation
// answers 401 [Unauthorized] without a user. The check of a list answers 404
// [Not found] when the list is missing or someone else's, or when there is no
// user; for a write, it answers an archived list with 409 [Conflict]
// list_archived. The check of a template answers the same 404.
// Exports:
// - `Executor`: the database or an open transaction, taken by every repository
// - `WorkspaceContext`: the user with their workspace, which the repositories
//   demand instead of a bare ID
// - `findOwnWorkspace`, `ownWorkspace`: look the workspace up, or also create
//   it; used by the catalog, lists and import code
// - `requireListAccess`: the check before every read or write of one list
// - `requireTemplateAccess`: the same check for one template

import type { List, Template } from "@szop/shared";
import { eq } from "drizzle-orm";
import { insertCatalog } from "../catalog/repository.ts";
import { catalogIn, type Seed } from "../catalog/seed.ts";
import { workspaces } from "../db/schema.ts";
import type { Database } from "../db/database.ts";
import { ClientError } from "../errors.ts";
import { i18n, requestLanguage } from "../i18n/i18n.ts";
import { findList } from "../lists/repository.ts";
import { findTemplate } from "../templates/repository.ts";
import type { SessionUser } from "../auth/session.ts";

// The database or a transaction on it.
export type Executor =
  Database | Parameters<Parameters<Database["transaction"]>[0]>[0];

// What a request may touch. Today only the owner of a workspace has access;
// `role` is here for sharing to widen later (ADR 0057).
export interface WorkspaceContext {
  user: Pick<SessionUser, "id">;
  workspaceId: string;
  role: "owner";
}

function httpError(statusCode: number, message: string): Error {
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
  const [created] = await db
    .insert(workspaces)
    .values({ userId: user.id })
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

// Missing and foreign lists answer alike, so an ID reveals nothing. The list
// is read here, once, so a route that shows it needs no second query. A
// "write" refuses an archived list (LST-3.3).
export async function requireListAccess(
  db: Executor,
  user: Pick<SessionUser, "id"> | null,
  listId: string,
  mode: "read" | "write",
): Promise<{ context: WorkspaceContext; list: List }> {
  const context = await findOwnWorkspace(db, user);
  if (context === null) throw httpError(404, "Not found");
  const list = await findList(db, context, listId);
  if (list === null) throw httpError(404, "Not found");
  if (mode === "write" && list.archivedAt !== null) {
    throw new ClientError(
      409,
      "list_archived",
      i18n._({ id: "This list is archived. Unarchive it to change it." }),
    );
  }
  return { context, list };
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
