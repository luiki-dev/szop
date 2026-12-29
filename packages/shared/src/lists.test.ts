// What is tested: the shape and limits of a list (lists.ts).
//
// Cases:
// - listNameSchema:
//   - LST-1.1: trims the name
//   - LST-1.1: keeps a composed letter as one code point
//   - LST-1.1: refuses an empty and a blank name
//   - LIM-2.1, LST-1.1: counts code points, so an emoji is one, at most 100
//   - LST-1.1: refuses control characters
//   - LST-1.1: accepts Polish letters, emoji and emoji sequences
// - deleteListsSchema:
//   - LST-1.8: accepts 1 and 100 distinct IDs
//   - LST-1.8: refuses none, 101, a duplicate and a non-UUID
//   - LST-1.8: names the duplicate rule in the error
// - createListSchema:
//   - LST-1.1: refuses an ID that is not a UUID
//   - refuses both sourceListId and templateId
// - listIdsSchema:
//   - refuses 0, 101 and a repeated ID
// - archiveListsSchema:
//   - refuses a date in the future
// - updateListSchema:
//   - refuses an empty body
//   - takes a name or the sort setting alone
// - putNoteSchema:
//   - LST-7.1, LIM-2.3: a note is trimmed and at most 2,000 code points; spaces
//     only are none
//   - LST-7.3: the base is kept as it is, and both fields are required

import { describe, expect, it } from "vitest";
import {
  createListSchema,
  updateListSchema,
  deleteListsSchema,
  listNameSchema,
  putNoteSchema,
  listIdsSchema,
  archiveListsSchema,
} from "./lists.ts";

describe("listNameSchema", () => {
  it("LST-1.1: trims the name", () => {
    expect(listNameSchema.parse("  Weekly  ")).toBe("Weekly");
  });

  it("LST-1.1: keeps a composed letter as one code point", () => {
    const name = listNameSchema.parse("ó");
    expect(name).toBe("ó");
    expect(Array.from(name)).toHaveLength(1);
  });

  it.each(["", "   "])("LST-1.1: refuses %j", (name) => {
    const result = listNameSchema.safeParse(name);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Name is required");
  });

  it.each(["a", "🛒"])(
    "LIM-2.1, LST-1.1: counts code points of %s, at most 100",
    (c) => {
      expect(listNameSchema.safeParse(c.repeat(100)).success).toBe(true);
      const over = listNameSchema.safeParse(c.repeat(101));
      expect(over.success).toBe(false);
      expect(over.error?.issues[0]?.message).toBe(
        "Name is too long (at most 100 characters)",
      );
    },
  );

  it.each(["a\u0000b", "a\tb", "a\nb", "a\u202eb", "a\u200bb"])(
    "LST-1.1: refuses control characters in %j",
    (name) => {
      const result = listNameSchema.safeParse(name);
      expect(result.success).toBe(false);
      expect(result.error?.issues[0]?.message).toBe(
        "Name can't contain control characters",
      );
    },
  );

  it.each(["Żółw", "🛒 Weekly", "Big shop", "👨‍👩‍👧", "🏴󠁧󠁢󠁳󠁣󠁴󠁿"])(
    "LST-1.1: accepts %j",
    (name) => {
      expect(listNameSchema.safeParse(name).success).toBe(true);
    },
  );
});

