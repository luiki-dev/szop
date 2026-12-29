// What is tested: the shapes of the contacts' requests (contacts.ts) and of a
// contact in an invitation (sharing.ts).
//
// Cases:
// - CON-1.1: an address is trimmed and in lower case, and an ID too
// - CON-1.1: a name is trimmed, an empty one is none, 50 characters at most
// - refuses a badly written address, and one longer than 254 characters
// - a change needs at least one field
// - CON-1.2: an invitation may carry a contact

import { describe, expect, it } from "vitest";
import { createContactSchema, updateContactSchema } from "./contacts.ts";
import { inviteSchema } from "./sharing.ts";

const id = "ABCDEF00-0000-4000-8000-00000000000A";
const create = (more: object) =>
  createContactSchema.safeParse({
    id,
    email: "kuba@example.com",
    name: null,
    ...more,
  });

describe("the contacts' shapes", () => {
  it("CON-1.1: an address is trimmed and in lower case, and an ID too", () => {
    expect(create({ email: " Kuba@Example.COM " }).data).toEqual({
      id: id.toLowerCase(),
      email: "kuba@example.com",
      name: null,
    });
  });

  it("CON-1.1: a name is trimmed, an empty one is none, 50 characters at most", () => {
    expect(create({ name: " Kuba " }).data?.name).toBe("Kuba");
    expect(create({ name: "  " }).data?.name).toBeNull();
    expect(create({ name: "a".repeat(50) }).success).toBe(true);
    expect(create({ name: "a".repeat(51) }).success).toBe(false);
  });

  it("refuses a badly written address, and one longer than 254 characters", () => {
    expect(create({ email: "kuba" }).success).toBe(false);
    const long = (length: number) => `${"a".repeat(length - 12)}@example.com`;
    expect(create({ email: long(254) }).success).toBe(true);
    expect(create({ email: long(255) }).success).toBe(false);
    expect(updateContactSchema.safeParse({ email: "kuba" }).success).toBe(
      false,
    );
  });

  it("a change needs at least one field", () => {
    expect(updateContactSchema.safeParse({}).success).toBe(false);
    expect(updateContactSchema.parse({ name: "" })).toEqual({ name: null });
    expect(updateContactSchema.parse({ email: "A@b.pl" })).toEqual({
      email: "a@b.pl",
    });
  });

  it("CON-1.2: an invitation may carry a contact", () => {
    const invitation = { email: "kuba@example.com", role: "editor" };
    expect(inviteSchema.parse(invitation).contact).toBeUndefined();
    expect(
      inviteSchema.parse({ ...invitation, contact: { id, name: " " } }).contact,
    ).toEqual({ id: id.toLowerCase(), name: null });
  });
});
