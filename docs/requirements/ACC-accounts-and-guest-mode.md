# Accounts and guest mode (ACC)

Guest mode, registration, logging in and out, passwords, profile settings, and the deletion of accounts and guest workspaces. Part of the [functional requirements](functional-requirements.md), which explain how requirements and their criteria are written and show the status of every requirement.


## Contents

- [ACC-1](#acc-1)
- [ACC-2](#acc-2)
- [ACC-3](#acc-3)
- [ACC-4](#acc-4)
- [ACC-5](#acc-5)
- [ACC-6](#acc-6)
- [ACC-7](#acc-7)
- [ACC-8](#acc-8)

## ACC-1

🎯 [MVP] · 🚧 In progress (8 of 9) · ❔ Criteria not finalized

A guest can use the app without registering. Until their first change, they see the default (seed) catalog, categories and units, read-only. Their first change (for example creating a list) creates an anonymous workspace from the seed data, tied to their browser.

| ID | Criterion | Status |
|---|---|---|
| ACC-1.1 | A visitor can use the app at once, with no sign-up step. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) |
| ACC-1.2 | Before their first change, a visitor sees the default catalog, categories and units, read-only, and no lists or templates. | 🚧 [PH-15a](../roadmap.md#ph-15a-seed-catalog-read-only) · the catalog; the lists in [PH-16a](../roadmap.md#ph-16a-guests-first-list), the templates in [PH-28](../roadmap.md#ph-28-templates) |
| ACC-1.3 | A visit that changes nothing stores nothing: a request that only reads sets no session cookie and creates no workspace. | ✅ [PH-15a](../roadmap.md#ph-15a-seed-catalog-read-only) · `GET /api/catalog`; later read routes keep it true |
| ACC-1.4 | A visitor's first change, such as creating a list, creates their workspace from the default data and then applies the change, with nothing more asked of them. | ✅ [PH-16b](../roadmap.md#ph-16b-workspace-from-the-default-data) |
| ACC-1.5 | The first change succeeds when it refers to default data, such as an item with a default category or unit. | ✅ [PH-17](../roadmap.md#ph-17-list-items) · [OP-048](https://github.com/luiki-dev/szop/issues/101) |
| ACC-1.6 | Two tabs that make their first change at the same moment end up in one workspace. | ✅ [PH-16d](../roadmap.md#ph-16d-resilient-changes) · [OP-120](https://github.com/luiki-dev/szop/issues/329); one user's concurrent first changes make one workspace since [PH-16b](../roadmap.md#ph-16b-workspace-from-the-default-data) |
| ACC-1.7 | A guest's browser keeps access to their workspace for as long as [ACC-7](#acc-7) keeps the workspace. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) · 31 days, renewed on use |
| ACC-1.8 | Clearing the browser's cookies loses access to the guest workspace. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) |
| ACC-1.9 | A change to the default data reaches only workspaces created after it; existing workspaces keep their copy. | ✅ [PH-16b](../roadmap.md#ph-16b-workspace-from-the-default-data) |

## ACC-2

🎯 [MVP] · ✅ Done (12 of 12) · ✅ Criteria finalized ([PH-18c](../roadmap.md#ph-18c-login-and-logout))

Register with a display name, an email address and a password, with email verification. On registration, the guest's anonymous workspace in that browser can become the account's workspace. Passwords are 15 to 128 characters, with no rules about which characters they must contain, and are refused if they appear in known data breaches. The app never reveals whether an email address already has an account: registration always asks the user to check their inbox, and an address that already has an account receives an email saying so, with a link to log in (and to reset the password, from [PH-29](../roadmap.md#ph-29-password-reset-and-change)).

| ID | Criterion | Status |
|---|---|---|
| ACC-2.1 | A user registers with a display name, an email address and a password typed twice, and verifies the address through a link emailed to it. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-2.2 | A password of 15 to 128 characters is accepted, whatever characters it contains; pasting and password managers work. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-2.3 | A password that appears in known data breaches is refused, with a message saying why. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-2.4 | When the breached-password service cannot be reached, the password is accepted. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-2.5 | Registration always answers "check your inbox", whether or not the address already has an account. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-2.6 | An address that already has a verified account receives an email saying so, with a link to log in. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-2.7 | When this browser's guest has a workspace, registration shows "Keep this browser's lists", ticked by default; ticked, the guest workspace, with its lists, templates, catalog and categories, becomes the account's at verification. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) · [OP-038](https://github.com/luiki-dev/szop/issues/97) |
| ACC-2.8 | Once verified, the account's data is available on every device the user logs in from. | ✅ [PH-18c](../roadmap.md#ph-18c-login-and-logout) |
| ACC-2.9 | A sign-up for an address whose account is not verified replaces that account, and the verification link goes to the address. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-2.10 | Unticked, the account starts with the default data, and the guest's data is left to expire. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-2.11 | A link opened in another browser signs that browser in, and the registering browser's guest workspace becomes the account's; that other browser's own guest data is not touched, and the registering browser then says the address was confirmed elsewhere and offers to log in. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-2.12 | The display name is required, 1 to 50 characters after trimming, with no control characters; it need not be unique. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |

## ACC-3

🎯 [MVP] · ✅ Done (14 of 14) · ✅ Criteria finalized ([PH-29](../roadmap.md#ph-29-password-reset-and-change))

Log in and log out. Reset a forgotten password via email. Change the password while logged in. A failed login, a reset request and a request to resend the verification email answer the same way whether or not the address has an account. Changing or resetting the password logs out every other session.

| ID | Criterion | Status |
|---|---|---|
| ACC-3.1 | A registered user logs in with their email address and password, and logs out, after which the browser is a new guest with no lists. | ✅ [PH-18c](../roadmap.md#ph-18c-login-and-logout) |
| ACC-3.2 | A failed login answers the same, in about the same time, for an unknown address and for a wrong password. | ✅ [PH-18c](../roadmap.md#ph-18c-login-and-logout) |
| ACC-3.3 | A user who forgot their password asks for a reset link by email, and sets a new password through it. | ✅ [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| ACC-3.4 | A reset request answers the same whether or not the address has an account. | ✅ [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| ACC-3.5 | A request to resend the verification email answers the same whether or not the address has an account. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) |
| ACC-3.6 | A logged-in user changes their password. | ✅ [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| ACC-3.7 | A new password, by change or by reset, follows the rules of registration: 15 to 128 characters, not found in known data breaches. | ✅ [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| ACC-3.8 | Changing or resetting the password logs out every other session of the account at once. | ✅ [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| ACC-3.9 | Verification and reset links work once, and expire; a verification link after 24 hours, a reset link after 1 hour. | ✅ [PH-18b](../roadmap.md#ph-18b-registration) · the verification link; the reset link since [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| ACC-3.10 | The "already have an account" email also links to the password reset. | ✅ [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| ACC-3.11 | Signing in to an unverified account with the right password asks to confirm the address first and offers to send the link again; a wrong password answers as any failed login. | ✅ [PH-18c](../roadmap.md#ph-18c-login-and-logout) |
| ACC-3.12 | Logging in from a browser whose guest has lists goes straight to Lists; the guest's lists stay in the browser, unseen, until [PH-19](../roadmap.md#ph-19-guest-data-on-login) asks about them. | ✅ [PH-18c](../roadmap.md#ph-18c-login-and-logout) |
| ACC-3.13 | After a change and after a reset of the password, the account's address gets an email that says so and leads to "Forgot password" for someone who did not do it. | ✅ [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| ACC-3.14 | A password reset does not confirm an unconfirmed address: logging in still asks to confirm it. | ✅ [PH-29](../roadmap.md#ph-29-password-reset-and-change) |

## ACC-4

🎯 [MVP] · 🚧 In progress (11 of 12) · ✅ Criteria finalized ([PH-28](../roadmap.md#ph-28-templates))

When logging into an *existing* account from a browser whose guest workspace holds data, the app offers to import the guest's lists and templates or to discard them. Imported items are matched to the account's categories and units by name. Unmatched items become uncategorized and have no unit.

| ID | Criterion | Status |
|---|---|---|
| ACC-4.1 | Logging into an existing account asks whether to import or discard the guest's data only when this browser's guest workspace holds at least one list, template or own product that would be copied (ACC-4.11), even an empty list; otherwise the user goes straight on, with no question. | ✅ [PH-19](../roadmap.md#ph-19-guest-data-on-login) · lists; templates and own products since [PH-28](../roadmap.md#ph-28-templates) · [OP-172](https://github.com/luiki-dev/szop/issues/525) |
| ACC-4.2 | Importing copies the guest's lists and templates into the account's workspace. | ✅ [PH-19](../roadmap.md#ph-19-guest-data-on-login) · lists; templates since [PH-28](../roadmap.md#ph-28-templates) |
| ACC-4.3 | An imported item keeps its category when the account has a category with the same full path, or with the same name when only one category has it; otherwise it becomes uncategorized. | ✅ [PH-19](../roadmap.md#ph-19-guest-data-on-login) · [OP-041](https://github.com/luiki-dev/szop/issues/100) |
| ACC-4.4 | Discarding deletes the guest's data, and so does importing once the copy is made; either way the question does not come back at the next login. | ✅ [PH-19](../roadmap.md#ph-19-guest-data-on-login) |
| ACC-4.5 | An import that would pass one of the account's quotas imports nothing, keeps the guest's data, and says which limit it would pass. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| ACC-4.6 | An imported item keeps its unit when the account has a unit with the same name, and only one; otherwise it has none. | ✅ [PH-19](../roadmap.md#ph-19-guest-data-on-login) |
| ACC-4.7 | The question lists every guest list and template with a checkbox, all ticked at first, in two groups, each with its count and "Select all"; only the ticked ones are imported, and the unticked ones are deleted with the rest of the guest's data. | ✅ [PH-19](../roadmap.md#ph-19-guest-data-on-login) · lists; templates since [PH-28](../roadmap.md#ph-28-templates) |
| ACC-4.8 | An unanswered question is asked again at every start of the app in this browser, until it is answered, the user logs out or the guest's data expires; after a log-out the guest's data is no longer offered. | ✅ [PH-19](../roadmap.md#ph-19-guest-data-on-login) |
| ACC-4.9 | The question can be left without an answer ("Decide later"), which goes to Lists and changes nothing; it is asked again as ACC-4.8 says. | ✅ [PH-50](../roadmap.md#ph-50-visual-design-review-and-standardization) · [OP-158](https://github.com/luiki-dev/szop/issues/492) |
| ACC-4.10 | The import question says that the guest's own categories, units and saved orders will be lost, when there are any. | ✅ [PH-27](../roadmap.md#ph-27-categories) · categories and units; saved orders since [PH-28](../roadmap.md#ph-28-templates) |
| ACC-4.11 | Importing also copies the guest's own products (added or changed by the guest) whose name the account's catalog lacks, regardless of letter case; on a clash the account's product stays. | ✅ [PH-28](../roadmap.md#ph-28-templates) · [OP-172](https://github.com/luiki-dev/szop/issues/525) |
| ACC-4.12 | A starting category or unit that neither side has renamed matches its counterpart also when the two catalogs are in different languages. | 🚧 In progress |

## ACC-5

🎯 [MVP] · ✅ Done (5 of 5) · ✅ Criteria finalized ([PH-30](../roadmap.md#ph-30-settings-and-account-deletion))

One settings page for accounts and guests: the display name, the currency, and the color scheme ([APR-1](APR-appearance.md#apr-1)) and Handedness ([APR-2](APR-appearance.md#apr-2)) of the device.

| ID | Criterion | Status |
|---|---|---|
| ACC-5.1 | A user changes their display name. | ✅ [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |
| ACC-5.2 | A user chooses their currency from ten with two decimal places: EUR, PLN, USD, GBP, CHF, CZK, SEK, NOK, DKK and UAH; its symbol stands where the currency's users expect it. | ✅ [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |
| ACC-5.3 | Changing the currency converts no amounts. | ✅ [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |
| ACC-5.4 | A new workspace, a guest's included, starts with the euro. | ✅ [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |
| ACC-5.5 | A guest has the settings page too, with the currency, the color scheme and Handedness; the last two are kept on the device, for an account as well. | ✅ [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |

## ACC-6

🎯 [MVP] · 🚧 In progress (2 of 3) · ❔ Criteria not finalized

Delete the account with all its data, after confirming with the current password. Lists it shared disappear for collaborators.

| ID | Criterion | Status |
|---|---|---|
| ACC-6.1 | A user deletes their account after confirming with their current password; a confirmation without it is refused. | ✅ [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |
| ACC-6.2 | Deleting the account removes all of its data. | ✅ [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |
| ACC-6.3 | Lists the account shared disappear for their collaborators. | ❔ Draft · [PH-32](../roadmap.md#ph-32-sharing) |

## ACC-7

🎯 [MVP] · ✅ Done (2 of 2) · ✅ Criteria finalized ([PH-31](../roadmap.md#ph-31-automatic-cleanup))

A guest's workspace is deleted automatically after **30 days** without the guest opening the app, and the guest knows it from the start.

| ID | Criterion | Status |
|---|---|---|
| ACC-7.1 | A guest workspace with no activity later than 1 hour after its creation is deleted 3 days after its creation. | ✖️ Dropped by [PH-31](../roadmap.md#ph-31-automatic-cleanup): one rule for every guest, which the information for guests can say in one sentence |
| ACC-7.2 | A guest's workspace is deleted, with everything in it, after 30 days in which the guest did not open the app. | ✅ [PH-31](../roadmap.md#ph-31-automatic-cleanup) |
| ACC-7.3 | A guest sees, without being interrupted, that only this browser opens their lists, when they are deleted and that an account keeps them; and deletes their own data in settings, at once, after a confirmation. | ✅ [PH-31](../roadmap.md#ph-31-automatic-cleanup) |

## ACC-8

🎯 [MVP] · ✅ Done (1 of 1) · ✅ Criteria finalized ([PH-31](../roadmap.md#ph-31-automatic-cleanup))

Registered accounts whose email is not verified within **7 days** are deleted automatically.

| ID | Criterion | Status |
|---|---|---|
| ACC-8.1 | A registered account whose email address is not verified within 7 days of registering is deleted, with its data. | ✅ [PH-31](../roadmap.md#ph-31-automatic-cleanup) |
