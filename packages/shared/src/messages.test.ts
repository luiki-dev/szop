// What is tested: the texts of the shared rules (messages.ts).
//
// Cases:
// - LNG-2.1, LNG-2.2: a rule refuses in English without an app's function, and
//   in the app's words, asked for at the time of the check, with one

import { afterEach, expect, it } from "vitest";
import { displayNameSchema } from "./accounts.ts";
import { setMessages } from "./messages.ts";

afterEach(() => {
  setMessages();
});

const refusal = (name: string) =>
  displayNameSchema.safeParse(name).error?.issues[0]?.message;

it("LNG-2.1, LNG-2.2: a rule refuses in the app's words, and in English without them", () => {
  expect(refusal("x".repeat(51))).toBe(
    "Name is too long (at most 50 characters)",
  );

  setMessages(({ id, values }) => `${id} ${JSON.stringify(values)}`);

  expect(refusal("x".repeat(51))).toBe(
    'Name is too long (at most {max} characters) {"max":50}',
  );
  expect(refusal("")).toBe("Enter your name. undefined");
});
