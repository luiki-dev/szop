# Passwords, settings and automatic cleanup (PH-29 + PH-30 + PH-31)

The spec of one implementation for three roadmap phases: resetting and changing a password, a settings page with the currency and the deletion of an account or of a guest's data, and the job that deletes what nobody uses any more; with them the information about guest mode. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
- [2. Design](#2-design)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

Whoever forgot their password gets back in through an email, and whoever suspects someone else is in changes it and logs every other device out. One settings page holds what a person decides about Szop: the name, the currency, the colors, Handedness, and leaving for good. A guest knows from the first visit how long their lists live, and the database keeps nothing that no one can open any more. With this the MVP lacks only [PH-52](../roadmap.md#ph-52-keyboard-navigation-on-desktop), and Szop can run around the clock.

### 1.2 Scope

1. **In:**
   1. [PH-29](../roadmap.md#ph-29-password-reset-and-change), [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) and [PH-31](../roadmap.md#ph-31-automatic-cleanup), whole.
   2. The information for guests (new, yours), and their own "Delete my data".
   3. Open points: [OP-055](https://github.com/luiki-dev/szop/issues/109), [OP-041](https://github.com/luiki-dev/szop/issues/100), [OP-039](https://github.com/luiki-dev/szop/issues/98) and [OP-033](https://github.com/luiki-dev/szop/issues/116) (these phases' parts); [OP-179](https://github.com/luiki-dev/szop/issues/555) and [OP-133](https://github.com/luiki-dev/szop/issues/398) (Handedness and colors move to settings); [OP-162](https://github.com/luiki-dev/szop/issues/499) (what a log out leaves in memory); [OP-166](https://github.com/luiki-dev/szop/issues/503) (a cleared field keeps its error).
   4. Bug [#284](https://github.com/luiki-dev/szop/issues/284): colors chosen in one tab reach the others only after a reload.
   5. Mutation testing of the authentication files [PH-18b](../roadmap.md#ph-18b-registration) skipped.
2. **Out:** recalculating prices by an exchange rate ([OP-185](https://github.com/luiki-dev/szop/issues/581)); changing the email address; an email after an account's deletion; what a deletion does to shared lists ([PH-32](../roadmap.md#ph-32-sharing)); [PH-52](../roadmap.md#ph-52-keyboard-navigation-on-desktop).

### 1.3 Key decisions

The numbers in brackets are the brainstorm's (`.sessions/brainstorm/2026-12-23-ph-29-accounts-settings-cleanup/`). The approved mockup: [the file](2026-12-23-PH-29-accounts-settings-cleanup/mockups/accounts-settings-cleanup.html), [the page](https://claude.ai/artifact/22dLAhaSuSbD79hmNx6dCV) (30).

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | Every guest's data lives 30 days from the last time they opened Szop (13, 14, 24). | One rule fits in one sentence for the guest, and opening the app shows they still care. | The 3-day tier for short visits ([ADR 0003](../decisions/0003-abuse-protection.md), decision 4); 15 days; counting only changes. |
| 2 | A guest learns this from an ⓘ icon with a panel that blocks nothing: open by itself while the browser has no data, folded by ✕, a move to another screen or the first change; on a phone it is not on a list's own screen (11, 12, 25, 26, 37). | Told before there is anything to lose, without a pop-up in the way. A guest who comes back after the deletion finds it open again, so they learn what happened. | A pop-up; telling them only once the data is gone. |
| 3 | One page, `/settings`, for guests and accounts, from the menu's footer above the account box (9, 15, 31). | One place to look; a guest has settings too. | Colors and Handedness staying in the menu. |
| 4 | Colors and Handedness stay per device; the currency belongs to the workspace (16). | A phone and a desktop are held and lit differently; prices are the same everywhere. | Everything on the account. |
| 5 | Ten currencies: EUR (default), PLN, USD, GBP, CHF, CZK, SEK, NOK, DKK, UAH. The symbol stands where its users expect it; changing it changes no number, and an import into an account takes the guest's numbers as they are (17, 23, 35). | All have two decimal places, so no amount needs converting. | The full list of the world's currencies. |
| 6 | After a reset you log in with the new password; you are not signed in by the link (18). | The link alone opens nothing, and the password manager saves the new password at once. | Signing in at once. |
| 7 | A change and a reset both send "Your Szop password was changed" with "It wasn't me", which opens "Forgot password" (19, 33). | The owner of the address learns about a takeover and has the way back in hand. | No email. |
| 8 | The reset link works once, for 1 hour, and does not confirm an unconfirmed address (23). | An hour is enough to open an email; confirming stays one path. | 24 hours, as the verification link. |
| 9 | Every wrong password, wherever it is typed, counts towards one limit: after 10 within 15 minutes, no password is taken for the next 15 minutes; a right password before that starts the count again (38, 39). | A guesser cannot move from the login to the settings and start over. | A limit per form. |
| 10 | Deleting an account is immediate, after its password, in a dialog that lists what goes; a guest confirms without a password (20, 21). | It does what it says; there is no password to ask a guest for. | A grace period; an email with a link. |
| 11 | The cleanup runs every hour inside the API; an account not confirmed for 7 days goes too (23, 28). | Nothing new on AWS, and one instance cleans at a time. | A scheduled task outside the API ([ADR 0036](../decisions/0036-scalability-and-isolation.md), decision 9). |

### 1.4 Refinements against the conversation

What I add beyond what you decided:

1. **The second device goes to the login page.** Today a device whose session ended would quietly turn into a new, empty guest: the lists look gone. Instead it opens "Log in" with "You were logged out. Log in again.", in the look of the page's other messages. The same happens in the other tabs of a browser when one of them logs out. No mockup shows this line, so your approval of part 1 is the consent to it as text.
2. **A reset lifts the block.** Whoever tried ten times and then set a new password from the email can log in at once, not after 15 minutes. The link proved the address is theirs. An address that was never confirmed is still asked to confirm. A reset and a change also cancel every other reset link sent before, so an old email opens nothing.
3. **The 15 minutes run in full from the tenth wrong password.** Today they run from the first one, so ten mistakes spread over 14 minutes block for one. A right password sets the count back to zero (39); once the block is on, only the 15 minutes or a reset by email end it.
4. **Sessions last 31 days instead of 30.** The database notes a visit at most once a day, so with 30 a guest could lose their lists after 29 days.
5. **The reset and the "Send the link again" of a registration share their limits,** as [LIM-4.4](../requirements/LIM-limits.md#lim-4) already says: 3 emails an hour for one address. Past that the page answers as always and nothing arrives, so the answer reveals nothing.
6. **The rule for errors of fields:** clearing a field clears its error, and an empty field is judged when the form is sent.
7. **The cleanup also removes ended sessions and links that expired,** which nobody can use. It keeps a guest whose lists an account has not decided about yet ("Import your lists?"), for as long as that login lasts.
8. **The guest text, for your last look** (27); the links are in bold:

   > **You're using Szop as a guest**
   >
   > No account needed. Only this browser can open your lists: you won't see them on other devices, and clearing cookies cuts you off from them.
   >
   > If you don't open Szop for 30 days, everything you made here is deleted. You can also delete it yourself in **Settings**.
   >
   > Create an account to keep it all and use it on every device.
   >
   > [Create account]

### 1.5 Acceptance criteria

1. **Whole:** [ACC-3.3, 3.4, 3.6 to 3.10, 3.13, 3.14](../requirements/ACC-accounts-and-guest-mode.md#acc-3); [ACC-5.1 to 5.5](../requirements/ACC-accounts-and-guest-mode.md#acc-5); [ACC-6.1, 6.2](../requirements/ACC-accounts-and-guest-mode.md#acc-6); [ACC-7.2, 7.3](../requirements/ACC-accounts-and-guest-mode.md#acc-7); [ACC-8.1](../requirements/ACC-accounts-and-guest-mode.md#acc-8); [ITM-1.3](../requirements/ITM-list-items.md#itm-1); [LIM-4.3, 4.4, 4.9, 4.11, 4.12](../requirements/LIM-limits.md#lim-4); [APR-1.1](../requirements/APR-appearance.md#apr-1) and [APR-2.1](../requirements/APR-appearance.md#apr-2), whose place changes from the menu to settings.
2. **New:** ACC-3.13 (the email after a change), ACC-3.14 (a reset does not confirm), ACC-5.5 (a guest's settings), ACC-7.3 (the information and the guest's own deletion), LIM-4.12 (one limit for wrong passwords). **Dropped:** ACC-7.1, the 3-day tier.
3. **Not here:** [ACC-6.3](../requirements/ACC-accounts-and-guest-mode.md#acc-6), shared lists, in [PH-32](../roadmap.md#ph-32-sharing).
4. **Outside the requirements:** the login page's "You were logged out" (1.4 point 1); [OP-162](https://github.com/luiki-dev/szop/issues/499); [OP-166](https://github.com/luiki-dev/szop/issues/503); bug [#284](https://github.com/luiki-dev/szop/issues/284).

### 1.6 How the owner validates

1. **Local, about 25 minutes** (the emails are in Mailpit):
   1. As a new guest: the panel is open, folds with the first list, opens from ⓘ. In Settings pick PLN and see the prices on the list, in the haul and in a product's form. "Delete my data" and land on an empty Lists.
   2. Register, log in on a second browser too. Change the password in one; the other lands on "Log in" at its next step.
   3. "Forgot password?" on the login page, the link from the email, a new password, log in. Open the same link again: "Link not valid".
   4. Type a wrong password ten times, in the login of one browser and in the settings of another, with no right one in between, which would start the count again: the eleventh is refused for 15 minutes, a right one too.
   5. Delete the account; its login no longer works.
   6. The cleanup: I move a guest's and an unconfirmed account's dates in the local database, you restart the API and see them gone, and a guest one day younger stay.
2. **AWS, about 10 minutes, on an Android phone:** the reset from a real email, the settings, the guest panel.
3. **A step only you can take before the merge:** run the `e2e-baselines` workflow on the branch, since the menu and every guest screen change on the pictures; I then check them and commit.
4. **Checked by hand:** the three emails in a real mail program ([ACC-3.3](../requirements/ACC-accounts-and-guest-mode.md#acc-3), [ACC-3.10](../requirements/ACC-accounts-and-guest-mode.md#acc-3), [ACC-3.13](../requirements/ACC-accounts-and-guest-mode.md#acc-3)), on AWS; a password manager on Android offering and saving the new password after a change and a reset ([ACC-3.6](../requirements/ACC-accounts-and-guest-mode.md#acc-3)), on AWS; the panel with a screen reader ([ACC-7.3](../requirements/ACC-accounts-and-guest-mode.md#acc-7)), local.

### 1.7 How it is built, time and risks

1. **Method and models:** 15 tasks in three groups: the server (1 to 7), the web (8 to 12), the end (13 to 15). Subagents on Sonnet 5.5; Opus 5.5 for the reset (4), the account's routes (5) and the cleanup (7), since a mistake there opens an account or deletes the wrong data. The whole-branch review on Opus 5.5.
2. **Review level: `critical`,** for passwords, a job that deletes, and a new column.
3. **Mutation testing: yes,** one narrow run (task 15) on the files left from PH-18b and the new server files.
4. **Time:** 6 to 8 five-hour windows. When it runs late, the mutation run of the PH-18b files goes first, back to an open point; nothing else can be cut without a criterion.
5. **Weekly limit:** 🟢 on track: about 35 to 45% of a week, and yours is reset on 2026-12-24 in the evening, doubled until 2026-12-28.
6. **Risks:**
   1. **Someone who knows your address can block your password for 15 minutes** by typing ten wrong ones, and can do it again after each 15 minutes. True for the login already; now it also covers changing the password and deleting the account. A reset lifts it, and devices already logged in keep working.
   2. The cleanup deletes for good. Its tests pin who stays as well as who goes, and it logs how many went.
   3. `formatPrice` is called in about 20 places; TypeScript makes each one name the currency.
7. **Lenses:**
   1. Does it need building: Better Auth covers the reset link, its expiry and the logout of the sessions; the settings routes are ours, since the library's would open more than the page needs. No new dependency.
   2. Cost: nothing new on AWS; a few more emails, under the same cap.
   3. Data migration: one column with a default; every existing workspace gets euro.
   4. Future debt: with sharing ([PH-32](../roadmap.md#ph-32-sharing)) a list must carry its owner's currency, since today it is read from your own workspace.

## 2. Design

### 2.1 Data model

1. **Migration 0010:** `workspaces.currency text NOT NULL DEFAULT 'EUR'`, `CHECK (currency ~ '^[A-Z]{3}$')`. The check holds the shape only, so more currencies ([OP-185](https://github.com/luiki-dev/szop/issues/581)) need no migration; the list is Zod's.
2. **No `last_active_at`.** `architecture.md` plans one, but the session already slides: a request with a session older than a day moves `sessions.expires_at` to now + `expiresIn`. A guest without an unexpired session cannot be opened by anyone, so "inactive" is "has no session with `expires_at` in the future".
3. **`expiresIn` is 31 days** (`(guestRetentionDays + 1) * day`, `guestRetentionDays = 30` exported from `auth/auth.ts`): `updateAge` is a day, so the last opening may be up to a day later than what the row says.
4. The currency goes along when a guest's workspace becomes the new account's (same row), and an import into an existing account leaves that account's currency.

### 2.2 Shared contracts (`packages/shared/src`)

1. **`currencies.ts`:** `currencies`, a readonly array in the settings' order of `{ code, name, prefix, suffix }`; `CurrencyCode`; `currencySchema`; `defaultCurrency = "EUR"`; `updateWorkspaceSchema = z.strictObject({ currency: currencySchema })`. The space in an affix is a no-break space (U+00A0), so a price never splits across lines:

   | Code | Name | Prefix | Suffix | Example |
   |---|---|---|---|---|
   | EUR | Euro | `€` | | `€2.50` |
   | PLN | Polish złoty | | ` zł` | `2.50 zł` |
   | USD | US dollar | `$` | | `$2.50` |
   | GBP | British pound | `£` | | `£2.50` |
   | CHF | Swiss franc | `CHF ` | | `CHF 2.50` |
   | CZK | Czech koruna | | ` Kč` | `2.50 Kč` |
   | SEK, NOK, DKK | Swedish krona, Norwegian krone, Danish krone | | ` kr` | `2.50 kr` |
   | UAH | Ukrainian hryvnia | | ` ₴` | `2.50 ₴` |

2. **`amounts.ts`:** `formatPrice(cents: number, currency: CurrencyCode): string`; `formatAmountInput` no longer goes through it.
3. **`catalog.ts`:** `catalogResponseSchema` gains `currency: currencySchema`. Every page that shows a price already loads the catalog before it opens, so no request is added and no price changes its symbol after the first draw.
4. **`accounts.ts`:** `newPasswordSchema` (the password of `registrationSchema`, taken out and reused), `forgotPasswordSchema {email}`, `resetPasswordSchema {token, password}`, `changePasswordSchema {currentPassword, newPassword}`, `deleteAccountSchema {password}`, `updateAccountSchema {displayName}`; strict objects. A password that is only checked is `z.string().min(1).max(128)`.
5. **New error codes:** `wrong_password`, `session_ended`; `invalid_token` for our own route.

### 2.3 API

`apps/api/src/password/routes.ts` (no session needed) and `apps/api/src/account/routes.ts` (behind `sessionHook`). Better Auth's allowlist in `auth/routes.ts` stays at its six endpoints: our routes call `auth.api` or the tables.

| Address | Does | Answers |
|---|---|---|
| `POST /api/password/forgot` `{email}` | The pattern of `registration/routes.ts`' resend, with the same two counters: per IP address 429, per email and over the email cap silent. Then `auth.api.requestPasswordReset`, **not waited for:** for a known address it also writes a row, and the time of the answer would tell. Its failure is only logged. | 204 [No Content] always; 429 [Too Many Requests]; 503 [Service Unavailable] with Redis down |
| `POST /api/password/reset/check` `{token}` | Added after the owner's hand check (log 4.3 point 62): whether the link still works, without using it up. | 204; 400 [Bad Request] `invalid_token` |
| `POST /api/password/reset` `{token, password}` | First `isBreached`, so a refused password does not spend the link; then `auth.api.resetPassword`; then the block is lifted (2.4). | 204; 400 [Bad Request] `password_breached` or `invalid_token` |
| `PATCH /api/account` `{displayName}` | Writes `users.name`. | 204 |
| `POST /api/account/password` `{currentPassword, newPassword}` | Checks the current password (2.4), then `isBreached`, then in one transaction writes the hash and deletes the account's other sessions and its reset links (2.4 point 6); then the email. **The current session's row stays,** since it holds the unanswered import question (`guest_user_id`); Better Auth's `changePassword` would replace it. | 204; 400 `wrong_password`, `password_breached`; 429; 503 |
| `POST /api/account/delete` `{password}` | Checks the password, `deleteUser` (from `import/repository.ts`) and the account's reset links in one transaction, clears the cookie. POST, since a DELETE with a body is not reliably forwarded. | 204; 400 `wrong_password`; 429; 503 |
| `DELETE /api/guest` | `deleteUser` for the guest, clears the cookie. Without a session there is nothing to delete, and no guest is made for it. | 204, also without a session |
| `PATCH /api/workspace` `{currency}` | `ownWorkspace` (creates it, as any first change), then the column. | 204; 401 [Unauthorized] without a session, on which the web signs in as a guest and repeats |
| `GET /api/catalog` | Adds `currency`; `EUR` without a workspace. | as today |

`/api/account…` answers 401 without a session and 404 [Not found] to a guest; `/api/guest` answers 404 to an account. A wrong password is 400, never 401, which the web reads as a lost session.

### 2.4 Passwords, limits and sessions

1. **The counter** `loginFailuresPerEmail` becomes `passwordFailuresPerEmail` (10 per 15 minutes), keyed by `emailSubject(secret, email)` with the account's own address. As the login does today, the try is taken **before** the check, so parallel guesses cannot pass the limit. `loginsPerIp` stays the login's, and no right password clears it: a guesser could log in to an own account between the guesses. What happens to the try afterwards:
   1. **The password was wrong:** the try stays, and `holdIfFull` runs (point 2).
   2. **The password was right:** `clear` (point 3), so the count starts from zero. At the login only an answer 200 [OK] says so. A 403 [Forbidden] does not: Better Auth also gives it before it looks at the password (a foreign origin or `callbackURL`), and clearing on it would let a guesser past the limit.
   3. **Anything else** (an error, a 403): the try is refunded, as today.
2. **The full block, `RateLimiter.holdIfFull(name, subject)`:** called once a password proved wrong, it sets the key's expiry to the whole window again when the count is at `max`, and does nothing otherwise. After the check and not when the try is taken, so a refused try does not move the end of the window. Only for this counter: the others keep their fixed window. A failure is logged, as a refund's.
3. **`RateLimiter.clear(name, subject)`** (a `DEL`): a right password clears `passwordFailuresPerEmail` (point 1); a failure is logged, as a refund's. A successful reset clears `passwordFailuresPerEmail` for the account, in `onPasswordReset`, which knows the user but not the request, and `loginsPerIp` for the request's IP address, in the route, which knows the request but not the user. Without the second the login would still be refused.
4. **One helper,** `checkPassword(request, reply, password)` in `account/routes.ts`, for the change and the deletion: the account's email from `users`, the counter with the three outcomes of point 1, `auth.api.verifyPassword`. A right password clears the count also when the request then fails for another reason, such as a breached new password.
5. **Better Auth's options:** `verification.storeIdentifier: "hashed"`, so whoever reads the table holds no working link ([ADR 0012](../decisions/0012-security-baseline.md), decision 9); `resetPasswordTokenExpiresIn: 3600`, `revokeSessionsOnPasswordReset: true`, `sendResetPassword` (sends nothing to a guest's generated address; the link is ours, `${origin}/reset-password?token=…`), `onPasswordReset` (clears the account's counter, deletes its other reset links, sends "Your Szop password was changed"). Neither marks the address as confirmed. Both send with `sendInBackground`, since Better Auth waits for the callback and the time of the answer would tell which accounts exist. `onPasswordReset` runs after the password is already written, so it catches and logs its own errors and never fails the reset.
6. **The other reset links:** `deleteResetLinks(db, userId)` in `password/reset-links.ts` deletes the `verifications` with that `value`: nothing but these links is stored there. Better Auth spends only the link that was used, and `verifications` has no foreign key to the user, so the reset, the change and the deletion each call it.
7. **An ended session says so.** When the cookie carries our signature (`sessionSubject` is not null) but no session, `sessionHook` and `GET /api/auth/get-session` answer 401 `session_ended` and clear the cookie; every other route (login, registration, `/api/password/…`, health) ignores the dead cookie.
   1. **The server cannot tell whose session it was,** and it need not be an account's: the demo's database is new at every start while the secret stays, so a guest who comes back has a dead cookie too. The browser knows: the marker `szop-account` in `localStorage` (`apps/web/src/api/account-marker.ts`) means "this browser had an account's session and nobody ended it here".
   2. **Who sets and removes it:** `getSession` sets it on an account's session. `forgetAccount()` removes it when the session ends on purpose: after a log out, a deletion and a reset, before anything else. On the pages for people without a session (login, registration, confirmation, forgotten and new password) `getSession` removes it when it finds no account's session.
   3. **With the marker,** any 401 but `guest_converted`, and a `getSession` on another page that finds no account's session, opens `/login?ended` with a full page load, so nothing stays in memory. No guest is signed in and the request is not repeated. The marker stays until the login page removes it, so requests running side by side all end there.
   4. **The other tabs:** the first answer clears the cookie they share, and a read without a cookie is a visitor's 200. So each tab listens for the `storage` event: the marker removed elsewhere opens `/login?ended` there too, except on the pages of point 2.
   5. **Without the marker,** or without a storage, the request is repeated once: the cookie is gone by then, so it is a visitor's request, and a write goes on as today.
   6. **Calls that end a session or start one:** `signOut` counts any 401 as done and never goes to `/login?ended`. `deleteAccount` counts one as done only after an earlier try in the same open dialog that got no answer; otherwise nothing was deleted and it opens `/login?ended`. `deleteGuest` counts one as done, except `guest_converted`: the lists are in the account then ([4.2](2026-12-23-PH-29-accounts-settings-cleanup/2026-12-23-PH-29-accounts-settings-cleanup.log.md#42-deviations) point 5). The login calls `getSession` first (it clears a dead cookie); there a `session_ended` is "no session" and the login goes on.

### 2.5 The cleanup (`apps/api/src/cleanup/cleanup.ts`)

1. **`cleanUp(db, now: Date): Promise<Cleaned | null>`,** `Cleaned = { guests, accounts, sessions, links }` (counts). One transaction; first `pg_try_advisory_xact_lock(cleanupLockKey)`, "Szop" in ASCII and then 2; without the lock it returns null. The lock ends with the transaction, so nothing can leave it behind.
2. **It deletes:** guests (`is_anonymous`) created over a day ago with no session that ends after `now`, neither their own nor an account's that remembers them in `guest_user_id` (converted ones too); accounts, never guests, with `emailVerified` false created over 7 days ago; sessions and `verifications` that ended before `now`. Workspaces, lists and the rest go by the foreign keys.
3. **The day's grace** covers a guest whose row is written a moment before its session.
4. **Two traps:** a login replaces the guest's cookie, so the guest's own session never slides again while the account may not have answered "Import your lists?" yet; without the `guest_user_id` condition the lists would vanish under the question. And every guest has `emailVerified` false, so without `is_anonymous` false the second rule would delete each guest after 7 days.
5. **`startCleanup({ db, log, now? }): () => Promise<void>`** runs once at the start and then every hour, never two at once in one process, logs the counts (info) or the error's name and code, or the message when there is no code (warn), and goes on to the next hour. The returned function stops it and waits for a running one. `server.ts` starts it after `listen` and awaits the stop before the pool closes.

### 2.6 What the user sees

The mockup holds the look and every text; here is what it does not say.

1. **Settings (`/settings`).** Cards in this order: for an account Account, Prices, This device, Delete account; for a guest Prices, This device, Your data as a guest. A visitor without data sees the guest's cards too. The colors and Handedness follow a change made in another tab (`storage` event, bug #284). The menu's footer keeps the rest of what it holds, with "Settings" above the account box. The card is a new house element, `Section` (`components/ui/section.tsx`: a title, then content, `bg-card`, `rounded-surface`, the column's width).
2. **Saving.** The currency shows at once and goes back with a toast when the save fails; the name's Save is busy while it waits, then the toast "Name saved."; an unchanged or empty name is judged on Save. Leaving the page asks nothing.
3. **Changing the password.** `FormWindow`; `autocomplete` `current-password` and `new-password`, and a hidden `username` field with the email for password managers.
4. **After a deletion and after a log out** the same function runs: no answer of the account stays in memory, Lists is empty and the guest's panel is open; a deletion adds its toast.
5. **The guest's panel.** `aria-expanded` and `aria-controls` on the icon ("About guest mode"), the panel a `region` named by its title, not a dialog; ✕ gives the focus back to the icon. It is not shown to an account, on the pages of the login and registration, or on a phone on a list's own screen. State: `choice` null, open or folded; null means "open while the browser has no data". A move to another path or a running change sets it to folded; the navigation after a deletion or a log out sets it back to null. "No data" is `hasWorkspace` false, so choosing a currency counts as a change; `choice` lives in memory only, so a reload starts from null.
6. **Pages:** `/forgot-password`, `/forgot-password/sent`, `/reset-password`, in the chunk of the registration pages. The email travels between them in the navigation's state, never in the address; `/forgot-password/sent` opened without it goes to `/forgot-password`. The token is taken out of the address at once, as `/verify` does. All three work for someone logged in too, since "It wasn't me" may be opened there; a successful reset calls `forgetAccount()` and empties the query cache, then opens `/login?reset`; the server leaves the cookie, which may be a guest's or another account's.
7. **The login page's messages:** `?reset` "Your password was changed. Log in with the new one.", `?ended` "You were logged out. Log in again."
8. **The errors' rule** (1.4 point 6) covers the login, the registration, "Send the link again", the three new pages and the windows of the settings.
9. **The third email,** "You already have a Szop account", keeps its text and offers both links, "Log in" and "Forgot password".

### 2.7 Tests

1. **API:** integration tests on the real database and Redis, as today; the clock is `cleanUp`'s `now` and rows with moved dates; the hourly schedule with Vitest's fake timers; two `cleanUp` at once on two connections.
2. **Web:** component tests with the mock server; **end to end:** one file per flow (task 13).
3. **Criteria's IDs** start the test names.

### 2.8 Living docs

`architecture.md` (activity tracking and cleanup, the passwords' flow, the data model, the limits), `threat-model.md` (the reset link, the deletion, the block by a stranger, the count a right password clears), `visual-design.md` (`Section`, the guest's panel, the menu's footer, the errors' rule in "Forms and focus"), `stack-overview.md` and `tools/better-auth.md` (31 days, the reset), `tools/redis.md` (the counter's name), the requirements and the roadmap. The ADR at the end notes that it supersedes [ADR 0003](../decisions/0003-abuse-protection.md)'s decision 4.

## 3. Plan and progress

**Approval of part 1:** ✅ approved by the owner on 2026-12-24, with one correction, carried into 1.3 point 9, 1.4 point 3, 1.6 and 2.4: a right password sets the count of wrong ones back to zero.

### 3.1 Review Focus

What the spec implies and a task's own cases would most likely miss; each has its test in the task named:

1. **The same address typed differently:** `ALA@Example.com` at the login and the account's own row in settings must share one counter (task 5).
2. **A dead cookie on every kind of request:** a read, a write, a reload, and the login itself, which must still work; an account's and a guest's, which must not land on the login page; a second open tab, whose cookie the first one's answer cleared (task 6).
3. **A second click or a second tab on a deletion:** the second request finds no session; the page treats it as done, not as an error (task 10).
4. **The longest prices:** `CHF 999999.99` and `999999.99 zł` in an item's row, the haul's bar and the price field on a 360 px phone (tasks 9 and 13).
5. **Who must survive the cleanup:** a guest who opened Szop 30 days ago less an hour, a guest created a minute ago with no session yet, a confirmed account with no session at all, an unconfirmed one of six days, a guest of eight days with a session, a guest whose own session ended while an account still has the import question open (task 7).

### 3.2 Rules for every task

1. An implementer reads `CLAUDE.md` and its task's section, and runs `graphify query` before exploring code. A UI task also reads sections 6 and 7 of `visual-design.md` and opens the mockup's sections it names.
2. Every step list ends with the same two steps, not repeated: the touched package's `typecheck`, `lint` and tests pass; commit and push, with the boxes ticked and part 4 updated.
3. Test names start with the criterion's ID where one applies.
4. Tasks 6 and 8 to 12 also run the end-to-end tests their change can reach (`pnpm test:e2e tests/<file>`), except the screenshots, and repair what they broke: a browser test never stays red until task 13.

### 3.3 Tasks

### Task 1: the shared contracts

- **Files:** Create `packages/shared/src/currencies.ts`. Modify `packages/shared/src/{accounts,catalog,index}.ts`, the catalog literals in tests (`apps/web/src/test/catalog.ts` and the five test files with `timesListed:`), `apps/api/src/catalog/routes.ts` (answers `defaultCurrency` until task 2) and `routes.test.ts` beside it, which compares the whole answer. Test `packages/shared/src/{currencies,accounts}.test.ts`.
- **Interfaces:** produces 2.2 points 1, 3 and 4. `formatPrice` stays as it is until task 9.
- **Steps:**
  - [x] `currencies.test.ts`, ACC-5.2: the codes in the order of 2.2; `currencySchema` refuses `JPY`, `eur` and an empty text; `defaultCurrency` is `EUR` (ACC-5.4); no currency has both affixes, and each affix's space is U+00A0.
  - [x] `accounts.test.ts`, ACC-3.7: `resetPasswordSchema` and `changePasswordSchema` refuse 14 and 129 characters and take 15 and 128 with the registration's messages; each schema refuses an extra field; ACC-6.1: `deleteAccountSchema` refuses an empty password.
  - [x] The code; the fixtures and the API's placeholder.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.2.
- **Decided before the start:** nothing beyond 2.2.
- **Record:** ce511585..7ddf7830; Sonnet 5.6; no fix round; ✅ approved. Findings: 4.3 points 1 to 3. Task 2 tests `updateWorkspaceSchema` through its route (point 1), task 5 the limits of a checked password (point 2).

### Task 2: migration 0010 and the currency in the API

- **Files:** Create `apps/api/src/account/routes.ts`, `apps/api/drizzle/0010_*.sql` (`pnpm --filter @szop/api db:generate`). Modify `apps/api/src/db/schema.ts`, `apps/api/src/catalog/routes.ts`, `apps/api/src/app.ts`. Test `apps/api/src/account/routes.test.ts`, `apps/api/src/catalog/routes.test.ts`, `apps/api/src/import/routes.test.ts`, the test of the registration's guest data.
- **Interfaces:** consumes `updateWorkspaceSchema`, `defaultCurrency`. Produces `accountRoutes` (a plugin with the options of the other route plugins), `PATCH /api/workspace`, `currency` in `GET /api/catalog`.
- **Steps:**
  - [x] ACC-5.4: a visitor's and a new guest's catalog answers `EUR`. ACC-5.2: after `PATCH {currency: "PLN"}` it answers `PLN`; `JPY` is 400. ACC-5.5: a guest without a workspace gets one with the currency; without a session 401 and no workspace. Another user's workspace is untouched.
  - [x] ACC-5.3: an item's and a product's price read the same number after the change.
  - [x] ACC-5.2: a guest with `PLN` who registers and confirms keeps `PLN`; an import into an account with `EUR` leaves `EUR`.
  - [x] The migration, read before the commit; the route; the catalog's answer.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.1 points 1 and 4; 2.3 (the last two rows); `docs/development/tools/drizzle.md`, "Hand-edited migrations" and "Migrations and rolling deploys"; `apps/api/src/access/workspace.ts` (`ownWorkspace`); `apps/api/src/auth/verify.test.ts` for the registration's guest data.
- **Decided before the start:**
  1. `PATCH {currency: "PLN", name: "x"}` is 400 [Bad Request] and changes nothing (4.3 point 1).
  2. Task 1 left `defaultCurrency` in the catalog's answer, marked `shortcut:`; the column replaces it and the mark goes.
  3. The route sits behind `sessionHook`, like the other routes of a workspace; the `/api/account…` and `/api/guest` routes come in task 5, not here.
- **Record:** 538e60f0..49d6afce; Sonnet 5.6; no fix round; ✅ approved. Beyond the file list: `catalog/repository.ts` (`readCurrency`). `PATCH /api/workspace` is in the new `account/routes.ts`, `accountRoutes`, whose hook is `sessionHook`. Findings: 4.3 points 4 to 7; task 5 fixes the first three.

### Task 3: one limit for wrong passwords

- **Files:** Modify `apps/api/src/limits/{limits,limiter}.ts`, `apps/api/src/auth/routes.ts`, `e2e/start-server.ts`. Test `apps/api/src/limits/{limits,limiter}.test.ts`, the login's limit tests.
- **Interfaces:** produces `passwordFailuresPerEmail` (renamed), `RateLimiter.clear` and `RateLimiter.holdIfFull`, both `(name: CounterName, subject: string): Promise<void>`.
- **Steps:**
  - [x] LIM-4.12: with `max` 3 and a window of 2 s, a try at 0 s and two at 1.5 s, each followed by `holdIfFull`: the next one, right after, is refused with a wait above 1500 ms, and `holdIfFull` below `max` leaves the window as it was. Without `holdIfFull` the same tries wait at most 500 ms, the rest of the window from the first one.
  - [x] LIM-4.12, `limiter.test.ts`: a refund after the last allowed try frees one try; a refused try does not move the window's end.
  - [x] LIM-4.12, the login, each try from a new IP address: after nine wrong passwords a right one logs in, then ten wrong ones are all checked (401 [Unauthorized]) and the next try is 429 [Too Many Requests]. After ten wrong ones a right one is 429 and clears nothing. After nine wrong ones and a 403 (the right password of an unconfirmed address) one wrong one is checked and the next is 429: a 403 gives only its own try back.
  - [x] LIM-4.3: a right password does not clear `loginsPerIp`: ten logins from one address, right or wrong, then 429.
  - [x] `clear` lets the next try through; on a missing key it does nothing.
  - [x] The two scripts; the login calls `holdIfFull` for this counter on a 401 and `clear` on a 200; the rename; `git grep loginFailuresPerEmail` finds only frozen documents.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.4 points 1 to 3; [LIM-4](../requirements/LIM-limits.md#lim-4); `docs/development/testing.md`; `apps/api/src/limits/limiter.ts` and `apps/api/src/auth/routes.ts`, whole; `apps/api/src/auth/sign-in.test.ts`, the cases of LIM-4.3 and LIM-4.11.
- **Decided before the start:**
  1. Exactly one of the three outcomes of 2.4 point 1 runs for each try: a 200 [OK] clears and does not refund as well, since a refund after the `DEL` would touch a count that started anew.
  2. Existing cases that expect the old rule (a right password only gives its own try back) change with it; name each of them in the report.
  3. `clear` and `holdIfFull` that fail are logged as a refund's failure and the login's answer stays as it was; one case for each, beside LIM-4.11's.
  4. The end-to-end start (`e2e/start-server.ts`) only gets the new name; its numbers stay.
- **Record:** 39d3ceab..94f3e58b; Sonnet 5.6; no fix round; ✅ approved. The case "9 wrong, one right" of LIM-4.3 is replaced by its LIM-4.12 version. Findings: 4.3 points 8 and 9; task 4 fixes both.

### Task 4: the reset by email

- **Files:** Create `apps/api/src/password/{routes,reset-links}.ts`. Modify `apps/api/src/auth/auth.ts`, `apps/api/src/email/templates.ts`, `apps/api/src/app.ts`, and the other callers of `createAuth`: `apps/api/src/auth/cli.ts`, `apps/api/src/auth/{routes,session}.test.ts`, `apps/api/src/limits/subjects.test.ts`. Test `apps/api/src/password/routes.test.ts`, `apps/api/src/email/templates.test.ts`.
- **Interfaces:** consumes `forgotPasswordSchema`, `resetPasswordSchema`, `clear`. Produces `passwordRoutes`; `resetPasswordEmail(link)`, `passwordChangedEmail(forgotLink)`, `existingAccountEmail(loginLink, forgotLink)`; `deleteResetLinks(db, userId)`; `createAuth` gains `limiter`.
- **Steps:**
  - [x] `templates.test.ts`: the subjects, texts and links of the mockup's `#emails`, in the HTML and in the plain text; ACC-3.10: the "already have an account" email holds both links.
  - [x] ACC-3.3: request, link `/reset-password?token=…`, new password, login with it; the old one is refused. ACC-3.4: the same status, body and headers for a known, an unknown, an unconfirmed and a guest's generated address, and no email for the unknown and the guest's; with a sender that never finishes, the answer still comes.
  - [x] ACC-3.9: the second use of a link and one an hour old answer 400 `invalid_token`. ACC-3.7: a breached password answers `password_breached` and the same link still works. Of two links sent, using one makes the other `invalid_token`; another account's link still works.
  - [x] ACC-3.8: two sessions of the account are gone after the reset, another account's stays. ACC-3.13: one email to the account after a reset. ACC-3.14: an unconfirmed account's login after the reset asks to confirm.
  - [x] LIM-4.4, 4.9: the sixth request from one address in an hour is 429; the fourth for one email is 204 without an email, resends counted in. LIM-4.11: Redis down is 503. LIM-4.12: after ten wrong passwords and a reset, the login works at once; with `clear`, the deletion of the links or the sender failing the reset still answers 204, with a line in the log.
  - [x] `POST /api/auth/request-password-reset`, `POST /api/auth/reset-password` and `GET /api/auth/reset-password/x` stay 404 [Not found].
  - [x] No email address and no token in the log.
- **Method and model:** subagent, Opus 5.5: whoever gets this wrong hands out accounts.
- **Read:** 3.2; 2.3 (the first two rows); 2.4 points 3, 5 and 6; 2.6 point 9; the mockup's `#emails`; `docs/development/tools/better-auth.md`; `docs/development/testing.md`; `apps/api/src/registration/routes.ts` and its test, the pattern to follow; `apps/api/src/auth/{auth,breach}.ts`; `apps/api/src/email/{background,templates}.ts`; Better Auth's `dist/api/routes/password.mjs` and `dist/utils/password.mjs`.
- **Decided before the start:**
  1. Two fixes from task 3, in a commit of their own (4.3 points 8 and 9): the margin in `limiter.test.ts`, and the text "Limit update failed" for a refund, a clear and a hold that fail, also in this task's own code.
  2. A guest is known by `isAnonymous` on the user, not by the look of the address.
  3. The reset answers `invalid_token` for Better Auth's `INVALID_TOKEN` and also for its `USER_NOT_FOUND` (a link whose account is gone); any other error stays an error and is not turned into a 400 [Bad Request].
  4. `isBreached` gets the app's `breachFetch`, as the registration does, so no test asks the real service.
  5. Two requests with the same link at the same time: one is 204 [No Content], the other `invalid_token`; one case.
  6. The email and the clearing in `onPasswordReset` do not depend on each other: when one fails, the others still run.
- **Record:** 17c55cf2..8626c9d2; Opus 5.6; one fix round; ✅ approved. Findings: 4.3 points 10 to 16; 12 waits for the whole-branch review. Whoever turns on a Better Auth feature that stores the user's ID in `verifications` (its confirmation of a deletion, magic links, codes by email) must look at `deleteResetLinks` again.

### Task 5: the account's name, password and deletion

- **Files:** Modify `apps/api/src/account/routes.ts`, `apps/api/src/import/repository.ts` (only if `deleteUser` has to move). Test `apps/api/src/account/routes.test.ts`.
- **Interfaces:** consumes the schemas of task 1, `passwordFailuresPerEmail`, `holdIfFull`, `clear`, `deleteResetLinks`, `passwordChangedEmail`. Produces the four `/api/account…` and `/api/guest` routes of 2.3.
- **Steps:**
  - [x] ACC-5.1: the new name is in `get-session`; an empty one and 51 characters are 400; a guest gets 404, no session 401.
  - [x] ACC-3.6: the new password logs in, the old one does not; a wrong current one is 400 `wrong_password` and changes nothing; ACC-3.7: 14 characters and a breached one are refused.
  - [x] ACC-3.8: the account's second session is gone, the current one works, and its unanswered import question is still there. ACC-3.13: one email. A reset link sent before the change answers `invalid_token` after it.
  - [x] ACC-6.1: a wrong or a missing password deletes nothing. ACC-6.2: after the deletion no row in any table refers to the user (read the tables from the schema, so a later table is covered; `verifications.value` counts too), the cookie is cleared, the login answers as for an unknown address, another account's data stays.
  - [x] ACC-7.3: `DELETE /api/guest` removes the guest and its lists; an account gets 404 and keeps everything; without a session 204, and no user is created.
  - [x] LIM-4.12: four wrong passwords at the login (typed `ALA@Example.com`), three at the change and three at the deletion, with no right one in between: the next try is 429 at all three, a right password too. After nine wrong ones a right current password with a breached new one is 400 `password_breached`, and ten more wrong ones are checked before the 429. Twenty parallel wrong tries: ten are checked. LIM-4.11: Redis down is 503 and nothing changes.
- **Method and model:** subagent, Opus 5.5: it deletes accounts and changes passwords.
- **Read:** 3.2; 2.3; 2.4 points 1 to 6; 2.6 point 9; `docs/development/testing.md`; `docs/development/tools/better-auth.md`; `apps/api/src/password/{routes,reset-links}.ts` and the test, the pattern to follow; `apps/api/src/auth/{auth,session,routes}.ts`; `apps/api/src/import/repository.ts` (`findImportGuest` with its lock, `deleteUser`); `apps/api/src/app.ts`; Better Auth's `dist/api/routes/password.mjs` (`verifyPassword`), `dist/utils/password.mjs` and `dist/api/routes/sign-out.mjs`.
- **Decided before the start:** 
  1. A checked password of 129 characters and an empty `currentPassword` are 400 [Bad Request] at both routes and take no try from the limit (4.3 point 2).
  2. Three fixes from task 2, in a commit of their own (4.3 points 4 to 6): the ACC-5.2 case in `import/routes.test.ts` gives the account `USD` and the guest `PLN` and checks that both requests answer 204 [No Content]; `db/schema.test.ts` gets a case for `workspaces_currency_check` (`pln` is refused); the summary of `catalog/repository.ts` is wrapped at 80 characters.
  3. Only Better Auth's `INVALID_PASSWORD` is a wrong password. Any other error of the check gives the try back and stays an error.
  4. The new password is hashed with Better Auth's own hasher from the instance's context, so the tests' fast one counts too.
  5. **The cookie is cleared by one helper in `auth/session.ts`,** through Better Auth's sign-out, so its attributes are never written twice; task 6 uses it too. `sessionHook` may have put a renewed cookie on the same answer: only the cleared one may leave. One case with a session old enough to be renewed.
  6. **A reset during the change wins.** Between the check of the current password and the write the breach check asks an outside service, which can take seconds. So the transaction first locks the account's row in `users` and looks whether its own session is still there; when a reset or another change ended it, the answer is 401 [Unauthorized] and nothing changes. The account's row and not the session's, or two changes at once would wait for each other. One case, with a breach service that ends the session before it answers.
  7. A login with the old password in the moment of the change can outlive it, as with the reset (4.3 point 13): accepted, no code.
- **Record:** 2fa2d703..6da05456; Opus 5.6; no fix round; ✅ approved. `endSession` in `auth/session.ts` clears the cookie. Decisions: 4.1 points 16 to 18. Findings: 4.3 point 17; task 6 fixes it. An import running while the same account is deleted answers 500 [Internal Server Error] and changes nothing, which is fine: there is nobody left to tell.

### Task 6: a session that ended says so

- **Files:** Create `apps/web/src/api/account-marker.ts`. Modify `apps/api/src/auth/{session,routes}.ts`, `apps/web/src/api/{client,auth}.ts`, `apps/web/src/main.tsx` (the `storage` listener), `apps/web/src/shell/account-box.tsx` (the log out), `apps/web/src/registration/login-page.tsx`. Test beside each.
- **Interfaces:** consumes `sessionSubject`. Produces the 401 `session_ended`, the marker `szop-account` with `forgetAccount(): void`, and `/login?ended`, all of 2.4 point 7.
- **Steps:**
  - [x] API, ACC-3.8: with the cookie of a deleted session, `GET /api/lists`, `POST /api/lists` and `GET /api/auth/get-session` answer 401 `session_ended` and clear the cookie; the login, the resend, `/api/password/forgot` and `/api/health` work with it. No cookie and a cookie with a foreign signature are a visitor, as today.
  - [x] Web, with the marker: `session_ended` on a read, on a write and on the first `getSession`, and a write's 401 without a code, open `/login?ended`, two requests at once too; no guest is signed in and the write is not repeated. Without the marker, and with a `localStorage` that throws: the read answers as a visitor's, the write signs in as a guest and is sent once; the login page does not open.
  - [x] Web: the marker is set by an account's session; on the login page it is removed when there is none, and a login with a dead cookie goes through. After a log out it is gone and `/login?ended` does not open, also when the log out answers 401. The page shows "You were logged out. Log in again." with `role="status"`.
  - [x] Web, another tab: a `storage` event that removes the marker opens `/login?ended`; not on the login, registration and password pages, not for another key, and not for a marker that is set.
  - [x] The existing tests of a lost session: each either has no cookie (stays) or a dead one (changes to the new answer), listed in the report.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 1.4 point 1; 2.4 point 7; `docs/development/testing.md`; [ADR 0081](../decisions/0081-login-and-logout-phase-details.md)'s "Settled while building" point 6 (why the login asks `get-session` first); `apps/api/src/auth/{session,routes}.ts` and `apps/api/src/limits/subjects.ts` (`sessionSubject`); Better Auth's `dist/api/routes/session.mjs` (what a dead cookie gets); `apps/web/src/api/{client,auth}.ts`, above all `failure`, `guestSignIn` and `withSession`; `apps/web/src/shell/{use-session.ts,account-box.tsx}`; `apps/web/src/registration/login-page.tsx`; `apps/web/src/routes.tsx`.
- **Decided before the start:** 
  1. **Better Auth already clears a dead cookie on `getSession`,** and `sessionHook` passes that cookie on. So the API only adds the 401 [Unauthorized]; the secret comes from `auth.options`, and the hook's callers do not change. Task 5's `endSession` is not needed here.
  2. **Only a missing session is `session_ended`.** A database that fails stays 500 [Internal Server Error], or an outage would log everybody out; one case.
  3. **One place in the web opens `/login?ended`:** `failure`, beside `guest_converted`, for every 401 with the marker. `withSession` must ask for the marker before it signs in as a guest.
  4. **The repeat of a read without the marker is one helper** that the reads in `client.ts` share, not a copy in each. A write needs none: it signs in as a guest and repeats as today.
  5. `guestSignIn`'s own `get-session` takes `session_ended` as "no session". The registration calls it directly.
  6. One fix from task 5, in a commit of its own: 4.3 point 17.
- **Record:** 747a42f0..48b8dc3e; Sonnet 5.6; no fix round; ✅ approved. `account-marker.ts` also has `hasAccount`, `onVisitorPage` and `openEndedLogin`; `failure` in `client.ts` opens the login page for every 401 with the marker, so a call that means something else by a 401 looks at the status before it calls `failure`, as `signOut` does. Decisions: 4.1 points 19 to 21. Findings: 4.3 points 18 to 21; task 10 fixes 20, task 13 tests 21.

### Task 7: the cleanup

- **Files:** Create `apps/api/src/cleanup/cleanup.ts`. Modify `apps/api/src/auth/auth.ts` (31 days), `apps/api/src/server.ts`. Test `apps/api/src/cleanup/cleanup.test.ts`, the session length's test.
- **Interfaces:** produces `cleanUp`, `Cleaned`, `cleanupLockKey`, `startCleanup` (2.5), `guestRetentionDays`.
- **Steps:**
  - [x] ACC-7.2: a guest whose session ended goes with the workspace, lists, items, templates and saved orders; so does a converted one. One with a valid session stays, also at eight days old, and so does one created a minute ago without any. A guest whose own session ended stays with the lists while an account's valid session has them in `guest_user_id`, and goes once that one has ended too; the account stays.
  - [x] ACC-7.2: a guest who opened the app (a `GET /api/lists` with the row moved 2 days back) has a session until 31 days from now; `cleanUp` 30 days later leaves them, 31 days and a minute later deletes them.
  - [x] ACC-8.1: an unconfirmed account of 7 days and a minute goes, one of 6 days stays, a confirmed one without a session stays.
  - [x] Ended sessions and expired verifications go, valid ones stay.
  - [x] ADR 0036, decision 9: while another connection holds the lock, `cleanUp` returns null and deletes nothing; two at once: one counts the rows, the other returns null or zeros.
  - [x] `startCleanup` with fake timers: runs at once and after each hour; a run that throws logs a warning without the query's parameters and the next hour runs; the stop waits for a running one and starts no other.
  - [x] `server.ts`, by hand: the log line at the start; Ctrl+C ends within the deadline.
- **Method and model:** subagent, Opus 5.5: it deletes for good, with nobody watching.
- **Read:** 3.2; 2.1 points 2 and 3; 2.5; 3.1 point 5; `docs/development/testing.md`; [ADR 0036](../decisions/0036-scalability-and-isolation.md), decision 9; `apps/api/src/db/migration-lock.ts` and its test; `apps/api/src/db/auth-schema.ts`; `apps/api/src/server.ts` and `shutdown.ts`; `apps/api/src/import/repository.ts` (`deleteUser`); `apps/api/src/test/{database,guest-then-account,workspaces}.ts`.
- **Decided before the start:** 
  1. **`guest_user_id` is often null,** and `NOT IN` over a list with a null is never true, so the cleanup would delete nobody and say nothing. Use `NOT EXISTS`.
  2. **`is_anonymous` may be null in the schema.** Such a row is neither a guest nor an account here and stays: when unsure, the cleanup keeps.
  3. **The conditions are in the `DELETE` itself,** not in a list of IDs read before it: PostgreSQL then checks an account again that is being confirmed at that moment. One case holds a confirmation open while `cleanUp` runs.
  4. **No index on `expires_at`:** one scan an hour of small tables needs none.
  5. **The stop in `server.ts` runs after `app.close()` and before the pool's `end()`,** and a signal that comes before `listen` finds nothing to stop.
- **Record:** `eb826b47..4f52f7f3` (without the spec's commit `62201c2f`); Opus 5.6; 1 fix round; ✅ approved. Findings: 4.3 points 22 to 24; decided alone: 4.1 points 22 and 23, 4.2 point 3. Accepted, not tested: a guest who logs in at the last moment of a 31-day session while the cleanup deletes that guest loses the lists; a deadlock with a request that deletes the same rows ends one of the two (the cleanup runs again in an hour, a request answers 500 [Internal Server Error]).

### Task 8: the settings page, with the colors and Handedness

- **Files:** Create `apps/web/src/settings/settings-page.tsx`, `apps/web/src/settings/device-card.tsx`, `apps/web/src/components/ui/section.tsx`. Modify `apps/web/src/routes.tsx`, `apps/web/src/shell/{menu.tsx,color-scheme.ts,color-scheme-control.tsx,handedness.ts,handedness-control.tsx}`, `apps/web/src/design/design-page.tsx`, and the end-to-end tests that reached the colors or Handedness through the menu (`e2e/tests/{shell,items,categories-orders}.spec.ts` at least). Test beside each.
- **Interfaces:** produces `SettingsPage` (route `settings`, the session and the catalog prefetched), `Section({ title, children })`, `useColorScheme(): [ColorScheme, (next: ColorScheme) => void]`.
- **Steps:**
  - [x] The menu has "Settings" above the account box for a guest and an account, marked as the current page on `/settings`, and no color scheme or Handedness.
  - [x] APR-1.1, APR-2.1, ACC-5.5: "This device" offers both, saved at once, for a guest too.
  - [x] Bug #284: a `storage` event for either key changes the page's colors or side and the control's choice; an event for another key, or a cleared storage, falls back as a first visit does.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.6 point 1; sections 6 and 7 of `docs/architecture/visual-design.md`; the mockup's `#page` and `#menu`; bug [#284](https://github.com/luiki-dev/szop/issues/284); `docs/development/testing.md`; `apps/web/src/components/ui/{card,radio-group,skeleton}.tsx`; `apps/web/src/routes.tsx` (`prefetch`, `session`, `catalog`, and how `units` uses them); `apps/web/src/shell/use-session.ts`; `apps/web/src/main.tsx`.
- **Decided before the start:** 
  1. **`Section` stands beside `Card`, it is no variant of it:** a `Card` is a page's one centered box, a `Section` one of several on a page. Both summaries say which is for what, and the design page shows it.
  2. **Only "This device" is built here.** Tasks 9 and 10 add the other cards; nothing stands in for them until then.
  3. **The colors follow another tab on every page,** not only while `/settings` is open: the listener starts in `main.tsx`, beside the system setting's.
  4. **A cleared storage** sends a `storage` event whose key is null; it counts for both keys.
  5. **Comments and summaries that say "in the menu"** about the two settings are corrected in the same commit.
- **Record:** `8289f220..ae366880` (without the spec's commit `e814b009`); Sonnet 5.6; 1 fix round; ✅ approved. Findings: 4.3 points 25 to 28; decided alone: 4.1 points 24 and 25. New for later tasks: `Section`, `SectionSkeleton` (`/settings` waits behind it), `followOtherTabs`. Left to task 13: `/settings` and its skeleton by eye against the mockup (the skeleton's height is an estimate), axe on `/settings`, the screenshots of `Section` and `menu-drawer`. Left to task 14: `Section` and the menu's footer in `visual-design.md`.

### Task 9: prices in the chosen currency

- **Files:** Create `apps/web/src/catalog/use-currency.ts`, `apps/web/src/settings/prices-card.tsx`. Modify `packages/shared/src/amounts.ts`, `apps/web/src/api/client.ts` (`updateWorkspace`), `apps/web/src/lists/items/{item-row,haul,edit-item}.tsx`, `apps/web/src/lists/items/item-form.ts`, `apps/web/src/catalog/{tree.ts,product-form.tsx,product-fields.tsx}`, `apps/web/src/design/design-page.tsx`. Test beside each and `packages/shared/src/{amounts,haul}.test.ts`.
- **Interfaces:** consumes `currencies`, `PATCH /api/workspace`. Produces `formatPrice(cents, currency)`, `useCurrency(): CurrencyCode` (from `["catalog"]`, `defaultCurrency` until it is there). A page reads it once and passes it down as a prop; a row never subscribes on its own.
- **Steps:**
  - [x] ITM-1.3: `formatPrice(250, …)` for all ten currencies as in 2.2; `0` and `99999999` cents; `formatAmountInput` gives the same text whatever the currency.
  - [x] ITM-1.3: with a catalog in `PLN`, the item's row, the haul's rows and totals, the editor's sum, the product's line and the suggestions show `zł`; no `€` is left (`git grep "€" apps/web/src` finds tests and the design page only).
  - [x] The price field: the prefix at the left or the suffix at the right, the number never under it, for `CHF`, `€` and `Kč`; the label still names it for a screen reader.
  - [x] ACC-5.2, 5.3: choosing PLN in "Prices" changes the cached catalog at once and sends it; a failure goes back and shows a toast; a visitor's first choice makes them a guest.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.2 points 1 to 3; 2.6 points 1, 2 and 5; the mockup's `#prices` and `#page`; sections 6 and 7 of `docs/architecture/visual-design.md`; `docs/development/testing.md`; Record of task 2; `packages/shared/src/currencies.ts`; `apps/web/src/catalog/{use-catalog,use-categories,use-units}.ts` and `product-fields.tsx`; `apps/web/src/settings/`; `showNotSaved` in `apps/web/src/shell/toasts.tsx`; how `apps/web/src/api/client.ts` signs in as a guest and repeats a change.
- **Decided before the start:** 
  1. **The files above are not all that show a price:** `lists/browser/browser-page.tsx`, `lists/items/{suggestions,add-bar,item-cards}.tsx`, `catalog/{catalog-tree,catalog-view,catalog-page}.tsx`, `lists/list-page.tsx` and `templates/template-page.tsx` pass the currency on. The type of `formatPrice` finds every one: its second argument has no default.
  2. **The save follows `use-categories.ts`:** the same mutation key and network mode, the other loads of `["catalog"]` cancelled first, the old currency back after a failure and only the currency, and the catalog loaded again after the last save. Two quick choices end with the later one, on the screen and on the server.
  3. **Without a catalog in the cache** (its load failed) nothing is written there; the load after the save brings the currency.
  4. **The control waits for the catalog** behind the page's skeleton, so it never shows Euro first and the right one after it; a catalog that could not load leaves the page usable, with the card saying so as the house does it.
  5. **The room beside the number in the price field grows with the symbol's length and with the text size;** nothing is measured in JavaScript.
  6. **Comments with an example in `€`** get another wording, so the step's `git grep` finds what it says.
- **Record:** `689682e9..418f25d0` (without the spec's commit `ddf50ceb`); Sonnet 5.6; 1 fix round; ✅ approved. Findings: 4.3 points 29 to 33; decided alone: 4.1 points 26 and 27. New for later tasks: `formatPrice(cents, currency)`, `useCurrency` and `useSaveCurrency` (`catalog/use-currency.ts`), `updateWorkspace` in `client.ts`, the Prices card above "This device", `fieldBox` in `form-field.tsx` (a control's look around a bare input). Left to task 13: by eye, the Prices card, the haul's chip and the price field (`CHF`, `€`, `Kč`, its focus ring and error border, also with text at 200%); the screenshots that changed. Left to task 14: the price field's row in `visual-design.md`.

### Task 10: the account in settings, and leaving

- **Files:** Create `apps/web/src/settings/{account-card,change-password,delete-account,guest-data}.tsx`, `apps/web/src/shell/leave-account.ts`. Modify `apps/web/src/settings/settings-page.tsx`, `apps/web/src/api/auth.ts`, `apps/web/src/shell/account-box.tsx`, `apps/web/src/registration/register-page.tsx` (exports `passwordError`). Test beside each.
- **Interfaces:** consumes task 5's routes. Produces `updateName`, `changePassword`, `deleteAccount`, `deleteGuest` in `api/auth.ts`; `leaveAccount(queryClient, navigate): Promise<void>`, which calls `forgetAccount()`, sets `["session"]` to null and `["lists"]` to `[]`, goes to `/` with the state `{ guestInfo: true }`, and removes every other query but `["health"]`.
- **Steps:**
  - [x] ACC-5.1: the new name is in the menu's account box without a reload; an empty one shows "Enter your name." on Save.
  - [x] ACC-3.6: the change's window: each error at its field ("Wrong password.", "Use at least 15 characters.", "The passwords don't match.", the breached one), the red box for 429 and for a failed connection, the toast of the mockup; the fields are empty when it opens again.
  - [x] ACC-6.1, ACC-7.3: the dialogs of the mockup's `#delete`; busy while it waits; a wrong password stays in the dialog; any 401 counts as deleted and opens Lists, not `/login?ended`.
  - [x] OP-162: after a log out and after both deletions the cache holds only `["session"]`, `["lists"]`, `["health"]` and what Lists itself loads; none of `["workspace"]`, `["templates"]`, `["category-orders"]`, `["catalog"]`, `["import"]` with the account's data.
  - [x] A guest sees no Account and no Delete account card; an account no guest data card.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 2.3; 2.4 point 7; 2.6 points 1 to 4 and 8; the mockup's `#page`, `#change` and `#delete`; sections 6 and 7 of `docs/architecture/visual-design.md`; `docs/development/testing.md`; Records of tasks 5, 6, 8 and 9; `apps/web/src/shell/account-box.tsx` and its test; `apps/web/src/api/{account-marker,auth}.ts`, and `failure` and `withSession` in `client.ts`; `apps/web/src/components/ui/{form-window,alert-dialog,form-field,form-error,section}.tsx`; `apps/web/src/registration/{login-page,register-page,form}.tsx`; a dialog that waits for the server, such as the one that deletes lists; `apps/web/src/settings/`.
- **Decided before the start:** 
  1. **`leaveAccount` first cancels the running loads:** an answer of the account that comes later would fill the emptied cache again. It must also work when the page being left shows the catalog itself (`/settings`, `/catalog`), and what Lists loads for the new visitor stays.
  2. **None of the four calls signs in a guest** (`withSession`): there is nothing to repeat as somebody else. A 401 [Unauthorized] at the name or the password goes through `failure` to `/login?ended`; the two deletions look at the status before `failure`, as `signOut` does.
  3. **A deletion whose answer was lost** leaves the dialog open with the error; the next try gets the 401 and counts as deleted. One case.
  4. **The current password is judged only for being empty,** with the login's text: an account's password is never told here that it is too short.
  5. **The new name goes into `["session"]` in the cache,** and only the name; the server answers 204 [No Content].
  6. **While the session loads, neither the account's nor the guest's cards show.**
  7. The guest's cards may show on `/settings` for the moment of the move to Lists: accepted.
  8. 4.3 point 20 (`afterEach` for the replaced `location` in `account-box.test.tsx`) goes along.
  9. **`shownError` (2.6 point 8) is written here,** in `registration/form.tsx`, since the settings' windows need it first; task 11 uses it on the other pages. Its rule: a shown error goes when its field is cleared; leaving an empty field changes nothing, so an error that Submit put there stays until something is typed; Submit judges every field.
- **Record:** `015f755b..741f27f0` (without the spec's commit `45413041`); Sonnet 5.6; 1 fix round; ✅ approved. Findings: 4.3 points 34 to 37, and point 20 closed; decided alone: 4.1 points 28 to 30. New for later tasks: `leaveAccount` (`shell/leave-account.ts`), `shownError` (`registration/form.tsx`), `passwordError` exported from `register-page.tsx`, `updateName`, `changePassword`, `deleteAccount` and `deleteGuest` in `api/auth.ts`; `change-password.tsx` shows how a refused value keeps its error and how a corrected password judges its repeat. Left to task 13: the four cards, the window and the dialogs by eye against the mockup, the window as a sheet on a phone, the focus after a deletion in a browser. Left to the owner's check on a phone (1.6 point 4): a password manager with the window's hidden `username` field.

### Task 11: forgotten password

- **Files:** Create `apps/web/src/registration/{forgot-password-page,forgot-sent-page,reset-password-page}.tsx`. Modify `apps/web/src/registration/{pages.ts,login-page.tsx,register-page.tsx,resend-page.tsx,form.tsx,use-cancel.ts}`, `apps/web/src/routes.tsx`, `apps/web/src/api/auth.ts`. Test beside each.
- **Interfaces:** consumes task 4's routes. Produces `requestReset(email)`, `resetPassword(token, password): Promise<"done" | "invalid" | "breached">`. Consumes `shownError(event, value, shown, verdict)` of `form.tsx`, as task 10 built it.
- **Steps:**
  - [x] ACC-3.3: from the login with a typed email to "Forgot password" with it filled in, "Check your inbox" with the address, "Send the link again"; a 429 and a 503 show their message; `/forgot-password/sent` opened by itself goes to `/forgot-password`.
  - [x] ACC-3.3, 3.7: the new password's page: the errors at their fields, then `/login?reset` with its message and an empty email; the token is gone from the address after the first draw.
  - [x] ACC-3.9: an invalid, a used and a missing token show "Link not valid" with "Send a new link"; a failed connection keeps the form and what was typed.
  - [x] Someone logged in opens the three pages; after the reset nothing of the account is in the cache, the marker is gone and the login page shows the `?reset` message, not `?ended`.
  - [x] OP-166, on login, registration, resend and the new pages: a shown error goes when the field is cleared and does not come back on leaving it empty; Submit with an empty field shows it.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 1.4 point 6; 2.4 point 7; 2.6 points 6 to 8; the mockup's `#forgot` and the texts `forgot`, `sent`, `fresh`, `invalid` in its script; `docs/development/testing.md`; Records of tasks 4, 6 and 10; `apps/web/src/registration/` whole, with `verify-page.tsx`, `resend-page.tsx` and `sent-page.tsx` as the patterns; `apps/web/src/api/{auth,account-marker}.ts`, and `refusalText` and `failure` in `client.ts`; the registration routes in `apps/web/src/routes.tsx`; `apps/api/src/password/routes.ts` for the answers.
- **Decided before the start:** 
  1. **The titles:** "Forgot password", "Check your inbox", "Set a new password". The three paths join `journey` in `use-cancel.ts`, so Cancel leaves to the last page outside the journey.
  2. **Any failure of "Send the link" keeps the form,** with "The link wasn't sent. Check your connection and try again." when it is neither a 429 [Too many requests] nor a 503 [Service unavailable]. Unlike "Send the link again" of a registration, which goes on: here the server answers 204 [No Content] for every address, so an error says nothing about it.
  3. **"Send the link again"** answers with the toast "If this address has an account, a new link is on its way.", so it does not claim more than the page does.
  4. **After the reset,** in this order: `forgetAccount()`, every query reset as the login does it, then `/login?reset` in place of the page in the history, since the link is spent. When the browser holds another account's session, the login page goes on to Lists as today, without the message: accepted.
  5. **"Link not valid" after a submit takes the focus to its heading:** the form that held it is gone. A reset whose answer was lost ends there on the next try; its text already says "you may have used it already".
  6. **The two passwords are judged as at the registration** (`passwordError`, "The passwords don't match."), with `new-password`; the breached one's message stands at the first field.
  7. **`shownError` comes from task 10;** here it goes on the login, the registration, "Send a new link" and the new pages. The email the login passes on is what was typed, right or not.
  8. **A corrected password also judges the error shown at its repeat:** "The passwords don't match." goes as soon as the two match, whichever of them was corrected. On the reset page and at the registration, where today it stays; the settings' window has it from task 10.
- **Record:** `f74eba43..fa47946f`; Sonnet 5.6; 1 fix round; ✅ approved. Findings: 4.3 points 38 to 41, and point 37 closed; decided alone: 4.1 points 31 to 33. New for later tasks: `usePasswordFields` (`registration/form.tsx`), which the registration, the reset page and the settings' window share; `requestReset` and `resetPassword` in `api/auth.ts`; `useImportRedirect` waits on the three new pages. Left to task 13: the three pages and the login's new link by eye against the mockup's `#forgot`, axe on them in both schemes, the login's screenshots to retake, the reset against the real API with a second tab, and the end-to-end tests of the login and the registration, not run again after the fix round. Left to the owner's check on a phone (1.6 point 4): a password manager on the reset page.

### Task 12: the information for guests

- **Files:** Create `apps/web/src/shell/guest-info.tsx`. Modify `apps/web/src/shell/app-shell.tsx`, `apps/web/src/routes.tsx` (the shell's loader fills `["session"]` and `["workspace"]`, so the panel is there on the first draw). Test `apps/web/src/shell/guest-info.test.tsx`.
- **Interfaces:** consumes `useSession`, `getWorkspace`, the state `{ guestInfo: true }`. Produces `GuestInfo`, placed by the shell: the phone's title row and a card under it, the desktop's corner and a 320 px panel above it.
- **Steps:**
  - [x] ACC-7.3: open on a first visit, with the text of 1.4 point 8 and its two links; folded for a guest with a workspace; absent for an account, on the login and registration pages, and on a phone on a list's own screen.
  - [x] It folds on ✕ (the focus goes to the icon), on a move to another path and when a change starts, also when it was opened by hand; the icon opens it again; a reload without data opens it.
  - [x] It opens after `leaveAccount`.
  - [x] No layout shift: with a guest's data the card is never drawn first and then folded.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 1.4 point 8; 2.6 points 4 and 5; the mockup's `#guest` and the text `guestText` in its script; sections 6 and 7 of `docs/architecture/visual-design.md`; `docs/development/testing.md`; Records of tasks 6, 10 and 11; `apps/web/src/shell/{app-shell,header-slot,use-session,leave-account}.ts*`; `makePrefetch` and the shell's route in `apps/web/src/routes.tsx`; `apps/web/src/api/account-marker.ts`; `getWorkspace` in `apps/web/src/api/auth.ts` and its use in `registration/register-page.tsx`; where the toasts stand on a desktop (`shell/toasts.tsx`, `index.css`).
- **Decided before the start:** 
  1. **The shell's loader runs once,** at the first load (`shouldRevalidate` false), and leaves `["workspace"]` out when the marker says there is an account (`hasAccount`), so an account asks nothing more than today. `GuestInfo` reads `["workspace"]` with an endless `staleTime`: the answer counts only for the first draw, after that `choice` decides. The registration page keeps asking again on its own, as today; its two comments "no other query uses this key" are no longer true.
  2. **Not known means folded:** when the session or the workspace could not be loaded, the panel does not open by itself. The icon shows only once the session is known to be no account's.
  3. **`leaveAccount` sets `["workspace"]` to a browser without data,** beside `["session"]` and `["lists"]`, so nothing is asked again.
  4. **Not in the first load's frame** (`AppShellFallback`): the panel comes with the page, in the same draw.
  5. **In a page's mode** (the tinted title row) neither the icon nor the card shows on a phone: that is not the ordinary title row.
  6. **On a desktop the panel stands under dialogs and toasts,** with the house's `z-` tokens. Look at it once in a browser, light and dark, at 390 and 1280 px.
  7. **The panel is open in every browser test that starts as a new visitor,** so the whole end-to-end suite runs here, without the screenshots. A button the panel covers on a desktop, or pushes out of a phone's reach, is a finding about the panel first; only then does the test fold it.
  8. **The pages without the panel are the ones `onVisitorPage` names** (`api/account-marker.ts`): login, registration, `/verify` and the three of a forgotten password. The shell judges the router's path, not `window.location`, so split the check into one that takes a path; the list of paths stays in one place.
- **Record:** `40212795..6db0c0e8`; Sonnet 5.6; a fix before the review (the panel covered the page) and 1 fix round; ✅ approved. Findings: 4.3 points 42 to 45; decided alone: 4.1 points 34 to 41. New for later tasks: `GuestInfo` and `use-guest-info.ts`, `isVisitorPath` in `api/account-marker.ts`, the utilities `guest-corner`, `guest-corner-panel` and `guest-panel-fit` and the page's room under the panel in `index.css`. Two test files met the open panel: `dialog-gutter.spec.ts` closes it, `shell.spec.ts` has two cases of its own. Left to task 13: the whole end-to-end suite after the fix round (404 passed before it, without the screenshots), the panel in a low window by eye, and every screenshot in which the icon or the panel now shows. Left to task 14: the panel in `visual-design.md`.

### Task 13: end to end

- **Files:** Create `e2e/tests/{password,settings,guest-info}.spec.ts`. Modify `e2e/tests/{login,registration,screenshots}.spec.ts` and `e2e/support/`.
- **Steps:**
  - [x] ACC-3.3, 3.8: a reset with the link from Mailpit, while a second browser context is logged in; the second lands on "Log in" with its message.
  - [x] ACC-3.6, LIM-4.12: a change in settings; ten wrong passwords across the login and the settings block the next one.
  - [x] ACC-5.2, ITM-1.3: PLN in settings, `zł` on the list, in the haul and in the price field; at 360 px the prices of 3.1 point 4 cause no sideways scroll.
  - [x] ACC-6.1, ACC-7.3: an account and a guest's data deleted; Lists is empty and the panel open.
  - [x] Every new page and dialog passes the accessibility check, in both color schemes.
  - [x] Screenshots for settings (guest and account), the guest's panel (phone and desktop), the reset's pages; the list of baselines to retake, for the owner's step in 1.6 point 3.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; 1.6; 3.1; 4.3 point 21; Records of tasks 6 and 8 to 12 (what they left for this task); `docs/development/testing.md`, the end-to-end sections and "Writing a screenshot test"; `e2e/support/{mailpit,registration,list,menu,screenshot,accessibility}.ts`; `e2e/start-server.ts` for its limits; the mockup, for the look by eye.
- **Decided before the start:** 
  1. **The limit of ten wrong passwords is tried with the server's own value:** if `LIMITS` in `e2e/start-server.ts` sets it out of a journey's reach, that one limit goes back to 10 there, since it counts by the email and every test has its own.
  2. **The newest email is not enough for a reset:** the registration's own email may still be the last one. The helper waits for the email of the kind it needs.
  3. **No picture taken locally is committed.** New screenshot tests stay without baselines until the owner's step in 1.6 point 3, and the report lists every picture to retake, new or changed.
  4. **The look by eye** covers what the Records left here, on a phone (390 and 360 px) and a desktop (1280 px), light and dark, against the mockup. A difference goes into the report as a finding and is not repaired here, unless it is a line of CSS.
  5. **Both color schemes for the accessibility check** go through one loop over the pages and dialogs, not through a copy of each journey.
  6. **The panel's cases stand in one file:** the two that `shell.spec.ts` already has (a focused control scrolls clear of the panel, the low window) move to `guest-info.spec.ts`.
  7. **The pictures of today's screens** change where a guest's icon or panel now shows. A picture whose subject is another screen keeps the panel folded; only the new tests of the panel show it open.
- **Record:** `8704b632..d8fb720a` (its spec commit `f26e2eda` included); Sonnet 5.6; 1 fix round, for a minor finding whose fix changes pictures; ✅ approved. Findings: 4.3 points 46 to 48; decided alone: 4.1 points 42 and 43. The whole end-to-end suite ran before the fix round (453 passed, 69 skipped, pictures not compared), after it only the tests it covers; `/finish-phase` runs everything on the final head. New in `e2e/support/`: `guest-panel.ts`, `registerVerified`, `inOtherBrowser`, `latestEmail` by its subject.

  **The pictures to retake, for the owner's step in 1.6 point 3:** 66. New, on the desktop and the phone (14): `guest-panel`, `settings-guest`, `settings-account`, `forgot-password`, `forgot-sent`, `reset-password`, `reset-invalid`. Changed, all 32 of the desktop (the sidebar's "Settings"). Changed, 20 of the phone: `lists-{empty,light,dark,selection,load-error}`, `login-{light,dark}`, `list-{light,dark,item-editor,confirmation-dialog,duplicate-question,save-offer,suggestions,toast}`, `catalog-product-form`, `units-{light,dark}`, `not-found`, `menu-drawer`.

### Task 14: the living docs

- **Files:** the documents of 2.8.
- **Steps:**
  - [x] Each document of 2.8 says what was built; `git grep -n "last_active_at\|3-day\|3 days" docs/architecture docs/requirements` finds no plan that no longer holds.
- **Method and model:** native, Opus 5.6: the coordinator knows what came out differently, and briefing someone costs more than writing it.
- **Read:** 2.8; the Records; the log's 4.1 points 3, 9 and 10 and 4.3 points 13 and 16 (for `threat-model.md`). "30 days" for a session also stands where 2.8 does not say: `docs/glossary.md` ("Anonymous session", "Sliding expiration"), `architecture.md` and the note of [ACC-1.7](../requirements/ACC-accounts-and-guest-mode.md#acc-1).
- **Decided before the start:** 
  1. **Two documents that 2.8 does not name** change too, for the 31 days: `docs/glossary.md` and the note of [ACC-1.7](../requirements/ACC-accounts-and-guest-mode.md#acc-1).
  2. **The delivered statuses of the requirements and `roadmap.md` are not this task's:** `/phase-tracking` sets them when the PR opens.
  3. **The mockup is cited by its sections' titles,** since its sections have no numbers.
- **Record:** `04003105..12e29862`; Opus 5.6, native; no review of its own: the whole-branch review of `/finish-phase` covers it. Compared with the code while written; the links, the anchors, the contents and the format were checked by a script and Prettier. Beyond 2.8 and point 1 above: `docs/development/testing.md`, for the end-to-end helpers of task 13 (`latestEmail` by its subject, the ten wrong passwords as the one rate limit a journey reaches, the folded guest's panel in a picture).

### Task 15: the mutation run

- **Files, with their requirements:** left from PH-18b: `apps/api/src/auth/{sign-up,verify,breach,session}.ts`, `apps/api/src/registration/routes.ts`, `apps/api/src/email/templates.ts`, `apps/web/src/api/{auth,client}.ts` ([ACC-2](../requirements/ACC-accounts-and-guest-mode.md#acc-2), [ACC-3](../requirements/ACC-accounts-and-guest-mode.md#acc-3), [ADR 0079](../decisions/0079-registration-phase-details.md)); new: `apps/api/src/{password,account}/routes.ts`, `apps/api/src/cleanup/cleanup.ts`, `apps/api/src/limits/limiter.ts` ([ACC-3](../requirements/ACC-accounts-and-guest-mode.md#acc-3), [ACC-5 to 8](../requirements/ACC-accounts-and-guest-mode.md#acc-5), [LIM-4](../requirements/LIM-limits.md#lim-4)).
- **Steps:**
  - [x] `pnpm exec stryker run --mutate <the new files>`, then the ones from PH-18b, as a second run that can be cut (1.7 point 4).
  - [x] Each survivor triaged as `testing.md` says and listed in 4.3.
- **Method and model:** subagent, Sonnet 5.5.
- **Read:** 3.2; the mutation section of `docs/development/testing.md`; `docs/development/tools/stryker.md`; Records of tasks 3 to 7 (the races accepted without a test).
- **Decided before the start:** 
  1. **`apps/api/src/password/reset-links.ts` joins the new files:** task 5 made it, after this list was written.
  2. **Both runs are made,** one after the other and with no other test run beside them, each in the background with its output saved in the work folder. The second is cut only when the first one's triage reaches the limit of the 5-hour window.
  3. **One table per run in 4.3** (points 49 and 50): the score, then a row for each survivor and each mutant without coverage: file and line, the mutant, the source that decides, the way out of `testing.md` and the test or the commit. Mutants that one test kills share a row.
  4. **A question for the owner does not stop the task:** the test follows the proposal, and the row says "Ask the owner" with the two behaviors.
  5. **A last run on the files that had survivors** confirms that none is left without a row. New code only where the triage says "Fix the code" or "Simplify the code", in a commit of its own.
- **Record:** `6a6d3fc3..1fe8b6b4`; Sonnet 5.6; no fix round; ✅ approved. Findings: 4.3 points 49 to 54; decided alone: 4.1 points 44 and 45; deviation: 4.2 point 4. The files of both runs end at 99.78% (API) and 99.85% (web and the limiter); the last survivor's test was checked against a mutant made by hand. Left to `/finish-phase`: 4.3 points 52 to 54.

## 4. Log

Sections 4.1 to 4.3 are in [the log](2026-12-23-PH-29-accounts-settings-cleanup/2026-12-23-PH-29-accounts-settings-cleanup.log.md).

### 4.4 Questions waiting for the owner

None.

### 4.5 The state at a limit stop

Not stopped.

### 4.6 The summary

**Delivered.** The password reset by an email's link and the change of the password, both logging out the other devices and telling the account's address; one limit of wrong passwords for the login, the change and the deletion; `/settings` with the name, the currency (ten), the color scheme, Handedness and the deletion of the account; the same page for guests, with "Delete my data"; the information for guests, a panel behind ⓘ; an hourly cleanup of guests, unconfirmed accounts, ended sessions and expired links; a session that ended elsewhere opens the login page and says so. Migration 0010 adds the workspace's currency. The decisions are in [ADR 0099](../decisions/0099-passwords-settings-and-cleanup-phase-details.md).

**Decided alone** ([log 4.1](2026-12-23-PH-29-accounts-settings-cleanup/2026-12-23-PH-29-accounts-settings-cleanup.log.md)), what you may want to change:

1. At the login only a full success clears the count of wrong passwords; for an address not confirmed yet, the earlier mistakes count until the 15 minutes end (point 9).
2. After a change of the password the current device stays logged in with the same session, so a stolen cookie of this very session lives until a log out (point 3).
3. "Your password was changed" counts towards the cap of all emails a day; over it, the email is not sent (point 5).
4. The open panel for guests makes room under a desktop page, so everything it covers can be scrolled clear (point 40).
5. "Add from the catalog" beside "Add item" now has the thin border its style always meant to have (point 43).

**Deviations** ([log 4.2](2026-12-23-PH-29-accounts-settings-cleanup/2026-12-23-PH-29-accounts-settings-cleanup.log.md)): the subagents ran on Sonnet 5.6 and Opus 5.6 in the place of 5.5 (point 1); the reset link is stored as a hash and the request for one answers without waiting (point 2); a refused deletion no longer says "deleted" (point 5).

**Significant changes:**

1. `apps/api/src/password/routes.ts` and `reset-links.ts`: the request, the reset and the change, with the locks that let a reset win over a change.
2. `apps/api/src/account/routes.ts`: the name and the deletion of an account or of a guest's data.
3. `apps/api/src/limits/limiter.ts`: a count that is held for a full 15 minutes, and cleared by a right password.
4. `apps/api/src/cleanup/cleanup.ts`, started in `server.ts`: the hourly job under a try-lock.
5. `apps/api/src/db/schema.ts` and `apps/api/drizzle/0010_worried_franklin_richards.sql`: the workspace's currency.
6. `packages/shared/src/currencies.ts` and `amounts.ts`: the ten currencies; `formatPrice` takes the currency.
7. `apps/web/src/api/client.ts` and `account-marker.ts`: what a 401 [Unauthorized] means, and the marker of an account's session.
8. `apps/web/src/settings/`: the page, its cards and the windows of the password and the deletion.
9. `apps/web/src/registration/{forgot-password,forgot-sent,reset-password}-page.tsx` and `form.tsx`: the reset's pages, and the password fields shared with the registration and the settings.
10. `apps/web/src/shell/guest-info.tsx` and `use-guest-info.ts`: the panel for guests.

**Findings** (62 points of [log 4.3](2026-12-23-PH-29-accounts-settings-cleanup/2026-12-23-PH-29-accounts-settings-cleanup.log.md)): ✅ 46 fixed, ⏳ 1 deferred, ✖️ 13 dropped or accepted with a reason; the other two (49, 50) are the lists of the mutation runs' survivors.

- ⏳ [#582](https://github.com/luiki-dev/szop/issues/582) bug: the Quantity stepper breaks on a phone with the text at 200% (point 46); it was there before this phase.
- The 🟠 Important ones, all ✅ fixed: reset links stored in clear text (10); a time of the answer that told which addresses have an account (11); a listener written twice (25); tests that could not fail (29, 34); an error that stayed in the change-password window (35); the password fields' code copied (38); the panel over a short page's controls (42); a converted guest sent to a misleading page (43); tests that left the database broken (51); "Your account was deleted." after a refusal (55); two end-to-end tests that failed at random in CI (60).

**After the PR opened,** from the owner's hand checks: a dead reset link says "Link not valid" as soon as it is opened, no longer only after a submit; for that the API has `POST /api/password/reset/check` (log 4.3 point 62). On that change `pnpm check` ✅ passed (3215 tests) and `pnpm test:e2e` ✅ passed (453 passed, 69 skipped).

**Hand checks of 1.6** (you run them with `/demo-check`): the local walk of about 25 minutes (the guest panel, PLN, "Delete my data"; a change of the password seen in a second browser; the reset link used twice; ten wrong passwords across the login and the settings; the deletion of the account; the cleanup with moved dates); about 10 minutes on AWS on an Android phone (the reset from a real email, the settings, the panel). By hand: the three emails in a real mail program ([ACC-3.3, 3.10 and 3.13](../requirements/ACC-accounts-and-guest-mode.md#acc-3)) and a password manager on Android ([ACC-3.6](../requirements/ACC-accounts-and-guest-mode.md#acc-3)) on AWS; the panel with a screen reader ([ACC-7.3](../requirements/ACC-accounts-and-guest-mode.md#acc-7)) locally.

**Waiting for the owner:** ⬜ the hand checks; ⬜ the merge.

**Checks on the final head** (`0f6e9e8a`, 2026-12-24; later commits change documents, the screenshot baselines and, in `a9fe8d40`, two end-to-end tests, which then passed 60 of 60 runs): `pnpm check` ✅ passed (3208 unit and integration tests); `pnpm test:e2e` ✅ passed (453 passed, 69 skipped, none failed), without comparing the screenshots, which only CI does. The baselines are new since then (14 new pictures, 52 changed): the owner ran `e2e-baselines` and the agent looked at every one (log 4.1 point 46).

**Weekly limit:** 🟢 on track: 90% used, and it resets this evening.
