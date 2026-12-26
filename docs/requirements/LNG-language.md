# Language (LNG)

The language of the app's texts, numbers and starting catalog. Part of the [functional requirements](functional-requirements.md), which explain how requirements and their criteria are written and show the status of every requirement.

## LNG-1

🔜 [Later] · 🚧 In progress (0 of 9) · ✅ Criteria finalized

The user chooses the language: English, Polish or Ukrainian. Without a choice, the app uses the browser's language.

| ID | Criterion | Status |
|---|---|---|
| LNG-1.1 | The user can switch the language between English, Polish and Ukrainian in Settings at any time, and every text changes at once, without a reload. | 🚧 In progress |
| LNG-1.2 | Without a choice, the app uses the first of the browser's preferred languages that it offers, and English when it offers none of them. | 🚧 In progress |
| LNG-1.3 | A chosen language survives a reload. | 🚧 In progress |
| LNG-1.4 | Every text of the UI, page titles and messages included, appears in the chosen language. | ➡️ Moved to [LNG-2.1](#lng-2) |
| LNG-1.5 | The page declares its current language, so screen readers read it in that language. | 🚧 In progress |
| LNG-1.6 | The choice belongs to the user, a guest or an account: an account finds it on every device. | 🚧 In progress |
| LNG-1.7 | Logging in switches the app to the account's language; registering keeps the language in use. | 🚧 In progress |
| LNG-1.8 | After logging out, the app stays in the language last used on the device. | 🚧 In progress |
| LNG-1.9 | While there is no connection, the language cannot be changed. | 🚧 In progress |
| LNG-1.10 | In a language other than English, the title of the setting also says "(Language)", and every language is listed under its own name, so a user who cannot read the current one finds theirs. | 🚧 In progress |

## LNG-2

🔜 [Later] · 🚧 In progress (0 of 6) · ✅ Criteria finalized

Everything the user sees, hears or receives is in the chosen language.

| ID | Criterion | Status |
|---|---|---|
| LNG-2.1 | Every text of the UI appears in the chosen language: page titles, messages and the names read by screen readers included. | 🚧 In progress |
| LNG-2.2 | A message that comes from the server, such as a refused limit, appears in the chosen language. | 🚧 In progress |
| LNG-2.3 | An email is written in the account's language, and in the language of the browser that caused it when the account has none. | 🚧 In progress |
| LNG-2.4 | A counted thing has the form its language needs for the number, such as "1 produkt", "2 produkty", "5 produktów". | 🚧 In progress |
| LNG-2.5 | A name the user gave is shown exactly as they wrote it, never translated or declined. | 🚧 In progress |
| LNG-2.6 | Polish and Ukrainian letters appear in the app's own fonts, not in a font of the device. | 🚧 In progress |

## LNG-3

🔜 [Later] · 🚧 In progress (0 of 4) · ✅ Criteria finalized

Numbers, amounts of money and dates are written the way the chosen language writes them.

| ID | Criterion | Status |
|---|---|---|
| LNG-3.1 | Quantities and prices use the decimal and thousands separators of the chosen language, such as "1,5 kg" in Polish. | 🚧 In progress |
| LNG-3.2 | Dates are written in the order and words of the chosen language. | 🚧 In progress |
| LNG-3.3 | A quantity or a price can be typed with a dot or a comma in every language. | 🚧 In progress |
| LNG-3.4 | Currencies are listed under their names in the chosen language. | 🚧 In progress |

## LNG-4

🔜 [Later] · 🚧 In progress (0 of 7) · ✅ Criteria finalized

The starting catalog exists in every language, and the user can change its language later without losing their own changes.

| ID | Criterion | Status |
|---|---|---|
| LNG-4.1 | A new user's catalog has its categories, products and units in the language in use when it is created. | 🚧 In progress |
| LNG-4.2 | While some starting names are in another language than the chosen one, Settings says which language and how many names would change, with a button that changes them. | 🚧 In progress |
| LNG-4.3 | The button changes every starting name the user has not renamed, and leaves the names they renamed or added. | 🚧 In progress |
| LNG-4.4 | An item on a list, on an archived list or in a template changes its name together with its product. | 🚧 In progress |
| LNG-4.5 | A starting name whose new form the user already uses for something else stays as it is, and is not counted. | 🚧 In progress |
| LNG-4.6 | After the change, a message says how many names changed, and the setting is gone. | 🚧 In progress |
| LNG-4.7 | While there is no connection, the button is off. | 🚧 In progress |
