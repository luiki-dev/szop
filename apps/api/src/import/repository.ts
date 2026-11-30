import type { ImportSummary } from "@szop/shared";
import { count, desc, eq, sql } from "drizzle-orm";
import { findOwnWorkspace, type Executor } from "../access/workspace.ts";
import type { SessionUser } from "../auth/session.ts";
import { listItems, lists, workspaces } from "../db/schema.ts";

// The guest this session's sign-in remembered, or null when there is none,
// it is gone, or its address was confirmed (converted). With `lock` the
// session row is locked, so two imports of one session run one after the
// other.
export async function findImportGuest(
  db: Executor,
  sessionId: string,
  { lock = false }: { lock?: boolean } = {},
): Promise<string | null> {
  const { rows } = await db.execute<{ id: string }>(sql`
    SELECT u.id FROM sessions s
    JOIN users u ON u.id = s.guest_user_id
    WHERE s.id = ${sessionId} AND u.is_anonymous AND u.converted_at IS NULL
    ${lock ? sql`FOR UPDATE OF s` : sql``}`);
  return rows[0]?.id ?? null;
}

// The guest's lists, newest first, with their item counts; null when the
// guest has no workspace or no list.
export async function readSummary(
  db: Executor,
  guestId: string,
  account: Pick<SessionUser, "id">,
): Promise<ImportSummary | null> {
  const guestLists = await db
    .select({
      id: lists.id,
      name: lists.name,
      itemCount: count(listItems.id),
    })
    .from(workspaces)
    .innerJoin(lists, eq(lists.workspaceId, workspaces.id))
    .leftJoin(
      listItems,
      sql`${listItems.workspaceId} = ${lists.workspaceId} AND ${listItems.listId} = ${lists.id}`,
    )
    .where(eq(workspaces.userId, guestId))
    .groupBy(lists.workspaceId, lists.id)
    .orderBy(desc(lists.createdAt), desc(lists.id));
  if (guestLists.length === 0) return null;

  const context = await findOwnWorkspace(db, account);
  const [own] = context
    ? await db
        .select({ n: count() })
        .from(lists)
        .where(eq(lists.workspaceId, context.workspaceId))
    : [];
  return { lists: guestLists, accountListCount: own?.n ?? 0 };
}
