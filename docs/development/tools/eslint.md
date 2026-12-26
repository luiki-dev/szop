# ESLint

ESLint reads the code without running it and reports bugs and bad patterns. With typescript-eslint it also uses type information, so a **type-aware** rule such as `no-floating-promises` knows that a call returns a promise and flags one nobody awaits.

## Why Szop uses it

- **ESLint and Prettier, rather than Biome:** [ADR 0005](../../decisions/0005-development-environment.md), decision 12. ESLint and Prettier are what most projects and tutorials use, which fits the learning goal. ESLint also has the largest rule ecosystem, including type-aware rules and the React Hooks rules (used since PH-05); Biome is faster but has a smaller ecosystem.
- **`strictTypeChecked`, not `recommendedTypeChecked`, and no `stylisticTypeChecked`:** [ADR 0016](../../decisions/0016-toolchain-details.md). The strict preset catches more real mistakes and suits a new codebase that can follow it from the start. The stylistic preset only argues about taste, and formatting belongs to [Prettier](prettier.md).

## Configuration

**`eslint.config.js`** is a **flat config** (see the [glossary](../../glossary.md)): ESLint's current format, a plain JavaScript array of config blocks that apply in order, the later ones overriding the earlier. `defineConfig` builds the array. The blocks:

- `globalIgnores(["docs/", ".superpowers/", "coverage/"])`: the docs hold no code, `.superpowers/` holds the brainstorm companion's untracked files, and `coverage/` holds the generated coverage report, whose JavaScript is not ours to lint.
- `js.configs.recommended`: ESLint's own rules for plain JavaScript mistakes (unused variables, unreachable code).
- `tseslint.configs.strictTypeChecked`: typescript-eslint's strictest preset, with the rules that need type information.
- `projectService: true`: gives those rules their types. Each file is linted with the `tsconfig.json` that includes it, so a file no tsconfig includes is an error. That is why the root `tsconfig.json` lists `*.js`, `*.ts` and `.claude/hooks/`, and each package's lists its own files.
- `tsconfigRootDir: import.meta.dirname`: the folder the `tsconfig.json` lookup starts from, the folder of `eslint.config.js`. With several tsconfigs (the root's and each package's), typescript-eslint must be told where to look them up from; otherwise it starts from whatever folder the command was run in.
- The house-values block, for `apps/web/src/**/*.tsx` outside `components/ui/` and the tests ([ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 20): `no-restricted-syntax` fails a hand-written value in a page, in a `className`, in a `cn()` / `cva()` call, or in a class kept in a constant (a string, a template or a `? :` branch that is the whole value of a `const`; a string deeper in a call, such as a `querySelector`, is not checked). It checks `.tsx` files only. Arbitrary variants (`has-[..]`, `[&>*]:`) count as arbitrary values: a Tailwind arbitrary value (`h-[90dvh]`, `[transform:...]`; `data-[...]` and `aria-[...]` variants are allowed), a numeric z-index (`z-50`), a radius other than `rounded-inner`, `-control`, `-surface`, `-sheet` or `-full`, `backdrop-blur` and `color-mix`; and a `style` prop whose object holds literals only (one that passes a variable is fine). Each message names what to use instead: a token or utility in `apps/web/src/index.css`, or a house element in `components/ui/`. To make an exception, add the value there first; a `// eslint-disable-next-line no-restricted-syntax -- reason` is only for a contract of a library that no token can carry (such as Base UI's `--drawer-swipe-movement-y`), with its reason.
- The Lingui block, for `apps/web/src` outside `/design` and the tests ([LNG-2](../../requirements/LNG-language.md#lng-2)): a text a user can see must go through Lingui's macros. A string the rule takes for a text and no user sees goes into the block's ignore lists, not behind a disable comment. The rule lets a single word in lower case pass, since it may be a key; so `no-restricted-syntax` reports one that is drawn as it stands (`{n} left`), outside `components/ui/`. That selector stands in a block that repeats the house values below, because the later of two blocks for one rule replaces the earlier.
- The block for the server's texts, for `apps/api/src` outside the tests ([LNG-2.2, LNG-2.3](../../requirements/LNG-language.md#lng-2)): `no-restricted-syntax` fails a plain string as the message of `sendError`, `ClientError`, `QuotaExceeded`, `refuseTooMany` or `APIError.from`, and any plain sentence in `email/templates.ts`. Write it as `i18n._({ id: "The English text with {name}", values: { name } })`, then run `pnpm check:translations` and fill in the new text in `src/i18n/locales/*.po`. A message the web app never shows goes into `neverShown` at the top of the config.
- The same block for the texts of the forms, for `packages/shared/src` outside the tests ([LNG-2.2](../../requirements/LNG-language.md#lng-2)): a plain string as a schema's `error` or `message` fails, but for the few messages said only to a client that is not the app, which the selector names.
- `eslint-config-prettier`, last: turns off the rules that would fight Prettier over formatting.

There is no exception for the test runner any more: the `node:test` one, which let `test()` go unawaited, left with the hook's tests when they moved to Vitest in PH-03 ([OP-062](https://github.com/luiki-dev/szop/issues/189)); Vitest's `it` needs none.

The React Hooks rules are the plugin's `reactHooks.configs.flat.recommended` preset, applied to `apps/web/**/*.{ts,tsx}` only ([ADR 0021](../../decisions/0021-spa-skeleton-details.md), decision 9).

## Everyday use

```bash
pnpm lint                        # eslint .: lint the whole repository
pnpm exec eslint --fix <file>    # also apply the fixes ESLint can make itself
```

A finding ends with the rule's name, for example `@typescript-eslint/no-floating-promises`. Look that name up on the [typescript-eslint rules page](https://typescript-eslint.io/rules/) (or ESLint's [rules page](https://eslint.org/docs/latest/rules/)) to see why it exists and what the usual fix is.

Fix the code rather than silence the rule. As a last resort, disable one rule for one line, with the reason:

```ts
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the library types this as any
```

## Official documentation

- Configuration files: <https://eslint.org/docs/latest/use/configure/configuration-files>
- Typed linting: <https://typescript-eslint.io/getting-started/typed-linting>
- The strict-type-checked preset: <https://typescript-eslint.io/users/configs#strict-type-checked>
