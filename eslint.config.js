// @ts-check
import js from "@eslint/js";
import { defineConfig, globalIgnores } from "eslint/config";
import prettier from "eslint-config-prettier";
import lingui from "eslint-plugin-lingui";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

// Tailwind classes a page may not spell out, as esquery regexes (no slash
// inside), each with the token or house element to use instead.
const houseValueRules = [
  {
    pattern: String.raw`/(?<!data-|aria-)\[[^\]]+\]/`,
    message:
      "No Tailwind arbitrary value in a page: use a token from index.css or a house element from components/ui/ (a size or a variant prop). An arbitrary variant (has-[..], [&>*]:) counts as one.",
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

// The server's messages that the web app never shows, having its own words.
const neverShown =
  "/^(Sign-in required|Not found|Nothing to import|Unknown list|Cross-site request refused|Invalid token)$/";
const serverTextMessage =
  'Write a text a user sees as i18n._({ id: "…", values }), so that it is translated.';

const houseValues = [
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
      `VariableDeclarator > ConditionalExpression > TemplateLiteral > TemplateElement[value.raw=${pattern}]`,
    ].join(", "),
    message,
  })),
  {
    selector:
      "JSXAttribute[name.name='style'] > JSXExpressionContainer > ObjectExpression > Property > :matches(Literal, TemplateLiteral[expressions.length=0], UnaryExpression[argument.type='Literal']).value",
    message:
      "Do not hand-write style values in a page: use a token from index.css or a house element from components/ui/ (a value that comes from a variable is fine).",
  },
];

