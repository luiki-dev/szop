# Languages and keyboard (PH-45, PH-52)

The spec of two phases built together: Szop speaks English, Polish and Ukrainian, and the whole app can be worked by keyboard on a desktop. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
- [2. Design](#2-design)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

Szop is fully in Polish for you, down to the units, the emails and the starting catalog, and a further language is one more file of texts. On a desktop your hands stay on the keyboard: every screen, row, menu and window is reached with a few keys, and the app shows them when you ask. Rules and checks stay behind, so that later phases cannot skip either.

### 1.2 Scope

1. **In:** [PH-45](../roadmap.md#ph-45-internationalization) and [PH-52](../roadmap.md#ph-52-keyboard-navigation-on-desktop), whole; [OP-164](https://github.com/luiki-dev/szop/issues/501) (F6 reaches a message's Close); of [OP-180](https://github.com/luiki-dev/szop/issues/559) only the keyboard handling that the list and template screens share.
2. **Out:** the `/design` page and dzwoniec.com, which stay in English; other languages; changing the shortcuts' letters; shortcuts on a phone.

### 1.3 Key decisions

The numbers in brackets are the brainstorm's. The approved mockups: the keyboard ([file](2026-12-25-PH-45-languages-and-keyboard/mockups/keyboard.html), [page](https://claude.ai/artifact/EHphLJ6L6hJvpQwFTquKQX)), and Settings with the fonts ([file](2026-12-25-PH-45-languages-and-keyboard/mockups/settings-and-fonts.html), [page](https://claude.ai/artifact/PQzfJ6UFoXDh6FnPQRpSbY)).

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | English, Polish and Ukrainian; the texts with Lingui, English staying in the code (8, 21) | The code stays readable, and a missing translation is found by a tool | Keys instead of texts |
| 2 | Whole sentences with plural forms, one per kind of thing; names never declined; abbreviated units (9) | Polish and Ukrainian cases cannot be glued from pieces | One sentence with a noun put in |
| 3 | The language comes from the browser, then from a choice in Settings kept with the user (10, 23) | It follows you to every device | A choice per device |
| 4 | The starting catalog has a name per language; a row in Settings changes it at once, leaving what you renamed or added (11, 24, 35) | Your own names are never touched | A question after the language change; calling it a translation |
| 5 | Items on lists, archived lists and templates change with their product (12) | Otherwise a list would mix languages | — |
| 6 | Single letters, no Ctrl or Alt; screens are G and a letter; the same letters in every language (14, 15, 20) | They do not fight the browser's own shortcuts | Ctrl or Alt combinations |
| 7 | Arrows move between rows, and the current row has the real focus, a ring and a shade (17, 25, 30) | One place to look at, and a screen reader follows | Temporary two-letter labels on everything |
| 8 | ? lists the shortcuts, F shows them on the controls (6) | They are learned while working | — |
| 9 | Esc goes one level back, and asks where a click would ask (18) | One key always leads out | — |
| 10 | A switch in "This device" turns the letters off (20, 36) | Speech input and slips of the hand; WCAG asks for it | Choosing own letters |
| 11 | "The haul" becomes "Cart", in Polish "Koszyk" (37) | "The haul" is hard to understand in English too | — |
| 12 | Onest for Cyrillic letters only (26, 38) | Gabarito has none; 26 KB, loaded only when needed | Rubik, Geologica, Nunito |
| 13 | A lint rule, a check for missing translations and a test of every screen by keyboard (22, 43) | The rules hold without anyone remembering them | Rules in the documents only |

### 1.4 Refinements against the conversation

What I decided beyond your answers:

1. **The rows of a screen come first, then its other controls.** The down arrow goes from the last row on to the buttons that have no letter, so that nothing needs Tab. In a window the arrows walk its fields and buttons.
2. **Rows without a ⋮ today** (lists, items, products, units, templates) get a menu that opens only with M. Nothing new shows on the screen for a mouse or a finger.
3. **The letters in menus and the switch** follow the mouse or touchpad; the keys themselves work with any keyboard.
4. **The number of names in "Starting catalog"** leaves out the names that would collide with yours. When only those are left, the row is gone.
5. **A new user gets the starting catalog in the language in use at their first change,** since the catalog is copied then. Until then, a visitor sees it in the current language.
6. **Alphabetical order** stays the same in every language: Polish letters in their places, and Cyrillic after Latin.
7. **Texts only a developer sees** (the API's answers to a malformed request, the server's logs) stay in English.

### 1.5 Acceptance criteria

1. **Whole:** [LNG-1](../requirements/LNG-language.md#lng-1), [LNG-2](../requirements/LNG-language.md#lng-2), [LNG-3](../requirements/LNG-language.md#lng-3), [LNG-4](../requirements/LNG-language.md#lng-4); [KEY-1](../requirements/KEY-keyboard.md#key-1), [KEY-2](../requirements/KEY-keyboard.md#key-2), [KEY-3](../requirements/KEY-keyboard.md#key-3), [KEY-4](../requirements/KEY-keyboard.md#key-4), a new area.
2. **New in other requirements:** PRD-2.13 in [PRD-2](../requirements/PRD-catalog.md#prd-2) ("ł" found by "l") and ACC-4.12 in [ACC-4](../requirements/ACC-accounts-and-guest-mode.md#acc-4) (the import across languages).
3. **Changed:** the criteria that quote "the haul" say "the cart".

### 1.6 How the owner validates

1. **Local, about 30 minutes, on a desktop.**
   1. Switch to Polish in Settings and walk every screen, reading the texts; then change the starting catalog and look at a list and a template you had.
   2. Do a whole shopping round without the mouse: G L, open a list, add, check, edit, undo, delete, back. Press ? and F on each screen.
   3. Register in Polish and read the emails.
2. **Android phone, about 5 minutes:** Polish on a list; nothing about shortcuts shows.
3. **Checked by hand:** the Polish texts, by you; the Ukrainian texts by nobody yet, which gets an open point; a real Ukrainian keyboard.

### 1.7 How it is built, time and risks

1. **Method and models:** 12 tasks, natively on Opus 5.6: the texts are one sweep over every file, and the keyboard stands on one mechanism, so splitting them would cost more than it saves. Reviews of the spec and of the whole branch by subagents.
2. **Review level: `critical`,** since a column is added to the users and names in stored data are changed in bulk.
3. **Mutation testing: yes,** one narrow run on the keyboard's mechanism, the change of the starting catalog and the choice of the language.
4. **Time:** about 4 to 6 hours, much of it test runs. When it runs late, the mutation run goes first, to an open point.
5. **Risks:**
   1. **A text missed** stays English: the lint rule catches those in the code, and an end-to-end walk in Polish looks for English ones left on the screens.
   2. **A clumsy translation** is not something a test finds: you read the Polish.
   3. **The change of the starting catalog writes to every list:** it runs in one transaction, so it happens whole or not at all, and it is not undone by one press; switching the language back and pressing the row again reverses it.
6. **Lenses:** no AWS change and no new cost. One new library, approved (Lingui), and one font. The first screen grows by about 4 KB and one file of texts.

## 2. Design

### 2.1 Texts in the web app

1. **Lingui 6.** `@lingui/vite-plugin` with `macroTransform: true` in `vite.config.ts` and `vitest.config.ts`; `lingui.config.ts` in `apps/web` with the SWC extractor, the PO format and `sourceLocale: "en"`. Catalogs: `apps/web/src/locales/{en,pl,uk}.po`, extracted from `apps/web/src` and `packages/shared/src`.
2. **How a text is written:** `` t`…` `` and `plural()` from `@lingui/core/macro` in attributes, hooks and callbacks; `<Trans>` and `<Plural>` from `@lingui/react/macro` in markup that holds elements; `msg` at module level, where a text is only described and translated when drawn. `t` never runs at module level. A word with two meanings gets a `context`.
3. **Catalogs are loaded with `import()`,** one per language, before the first render. A language that fails to load leaves the previous one in place, and at the start the app falls back to the English messages.
4. **`apps/web/src/i18n/language.ts`** holds the language: `languages` and `Language` from `@szop/shared`; `currentLanguage()`, `switchLanguage(language)` (loads, activates, sets `<html lang>`, stores the device's copy), `startLanguage()` (the device's copy, else the first match of `navigator.languages`, else English).
5. **A change of language draws the whole app anew:** `<App>` keys its content by the language. Texts are then read by plain `t` everywhere, without a hook in 90 files. The router and the query cache live outside React and stay; the cached catalog is asked for anew, since a visitor's comes in the request's language. The language field gets the focus back.
6. **Every request says the language:** `connectedFetch` adds `Accept-Language: <language>`.

### 2.2 Texts on the server

1. **`apps/api/src/i18n/i18n.ts`:** one Lingui instance per language; an `onRequest` hook puts the request's language into an `AsyncLocalStorage`; the exported `i18n._({ id, message, values })` picks the instance by it, and English outside a request. Node runs the source as it is, so the server writes this expanded form and no macros. The English text is the `id`.
2. **Catalogs** in `apps/api/src/i18n/locales/{pl,uk}.po`, extracted from `apps/api/src` and `packages/shared/src`, and compiled to `.ts` files that are committed, since the image has no build step for the API.
3. **What is translated:** every message of a `sendError`, `ClientError` or `refuse*` that the web app shows, and the four emails, with `lang` on their HTML. "Sign-in required", "Not found" and schema errors stay in English: the app never shows them.
4. **An email's language** is the account's `language`, else the request's.
5. **Shared Zod messages** (`packages/shared`): `error: () => i18n._({ id: "…", values })`, evaluated at the parse. `packages/shared/src/messages.ts` exports this `i18n`, named so because Lingui extracts calls of `i18n._` and of nothing else; each app sets its translating function once at its start, and without one it answers in English.

### 2.3 The language of the user

1. **`users.language`,** nullable text, one of the three, in `auth-schema.ts` and as an additional field of Better Auth that is returned and that no sign-up body may set. A new user, guest or account, gets the request's language from its header. Both made-up answers for an existing address (`customSyntheticUser`, `signUpAfter`) carry the request's language too, so that the answer still does not tell an existing address from a new one ([ACC-2](../requirements/ACC-accounts-and-guest-mode.md#acc-2)). A user from before this change has none, and the device's language stays until they choose.
2. **`PUT /api/language`** `{ language }`: with a session it stores the language and answers 204 [No Content]; without one it answers 204 and stores nothing, since the device keeps its copy.
3. **The web:** when a session of another user than before arrives, at the start or after a login, with a language other than the current one, the app switches to it. A later answer of the same session does not, so that nothing half-typed is lost in the redraw and an older answer does not switch back; a choice made on another device comes at the next start. A choice switches at once, and a failure to save restores the old language and says so.
4. **The card** "Language" in Settings, as on the mockup: after the account's card, first for a guest; the browser's own select, off while offline; the title "Język (Language)" outside English.

### 2.4 Numbers, dates and search

1. `formatQuantity` and `formatPrice` in `packages/shared` take the language and use `Intl.NumberFormat`; dates and currency names use `Intl.DateTimeFormat` and `Intl.DisplayNames` in the web app. Parsing stays: it takes a dot and a comma already.
2. A field that is opened for editing shows the number with the language's decimal separator and without a thousands separator, so that it is parsed back to the same number.
3. `catalog/search.ts` folds "ł" to "l" beside removing accents, one letter for one letter, so the highlighted part stays right.

### 2.5 The starting catalog

1. **`seed.yaml`:** an entry's `name` stays the English one; `pl` and `uk` stand beside it. `parseSeed` requires both and checks that names are unique in every language as they are in English. `Seed` gives the catalog in a language and, per ID, the three names. IDs stay computed from the English name, so nothing in the database changes. A new workspace is copied in the request's language, and the import's summary for an account without one counts in the same.
2. **A name is a starting one** when its row's ID is in the seed and its name equals the seed's in some language. No new column.
3. **`GET /api/catalog/starting-language?language=pl`** answers `{ from, count }` or `null`; **`POST`** with `{ language }` answers `{ changed }`. Both use one function that lists the changes: starting names whose form in the new language differs, less those that would collide with a name staying in place (units and products in the workspace, categories under one parent), repeated until no name is dropped, since one that stays may block another. `from` is the language most of them are in.
4. **The change** runs in one transaction under the workspace's lock: units, categories, products, then the names of list and template items that equal the old product's name, regardless of case, while the label an item keeps of a deleted unit is left alone. Items are matched by name because they hold no reference to a product; one statement with the whole map renames them, so none is renamed twice. The catalog's rows go through temporary names, since two may trade places under a unique index. `updated_at` keeps its value, since the import takes a row with a later one for the guest's own (`changedByGuest`). The answer refreshes the catalog, the lists and the templates in the cache.
5. **The import** (`import/matching.ts`) compares a starting, unrenamed category or unit under its English name, whatever the language it is in, and everything else by name as today. A guest's starting product that only its price or unit makes its own is not copied beside the same product in another language.

### 2.6 The keyboard

1. **The registry** (`apps/web/src/keyboard/shortcuts.ts`): `id → { key, section, label }`. A control says `data-shortcut="<id>"`. The listener, the window of ? and the labels of F all read the registry, and a test finds two shortcuts that share a key in one place.
2. **One listener** on the window, mounted in the shell. A press with Ctrl, Alt or Meta, a press already handled, and a composing one are left alone. The letter is `event.key` when it is a Latin one, else that of `event.code`.
3. **The scope** is the topmost open menu or window, else the page. A shortcut finds the visible control with its ID in the scope, or else an entry of the scope's own closed ⋮, and calls `click()`, or `focus()` for a field; one that is disabled does nothing. So a shortcut cannot differ from its button. Only G's second letter clicks nothing: it navigates to the screen's path, as its link does, with the same question about unsaved text.
4. **Rows:** a row is `data-row="<id>"`, and its main control `data-row-main`. The arrows, J, K, Home and End move the focus between them. After the last row come the scope's other enabled controls that have no shortcut, and before the first row nothing. With no focus, the down arrow takes the first row. In a window, and with the letters off, the stops are all the controls. Outside rows ← and → go to the previous and next stop. A text field keeps ← and →; a number field with steps and an open list, of choices or of suggestions, keep ↑ and ↓ too. A closed list of choices keeps no arrow: Space opens it.
5. **A row's actions** (`useRowActions`): a page gives `rowId → actions` (id, label, icon, what it does, whether it is off). The row's letters run them and M opens a menu of them at the row. The ⋮ of a category's row is drawn from the same list. The actions per row:

   | Row | Enter | Space | X | R | D | Others in the menu |
   |---|---|---|---|---|---|---|
   | List, archived list | opens | as Enter; selecting: ticks | starts selecting with it | rename (not archived) | asks to delete | — |
   | Template | opens | as a list | as a list | rename | asks to delete | New list |
   | Item | edits | checks | — | — | removes, with Undo | — |
   | Item in the cart | edits | puts back | — | — | removes, with Undo | — |
   | Category | expands or collapses | as Enter | — | edits (while editing categories) | asks to delete (as R) | Add subcategory, Move up, Move down |
   | Product | edits | as Enter; browser: ticks | — | — | asks as its form does | — |
   | Unit | edits | as Enter | — | — | asks as its form does | — |

6. **Menus:** a screen's ⋮ keeps its entries mounted while closed, so R works without opening it. An entry with a shortcut shows its letter under `(any-hover: hover) and (any-pointer: fine)`.
7. **Esc,** in this order: the labels of F, an open menu or window (Base UI's own, with the window's question about unsaved text), a field (the focus goes to its row or the page), the selection, then the scope's `data-shortcut="back"` link, whose click asks what it asks today.
8. **After a check** the focus goes to the next row at once, else the previous one, else the add field stays unfocused and the page has it. Ticks while selecting keep it.
9. **G** waits for the second letter 3 seconds and shows the seven screens in a strip at the bottom, as on the mockup.
10. **?** is a window with the sections of the mockup; **F** draws a small key on every visible control that has a shortcut, until the next key, click or scroll.
11. **The switch** "Keyboard shortcuts" in "This device", stored like Handedness, shown under the media condition of point 6. Off, the listener handles only the arrows, Home, End, Enter, Space and Esc.
12. **Dragging** keeps its keys: while the handle has the focus, Space and the arrows are its own ([CAT-2](../requirements/CAT-categories.md#cat-2)).

### 2.7 What keeps the rules

1. **Lint:** `lingui/no-unlocalized-strings` and `lingui/t-call-in-function` for `apps/web/src` without tests and `/design`; on the server a rule of `no-restricted-syntax` against a plain text as the message of `sendError`, `ClientError` and the emails.
2. **`pnpm check:translations`,** part of `pnpm check` and of CI: extracts, fails when a committed catalog differs or a Polish or Ukrainian text is missing.
3. **The sweep** (`keyboard.test.tsx`): the list of screens comes from the routes, so a route without an entry fails. On each screen and its windows it presses the arrows and compares the controls they reach, together with those that have a shortcut, with every enabled control.
4. **The documents** below say both rules for the next phases.

### 2.8 Living docs

`AGENTS.md` (the two rules, and that the agent writes both translations and lists the new Polish texts in the summary), `definition-of-done.md` and the PR template, `visual-design.md` (the row, the label of a key, the font, the arrows), `architecture.md`, `stack-overview.md`, `testing.md`, `scripts.md`, `ci-cd.md`, `glossary.md` (i18n, PO, haul → cart), a page for Lingui in `development/tools/`, `requirements/` and `roadmap.md`.

## 3. Plan and progress

**Approval of part 1:** the owner approved the decisions, both mockups and the criteria on 2026-12-26 and asked for the build without this stop: "Zatwierdzam wszystko, pisz specyfikację a potem od razu zaczynaj implementację - nie czekaj na mój approval."

### 3.1 Review Focus

What the spec implies and a task's own cases would most likely miss; each has its test in the task named:

1. **Two starting names that trade places** between languages, or a new form that equals another starting name not yet changed: no error of the unique index, and nothing skipped without need (task 6).
2. **An old session answer after a choice** of a language: the app does not switch back (task 4).
3. **A change on its way while the language changes** and the app is drawn anew: its message still shows, and the cache is right (task 4).
4. **A letter pressed while a window opens or closes,** and a held key: one action, not two, and never one on the page behind (task 8).
5. **Space on a control of its own** (a checkbox, a button, the drag handle): one click, not the row's as well (tasks 8 and 9).

### 3.2 Rules for every task

1. `graphify query` before exploring code; a UI task also reads sections 6 and 7 of [`visual-design.md`](../architecture/visual-design.md). Lingui's own documentation (Context7) before its functions are used.
2. Every step list ends with the same steps, not repeated: `pnpm typecheck`, `pnpm exec eslint` and `pnpm exec prettier --check` on the changed files, and the tests of the changed projects pass; commit and push, with the boxes ticked and part 4 updated.
3. Test names start with the criterion's ID. Tests keep finding elements by their English texts; Polish and Ukrainian have their own cases.
4. A task runs the end-to-end tests its change can reach (`pnpm test:e2e tests/<file>`), except the screenshots.
5. From task 2 on, a new text is written with the macros at once; translations are filled in task 7.

### 3.3 Tasks

All tasks are native, on Opus 5.6 (1.7 point 1).

### Task 1: Lingui in place

- **Files:** Create `apps/web/lingui.config.ts`, `apps/web/src/i18n/language.ts`, `apps/web/src/locales/*.po`, `packages/shared/src/languages.ts`. Modify `apps/web/{package.json,vite.config.ts,vitest.config.ts,index.html}`, `apps/web/src/{main,app}.tsx`, `apps/web/src/api/connection.ts`, `apps/web/src/test/setup.ts`.
- **Interfaces:** produces `languages`, `Language`, `matchLanguage(preferred: readonly string[]): Language`, `currentLanguage()`, `switchLanguage(language)`, `startLanguage()`.
- **Steps:**
  - [x] `languages.test.ts` and `language.test.ts`, LNG-1.2, LNG-1.3, LNG-1.5, LNG-1.8: `pl-PL` gives Polish, `de, uk` gives Ukrainian, `de` gives English; the device's copy wins over the browser; a broken copy is ignored; `lang` follows; a catalog that does not load keeps the old language.
  - [x] One screen's texts through the macros, drawn in Polish in a test and in the built app; the first screen's budget measured.
  - [x] Every request carries `Accept-Language`.
- **Read:** 2.1.
- **Decided before the start:** nothing beyond 2.1.
- **Record:** `29922ecb..` this task's commit, Opus 5.6, no fix round. The first screen is 182.5 KB of 200 (180.6 before). For task 2: the English catalog of the whole app lands in the first screen, so measure after the texts are moved; a second `lingui extract` changes nothing, `POT-Creation-Date` included, so the drift check needs no special care; in tests `switchLanguage("pl")` changes the language and `setup.ts` puts English back.

### Task 2: the web app's texts

- **Files:** Modify every `apps/web/src/**/*.{ts,tsx}` with a text, without `/design` and tests; `eslint.config.js`; `package.json` (`check:translations`), `.github/workflows/ci.yml`.
- **Steps:**
  - [x] The two lint rules on, and every place they find rewritten by 2.1 point 2: sentences whole, plurals with `plural`, words glued from pieces taken apart.
  - [x] "The haul" is "Cart" in the texts, the tests, the requirements and the living docs.
  - [x] No code finds an element by a translated text (`unarchiveHere` in `list-page.tsx`).
  - [x] `pnpm check:translations`, first for the catalogs' drift only.
- **Read:** 2.1; 2.7 points 1 and 2.
- **Decided before the start:** the names in the code and the CSS keep "haul"; renaming them would touch 30 files for no reader of the app.
- **Record:** `72d59b1d..` this task's commit, Opus 5.6, one fix round (4.3 point 14). 465 texts; the first screen is 190.1 KB of 200, so about 10 KB are left for the keyboard and Settings. For later tasks: a count that stands alone comes from `i18n/counts.ts`; `showFailed` and `withAdvice` take a whole sentence, never a piece of one; `pnpm check:translations` updates the catalogs in place and then fails, so run it twice. The screenshots with "The haul" are outdated until their baselines are refreshed in CI ([`testing.md`](../development/testing.md)). The two tasks were in the working tree together: the lockfile, the lint block of the server and the check of its catalogs are in this commit.

### Task 3: the server's texts

- **Files:** Create `apps/api/src/i18n/{i18n.ts,locales/*}`, `apps/api/lingui.config.ts`, `packages/shared/src/messages.ts`. Modify `apps/api/src/{app,errors}.ts`, the routes and limits that answer with a shown message, `apps/api/src/email/templates.ts`, `packages/shared/src/{names,accounts,items,lists}.ts`, `eslint.config.js`.
- **Interfaces:** produces `i18n._()`, `inLanguage(language, run)`, `requestLanguage()`; `setMessages(translate)` and `i18n._()` in `@szop/shared`.
- **Steps:**
  - [x] LNG-2.2: a refused quota, a taken name and an archived list answer in the language of the request; two requests at once in two languages do not mix; no header gives English.
  - [x] LNG-2.3: each email in Polish, `lang` in its HTML; one sent after the answer keeps the language.
  - [x] A Zod message in the web's language.
  - [x] The lint rule for the server.
- **Read:** 2.2.
- **Decided before the start:** nothing beyond 2.2.
- **Record:** the commit after task 2's, Opus 5.6, no fix round. All 60 texts are already in Polish and Ukrainian, since the tests need them. For task 4: `inLanguage(language, run)` around an email's text gives it the account's language. For task 7: the ten texts of `packages/shared` are in the web's catalog too and need the same translations there; the words settled here: "pozycja", "Osiągnięto limit …", "Przywróć" for Unarchive.

### Task 4: the user's language

- **Files:** Create a migration, `apps/api/src/account/language.ts`, `apps/web/src/settings/language-card.tsx`, `apps/web/src/i18n/use-language.ts`. Modify `apps/api/src/db/auth-schema.ts`, `apps/api/src/auth/auth.ts`, `apps/web/src/api/auth.ts`, `apps/web/src/settings/settings-page.tsx`, `apps/web/src/shell/app-shell.tsx`.
- **Interfaces:** consumes tasks 1 and 3. Produces `users.language`, `PUT /api/language`, `useSaveLanguage()`.
- **Steps:**
  - [x] API, LNG-1.6, LNG-1.7: a guest and an account are created with the request's language; the route stores it, refuses an unknown one with 400 [Bad Request] and answers 204 without a session; a sign-up body cannot set it; the answers for a new, an existing and a racing address stay alike.
  - [x] Web, LNG-1.1, LNG-1.6 to LNG-1.10 and 3.1 points 2 and 3.
  - [x] End to end: a language chosen in one browser context is there after a login in another.
- **Read:** 2.3; the mockup of Settings.
- **Decided before the start:** nothing beyond 2.3.
- **Record:** the commit after task 3's, Opus 5.6, no fix round. The files differ from the plan (4.2 points 4 and 5 of the log). For later tasks: the shell is drawn anew when the language changes, so anything that must outlive it is kept per `QueryClient`, not in a component's state (4.3 point 16). For task 6: `languageMutation` is the key of the change on its way, and the language's change refreshes the query `["catalog"]`. For task 12: Settings' screenshots show the new card.

### Task 5: numbers, dates and search

- **Files:** Modify `packages/shared/src/{amounts,currencies}.ts`, `apps/web/src/catalog/search.ts`, `apps/web/src/lists/use-archive.ts` and the callers.
- **Steps:**
  - [x] LNG-3.1 to LNG-3.4, in the three languages; the value shown in a field is parsed back to the same number.
  - [x] PRD-2.13, with the highlighted part.
- **Read:** 2.4.
- **Decided before the start:** nothing beyond 2.4.
- **Record:** the commit after task 4's, Opus 5.6, no fix round. For later tasks: the web app writes numbers, dates and currency names only through `apps/web/src/i18n/format.ts`; the shared functions ask for a language. English now has a thousands separator too (`€1,234.50`), so task 7's and the CI's screenshots may differ there.

### Task 6: the starting catalog

- **Files:** Create `apps/api/src/catalog/starting-language.ts`, `apps/web/src/settings/starting-catalog.tsx`. Modify `apps/api/src/catalog/{seed.ts,seed.yaml,routes.ts}`, `apps/api/src/access/workspace.ts`, `apps/api/src/import/{matching,repository}.ts`, `apps/api/src/{app,server}.ts`.
- **Interfaces:** produces `Seed { catalog(language), names(id) }`, the two routes of 2.5 point 3.
- **Steps:**
  - [x] The seed: names in three languages, unique in each; a missing one is named by its path; the IDs are the ones of today.
  - [x] LNG-4.1; a visitor's catalog in the request's language.
  - [x] LNG-4.2 to LNG-4.5 and 3.1 point 1; the import's summary after a change is still empty; a list with both "Milk" and "Mleko" keeps two items; another user's data untouched; a failure in the middle changes nothing; after the change the count is gone.
  - [x] ACC-4.12, with "a renamed default category gives none" still passing.
  - [x] Settings, LNG-4.2, LNG-4.6, LNG-4.7.
- **Read:** 2.5; the mockup of Settings.
- **Decided before the start:** nothing beyond 2.5.
- **Record:** the commit after task 5's, Opus 5.6, no fix round. For later tasks: the ten texts of this row are already Polish and Ukrainian, task 7 fills the rest; the tests keep `testCatalog` in English, and `testSeed` has the names in every language; end to end, `e2e/tests/language.spec.ts` changes the catalog of a guest with a list.

### Task 7: the Polish and Ukrainian texts, and the font

- **Files:** Modify the catalogs of both apps, `apps/web/src/{main.tsx,index.css}`, `apps/web/package.json`. Create `e2e/tests/languages.spec.ts`.
- **Steps:**
  - [x] Every text in Polish and Ukrainian; `check:translations` fails on a missing one.
  - [x] LNG-2.4, LNG-2.5 in both languages.
  - [x] LNG-2.6: Onest for the Cyrillic range only; end to end, English and Polish download no Onest, Ukrainian does.
  - [x] End to end, LNG-2.1: a walk over the screens in Polish and Ukrainian finds no English text of the catalog, no text cut or overflowing at 390 px, and axe passes.
- **Read:** 1.3 points 2 and 12; the glossary for the words already settled.
- **Decided before the start:** forms of address: "Ty" in lower case and gender-neutral in Polish; "ви" in Ukrainian.
- **Record:** the commit after task 6's, Opus 5.6, no fix round. For later tasks: `e2e/support/language.ts` gives the translation of an English text and checks a page; a new text needs its Polish and Ukrainian before `pnpm check:translations` passes; a text or a request must not be made at module level or before the router; a new screen joins the walk in `e2e/tests/languages.spec.ts`.

### Task 8: the keyboard's mechanism

- **Files:** Create `apps/web/src/keyboard/{shortcuts.ts,keyboard.tsx,stops.ts,row-actions.tsx}` with their tests. Modify `apps/web/src/shell/app-shell.tsx`, `apps/web/src/index.css`.
- **Interfaces:** produces `shortcuts`, `<Keyboard />`, `useRowActions(actionsOf)`, the attributes of 2.6.
- **Steps:**
  - [x] KEY-1.1 to KEY-1.3, KEY-1.5 to KEY-1.7, KEY-2.1, KEY-2.4 to KEY-2.7 on small test pages; 3.1 points 4 and 5; two shortcuts on one key in one place fail a test.
  - [x] The strip of G.
- **Read:** 2.6; the mockup of the keyboard.
- **Decided before the start:** nothing beyond 2.6.
- **Record:** the commit after task 7's, Opus 5.6, no fix round. For task 9: the attributes are `data-row`, `data-row-main`, `data-shortcut`, and `data-screen-menu` on the kept-mounted content of a screen's ⋮; `check` moves the focus to the next row by itself; an entry of a closed menu runs by `click()`, so what it does "once the menu has closed" must also run while it is closed; a row on the haul needs its own shade. For task 10: `<Kbd>` in `components/ui/`, the variant `mouse:` for point 6's condition, `stopsIn(…, every)` for the letters off.

### Task 9: every screen by keyboard

- **Files:** Modify the pages, rows and windows of `apps/web/src/{lists,templates,catalog,units,settings,import,registration,shell}`, `apps/web/src/components/ui/{dropdown-menu,selection-bar}.tsx`. Create `apps/web/src/keyboard.test.tsx`.
- **Steps:**
  - [x] The sweep of 2.7 point 3, failing first on every screen.
  - [x] The attributes and the rows' actions of 2.6 point 5; the pages' own Esc listeners go where the mechanism takes over.
  - [x] KEY-1.4, KEY-1.8, KEY-2.2, KEY-2.3 on the real pages.
- **Read:** 2.6; 2.7 point 3.
- **Decided before the start:** nothing beyond 2.6.
- **Record:** the commit after task 8's, Opus 5.6, no fix round. For task 10: `runAction` in `row-actions.tsx` runs a row's action; the screens of `test/screens.ts` serve any test that goes through all of them; a control that gets a shortcut leaves the arrows' stops. For task 11: the budget of the first screen was not measured in tasks 8 and 9.

### Task 10: help, labels and the switch

- **Files:** Create `apps/web/src/keyboard/{help.tsx,labels.tsx,enabled.ts}`. Modify `apps/web/src/settings/device-card.tsx`.
- **Steps:**
  - [x] KEY-3.1 to KEY-3.5; the window of ? lists every shortcut of the registry.
- **Read:** 2.6 points 6, 10 and 11; both mockups.
- **Decided before the start:** nothing beyond 2.6.
- **Record:** the commit after task 9's, Opus 5.6, no fix round. For task 11: `shortcut-labels` is the labels' test ID, and an open window has `data-open`, a fading one `data-closed`. For task 12: the roles `hint` and `hint-foreground`, `FormWindow`'s `wide` and `<Kbd>` go into `visual-design.md`.

### Task 11: end to end

- **Files:** Create `e2e/tests/keyboard.spec.ts`. Modify `apps/web/src/shell/toasts.test.tsx`.
- **Steps:**
  - [x] KEY-4.1: F6, then the action and Close.
  - [x] KEY-1.9: a whole shopping round, the catalog, a registration form and Settings without Tab or mouse.
  - [x] KEY-2.6 with a Ukrainian layout's events; axe with the window of ? and the labels of F.
  - [x] The whole suite but the screenshots passes on the three projects.
- **Read:** 2.6.
- **Decided before the start:** nothing beyond 2.6.
- **Record:** the commit after task 10's, Opus 5.6, no fix round. The whole suite but the screenshots: 420 passed, 36 skipped (a test that is not for that browser or size). The walk by keyboard runs on the two desktop browsers. For task 12: the screenshots are refreshed in CI.

### Task 12: the rules, the docs and the mutation run

- **Files:** the documents of 2.8.
- **Steps:**
  - [x] The documents.
  - [x] An open point: nobody has checked the Ukrainian texts ([OP-186](https://github.com/luiki-dev/szop/issues/590)).
  - [x] `pnpm exec stryker run --mutate` on `keyboard/{keyboard.tsx,stops.ts}`, `i18n/language.ts` and `starting-language.ts`; survivors get a test or a reason.
- **Read:** 2.7, 2.8.
- **Decided before the start:** nothing.
- **Record:** the commit after the review's fixes, Opus 5.6. The scores and what was done are in the log, 4.3 point 37. The whole web project passes (1982), and so does the walk by keyboard in the two desktop browsers.

## 4. Log

Sections 4.1 to 4.3 (decided alone, deviations, findings) are in [the log](2026-12-25-PH-45-languages-and-keyboard/2026-12-25-PH-45-languages-and-keyboard.log.md).

### 4.4 Questions waiting

None.

### 4.5 State at a limit stop

None.

### 4.6 Summary

**Delivered.**

1. **Three languages** ([LNG-1](../requirements/LNG-language.md#lng-1) to [LNG-4](../requirements/LNG-language.md#lng-4)): English, Polish and Ukrainian, in every text of the app, the server's messages, the emails and the names for screen readers. The first language comes from the browser, the chosen one stays with the user. A new user's catalog starts in their language, and Settings offers to change the starting names of an existing one.
2. **The whole app without a mouse** ([KEY-1](../requirements/KEY-keyboard.md#key-1) to [KEY-4](../requirements/KEY-keyboard.md#key-4)): arrows on every screen, letters for the actions, ? with all shortcuts, F with the keys on the buttons, F6 to a message. This settles [OP-164](https://github.com/luiki-dev/szop/issues/501).
3. **Two rules for every later UI change,** in the root `AGENTS.md`: three languages and the keyboard, each with a check that fails without it.
4. **"The haul" is now "Cart",** in Polish "Koszyk".

The decisions are in [ADR 0102](../decisions/0102-languages-and-keyboard-phase-details.md).

**Decided alone** ([log 4.1](2026-12-25-PH-45-languages-and-keyboard/2026-12-25-PH-45-languages-and-keyboard.log.md), 65 points). The ones worth your look:

1. **No column marks a starting name** (point 4): the seed's fixed IDs and its names in three languages tell it. A name you typed that equals the seed's own in another language counts as a starting one.
2. **An item typed by hand under a starting product's name changes with the product** (point 9); an item imported from a guest's list keeps its name (point 10).
3. **A language chosen on another device comes at the next start or login** (point 11), not into an open page, where a half-typed form could be lost.
4. **One alphabetical order for all languages** (point 6), or a list would jump between the server's order and the app's.
5. **Outside English the currency's symbol stands after the amount** ("2,50 €"), and English gets thousands separators ("€1,234.50") (points 20 and 21).
6. **↑ and ↓ pass a choice without changing it; Space chooses** (points 36 and 60). Otherwise walking down Settings would switch the language and the currency.
7. **D on a product removes it at once, with Undo** (point 46), as its form does. D on a list, a template, a category and a unit asks.
8. **G I works only for someone who is not logged in** (point 62).
9. **What ?, F and M open is loaded with the first key press** (point 53), to keep the first screen under 200 KB. Offline before the first press they are missing until the connection is back.
10. **The window of ? differs from the mockup in small things** (point 57): a few keys added, one row renamed.

**Deviations** (log 4.2): twelve, none changes what you approved. The largest: English is part of the first files instead of a file of its own, and a change of the language redraws the pages, not the whole app, so a message with Undo stays.

**Significant changes:**

1. `apps/web/src/i18n/`: the choice of the language (`language.ts`), numbers, prices and dates (`format.ts`), counted things (`counts.ts`).
2. `apps/api/src/i18n/`: the language of a request, for messages and emails.
3. `apps/api/src/catalog/seed.yaml` and `seed.ts`: 567 names in three languages.
4. `apps/api/src/catalog/starting-language.ts`: changes the starting names in the catalog, lists and templates, in one transaction.
5. `apps/api/src/account/routes.ts` (`PUT /api/language`) and the new column `users.language` with its migration.
6. `apps/web/src/keyboard/keyboard.tsx` and `stops.ts`: the one listener for the keys, and where the arrows go.
7. `apps/web/src/keyboard/shortcuts.ts` and `row-actions.tsx`: the list of shortcuts and the actions of a row. A new shortcut goes there.
8. `apps/web/src/test/screens.ts`: every screen and window, for the sweeps of the keyboard and of the offline state. A new screen needs a row in it.
9. `eslint.config.js` and `pnpm check:translations`: a text outside Lingui, or without a translation, fails.
10. `apps/web/src/lists/screen-menu.tsx`: one ⋮ menu for a list and a template.

**Findings** ([log 4.3](2026-12-25-PH-45-languages-and-keyboard/2026-12-25-PH-45-languages-and-keyboard.log.md), 42 points): ✅ 40 fixed, ❔ 1 for the owner to decide (point 41, below), ✖️ 1 dropped (a user's own name that equals a starting one, point 11). The whole-branch review found nothing critical; its findings are 31 to 36.

**Mutation run** on the four files that hold the logic: `keyboard.tsx` 74% → 99%, `stops.ts` 79% → 99%, `language.ts` 94%, `starting-language.ts` 93%. The survivors left in the two keyboard files were killed by tests written afterwards.

**The Polish texts to read.** All of them are in [the app's catalog](../../apps/web/src/locales/pl.po) (519), [the server's](../../apps/api/src/i18n/locales/pl.po) (60, emails included) and [the starting catalog](../../apps/api/src/catalog/seed.yaml) (567 names, the `pl` column). The main ones, and those where another word was possible:

| Where | English | Polish |
|---|---|---|
| Menu | Lists · Archive · Catalog · Units · Templates · Settings | Listy · Archiwum · Katalog · Jednostki · Szablony · Ustawienia |
| List | item · Check items off to drop them here | pozycja · Odhacz pozycje, a trafią tutaj |
| List | Cart · Put in the cart · Put back · Put all back | Koszyk · Włóż do koszyka · Odłóż na listę · Odłóż wszystko |
| List | €8.07 to go · Everything's in the cart | Zostało: 8,07 € · Wszystko jest w koszyku |
| List | Archive (the action) · Unarchive | Archiwizuj · Przywróć |
| List | Categories order · Sort by category | Kolejność kategorii · Sortuj według kategorii |
| Catalog | Expand all · Collapse all · Top level | Rozwiń wszystkie · Zwiń wszystkie · Najwyższy poziom |
| Settings | Color scheme · Handedness | Kolory · Ręka |
| Settings | Starting catalog: English · Change to Polish | Katalog startowy: angielski · Zmień na polski |
| Settings | Names you renamed or added stay as they are. | Nazwy zmienione i dodane przez ciebie zostaną bez zmian. |
| Keyboard | Keyboard shortcuts · Moving around · A row · This screen | Skróty klawiszowe · Poruszanie się · Wiersz · Ten ekran |
| Keyboard | Show the shortcuts on the buttons | Pokaż skróty na przyciskach |
| Offline | No connection. Changes are off until it is back. | Brak połączenia. Zmiany będą możliwe, gdy wróci. |
| Guest | You're using Szop as a guest | Korzystasz z Szopa jako gość |
| Emails | Confirm your email for Szop | Potwierdź swój adres e-mail w Szopie |
| Emails | Reset your Szop password | Ustaw nowe hasło do Szopa |
| Emails | Your Szop password was changed · It wasn't me | Hasło do Szopa zostało zmienione · To nie ja |

Nobody has checked the Ukrainian ones ([OP-186](https://github.com/luiki-dev/szop/issues/590)).

**Checks on the last code commit** (`713a9fbe`, 2026-12-26; later commits change documents and two end-to-end tests only): `pnpm check` ✅ passed (3638 unit and integration tests); `pnpm test:e2e` ✅ passed (439 passed, 44 skipped, none failed or flaky), without the screenshot tests, whose pictures only CI can compare. Two of the tests then failed in CI because they pressed a key too early, and were corrected (log 4.3, points 40 and 42).

**Waiting for the owner:**

1. ⬜ **The new screenshot baselines.** **Problem:** some texts, Settings and the height of a category's row changed, so the `e2e` job of the PR fails on the screenshot tests until the pictures are taken anew, and the agent may not start that workflow. **To do:** run *Actions → e2e-baselines → Run workflow* on the branch `feat/ph-45-languages-and-keyboard`; the agent then looks at the changed pictures and commits them.
2. ⬜ The hand checks of 1.6, with `/demo-check`: the Polish walk, a shopping round without the mouse and the emails on a desktop, and Polish on an Android phone.
3. ⬜ The Polish texts above.
4. ❔ **Esc right after a change.** **Problem:** Esc or G with a letter does nothing while a change is being saved, for a fraction of a second on a good connection, and nothing says so. **To decide:** (a) the app leaves the screen by itself once the save has succeeded (recommended, but it changes the approved [NET-1.8](../requirements/NET-connectivity.md#net-1)); (b) it stays as it is.
5. ⬜ The merge.
