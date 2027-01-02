// What is tested: reading the sample data command's options (options.ts).
//
// Cases:
// - each way to name the database, with and without an account
// - refused: two databases, an unknown environment or option, a missing value
//   and an address without --user

import { describe, expect, it } from "vitest";
import { readOptions } from "./options.ts";

describe("the sample command's options", () => {
  it.each([
    { args: [], database: undefined, inProdlike: false },
    { args: ["--db", "other"], database: "other", inProdlike: false },
    { args: ["--env", "app"], database: "szop", inProdlike: false },
    { args: ["--env", "prodlike"], database: undefined, inProdlike: true },
  ])("reads $args", ({ args, database, inProdlike }) => {
    expect(readOptions(args)).toEqual({
      address: undefined,
      database,
      inProdlike,
    });
    expect(readOptions([...args, "--user", "ola@example.com"])).toEqual({
      address: "ola@example.com",
      database,
      inProdlike,
    });
  });

  it.each([
    { args: ["--env", "app", "--db", "other"], message: "give one of them" },
    { args: ["--env", "demo"], message: "Unknown environment: demo" },
    { args: ["--other"], message: "--other" },
    { args: ["--db"], message: "--db" },
    { args: ["ola@example.com"], message: "ola@example.com" },
  ])("refuses $args", ({ args, message }) => {
    expect(() => readOptions(args)).toThrow(message);
  });
});
