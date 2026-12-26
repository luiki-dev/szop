# ADR 0102 — Languages and keyboard phase details

- **Status:** ✅ Accepted
- **Date:** 2026-12-26
- **Supersedes:** [ADR 0001](0001-functional-requirements-scope.md), decision 16 (English only)
- **Extends:** [ADR 0022](0022-ring-tail-redesign.md), decision 10 (a second font, for Cyrillic letters)
- **Refines:** [ADR 0071](0071-list-items-phase-details.md), decision 12 (the haul's name on the screen)
- **Settles:** [OP-164](https://github.com/luiki-dev/szop/issues/501) (the keyboard reaches a message's Close)

## Context

**Problem:** Szop spoke only English, down to the emails, the units and the starting catalog, while its owner shops in Polish. A second language could not be added either: the texts were written into the components, and sentences were glued from pieces, which cannot work in a language with cases and three plural forms.

**Problem:** on a desktop the app needed the mouse, or many presses of Tab. There was always something on a screen that the keyboard did not reach in a reasonable way.

**Problem:** both are easy to lose again. A new screen with one English sentence, or one button only the mouse reaches, looks finished to whoever built it.

[PH-45](../roadmap.md#ph-45-internationalization) and [PH-52](../roadmap.md#ph-52-keyboard-navigation-on-desktop) were built together, since both touch every screen. The [spec](../specs/2026-12-25-PH-45-languages-and-keyboard.md) holds the design and the mockups, its log every decision and finding.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | The tool for texts | Keys with a file per language (i18next); [Lingui](../development/tools/lingui.md), with English in the code. | **Lingui.** The code stays readable, plurals follow the language's rules, and a tool finds what has no translation. English, Polish and Ukrainian from the start. The owner chose it. |
| 2 | Cases and plurals | Declining names; one sentence with a noun put in; whole sentences. | **Whole sentences with plural forms, one per kind of thing. A name the user gave is never declined, but quoted after its kind** (Lista „Biedronka” usunięta). Units are abbreviated, which avoids their cases. The owner chose it. |
| 3 | Where the choice of the language lives | On the device; with the user. | **With the user (`users.language`), and before a choice, the browser's.** It follows an account to every device. The owner chose it. |
| 4 | How the server knows the language | A parameter in every function; the header made for it. | **`Accept-Language`, kept beside the request.** An email uses the account's language first. Texts only a developer sees stay English. Claude, in the spec. |
| 5 | A change of the language on a running page | A hook in every component; the pages drawn anew. | **The pages are drawn anew**, so components read texts with a plain `t`. The choice is made in Settings, where no form can be lost, and a choice from another device waits for the next start. Claude, in the spec. |
| 6 | The starting catalog | Asking after the language changes; a row in Settings. | **`seed.yaml` has a name per language, and a row in Settings changes the names the user has not touched**, in the catalog and on every list and template, in one transaction. It is never called a translation, since the names are free. When as many names are in English as in another language, the row names English. The owner chose it; the tie is Claude's. |
| 7 | Knowing a starting name | A column that marks it; the seed's fixed IDs and its names. | **The IDs and the names**, without a migration. A name the user typed that equals the seed's own in another language counts as a starting one. Claude, in the spec. |
| 8 | The order of names | One per language; one for all. | **One for all:** Polish letters in their places, Cyrillic after Latin. The server sorts too, and two orders would make a list jump. Claude, in the spec. |
| 9 | Cyrillic letters | Another font for everything; a font for Cyrillic only. | **Onest for Cyrillic only**, 26 KB, loaded when a page has such letters. Gabarito has none. The owner chose it on a mockup. |
| 10 | "The haul" on the screen | Keeping it; another word. | **"Cart", in Polish "Koszyk".** The old word is hard to understand in English too. The code and the CSS keep `haul`. The owner chose it. |
| 11 | The shortcuts | Ctrl or Alt combinations; temporary two-letter labels on everything; single letters. | **Single letters, and G with a letter for the screens, the same in every language.** They do not fight the browser's own; on a layout without Latin letters the key's place counts. A switch in Settings turns them off, which WCAG asks for. The owner chose it. |
| 12 | What the arrows move | A drawn cursor of our own; the real focus. | **The real focus, from row to row, then through the controls that have no letter.** A screen reader follows it, and nothing needs Tab. The owner chose the focus; the order is Claude's. |
| 13 | How a shortcut works | A handler per screen; one that clicks the control. | **One listener finds the control by its `data-key` and clicks it** (`apps/web/src/keyboard/`), so a shortcut asks the same questions as a click and does nothing while its control is off. Only what is on top is in reach: an open window, and a message above it. Claude, in the spec. |
| 14 | The arrows on a choice | The browser's way, choosing while passing; passing only. | **They pass; Space chooses or opens.** Walking down Settings otherwise changed the language and the theme. Claude, during the build. |
| 15 | How the shortcuts are found | A page of help; the window of ? alone; labels too. | **? lists them in a window, F shows them on the controls, and an open menu shows its letters.** They are loaded with the first key press, since the first screen's JavaScript was at its limit ([NFR-3](../requirements/NFR-non-functional-requirements.md#nfr-3)). The owner chose the first part. |
| 16 | Keeping both as the app grows | Rules in the documents; checks; both. | **Both.** The lint fails on a text outside Lingui, `pnpm check:translations` on a missing translation, and a sweep over every screen and window on a control only Tab reaches. The rules are in the root `AGENTS.md`: the agent writes both translations in the same commit and lists the new Polish texts for the owner. The owner asked for rules no later phase can skip. |

## Consequences

- A further language is a `.po` file for the app, one for the server, a name per product in `seed.yaml` and a line in the shared list of languages.
- Every change of a text costs two translations. The agent writes them, and nobody who speaks Ukrainian has read those yet ([OP-186](https://github.com/luiki-dev/szop/issues/590)).
- The tests read the app in English; a walk over the screens in Polish and Ukrainian looks for English left behind.
- English is in the first screen's JavaScript, for every page; Polish and Ukrainian are files of their own, and a language that does not load falls back to English.
- A starting name corrected later in `seed.yaml` leaves older workspaces with the old one, which then counts as the user's own.
- `/design` and the landing page stay in English and out of the keyboard sweep.
- No letter can mean two things: a new shortcut needs a free key, and a test fails on a taken one.
