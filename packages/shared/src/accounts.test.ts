// What is tested: the rules of the account's forms (accounts.ts).
//
// Cases:
// - displayNameSchema:
//   - ACC-2.12: trims, and accepts 1 to 50 characters
//   - ACC-2.12: refuses an empty, a blank, a 51-character and a
//     control-character name
// - registrationSchema:
//   - ACC-2.2: counts a password in UTF-16 code units, 15 to 128
//   - refuses a keepGuestData that is not a boolean, and a placeholder address
// - the account's other forms:
//   - ACC-3.7: a new password is 15 to 128 characters, with the
//     registration's messages
//   - a reset's token is there and holds no control character
//   - ACC-6.1: deleting needs a password
//   - refuse an extra field

import { describe, expect, it } from "vitest";
import {
  changePasswordSchema,
  deleteAccountSchema,
  displayNameSchema,
  forgotPasswordSchema,
  passwordLimits,
  registrationSchema,
  resetLinkSchema,
  resetPasswordSchema,
  updateAccountSchema,
} from "./accounts.ts";

const register = (extra: object = {}) =>
  registrationSchema.safeParse({
    name: "Ania",
    email: "ania@example.com",
    password: "a".repeat(15),
    ...extra,
  });

describe("displayNameSchema", () => {
  it("ACC-2.12: trims, and accepts 1 to 50 characters", () => {
    expect(displayNameSchema.parse("  Ania  ")).toBe("Ania");
    expect(displayNameSchema.safeParse("a".repeat(50)).success).toBe(true);
  });

  it("ACC-2.12: refuses an empty, a blank, a 51-character and a control-character name", () => {
    for (const name of ["", "   ", "a".repeat(51), "An\u0007ia", "An\nia"]) {
      expect(displayNameSchema.safeParse(name).success).toBe(false);
    }
  });
});

describe("registrationSchema", () => {
  it("ACC-2.2: counts a password in UTF-16 code units, 15 to 128", () => {
    expect(passwordLimits).toEqual({ min: 15, max: 128 });
    expect(register({ password: "a".repeat(14) }).success).toBe(false);
    expect(register({ password: "a".repeat(15) }).success).toBe(true);
    expect(register({ password: "a".repeat(128) }).success).toBe(true);
    expect(register({ password: "a".repeat(129) }).success).toBe(false);
    expect(register({ password: "😀".repeat(7) + "a" }).success).toBe(true);
    expect(register({ password: "😀".repeat(7) }).success).toBe(false);
    expect(register({ password: "😀".repeat(64) }).success).toBe(true);
    expect(register({ password: "😀".repeat(65) }).success).toBe(false);
  });

  it("refuses a keepGuestData that is not a boolean, and a placeholder address", () => {
    expect(register({ keepGuestData: true }).success).toBe(true);
    expect(register({ keepGuestData: "yes" }).success).toBe(false);
    expect(register({ email: "x@anonymous.placeholder.invalid" }).success).toBe(
      false,
    );
    expect(register({ email: "nope" }).success).toBe(false);
  });
});

describe("the account's other forms", () => {
  const reset = (password: string) =>
    resetPasswordSchema.safeParse({ token: "t", password });
  const change = (newPassword: string) =>
    changePasswordSchema.safeParse({ currentPassword: "old", newPassword });

  it("ACC-3.7: a new password is 15 to 128 characters, with the registration's messages", () => {
    for (const parse of [reset, change]) {
      expect(parse("a".repeat(14)).error?.issues[0]?.message).toBe(
        "Password is too short (at least 15 characters).",
      );
      expect(parse("a".repeat(129)).error?.issues[0]?.message).toBe(
        "Password is too long (at most 128 characters).",
      );
      expect(parse("a".repeat(15)).success).toBe(true);
      expect(parse("a".repeat(128)).success).toBe(true);
    }
  });

  it("a reset's token is there and holds no control character", () => {
    const token = (value: string) =>
      resetPasswordSchema.safeParse({ token: value, password: "a".repeat(15) })
        .success;
    expect(token("aB3-_x")).toBe(true);
    for (const value of ["", "\u0000", "a\u0000b", "a\n", "\u007fa"]) {
      expect(token(value)).toBe(false);
    }
  });

  it("ACC-6.1: deleting needs a password", () => {
    expect(deleteAccountSchema.safeParse({ password: "" }).success).toBe(false);
    expect(deleteAccountSchema.safeParse({ password: "a" }).success).toBe(true);
  });

  it("refuse an extra field", () => {
    const password = "a".repeat(15);
    const forms = [
      [forgotPasswordSchema, { email: "ania@example.com" }],
      [resetLinkSchema, { token: "t" }],
      [resetPasswordSchema, { token: "t", password }],
      [changePasswordSchema, { currentPassword: "a", newPassword: password }],
      [deleteAccountSchema, { password: "a" }],
      [updateAccountSchema, { displayName: "Ania" }],
    ] as const;
    for (const [schema, body] of forms) {
      expect(schema.safeParse(body).success).toBe(true);
      expect(schema.safeParse({ ...body, extra: 1 }).success).toBe(false);
    }
  });
});
