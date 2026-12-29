// What is tested: the check for hand-written styles in the web app's pages, the
// house values of eslint.config.js, with the rule taken from the real config.
// Run with: pnpm test --project scripts
//
// Cases:
// - style: reports a fixed value, also beside a spread or a calculated one
// - style: lets a spread, a variable and a calculated value through
// - a constant: reports every pattern in a string, a template and both kinds
//   of a branch
// - says that an arbitrary variant counts as an arbitrary value

import { fileURLToPath } from "node:url";
import { ESLint, Linter } from "eslint";
import tseslint from "typescript-eslint";
import { beforeAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("..", import.meta.url));
let rule: Linter.RuleEntry;

beforeAll(async () => {
  const config = (await new ESLint({ cwd: root }).calculateConfigForFile(
    "apps/web/src/lists/x.tsx",
  )) as { rules: Record<string, Linter.RuleEntry> };
  const found = config.rules["no-restricted-syntax"];
  if (!found) throw new Error("The config has no no-restricted-syntax.");
  rule = found;
});

function messages(code: string): string[] {
  return new Linter()
    .verify(
      code,
      {
        files: ["**/*.tsx"],
        languageOptions: {
          parser: tseslint.parser,
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
        rules: { "no-restricted-syntax": rule },
      },
      "x.tsx",
    )
    .map(({ message }) => message);
}

describe("style", () => {
  it.each([
    "{ width: 10 }",
    "{ top: -4 }",
    "{ width: `10px` }",
    "{ ...base, width: 10 }",
    "{ width: w, height: 10 }",
  ])("reports %s once", (style) => {
    expect(messages(`<p style={${style}} />;`)).toEqual([
      expect.stringContaining("Do not hand-write style values"),
    ]);
  });

  it.each([
    "{ ...base }",
    "{}",
    "{ width: w }",
    "{ width: `${w}%` }",
    '{ "--x": v }',
    "{ [`--x`]: v }",
    "{ width: open ? 10 : 20 }",
  ])("lets %s through", (style) => {
    expect(messages(`<p style={${style}} />;`)).toEqual([]);
  });
});

describe("a class in a constant", () => {
  describe.each([
    ["h-[90dvh]", "No Tailwind arbitrary value"],
    ["z-50", "No numeric z-index"],
    ["rounded-lg", "Use a radius token"],
    ["backdrop-blur", "No backdrop-blur"],
    ["color-mix", "No color-mix"],
  ])("%s", (value, message) => {
    it.each([
      `"${value}"`,
      `\`${value} \${x}\``,
      `open ? "${value}" : ""`,
      `open ? \`${value} \${x}\` : ""`,
    ])("is reported once in %s", (init) => {
      expect(messages(`const c = ${init};`)).toEqual([
        expect.stringContaining(message),
      ]);
    });
  });

  it("lets a token through", () => {
    expect(
      messages('const c = open ? `rounded-control ${x}` : "z-overlay";'),
    ).toEqual([]);
  });
});

it("says that an arbitrary variant counts as an arbitrary value", () => {
  for (const variant of ["has-[a]:flex", "[&>*]:flex"]) {
    expect(messages(`<p className="${variant}" />;`)).toEqual([
      expect.stringMatching(/variant.*has-\[\.\.\].*\[&>\*\]:/),
    ]);
  }
});
