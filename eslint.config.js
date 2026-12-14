// @ts-check
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// Tailwind classes a page may not spell out, as esquery regexes (no slash
// inside), each with the token or house element to use instead.
const houseValueRules = [
  {
    pattern: String.raw`/(?<!data-|aria-)\[[^\]]+\]/`,
    message:
      "No Tailwind arbitrary value in a page: use a token from index.css or a house element from components/ui/ (a size or a variant prop).",
  },
  {
    pattern: String.raw`/(^|[\s:!])-?z-\d/`,
    message:
      "No numeric z-index in a page: use a z scale token (z-overlay, ...) from index.css.",
  },
  {
    pattern: String.raw`/(^|[\s:!])rounded(?!(-(t|b|l|r|tl|tr|bl|br|s|e|ss|se|es|ee))?-(inner|control|surface|sheet|full)!?(\s|$))/`,
    message:
      "Use a radius token: rounded-inner, rounded-control, rounded-surface, rounded-sheet or rounded-full.",
  },
  {
    pattern: String.raw`/backdrop-blur/`,
    message:
      "No backdrop-blur in a page: the sheet and dialog elements draw the backdrop.",
  },
  {
    pattern: String.raw`/color-mix/`,
    message: "No color-mix in a page: add a color token to index.css.",
  },
];

export default defineConfig(
  // Docs hold no code; .superpowers/ and .sessions/ hold the brainstorm companion's and the sessions'
  // untracked files; coverage/ holds Vitest's generated report; dist/ holds
  // the web app's build; e2e/playwright-report/ and e2e/test-results/ hold
  // Playwright's output; reports/ and .stryker-tmp/ hold Stryker's report and
  // sandbox copies.
  globalIgnores([
    "docs/",
    ".superpowers/",
    ".sessions/",
    ".claude/worktrees/",
    "coverage/",
    "**/dist/",
    "e2e/playwright-report/",
    "e2e/test-results/",
    "reports/",
    ".stryker-tmp/",
  ]),
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        // Lint each file with the tsconfig that includes it, looked up from
        // this folder.
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  // The rules of hooks for the SPA (ADR 0005, decision 12).
  {
    files: ["apps/web/**/*.{ts,tsx}"],
    extends: [reactHooks.configs.flat.recommended],
  },
  // Journeys import test and expect from e2e/support/test.ts, which adds the
  // CSP guard: one importing @playwright/test would run unguarded and still
  // pass (ADR 0026, decision 7).
  {
    files: ["e2e/tests/**/*.ts", "e2e/prodlike/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@playwright/test",
              message:
                "Import test and expect from ../support/test.ts, which adds the CSP guard.",
            },
          ],
        },
      ],
    },
  },
  // The landing page's scripts and the web app's script in public/ run in
  // the browser. no-undef knows no browser globals here, and tsc's checkJs
  // (lib: dom) already reports a name that is not defined.
  {
    files: ["apps/landing/**/*.js", "apps/web/public/**/*.js"],
    rules: { "no-undef": "off" },
  },
  // The web app's public/ scripts are copied as they are, so no tsconfig.json
  // can sit next to them; tsc checks them through tsconfig.public.json, and
  // ESLint lints them without type information.
  {
    files: ["apps/web/public/**/*.js"],
    extends: [tseslint.configs.disableTypeChecked],
  },
  // No hand-written values in a page (ADR 0086, decision 20): a radius, size,
  // color, z-index or backdrop is a token in index.css or a house element in
  // components/ui/, which is the only place that may spell one out.
  {
    files: ["apps/web/src/**/*.tsx"],
    ignores: ["apps/web/src/components/ui/**", "**/*.test.tsx"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...houseValueRules.map(({ pattern, message }) => ({
          // One selector per rule, so a literal inside cn() inside className
          // is reported once.
          selector: [
            `:matches(JSXAttribute[name.name='className'], CallExpression[callee.name=/^(cn|cva)$/]) :matches(Literal[value=${pattern}], TemplateElement[value.raw=${pattern}])`,
            // A class kept in a constant (chipClass, tray): the string or
            // template that is the declarator's init, or a branch of it. A
            // string deeper in a call (a querySelector) is not a class.
            `VariableDeclarator > Literal[value=${pattern}]`,
            `VariableDeclarator > TemplateLiteral > TemplateElement[value.raw=${pattern}]`,
            `VariableDeclarator > ConditionalExpression > Literal[value=${pattern}]`,
          ].join(", "),
          message,
        })),
        {
          selector:
            "JSXAttribute[name.name='style'] > JSXExpressionContainer > ObjectExpression:not(:has(Property[value.type!='Literal']))",
          message:
            "Do not hand-write style values in a page: use a token from index.css or a house element from components/ui/ (a style that passes a variable is fine).",
        },
      ],
    },
  },
  // Last: turns off the rules that would fight Prettier.
  prettier,
);
