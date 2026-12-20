// What is tested: the access layer (workspace.ts): finding and creating a
// user's workspace, and the check before touching a list, on a real database.
//
// Cases:
// - the access layer:
//   - findOwnWorkspace is null for no user and for a user without a workspace
//   - findOwnWorkspace returns the owner's context for an existing workspace
//   - ownWorkspace rejects with 401 without a user
//   - ACC-1.1: two concurrent calls make one workspace
//   - NFR-4.10: requireListAccess rejects 404 for a foreign and a missing list
//   - LST-3.3: requireListAccess "write" rejects an archived list with 409
//     list_archived; "read" passes it

import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { lists } from "../db/schema.ts";
import { testCatalog } from "../test/catalog.ts";
import { useTestDatabase } from "../test/database.ts";
import {
  findOwnWorkspace,
  ownWorkspace,
  requireListAccess,
} from "./workspace.ts";

const idOf = (n: number) => `00000000-0000-4000-8000-00000000000${String(n)}`;

describe("the access layer", () => {
  const database = useTestDatabase();

  async function newUser(n: number) {
    await database.db.execute(
      sql`INSERT INTO users (id, name, email, email_verified) VALUES (${idOf(n)}, 'g', ${`g${String(n)}@x.test`}, false)`,
    );
    return { id: idOf(n) };
  }

  it("findOwnWorkspace is null for no user and for a user without a workspace", async () => {
    expect(await findOwnWorkspace(database.db, null)).toBeNull();
    expect(await findOwnWorkspace(database.db, await newUser(1))).toBeNull();
  });

  it("findOwnWorkspace returns the owner's context for an existing workspace", async () => {
    const user = await newUser(1);
    const { workspaceId } = await ownWorkspace(database.db, user, testCatalog);
    expect(await findOwnWorkspace(database.db, user)).toEqual({
      user,
      workspaceId,
      role: "owner",
    });
  });

  it("ownWorkspace rejects with 401 without a user", async () => {
    await expect(
      ownWorkspace(database.db, null, testCatalog),
    ).rejects.toMatchObject({
      statusCode: 401,
      message: "Sign-in required",
    });
  });

  it("ACC-1.1: two concurrent calls make one workspace", async () => {
    const user = await newUser(1);
    const [a, b] = await Promise.all([
      database.db.transaction((tx) => ownWorkspace(tx, user, testCatalog)),
      database.db.transaction((tx) => ownWorkspace(tx, user, testCatalog)),
    ]);
    expect(a.workspaceId).toBe(b.workspaceId);
    expect(a.role).toBe("owner");
    const count = await database.db.execute<{ n: string }>(
      sql`SELECT count(*) AS n FROM workspaces`,
    );
    expect(count.rows[0]?.n).toBe("1");
  });

  it("NFR-4.10: requireListAccess rejects 404 for a foreign and a missing list", async () => {
    const owner = await newUser(1);
    const other = await newUser(2);
    const { workspaceId } = await ownWorkspace(database.db, owner, testCatalog);
    await database.db
      .insert(lists)
      .values({ workspaceId, id: idOf(5), name: "Mine" });

    const access = await requireListAccess(database.db, owner, idOf(5), "read");
    expect(access.context.workspaceId).toBe(workspaceId);
    const [stored] = await database.db.select().from(lists);
    expect(access.list).toEqual({
      id: idOf(5),
      name: "Mine",
      sortByCategory: true,
      createdAt: stored?.createdAt.toISOString(),
      archivedAt: null,
      templateName: null,
      categoryOrderId: null,
      itemCount: 0,
      checkedCount: 0,
    });
    await ownWorkspace(database.db, other, testCatalog);
    await expect(
      requireListAccess(database.db, other, idOf(5), "read"),
    ).rejects.toMatchObject({ statusCode: 404, message: "Not found" });
    await expect(
      requireListAccess(database.db, owner, idOf(6), "write"),
    ).rejects.toMatchObject({ statusCode: 404, message: "Not found" });
    await expect(
      requireListAccess(database.db, await newUser(3), idOf(5), "read"),
    ).rejects.toMatchObject({ statusCode: 404, message: "Not found" });
  });

  it('LST-3.3: requireListAccess "write" rejects an archived list with 409 list_archived; "read" passes it', async () => {
    const owner = await newUser(1);
    const { workspaceId } = await ownWorkspace(database.db, owner, testCatalog);
    await database.db.insert(lists).values({
      workspaceId,
      id: idOf(5),
      name: "Old",
      archivedAt: new Date(),
    });
    await expect(
      requireListAccess(database.db, owner, idOf(5), "write"),
    ).rejects.toMatchObject({
      statusCode: 409,
      code: "list_archived",
      message: "This list is archived. Unarchive it to change it.",
    });
    const access = await requireListAccess(database.db, owner, idOf(5), "read");
    expect(access.list.archivedAt).not.toBeNull();
  });
});
