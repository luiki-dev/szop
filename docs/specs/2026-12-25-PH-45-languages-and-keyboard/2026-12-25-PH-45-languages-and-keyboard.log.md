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
37. **← and → leave a list of choices** (a currency, a unit) and, at its ends, a number, since ↑ and ↓ are the field's own there; a longer text lets ↑ and ↓ go at its start and end. Without it the focus would be trapped ([KEY-1.9](../../requirements/KEY-keyboard.md#key-1)).
38. **On a Ukrainian layout / and ? work by the key's place,** where the layout types a dot and a comma, as the letters do.
39. **G is the page's only:** in an open window or menu it does nothing, since the window would have to close, with its question, first.
40. **No two shortcuts share a key anywhere,** though 2.6 asks for it only within one place: it is simpler to learn, and the test is one line.
41. **A letter in an open menu that no entry has** keeps the library's meaning: it moves to the entry that starts with it.

## 4.2 Deviations

1. **English is in the bundle, not a file loaded on demand** (the spec's 2.1): 4.1 point 12.
2. **Task 1 brought the first end-to-end test of a language** (`e2e/tests/language.spec.ts`), planned for task 11: the built app draws Polish.
3. **The server has an English catalog too,** compiled and committed: in production Lingui does not read a message's plurals from its text, only from a compiled catalog.
4. **The route is in `apps/api/src/account/routes.ts`,** beside the account's others, not in a file of its own.
5. **Only the pages are drawn anew on a change of the language,** not the whole app as 2.1 says: a toast shown at that moment stays, and with it its "Undo".
6. **`Seed` is the English catalog with a map of names,** and two functions read it (`catalogIn`, `startingNames`), instead of an object with two methods: the 38 test files that pass a plain catalog stay as they were.
7. **`GET /api/catalog/starting-language` answers 204 [No content]** when there is nothing to change, as the import's summary does, instead of `null`.
8. **`import/matching.ts` did not change:** the names are made comparable before they reach it, in `import/repository.ts`.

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
