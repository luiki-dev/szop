// What is tested: the shape of a template and its items (templates.ts).
//
// Cases:
// - templateItemSchema:
//   - has the list item's fields without checkedAt and checkedBy
// - updateTemplateSchema:
//   - refuses an empty body
//   - takes a name, the sort setting or a categories order alone
// - createTemplateSchema:
//   - takes an ID and a name, with or without a source list

import { describe, expect, it } from "vitest";
import { listItemSchema } from "./items.ts";
import {
  createTemplateSchema,
  templateItemSchema,
  updateTemplateSchema,
} from "./templates.ts";

const id = "00000000-0000-4000-8000-000000000001";

describe("templateItemSchema", () => {
  it("has the list item's fields without checkedAt and checkedBy", () => {
    expect(Object.keys(templateItemSchema.shape).sort()).toEqual(
      Object.keys(listItemSchema.shape)
        .filter((key) => key !== "checkedAt" && key !== "checkedBy")
        .sort(),
    );
    expect("checkedAt" in templateItemSchema.shape).toBe(false);
    expect("checkedBy" in templateItemSchema.shape).toBe(false);
  });
});

describe("updateTemplateSchema", () => {
  it("refuses an empty body", () => {
    expect(updateTemplateSchema.safeParse({}).success).toBe(false);
  });

  it("takes a name, the sort setting or a categories order alone", () => {
    expect(updateTemplateSchema.safeParse({ name: "Party" }).success).toBe(
      true,
    );
    expect(
      updateTemplateSchema.safeParse({ sortByCategory: true }).success,
    ).toBe(true);
    expect(
      updateTemplateSchema.safeParse({ categoryOrderId: null }).success,
    ).toBe(true);
  });
});

describe("createTemplateSchema", () => {
  it("takes an ID and a name, with or without a source list", () => {
    expect(createTemplateSchema.safeParse({ id, name: "Party" }).success).toBe(
      true,
    );
    expect(
      createTemplateSchema.safeParse({ id, name: "Party", sourceListId: id })
        .success,
    ).toBe(true);
  });
});