describe("deleteListsSchema", () => {
  const ids = (n: number) =>
    Array.from(
      { length: n },
      (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    );

  it.each([1, 100])("LST-1.8: accepts %i distinct IDs", (n) => {
    expect(deleteListsSchema.safeParse({ ids: ids(n) }).success).toBe(true);
  });

  it.each([
    ["none", []],
    ["101", ids(101)],
    ["a duplicate", [ids(1)[0], ids(1)[0]]],
    ["a non-UUID", ["x"]],
  ])("LST-1.8: refuses %s", (_label, value) => {
    expect(deleteListsSchema.safeParse({ ids: value }).success).toBe(false);
  });

  it("LST-1.8: names the duplicate rule in the error", () => {
    const result = deleteListsSchema.safeParse({ ids: [ids(1)[0], ids(1)[0]] });
    expect(result.error?.issues.map((issue) => issue.message)).toEqual([
      "IDs must be unique",
    ]);
  });
});

describe("createListSchema", () => {
  it("LST-1.1: refuses an ID that is not a UUID", () => {
    expect(
      createListSchema.safeParse({ id: "not-a-uuid", name: "Weekly" }).success,
    ).toBe(false);
  });

  it("refuses both sourceListId and templateId", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    const base = { id, name: "Weekly" };
    expect(
      createListSchema.safeParse({ ...base, sourceListId: id }).success,
    ).toBe(true);
    expect(
      createListSchema.safeParse({ ...base, templateId: id }).success,
    ).toBe(true);
    expect(
      createListSchema.safeParse({ ...base, sourceListId: id, templateId: id })
        .success,
    ).toBe(false);
  });
});

describe("listIdsSchema", () => {
  const uuid = (i: number) =>
    `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
  const many = (n: number) => Array.from({ length: n }, (_, i) => uuid(i));

  it("refuses 0, 101 and a repeated ID; takes 1 and 100", () => {
    expect(listIdsSchema.safeParse({ ids: [] }).success).toBe(false);
    expect(listIdsSchema.safeParse({ ids: many(101) }).success).toBe(false);
    expect(listIdsSchema.safeParse({ ids: [uuid(1), uuid(1)] }).success).toBe(
      false,
    );
    expect(listIdsSchema.safeParse({ ids: many(1) }).success).toBe(true);
    expect(listIdsSchema.safeParse({ ids: many(100) }).success).toBe(true);
  });
});

describe("archiveListsSchema", () => {
  const id = "00000000-0000-4000-8000-000000000001";

  it("refuses a date in the future, takes none and a past one", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const past = new Date(Date.now() - 86_400_000).toISOString();
    expect(
      archiveListsSchema.safeParse({ lists: [{ id, archivedAt: future }] })
        .success,
    ).toBe(false);
    expect(
      archiveListsSchema.safeParse({ lists: [{ id, archivedAt: past }] })
        .success,
    ).toBe(true);
    expect(archiveListsSchema.safeParse({ lists: [{ id }] }).success).toBe(
      true,
    );
  });

  it("refuses none, 101 and a repeated ID", () => {
    const item = (i: number) => ({
      id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`,
    });
    expect(archiveListsSchema.safeParse({ lists: [] }).success).toBe(false);
    expect(
      archiveListsSchema.safeParse({
        lists: Array.from({ length: 101 }, (_, i) => item(i)),
      }).success,
    ).toBe(false);
    expect(
      archiveListsSchema.safeParse({ lists: [item(1), item(1)] }).success,
    ).toBe(false);
  });
});

describe("updateListSchema", () => {
  it("refuses an empty body", () => {
    const result = updateListSchema.safeParse({});
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe("Send at least one field");
  });

  it("takes a name or the sort setting alone", () => {
    expect(updateListSchema.safeParse({ name: "Weekly" }).success).toBe(true);
    expect(updateListSchema.safeParse({ sortByCategory: false }).success).toBe(
      true,
    );
  });
});

describe("putNoteSchema", () => {
  const parse = (note: string | null) =>
    putNoteSchema.safeParse({ note, base: null });

  it("LST-7.1, LIM-2.3: a note is trimmed and at most 2,000 code points", () => {
    expect(parse("\u{1F95B}".repeat(2000)).success).toBe(true);
    expect(parse(` ${"a".repeat(2000)} `).data?.note).toBe("a".repeat(2000));
    expect(parse("a".repeat(2001)).success).toBe(false);
    for (const none of ["", "  \n ", null]) {
      expect(parse(none).data?.note).toBeNull();
    }
  });

  it("LST-7.3: the base is kept as it is, and both fields are required", () => {
    expect(putNoteSchema.parse({ note: "a", base: " b " }).base).toBe(" b ");
    expect(putNoteSchema.safeParse({ note: "a" }).success).toBe(false);
    expect(putNoteSchema.safeParse({ base: null }).success).toBe(false);
  });
});
