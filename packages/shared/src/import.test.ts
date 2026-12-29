// What is tested: the request to import a guest's lists and templates
// (import.ts).
//
// Cases:
// - importListsSchema:
//   - takes two empty arrays, and templates alone
//   - refuses a repeated list or template ID

import { describe, expect, it } from "vitest";
import { importListsSchema } from "./import.ts";

const id = "00000000-0000-4000-8000-000000000001";

describe("importListsSchema", () => {
  it("takes two empty arrays, and templates alone", () => {
    expect(
      importListsSchema.safeParse({ listIds: [], templateIds: [] }).success,
    ).toBe(true);
    expect(
      importListsSchema.safeParse({ listIds: [], templateIds: [id] }).success,
    ).toBe(true);
  });

  it("refuses a repeated list or template ID", () => {
    expect(
      importListsSchema.safeParse({ listIds: [id, id], templateIds: [] })
        .success,
    ).toBe(false);
    expect(
      importListsSchema.safeParse({ listIds: [], templateIds: [id, id] })
        .success,
    ).toBe(false);
  });
});
