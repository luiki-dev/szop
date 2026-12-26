# Lingui

Lingui holds the app's texts in more than one language. The English text stands in the code; Lingui's command line collects the texts into one catalog per language, where the translations are written, and its small runtime shows the text of the current language, with the word forms that language needs for a number.

## Why Szop uses it

- **English in the code, not keys.** `` t`Delete list` `` reads as what the user sees, and a text and its use cannot drift apart. With a library of keys (`lists.delete.title`) every text means two files to open.
- **Whole sentences with plurals.** A message is written in the ICU message format, a standard notation for a sentence with values and plural forms in it, so Polish gets its three forms ("1 produkt", "2 produkty", "5 produktów") without code of its own.
- **Catalogs in the PO format,** which translators and their tools know, and which reads well in a diff.
- **A small runtime.** The first screen has a budget of 200 KB of JavaScript ([NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3)); the macros turn the texts into short calls at build time, and nothing in the browser parses English sentences.

## Configuration

- **`apps/web/lingui.config.ts`:** English is the source language; the texts come from `apps/web/src` and `packages/shared/src`, without the tests and `/design`. The catalogs are `apps/web/src/locales/{en,pl,uk}.po`. `runtimeConfigModule` points the `<Trans>` macro at `src/i18n/trans.tsx`, which needs no React context.
- **`@lingui/vite-plugin`** in `apps/web/vite.config.ts` and `vitest.config.ts` turns the macros into calls and compiles a `.po` file when it is imported. English is in the app's bundle, Polish and Ukrainian are files loaded when needed.
- **`apps/api/lingui.config.ts`:** the same for the server, with the catalogs in `apps/api/src/i18n/locales/`. Node runs the server's sources as they are, so the server uses no macros, and `lingui compile` writes each catalog as a `.ts` file, which is committed.
- **The languages** are one list, `packages/shared/src/languages.ts`.
- **ESLint** fails a text that is not translated ([ESLint](eslint.md)), and **`pnpm check:translations`** a catalog that is behind the code or has a text without a translation. CI runs both.

## Everyday use

**Write a text in the web app:**

| Where | How |
|---|---|
| An attribute, a hook, a callback | `` t`Remove ${name}` `` from `@lingui/core/macro` |
| Markup with elements in the sentence | `<Trans>Nothing in <b>{name}</b> yet.</Trans>` from `@lingui/react/macro` |
| A number of things | `plural(count, { one: "# item", other: "# items" })`, or a function of `src/i18n/counts.ts` when the count stands alone |
| A constant at the top of a module | `` msg`Lists` ``, and `i18n._(label)` where it is drawn. `t` there would be read once, before the language is known |
| One English word with two meanings | `t({ context: "the key", message: "Space" })` |

**Write a text on the server or in `packages/shared`:** `i18n._({ id: "The list has more than {limit} items.", values: { limit } })`. The English text is the `id`.

**Then translate it:**

1. Run `pnpm check:translations`. It writes the new texts into the catalogs and fails.
2. Fill in the empty `msgstr` in `pl.po` and `uk.po`, of the web app or of the server.
3. Run it again: it passes, and has compiled the server's catalogs. Commit them with the code.

**The rules for a translation:**

- **A whole sentence is one message,** never glued from parts: the order of words differs between languages.
- **A name the user gave is never declined** ([LNG-2.5](../../requirements/LNG-language.md#lng-2)). Build the sentence around it: „Lista „Biedronka” usunięta", not „Usunięto Biedronkę".
- **Polish** says "ty", in lower case, and avoids forms that show the user's gender. **Ukrainian** says "ви". Units are abbreviated ("szt.").
- **Nobody who speaks Ukrainian has read the Ukrainian texts yet** ([OP-186](https://github.com/luiki-dev/szop/issues/590)).
- **Check a longer text on a phone:** Polish and Ukrainian are often longer than English.

**Add a language:**

1. Add its code to `languages` in `packages/shared/src/languages.ts`. The type checker then names the places that need it, such as its own name in Settings and the server's instances.
2. Run `pnpm check:translations`, which makes its catalogs, and translate them. The script checks the translations of the languages it lists (`pl`, `uk`): add the new one there.
3. Give every entry of `apps/api/src/catalog/seed.yaml` its name in it.
4. Check that the fonts have its letters ([Typography](../../architecture/visual-design.md#typography)).

## Official documentation

- Macros: <https://lingui.dev/ref/macro>
- The message format and plurals: <https://lingui.dev/guides/message-format>
- Configuration: <https://lingui.dev/ref/conf>
- The command line: <https://lingui.dev/ref/cli>
