# Log: Languages and keyboard (PH-45, PH-52)

Sections 4.1 to 4.3 of [the spec](../2026-12-25-PH-45-languages-and-keyboard.md).

## 4.1 Decided alone

1. **The app is drawn anew when the language changes** (the spec's 2.1 point 5), and components read texts with plain `t`, not with a hook. A half-typed form elsewhere cannot be lost, since the choice is made in Settings. If wrong, `useLingui` goes into every component.
2. **The language of a request travels in `Accept-Language`,** the header made for it, and the server keeps it beside the request, not in every function's parameters. If wrong, a message comes in English.
3. **`PUT /api/language` answers 204 [No Content] without a session,** so the web app has one path for a visitor, a guest and an account. If wrong, it becomes a 401 [Unauthorized] and the web app asks first.
4. **No column marks a starting name:** the seed's fixed IDs and the names in three languages tell it. A name the user typed that equals the seed's own in another language counts as a starting one. If wrong, a column and a migration are added.
5. **Rows without a ⋮ get a menu only by M** (1.4 point 2), so the screens look as they do today.
6. **The alphabetical order is one for every language** (1.4 point 6): the server sorts too, and two orders would make a list jump. If wrong, the order takes the language.
7. **"haul" stays in the names of the code and the CSS** (task 2).
8. **The review is `critical`,** because of the new column and the bulk change of names; the brainstorm had not set the level.
9. **An item typed by hand under a starting product's name changes with the product,** since items hold no reference to it (the spec's 2.5 point 4). Switching back gives the names in the seed's letter case.
10. **An item imported from a guest's list keeps its name,** also when the account's catalog is in another language: it is the guest's own text. If wrong, the import maps the names of starting products too.
11. **A language chosen on another device comes at the next start or login,** not into a running page, where the redraw could lose a half-typed form.
12. **The English catalog is part of the first screen's files,** Polish and Ukrainian are files of their own: a language that does not load can always fall back to English, and the production build needs no message compiler. It costs the first screen the English texts of every page.
13. **A count that stands alone has one function per kind of thing** (`i18n/counts.ts`), and the helpers of the error toasts take whole sentences. If wrong, a text is written out where it is used.
14. **`check:translations` writes the new catalogs before it fails,** so the fix is only to translate and commit.
15. **"haul" stays in test names, comments and the roadmap's past phases;** "1 of 1 items" became "1 of 1 item", now that every count has its forms.
16. **The server's messages that the app never shows stay English** and are listed by their text in `eslint.config.js`; every other plain text in an answer fails the lint. If wrong, a user sees an English sentence.
17. **The server's language comes from the first language of `Accept-Language` that Szop has,** without reading the weights: browsers send them in order. If wrong, an unusual client gets its second choice.
18. **The language stored with the user waits while a visitor's page is open** (login, registration, a reset), and comes with the first page of the app: the redraw would empty the form that was just sent.
19. **The language field is off while the session loads,** as it is offline: a choice made before the user is known could be undone by the user's stored language.
20. **Outside English the currency's symbol stands after the amount** ("2,50 €", "2,50 $"), as Polish and Ukrainian write it; English keeps today's places. If wrong, the affixes stay as they were.
21. **Amounts get a thousands separator in English too** ("€1,234.50"), since [LNG-3.1](../../requirements/LNG-language.md#lng-3) names it. A field never shows one, and a message that says the largest number to type writes it without one.
22. **The names of currencies come from the browser in English too,** so "Polish złoty" became "Polish Zloty": one source for every language, and nothing to translate.
23. **The names in `seed.yaml` are free, not word for word:** "Pork spread" is "Smalec ze skwarkami", since a list needs the word used in a shop. Ukrainian names use the plain apostrophe, the one a keyboard types into the search.
24. **The file has one product per line and is out of Prettier's reach,** which would split each into four.
25. **A name corrected later in the seed's Polish or Ukrainian column** leaves older workspaces with the old one, which then counts as renamed by the user. The same already holds for English.
26. **A guest is offered the change too,** not only an account: a guest has lists and a catalog of its own.
27. **When the question about the starting names fails, Settings shows nothing** instead of an error: the row is an offer, and it comes back with the next visit.
28. **After the change the focus goes to the page's main part,** since the button that had it is gone.
29. **On import, an own "Milk" beside the starting "Mleko" matches neither** in the same category: an edge that adds a copy at worst and loses nothing.
30. **"Archive" is two texts,** the place ("Archiwum") and the action ("Archiwizuj"), told apart by a context in the code: one Polish word cannot be both.
31. **The check for missing translations reads the catalogs itself** instead of `lingui compile --strict`, which would write compiled files into the web app that nothing uses.
32. **Onest is 5.3.2, not 6.0.0,** which was one day old: pnpm accepts so new a version only with an exception from the project's waiting time for new packages.
33. **The app declares Onest's Cyrillic file itself** in `index.css`: the package has no CSS for one subset, and its whole CSS would name Latin files too.
34. **In Ukrainian the button "Edit categories" says "Категорії",** beside its pencil: the full text pushed the page's title off a phone's header.
35. **The walk over the screens skips Firefox** and runs on a phone 390 px wide and on a desktop: the texts and the fonts are the same in both browsers.
36. **↑ and ↓ pass a group of choices without choosing** (the theme, the hand, a dialog's options): each choice is a stop, ← and → work as the browser has them, Space chooses. Otherwise passing through Settings would change them.
37. **← and → leave a number at its ends,** since ↑ and ↓ are its steps (for a list of choices see point 60); a longer text lets ↑ and ↓ go at its start and end. Without it the focus would be trapped ([KEY-1.9](../../requirements/KEY-keyboard.md#key-1)).
38. **On a Ukrainian layout / and ? work by the key's place,** where the layout types a dot and a comma, as the letters do.
39. **G is the page's only:** in an open window or menu it does nothing, since the window would have to close, with its question, first.
40. **No two shortcuts share a key anywhere,** though 2.6 asks for it only within one place: it is simpler to learn, and the test is one line.
41. **A letter in an open menu that no entry has** keeps the library's meaning: it moves to the entry that starts with it.
42. **R on a list or a template opens it with its name ready to write over** (2.6 point 5 says only "rename"): a small window for the name would be a new element without a mockup. Off offline and for an archived list.
43. **X while selecting ticks the row, and is then the row's only action** (2.6 point 5): D is the bar's Delete then, for all that is selected. Selecting started with X ends with its last tick, as after a long press.
44. **The focus comes back to its row when the page is drawn anew or returned to,** but only when a key was pressed last: after a tap or a click it would put a ring where nobody asked for one.
45. **An action that takes the row away says so (`leaves`)** (2.6 point 8), so the check, the removal and their menu entries move the focus in one place.
46. **D on a product removes it at once, with Undo** (2.6 point 5: "asks as its form does"), since its form does not ask either. D on a unit, a category, a list and a template asks.
47. **Removing a template's item offers Undo too,** as on a list: 2.6 point 5 gives both rows the same action, and D is easier to press by mistake than a button in a form.
48. **Esc also ends selecting, the category mode and import's question ("Decide later")** (2.6 point 7), each by a click on the control that does it. A field with suggestions or a panel open closes those first.
49. **A category without subcategories is a stop for the arrows, not for Tab,** or its actions could not be reached by the keyboard: it has no button of its own.
50. **With no row in focus D and R on a list's page act on the list,** through the entries of its ⋮. One component now draws the ⋮ of a list and of a template.
51. **Move up and Move down leave the focus on the moved row** when chosen from the row's menu, and on ⋮ when chosen from ⋮.
52. **The sweep leaves out `/design`** (2.7 point 3): only the people who build the app see it. It runs as on a desktop, the two menu screens as on a phone.
53. **The window of ?, the row's menu and the labels of F are loaded with the first key press,** not with the page: the first screen's JavaScript was over its 200 KB (4.3 point 25). Offline before the first press they are missing until the connection is back.
54. **? opens its window only on a page** (2.6 point 10), not from another window: that one's keys are few, and it would be left behind.
55. **The next key after F removes the labels and does its own work; Esc and F only remove them.** A control that is off gets no label, an open menu shows its own letters, and the row in focus shows its actions' keys before the controls at its end. The labels follow a page that changes under them.
56. **Two color roles, `hint` and `hint-foreground`,** draw the labels: no existing pair stands out on every surface they lie on.
57. **The window of ? differs from the mockup in small things:** "This list" is "Show this window", since it is a window; Home and End, F6 and "Leave a quantity" are added, or nobody would find them; it is as wide as the content column (720 px); its content takes the focus, so the arrows scroll it on a short screen.
58. **With the shortcuts off their letters are gone from the menus too,** and Shift with ← or → still opens and closes all categories: it is not a letter ([KEY-3.4](../../requirements/KEY-keyboard.md#key-3)).
59. **Esc in a window with a step inside goes back to the first step** ([KEY-1.6](../../requirements/KEY-keyboard.md#key-1)): in the category picker of an item's form it closed the whole form before. A second Esc while a window fades out is still that window's.
60. **The arrows pass a closed list of choices without choosing,** as point 36 says for a group of choices, and Space or Alt + ↓ opens it. At first ↑ and ↓ changed the choice, as the browser does, and walking down Settings switched the language and the currency (4.3 point 26).
61. **After F6 the arrows move inside the message and Esc closes only it** ([KEY-4.1](../../requirements/KEY-keyboard.md#key-4)).
62. **G I works only for someone who is not logged in** ([KEY-1.1](../../requirements/KEY-keyboard.md#key-1)): their screen has no way to the login either, so the letter is left out of the strip and of the window of ?.
63. **When two languages have as many starting names, Settings names English** ([LNG-4.2](../../requirements/LNG-language.md#lng-4)), the first of the languages: no source decides it, and the number of names, which matters, is the same.
64. **With a window open Z and F6 still reach the message at the bottom, and Esc there closes only the message** ([KEY-2.3](../../requirements/KEY-keyboard.md#key-2), [KEY-4.1](../../requirements/KEY-keyboard.md#key-4)): a message stands over a window, so it is the thing on top.
65. **The one line of Stryker's settings the run needed, `--ignoreStatic`, is only on the command line:** a mutant in code that runs once, when the file loads, is not switched on by Stryker's Vitest runner and always "survives". These were checked by hand instead: each was put into the file and the tests run.

## 4.2 Deviations

1. **English is in the bundle, not a file loaded on demand** (the spec's 2.1): 4.1 point 12.
2. **Task 1 brought the first end-to-end test of a language** (`e2e/tests/language.spec.ts`), planned for task 11: the built app draws Polish.
3. **The server has an English catalog too,** compiled and committed: in production Lingui does not read a message's plurals from its text, only from a compiled catalog.
4. **The route is in `apps/api/src/account/routes.ts`,** beside the account's others, not in a file of its own.
5. **Only the pages are drawn anew on a change of the language,** not the whole app as 2.1 says: a toast shown at that moment stays, and with it its "Undo".
6. **`Seed` is the English catalog with a map of names,** and two functions read it (`catalogIn`, `startingNames`), instead of an object with two methods: the 38 test files that pass a plain catalog stay as they were.
7. **`GET /api/catalog/starting-language` answers 204 [No content]** when there is nothing to change, as the import's summary does, instead of `null`.
8. **`import/matching.ts` did not change:** the names are made comparable before they reach it, in `import/repository.ts`.
9. **Task 8 changed more files than it lists:** `components/ui/{kbd,dropdown-menu,alert-dialog,sheet}.tsx` (the letters, and the arrows the library kept), `test/setup.ts` and `eslint.config.js`.
10. **Task 9 changed more files than it lists:** `keyboard/{keyboard,row-actions}.tsx` and `keyboard/stops.ts` (what the real pages showed was missing), `components/ui/{form-window,checkbox,text-action}.tsx`, `not-found/not-found.tsx`, `eslint.config.js`, `offline.test.tsx`, whose screens moved to the new `test/screens.ts` for both sweeps, and the new `lists/screen-menu.tsx` and `lists/items/item-actions.tsx`.
11. **Task 10 changed more files than it lists:** the new `keyboard/{keys,row-menu}.tsx`, `keyboard/overlays.ts` (4.1 point 53) and `shell/stored-choice.ts` (the choices kept on a device, which the hand and the switch share), and `components/ui/{dropdown-menu,form-window}.tsx`, `design/roles.ts` and `index.css`.
12. **Task 11 changed the code of task 10** where real browsers showed a fault: 4.3 points 26 to 29.

## 4.3 Findings

The review of the spec (`critical`, two subagents), all ✅ fixed in the spec before the build unless said otherwise:

1. ✅ **The change of the starting catalog would have made every row the guest's own** for the import, which compares `updated_at` with `created_at`: the change keeps `updated_at`.
2. ✅ **A returned `language` would have told a new address from an existing one** ([ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2)): the made-up answers carry it too.
3. ✅ **The shared Zod messages would not have been extracted,** since Lingui reads only `i18n._` calls, nor for the server.
4. ✅ **A visitor would have kept the catalog of the old language** in the cache after a switch.
5. ✅ **The language of the seed in the import's summary** was not said: the request's, as in the copy.
6. ✅ **A shortcut of an entry in a closed ⋮** contradicted "a visible control"; G's letters had no control at all.
7. ✅ **With the letters off, controls that have one were reachable by Tab only.**
8. ✅ **A refetched session could redraw the app** over a half-typed form.
9. ✅ **A field opened for editing** could show a thousands separator that reads back as a decimal one.
10. ✅ **Skipping one name that collides could block another,** and an item could be renamed twice.
11. ✖️ **A starting name that the user changed to its form in another language counts as starting:** known, 4.1 point 4.

Found by the build's own tests:

12. ✅ **Task 1: an earlier language change that loaded late was stored on the device** though the later one had won, so the next visit would have started in the wrong language. Fixed before the commit.
13. ✅ **Task 1: a top-level `await` in `main.tsx` broke the build's size check,** and a language's file that imports the entry's chunk would have waited for it forever. The start is a `.then`.
14. ✅ **Task 2: an end-to-end test of the cart waited for "1 of 1 items",** which now reads "1 of 1 item". The test's text corrected.
15. ✅ **Task 3: two messages of the import** ("has more than 500 items, the limit for a list") had been missed when the texts were moved; the new lint rule found them.
16. ✅ **Task 4: a change of the language sent an account to `/import` again and opened the guest's panel** that the user had closed, since the redraw forgets what the shell's components remember. Both now keep it for as long as the page is open.
17. ✅ **Task 4: the new card moved the control that the test of the guest's panel looks at** below the window, so the test had nothing to prove. The test's window is higher.
18. ✅ **Task 7: the first page's data was asked for in English in every browser,** since the router starts its requests when it is made, before the language's texts are in. A new user's first look at the catalog was English while the rest was Polish ([LNG-4.1](../../requirements/LNG-language.md#lng-4)). The router is now made after the language is known; the walk over the screens found it and checks it.
19. ✅ **Task 7: "This page doesn't exist." stayed English in every language,** as it was read once, when the routes were made.
20. ✅ **Task 7: the region of the toasts was called "Notifications" by the library** in every language; it takes its name from the catalog now.
21. ✅ **Task 8: the library's windows kept the arrows to themselves,** so none reached the app's listener in a window. The house's two windows let them through.
22. ✅ **Task 9: four texts were left in English** ("3 left", "2 of 5 selected", "order: …" on a template, the label of a saved order's menu), though [LNG-2.1](../../requirements/LNG-language.md#lng-2) wants every text in the chosen language. The lint rule took a single word in lower case for a key. They are translated, and a second rule reports such a word where it is drawn.
23. ✅ **Task 9: after a window opened from a screen's ⋮ closed, the focus was lost on the page,** so the next arrow started from the first row. It returns to ⋮.
24. ✅ **Task 9: the row in focus would have been white on pale green in the cart's drawer,** which is dark in both themes; [KEY-1.3](../../requirements/KEY-keyboard.md#key-1) asks for a shade, and the text must stay readable. The drawer's rows take the shade of its chips.
25. ✅ **Tasks 8 and 9: the first screen loaded 214.7 KB of JavaScript,** over the 200 KB of [NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3): the budget was not measured in either task. What a key opens is loaded with the first key press; it is 194 KB now.
26. ✅ **Task 9: walking down Settings with ↓ switched the language and saved it,** and so the currency: the browser changes a closed list's choice on ↓. [KEY-1.9](../../requirements/KEY-keyboard.md#key-1) wants the arrows to reach every control, and passing one must not change a setting. See 4.1 point 60.
27. ✅ **Task 8: a quick double Esc closed a window and also left the page,** though [KEY-1.6](../../requirements/KEY-keyboard.md#key-1) says one level at a time.
28. ✅ **Task 8: on a message Esc left the page and the arrows did not work,** though [KEY-4.1](../../requirements/KEY-keyboard.md#key-4) wants the message usable by the keyboard.
29. ✅ **Task 10: F pressed right after Space put the labels on the wrong row** and left two out: they were measured once, before the list moved. They are measured again when the page changes.
30. ✅ **Task 10: on a short screen the window of ? could not be scrolled by the keyboard,** which axe reports.
31. ✅ **Review: G and ? offered "I · Log in" to someone logged in,** and G I only led back to the lists: a shortcut should lead where its label says. See 4.1 point 62.
32. ✅ **Review: `architecture.md` did not have the two routes of the starting names' language,** though the document lists every route of the catalog.
33. ✅ **Review: Z pressed right after D on a product of the catalog did not bring it back.** The message with Undo came only once the server had answered, but the row was gone at once with the code that would show it. [KEY-2.3](../../requirements/KEY-keyboard.md#key-2) wants Z to undo the last action. The removal now outlives its row.
34. ✅ **Review: with a window open the message at the bottom was out of reach:** Z did nothing and Esc on the message closed the window under it, though [KEY-4.1](../../requirements/KEY-keyboard.md#key-4) wants the message usable by the keyboard. See 4.1 point 64.
35. ✅ **Review: two behaviors had no test:** the dragging of the catalog's order beside the app's own keys, and Settings when the starting names are in another language than the app. Both have one now.
36. ✅ **Review: a text written straight into a schema of `packages/shared` passed the lint,** so an English message could reach a Polish form. A lint rule reports it now ([ESLint](../../development/tools/eslint.md)).
37. ✅ **Task 12, the mutation run: the tests of the keyboard left much unchecked** (keyboard.tsx 74 %, stops.ts 79 %, language.ts 94 %, starting-language.ts 93 %): about 25 tests were added, what no test could tell apart was simplified, and what changes nothing has its reason beside it. The last run gave 99 % for the keyboard's two files; the 5 mutants it left and the 25 checked by hand are each caught by a test now, or the code that had them is gone.
38. ✅ **Task 12: ↓ on the last choice of a group with nothing after it chose the first one:** the browser goes round. [KEY-1.9](../../requirements/KEY-keyboard.md#key-1) wants passing a control not to change it.
39. ✅ **Task 12: the commit of the review's fixes left a test of the web app failing:** the new state of Settings had no line in the list of what stays on offline ([NET-1](../../requirements/NET-connectivity.md#net-1)). Only the tests of the changed files had been run before that commit.
40. ✅ **The end-to-end test of a whole shopping round failed now and then in CI:** it pressed Esc while Undo was still being saved, when no screen can be left ([NET-1.8](../../requirements/NET-connectivity.md#net-1)), so the app stayed where it was, as it should. Under load a second cause showed: the first key came before the app listened to the keys, since the title stands there earlier. The test now waits for both; 180 runs under load in Chromium and 45 in Firefox passed.
41. ❔ **Esc or G with a letter, pressed while a change is being saved, is lost without a sign.** **Problem:** [NET-1.8](../../requirements/NET-connectivity.md#net-1) keeps the screen until the save ends, and with a mouse the greyed-out ← shows it. By the keyboard a quick Space and Esc does nothing, though [KEY-1.6](../../requirements/KEY-keyboard.md#key-1) says Esc goes back, and speed is why the keyboard is here. **To decide** by the owner, since the approved rule would change: (a) the way out waits and the screen is left once the save has succeeded (recommended); (b) it stays as it is.
42. ✅ **The end-to-end walk over the screens in Ukrainian failed on the phone in CI:** the test pressed Enter right after "Save as template", before its window was open, so the key was lost and the window stayed. The test now waits for the focus on the name. The other tests that press a key after opening a window wait for it already.
