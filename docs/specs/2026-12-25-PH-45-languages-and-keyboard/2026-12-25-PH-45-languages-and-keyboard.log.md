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

## 4.2 Deviations

None yet.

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

