// What is tested: the rules of sharing's forms (sharing.ts).
//
// Cases:
// - inviteSchema:
//   - SHR-1.4: trims the address and puts it in lower case
//   - refuses what registration refuses: no address, and a guest's made-up one
// - joinSchema:
//   - SHR-2.2: the name is trimmed, and none, an empty one or only spaces is
//     none
//   - SHR-2.2: a name past 50 characters or with a control character is refused
//   - a token of any shape passes, and a missing one is refused

import { describe, expect, it } from "vitest";
import { inviteSchema, joinSchema } from "./sharing.ts";

describe("inviteSchema", () => {
  const parse = (email: string) =>
    inviteSchema.safeParse({ email, role: "editor" });

  it("SHR-1.4: trims the address and puts it in lower case", () => {
    expect(parse(" Ada@Example.com ").data?.email).toBe("ada@example.com");
  });

  it.each(["ada", "temp-1@guest.Placeholder.Invalid"])(
    "refuses %s",
    (email) => {
      expect(parse(email).error?.issues.map((issue) => issue.message)).toEqual([
        "Enter a valid email address.",
      ]);
    },
  );
});

describe("joinSchema", () => {
  const parse = (name?: string) => joinSchema.safeParse({ token: "t", name });

  it("SHR-2.2: the name is trimmed, and none, an empty one or only spaces is none", () => {
    expect(parse(" Kuba ").data).toEqual({ token: "t", name: "Kuba" });
    expect(parse("ą".repeat(50)).data?.name).toHaveLength(50);
    for (const none of [undefined, "", "  "]) {
      expect(parse(none)).toMatchObject({ success: true });
      expect(parse(none).data?.name).toBeUndefined();
    }
  });

  it("SHR-2.2: a name past 50 characters or with a control character is refused", () => {
    expect(parse("a".repeat(51)).error?.issues[0]?.message).toBe(
      "Name is too long (at most 50 characters)",
    );
    expect(parse("a\u0000b").error?.issues[0]?.message).toBe(
      "Name can't contain control characters",
    );
  });

  it("a token of any shape passes, and a missing one is refused", () => {
    expect(joinSchema.safeParse({ token: "" }).success).toBe(true);
    expect(joinSchema.safeParse({}).success).toBe(false);
  });
});