export default defineConfig(
  // .superpowers/ and .sessions/ hold the brainstorm companion's and the sessions'
  // untracked files; coverage/ holds Vitest's generated report; dist/ holds
  // the web app's build; e2e/playwright-report/ and e2e/test-results/ hold
  // Playwright's output; reports/ and .stryker-tmp/ hold Stryker's report and
  // sandbox copies; the server's compiled texts are generated.
  globalIgnores([
    ".superpowers/",
    ".sessions/",
    ".claude/worktrees/",
    "coverage/",
    "**/dist/",
    "e2e/playwright-report/",
    "e2e/test-results/",
    "reports/",
    ".stryker-tmp/",
    "apps/api/src/i18n/locales/",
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
  // A journey's second browser is inOtherBrowser's: a context made by hand
  // runs without the CSP guard and still passes (OP-088).
  {
    files: ["e2e/tests/**/*.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.property.name='newContext']",
          message:
            "Open a second browser with inOtherBrowser from ../support/test.ts, which adds the CSP guard.",
        },
        // browser.newPage() makes a context of its own; context.newPage() not.
        {
          selector:
            "CallExpression[callee.object.name='browser'][callee.property.name='newPage']",
          message:
            "Open a second browser with inOtherBrowser from ../support/test.ts, which adds the CSP guard.",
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
      "no-restricted-syntax": ["error", ...houseValues],
    },
  },
  {
    // The same rule once more, since the later of two blocks replaces it. The
    // design page is for the people who build the app.
    files: ["apps/web/src/**/*.tsx"],
    ignores: [
      "apps/web/src/components/ui/**",
      "apps/web/src/design/**",
      "**/*.test.tsx",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...houseValues,
        {
          // The word lingui/no-unlocalized-strings takes for a key: one in
          // lower case, drawn as it stands ("left" after a number).
          selector: [
            "JSXText[value=/(^|\\s)(?!szop\\b)[a-z]{2,}/]:not(JSXElement[openingElement.name.name='Trans'] JSXText)",
            "JSXElement > JSXExpressionContainer > TemplateLiteral > TemplateElement[value.raw=/(^|\\s)[a-z]{2,}/]",
            "JSXAttribute[name.name=/^(alt|aria-label|placeholder|title)$/] TemplateLiteral:not(TaggedTemplateExpression > *) > TemplateElement[value.raw=/(^|\\s)[a-z]{2,}/]",
          ].join(", "),
          message:
            "A user sees this text: put it through Lingui's macros (t, Trans, Plural).",
        },
      ],
    },
  },
  // Every text a user can see goes through Lingui's macros, or it would stay
  // English in the other languages (LNG-2.1). A string the rule takes for a
  // text and no user sees goes into the ignore lists, not behind a disable.
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    ignores: [
      "**/*.test.{ts,tsx}",
      "apps/web/src/test/**",
      // The design page is for the people who build the app.
      "apps/web/src/design/**",
    ],
    plugins: {
      // Its own types are those of an older ESLint.
      lingui: /** @type {import("eslint").ESLint.Plugin} */ (
        /** @type {unknown} */ (lingui)
      ),
    },
    rules: {
      "lingui/t-call-in-function": "error",
      "lingui/no-expression-in-message": "error",
      "lingui/no-trans-inside-trans": "error",
      "lingui/no-unlocalized-strings": [
        "error",
        {
          useTsTypes: true,
          ignore: [
            // One word that starts in lower case, such as a key or a path.
            "^(?![A-Z])\\S+$",
            // HTTP methods, media queries and selectors.
            "^[A-Z]+$",
            "^ApiRequestError$",
            "^\\(.*\\)$",
            "\\[(aria|contenteditable|data|href|role|type)\\b[^\\]]*\\]",
            // Names of keys.
            "^(Shift\\+)?(Arrow\\w+|Enter|Escape|Space|Home|End|Slash|Key)$",
            "^(G |Shift\\+)[A-Z]?$",
            // Tailwind classes kept in a constant.
            "(^|\\s)-?(rounded|text|outline|px|pr|ml|min-h|min-w|items|font|inset|my)-[\\w.-]+(\\s|$)",
            // The end of every page's title.
            "^· Szop$",
            "^Szop$",
          ],
          ignoreNames: [{ regex: { pattern: "className$", flags: "i" } }],
          ignoreFunctions: ["cn", "cva", "Error", "headers.set"],
        },
      ],
    },
  },
  // The same for the server: a message the web app shows, and every text of an
  // email, comes from i18n._ (LNG-2.2, LNG-2.3). The ones listed are never
  // shown; the app has its own words for them.
  {
    files: ["apps/api/src/**/*.ts"],
    ignores: ["**/*.test.ts", "apps/api/src/test/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: [
            `:matches(CallExpression[callee.name='sendError'] > :matches(Literal, TemplateLiteral):nth-child(4), NewExpression[callee.name='ClientError'] > :matches(Literal, TemplateLiteral):nth-child(3)):not([value=${neverShown}], [quasis.0.value.raw=/^Route /])`,
            "NewExpression[callee.name='QuotaExceeded'] > :matches(Literal, TemplateLiteral)",
            "CallExpression[callee.name='refuseTooMany'] > :matches(Literal, TemplateLiteral):nth-child(3)",
            `CallExpression[callee.object.name='APIError'] Property[key.name='message'] > :matches(Literal, TemplateLiteral):not([value=${neverShown}])`,
          ].join(", "),
          message: serverTextMessage,
        },
      ],
    },
  },
  {
    files: ["apps/api/src/email/templates.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          // A sentence, or a word in upper case, outside i18n._({ id }).
          selector:
            ":not(Property[key.name='id']) > Literal[value=/^[A-Z]/], TemplateElement[value.raw=/[A-Za-z]{2,} [a-z]+ [a-z]+ /]",
          message: serverTextMessage,
        },
      ],
    },
  },
  // The same for the texts under a form's fields, which the shared schemas
  // hold. The ones left out are said only to a client that is not the app.
  {
    files: ["packages/shared/src/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector:
            "Property[key.name=/^(error|message)$/] > :matches(Literal, TemplateLiteral):not([value=/^(Send a|The date cannot be)|must be (distinct|unique)$/])",
          message: serverTextMessage,
        },
      ],
    },
  },
  // Last: turns off the rules that would fight Prettier.
  prettier,
);
