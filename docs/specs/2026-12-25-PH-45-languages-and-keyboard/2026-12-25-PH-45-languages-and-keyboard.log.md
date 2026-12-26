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

## 4.2 Deviations

None yet.

## 4.3 Findings

None yet.
