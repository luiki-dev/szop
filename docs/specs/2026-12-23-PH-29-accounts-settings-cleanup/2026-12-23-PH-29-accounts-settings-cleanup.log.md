# Log: passwords, settings and automatic cleanup (PH-29 + PH-30 + PH-31)

Sections 4.1 to 4.3 of [the spec](../2026-12-23-PH-29-accounts-settings-cleanup.md).

## 4.1 Decided alone

From the spec's review, before the approval; what the review corrected stands in the spec itself.

1. **An import question open on another device is lost** when a change or a reset logs that device out. It is so after a log out today; the guest's lists stay until that session's date, but nobody is asked about them again.
2. **An unconfirmed account deleted after 7 days takes no lists with it:** a guest's workspace moves to the account when the address is confirmed, not at the registration. A link sent again on the seventh day does not prolong the account; registering again costs a minute.
3. **The current session keeps its token after a change of the password.** Better Auth would replace the session, and the import question would go with its row. Whoever stole this very cookie stays logged in; a log out ends it. For `threat-model.md`.
4. **A reset clears the login counter of the request's IP address,** which gives whoever shares that address ten more logins. The limit per account still stands for every account but the one reset.
5. **"Your password was changed" counts towards the cap of all emails a day.** Over the cap it is not sent, and the password is changed all the same.
6. **"Forgot password" takes a little longer for an address that exists,** by the writing of one row, as the resend of the registration does. The email itself is sent in the background and adds nothing. Changed in task 4: 4.2 point 2.
7. **The reset checks the password against the breached ones before it checks the link,** so a made-up link can start that lookup. The general request limit covers it, and it sends out only five characters of a hash.
8. **The marker of an account's session is in `localStorage`** and holds no data. A browser that blocks it behaves as today.

At the approval, from the owner's correction (a right password sets the count of wrong ones back to zero):

9. **At the login only an answer 200 [OK] clears the count,** so an unconfirmed address with its right password gets just its own try back. Better Auth answers 403 [Forbidden] there, and also before it looks at a password, so a 403 proves nothing. It costs whoever has not confirmed the address yet: their earlier mistakes count until the 15 minutes end.
10. **Each login of the owner gives a stranger who guesses ten more tries,** since both share the count. With passwords of at least 15 characters it changes nothing for a guesser. For `threat-model.md`.

From the build.

11. **The reset link's token is only checked to be there, without control characters:** the spec gives no format, and the lookup refuses a wrong one. PostgreSQL cannot look up a NUL character, hence the second check (4.3 point 14).
12. **The new error codes (2.2 point 5) have no shared list:** codes are plain strings in the routes and in the web code today, so each task that answers one (4, 5 and 6) writes it itself.
13. **A count that cannot be cleared or held is logged as "Limit refund failed",** the refund's own message, since 2.4 asks for it to be logged as a refund's. It costs a log line that names the wrong step. Changed in task 4: 4.3 point 9.
14. **The plain text of two emails differs from the mockup,** which shows the HTML only. "Your Szop password was changed" says "with the link above", since the plain text has no button, and "You already have a Szop account" ends with the second link on a line of its own.
15. **Finding 8 of 4.3 is fixed in two cases, not one:** "allows max tries and then gives the wait until the window ends" slept and compared the same way.
16. **The change of the password locks the password's row too, not only the account's** (task 5's point 6 names the account's). Better Auth's reset never takes the account's row: it ends the sessions and then writes the password. With the account's row alone, a reset between the change's look at its session and its write would lose to the change. With both, the reset always wins; one case holds a reset open in that moment.
17. **An account deleted a moment before its own request answers 401** [Unauthorized] at the change and the deletion: the session was still there when the request came, but there is no email to count the try under.
18. **The case of [ACC-6.2](../../requirements/ACC-accounts-and-guest-mode.md#acc-6) fails for a table that it does not fill:** a later table without a row of the account would prove nothing, so whoever adds one adds a row to `fill` in `account/routes.test.ts`.
19. **The pages for people without a session are matched by the address** (`onVisitorPage` in `account-marker.ts`), not passed in by each page: the other-tab listener and every request need the same list.
20. **The marker's listener lives in `account-marker.ts`,** and `main.tsx` only starts it, so it has a test of its own.
21. **The test setup clears `localStorage` after each test,** and the case "account, guest, account" in `use-import-redirect.test.tsx` now forgets the marker as a log out does: without that it is an account whose session ended.
22. **The cleanup deletes the ended sessions first,** then the guests with no session left. The rule is the one of 2.5 point 2. The order makes the cleanup wait for a session that is being renewed at that moment, so its guest stays, and the count of sessions includes the deleted guests' own.
23. **A run that finds the lock taken logs nothing:** the task that holds it logs the counts.
24. **A choice the storage refused to keep now wins over the stored value for the color scheme too,** as it already did for Handedness: the control reads the stored value on every change since bug #284's fix, and would otherwise jump back when only the write fails. A choice made in another tab replaces it.
25. **A `storage` event for another key changes nothing;** only the two keys and a cleared storage (a null key) are read again, and a cleared storage gives System and Right.
26. **The price field is one bordered row: the currency's symbol and the input side by side.** The row carries the border and the focus ring, so the number cannot run under a long symbol; a tap on the symbol focuses the input. The design page is unchanged, though task 9 lists it: nothing on it takes a currency.
27. **A failed save of the currency puts the old one back only while the screen still shows the failed one,** so it never overwrites a later choice. The limit: when two choices in a row both fail and the catalog cannot be loaded either, the first one stays on the screen until it loads. The same holds for three quick choices of which the first and the third are the same currency and the first fails: the old currency shows until the catalog is loaded again after the last save.
28. **`leaveAccount` removes the account's answers once, before the move.** The page being left is drawn a moment longer and may load its own answer again (the catalog on `/catalog`); that answer is fetched after the session ended, so it is the new visitor's and stays.
29. **A password the server refused is not sent again:** its message stays at the field until the value changes, so a second click spends none of the limited tries.
30. **The name's Save sends an unchanged name too** and answers with the same toast, so a click always gets an answer.
31. **Another failure of "Set the password" reads "The password wasn't set. Check your connection and try again."**, and a 503 [Service unavailable] "Setting the password isn't working right now. Try again in a few minutes."; the mockup has no text for either.
32. **Another failure of "Send the link again" is the error toast** "The link wasn't sent. Check your connection and try again.", as the sent page of a registration does it; a 429 [Too many requests] and a 503 stand in the page's red box.
33. **The import's redirect waits on `/forgot-password`, `/forgot-password/sent` and `/reset-password`** and happens on the next page (2.6 point 6: all three work for someone logged in): the token is out of the address by then, so a replaced reset page could not be opened again.
34. **The shell's loader does not ask for `["workspace"]` on any page of `isVisitorPath`:** the panel is hidden there, and for a converted guest the answer sends the browser to `/login`, losing a link's token. The registration page asks on its own.
35. **The panel only reads `["workspace"]`** (`enabled: false`), instead of an endless `staleTime`: a load that failed is not asked again, so the panel never opens late.
36. **A change folds the panel by the mutation cache's events,** not by `useIsMutating`, which misses a save that ends before the next draw.
37. **The panel's state is in `shell/use-guest-info.ts`, called by the shell,** so it lasts over the change between the phone's and the desktop's layout and over a list's own screen. The request to open it is ignored on Back.
38. **On a desktop the corner stands above the toasts' offset** (`guest-corner` in `index.css`), so it never covers a list's add bar or haul.
39. **The mockup's login and forgot-password pictures show the folded icon; it is not there:** 2.6 point 5 and task 12 point 8 say those pages have none.
40. **While the panel is open, a desktop page has room under it** (`main::after`, 26rem, before a list's sticky block) **and `scroll-padding-bottom` of the same, never more than the window less 5rem.** So what the panel covers scrolls clear and a focused control comes into view; nothing moves on a page that was not scrolled. The limit: on a list at 720 px height the haul leaves no 56 px row of space above the panel, so a focused row is in view but its right end can be partly under it (never entirely, WCAG 2.4.11 AA).
41. **In a low window the desktop panel stops 1rem under the top and scrolls inside** (`guest-panel-fit`), and the room under the page is then the window less 1rem. The limit: on a list in a very low window the haul leaves the panel only a few rows of height.
42. **`CHF 999999.99` and `999999.99 zł` are reached as 11 × 90909.09 in the browser tests,** since one unit costs 99999.99 at most. The price field is tried with the longer text too, which it refuses, so it is measured with its currency and error border.
43. **A link with the `outline` button's classes had no outline** (the base's transparent border won over it): the guest's "Create account" in settings and "Add from the catalog" in the add bar. Repaired in `button.tsx`: the transparent border now belongs to the variants that want it, so no caller has to merge the classes.
44. **The mutation run's second run went in two parts,** and with 4, 2 or 1 runners in the place of 15: at 15 and once at 4 it was stopped for low memory, and once a restart of WSL lost it.
45. **The two "Ask the owner" rows of 4.3 point 50 keep what the code does today** and are not in 4.4: no user sees any of them.
46. **The new screenshot baselines are accepted** (run 51674968210: 14 new, 52 changed, 13 the same). The changes come from this phase: the menu without the color scheme and the handedness, the guest's icon, "Forgot password?", the place of the € (point 26) and the outline of "Add from the catalog" (point 43). One has no known cause: under an open window the disabled "Add" was drawn in full green and is now at half strength. The new picture is the right one, since a disabled button is at half strength everywhere (`button.tsx`). Beside it a few texts differ by faint edges.

## 4.2 Deviations

1. **The subagents run on Sonnet 5.6 and Opus 5.6,** where parts 1 and 3 say 5.5: the tool offers each family's current model only. The roles stay as planned.
2. **2.3 and 2.4 points 5 and 6 changed after task 4's review** (4.3 points 10 and 11): the reset link's token is stored as a hash, `deleteResetLinks` finds the links by the user alone, and the request for a link answers without waiting for Better Auth.
3. **2.5 point 5 changed after task 7's review** (4.3 point 23): a failed cleanup logs the error's name and code, and its message only when it has no code. PostgreSQL's own errors, whose text may hold a value, always have one.
4. **Tests outside the task's new ones changed:** four test files restore the table or trigger they break in `onTestFinished`, not in `finally` (4.3 point 51).
5. **2.4 point 7.6 and task 10 changed after the whole-branch review** (4.3 points 55 and 56): not every 401 [Unauthorized] at a deletion means that something was deleted.

## 4.3 Findings

From task 1's review, all ⚪ minor:

1. **`updateWorkspaceSchema` has no test of its own,** though 2.2 point 4 asks for strict objects: an extra field let through would go unnoticed. ✅ Added to task 2, at the route that uses it.
2. **The limits of a password that is only checked (2.2 point 4: 1 to 128 characters) are half tested:** nothing checks 129 characters or an empty `currentPassword`. ✅ Added to task 5, at its two routes.
3. **The names of the currencies are not asserted.** ✖️ Dropped: the test would repeat the table of the file it checks; task 9 shows them on the page.

From task 2's review, all ⚪ minor:

4. **The import test for ACC-5.2 can pass without checking anything:** it does not look at the answers of its two `PATCH` requests, and the account's `EUR` is also the default, so it would pass if the guest's currency had never been set. ✅ Added to task 5.
5. **A line of the file summary in `catalog/repository.ts` has 93 characters,** where `file-summaries.md` allows 80. ✅ Added to task 5.
6. **`workspaces_currency_check` has no test,** while `db/schema.test.ts` tests the other constraints: losing it in a later migration would go unnoticed. ✅ Added to task 5.
7. **The API's tests print pg's `DeprecationWarning`** ("client.query() when the client is already executing a query"), so their output is not clean. ✖️ Dropped here: it was there before this branch (PH-27's log, 4.3 point 26), and this change adds no parallel query.

From task 3's review, both ⚪ minor:

8. **A test of the window's end has no margin:** in `limiter.test.ts`, "leaves the window as it was below max" sleeps 20 ms and expects at least 20 ms less, so a timer that fires a little early fails it without a fault in the code. ✅ Added to task 4.
9. **A count that cannot be cleared or held is logged as "Limit refund failed",** so whoever reads the log looks for a refund that never ran. 2.4 points 2 and 3 mean how it is logged, not the text. ✅ Added to task 4: one text for the three, "Limit update failed".

From task 4's review:

10. 🟠 **The token of a reset link was stored in clear text.** ADR 0012, decision 9, and `threat-model.md` count on hashed tokens; as built, whoever read the `verifications` table or a fresh dump could ask for a reset of any account and take it over within the hour. ✅ Fixed in `8626c9d2`, with Better Auth's own `"hashed"`. A hash that keeps the prefix `reset-password:` would itself work as a token, since Better Auth also looks up the plain identifier.
11. 🟠 **The time of the answer to "Forgot password" told which addresses have an account** (7.7 against 5.1 ms, measured in process), against ADR 0012, decision 12, and ACC-3.4. ✅ Fixed in `8626c9d2`: the answer does not wait (now 2.8 ms for both).
12. ⚪ **A password write that fails leaves half a reset:** the link is spent and the sessions are gone, while the old password still works, since Better Auth's steps run without a transaction. ✖️ Accepted, and the whole-branch review agrees: the order is safe, a failure opens nothing to an attacker and costs a new link, while `transaction: true` in the Drizzle adapter would also change the registration.
13. ⚪ **A login with the old password in the tenth of a second around a reset can outlive it,** where ACC-3.8 wants every session gone: it checked the password before the write and writes its session after the deletion. ✖️ Accepted: it takes someone who knows the old password and hits that moment within ten tries, and closing it needs a lock around Better Auth's login. For `threat-model.md`.
14. ⚪ **A token with a NUL character answered 500** [Internal Server Error] and logged an error, for anyone without a session; malformed input should be 400 [Bad Request]. ✅ Fixed in `8626c9d2`, in `resetPasswordSchema`.
15. ⚪ **A user with an expired link and a breached password is first told to choose another password.** ✖️ Dropped: 4.1 point 7 decided the order, so that a refused password does not spend the link.
16. ⚪ **A guesser with an own account can clear `loginsPerIp` by resetting its password,** up to five times an hour from one address. ✖️ Accepted: 2.4 point 3 orders it, and the limit for each account still holds. For `threat-model.md`.

From task 5's review:

17. ⚪ **The case "the tenth wrong one starts the 15 minutes again" in `account/routes.test.ts` can pick another test's Redis key,** since it searches every prefix and not only its own app's. With a login test running beside it, it could pass without checking anything and cut that test's window to 5 seconds. ✅ Fixed in `6d200020`: the app's own prefix and exactly one key, as `auth/sign-in.test.ts` does.

From task 6's review:

18. ⚪ **A move inside the app to `/login` or `/register` can open `/login?ended` instead.** Expected (2.4 point 7): these pages remove the marker and stay. The route's loader asks for the session before the address changes, so the check sees the page being left. ✖️ Rejected: it needs an account whose session has just ended and that nothing has asked about since, the message is then true, and the second try works.
19. ⚪ **A request in flight during a log out can open `/login?ended`.** Expected (2.4 point 7): a deliberate log out never ends there. The marker goes only after the log out's answer, so a request refused in between still finds it. ✖️ Rejected: the window is one answer long and nothing is lost. Removing the marker first would send the other tabs to the login page also when the log out fails.
20. ⚪ **A case in `account-box.test.tsx` restores the replaced `location` in its last line,** not in an `afterEach`: when it fails, the later cases fail too, for a reason that is not theirs. ✅ Fixed in task 10.
21. ⚪ **No browser test opens `/login?ended`,** and jsdom cannot show that one tab's log out reaches another, or that the cleared cookie is gone before the read is repeated. ✅ Tested in `1e10fe5d` (`e2e/tests/password.spec.ts`): beside its second browser, a second tab of the same one, and a guest with a dead cookie.

From task 7's review:

22. ⚪ **A database connection lost during a cleanup run ends the whole API process.** Expected (2.5 point 5): a warning, and the next run an hour later. pg-pool takes its `error` listener off a connection in use, so inside any `db.transaction` a lost connection has no listener, and Node exits. The reviewer reproduced it. Older than this task, but the cleanup now opens such a transaction every hour with nobody waiting for it. ✅ Fixed in `4f52f7f3`, in `db/database.ts`, for every connection in use: a lost one goes back to the pool as broken, because Drizzle never releases one lost at `begin`, and five of those would have used up the pool. The migration lock's connection still ends the process when it is lost, now on purpose (`db/migration-lock.ts`): without the lock two tasks could migrate at once.
23. ⚪ **A failed cleanup without an error code logs nothing that tells the reason:** a lost connection gives only the name "Error". 2.5 point 5 asks for the name and the code, which was meant to keep a query's values out of the log. ✅ Fixed in `4f52f7f3`: the message too, as `reason`, only when there is no code (4.2 point 3).
24. ⚪ **The test query "does something wait for a lock" now stands in five test files.** Expected: one helper in `apps/api/src/test/`. ✖️ Rejected here: four of the copies are older than this branch, and moving them changes four files that no task touches.

From task 8's review:

25. 🟠 **The listener for a change in another tab is written twice,** in `shell/color-scheme.ts` and `shell/handedness.ts`: the same check of the key, the cleared storage and the visit's own choice. Expected: one helper, since a later correction in one of them would leave the other wrong. ✅ Fixed in `ae366880`.
26. ⚪ **Two cases in `handedness-control.test.tsx` name APR-2.4,** which is the order of the selection bar's actions, not another tab. ✅ Fixed in `ae366880`.
27. ⚪ **`e2e/tests/shell.spec.ts` names a case differently in its summary and in its title.** ✅ Fixed in `ae366880`.
28. ⚪ **The skeleton of `/settings` is a narrow centered card, and the page fills the column,** so on a desktop the box widens when the page arrives. Expected: a skeleton with the page's shape, so nothing jumps ([NFR-3.4](../../requirements/NFR-non-functional-requirements.md#nfr-3)). ✅ Fixed in `ae366880`.

From task 9's review:

29. 🟠 **No test failed without the order of the currency's saves:** in the case of two quick choices the first save was refused, so it passed also when both were sent at once. Expected: a case that fails without the code that keeps the order, since nothing else stops a slow first save from overwriting the later choice on the server. ✅ Fixed in `418f25d0`.
30. ⚪ **A failed first save can hide a later choice of the same currency** (PLN, CHF, PLN, and the first PLN fails): the old currency shows until the catalog is loaded again. ✖️ Rejected: three quick choices and a failure, and the load after the last save repairs it (4.1 point 27).
31. ⚪ **A tap on the price field's padding, or on the gap beside the symbol, did not focus the input.** Expected: the whole box acts as the field, as it did before. ✅ Fixed in `418f25d0`, with a test.
32. ⚪ **The price field wrote the look of a control a second time.** Expected: `form-field.tsx` alone owns it, so a change reaches every field. ✅ Fixed in `418f25d0` (`fieldBox`).
33. ⚪ **The summary of `use-catalog.ts` did not name its new users.** ✅ Fixed in `418f25d0`.

From task 10's review:

34. 🟠 **The test of a load still running when the account is left checked nothing:** it passed also without the line that stops the loads. Expected: a case that fails without it, since a late answer would put the account's lists or session back into memory. ✅ Fixed in `741f27f0`, for both.
35. 🟠 **In the change-password window "The passwords don't match." stayed after the new password was corrected to match.** Expected: a shown error goes as soon as it is no longer true, as on the registration page's other fields; the window said something false. ✅ Fixed in `741f27f0`.
36. ⚪ **Four files' summaries did not name the settings among their users.** ✅ Fixed in `741f27f0`.
37. ⚪ **The registration form has the fault of point 35 too,** older than this branch. ✅ Fixed in `284ad2cd`.

From task 11's review:

38. 🟠 **The reset page copied the password fields' handling from the settings' window,** and the registration held a third version. Expected: one place for a rule that the forms share, since point 35 had to be fixed in each copy and the next change can miss one. ✅ Fixed in `fa47946f` (`usePasswordFields`, used by all three).
39. ⚪ **Two checks of the reset by someone logged in could not fail:** the marker of the account went also without the page's own `forgetAccount()`. Expected: a case that fails without it, as the step asks. ✅ Fixed in `fa47946f`.
40. ⚪ **The message of a breached password went when the field was left,** with the refused password still in it, on the reset page and at the registration. Expected: it stays until the value changes, as in the settings' window (4.1 point 29), or the user sends the same password again. ✅ Fixed in `fa47946f`.
41. ⚪ **Someone logged in with an undecided import was taken from the three new pages to `/import`,** and a reset link's token was lost with the page. Expected: the pages work for someone logged in too (2.6 point 6). ✅ Fixed in `fa47946f` (4.1 point 33).

From task 12's build and review:

42. 🟠 **On a desktop the open panel covered controls of a short page,** the color scheme of `/settings` at 720 px height among them, and nothing could be scrolled clear of it. Expected: the page under the panel works (the mockup's `#guest`), and a control with the keyboard's focus is not hidden (WCAG 2.2 AA, 2.4.11). ✅ Fixed in `5bdbf2b7` (4.1 point 40).
43. 🟠 **A guest who had already become an account was sent from `/forgot-password` and `/verify` to `/login`,** since the panel's loader asked for their lists there; a link's token was lost with the page. Expected: the pages work whoever is in the browser (2.6 point 6). ✅ Fixed in `6db0c0e8` (4.1 point 34).
44. ⚪ **In a low window the panel's title and ✕ went past the top edge,** where a fixed box cannot be scrolled to. ✅ Fixed in `6db0c0e8` (4.1 point 41).
45. ⚪ **Two of the pages without the panel and one running load after `leaveAccount` had no case.** ✅ Fixed in `6db0c0e8`.

From task 13's look by eye:

46. ⚪ **With the text at 200% on a phone, the Quantity stepper of "Edit item" breaks:** its + is drawn outside the field and the number's box is squeezed to nothing. Expected: a reasonable user's controls stay usable with larger text (WCAG 2.2 AA, 1.4.4). Older than this phase, which did not change the stepper. ⏳ Filed as [#582](https://github.com/luiki-dev/szop/issues/582), ⚪ minor, in the backlog.
47. ⚪ **The settings page's first-load skeleton is one box of about 220 px, while the page has three or four cards,** so the page grows when it loads. ✖️ Dropped: a matter of taste. The loading rule of `visual-design.md` is kept (a skeleton on a first load only, after 300 ms), and the pages of one card have the same one.

From task 13's review:

48. ⚪ **"Add from the catalog" in the add bar had no outline:** the house `outline` button draws its border, and this link got the base's transparent one instead, as the guest's "Create account" did. Older than this phase. ✅ Fixed in `d8fb720a` at the cause, in `button.tsx`, before the pictures are retaken.

From task 15's mutation run:

49. **The first run, on the new files** (`account/routes.ts`, `cleanup.ts`, `limiter.ts`, `reset-links.ts`, `password/routes.ts`, under `apps/api/src/`): 87.55% of all mutants and 89.34% of the covered ones; 249 mutants, 218 killed, 26 survived, 5 without coverage. Lines are those of `6a6d3fc3`. A test named here stands in the `.test.ts` beside its file; the last run of the task confirms the kills. The ways out are those of [`testing.md`](../../development/testing.md).

| File and line | Mutant | What decides | Way out | Test or commit |
|---|---|---|---|---|
| `account/routes.ts` 77, 78 | the answer to an account deleted a moment ago: the block, the condition and both texts | [2.3](../2026-12-23-PH-29-accounts-settings-cleanup.md#23-the-api): 401 without a session; [ACC-6.2](../../requirements/ACC-accounts-and-guest-mode.md#acc-6) | ✅ Kill it | "ACC-6.2: an account deleted answers 401" |
| `account/routes.ts` 71, 132, 147, 216 | the early `return` after a refusal → never taken | 2.3: a refusal is answered once, and nothing else runs | ✅ Kill it | no warning or error is logged: the 401 and 404 cases, "ACC-3.6: a wrong current password…", "ACC-6.1: a wrong and a missing password…" |
| `account/routes.ts` 92, 117 | `{ err: error }` → `{}` | [LIM-4.11](../../requirements/LIM-limits.md#lim-4) and [2.4](../2026-12-23-PH-29-accounts-settings-cleanup.md#24-passwords-limits-and-sessions): a failure of the store is logged with what failed | ✅ Kill it | the LIM-4.11 cases |
| `account/routes.ts` 109 | `error.body?.code` → `error.body.code` | none: every error of `verifyPassword` has a body; the first run's kill was false (point 51) | ✅ Accept it | `// Stryker disable` on the line |
| `account/routes.ts` 121, 153, 191, 230 | the messages of `wrong_password`, `password_breached`, 401 and 404 → `""` | 2.3, the API's error answers | ✅ Kill it | the whole answer is compared: ACC-3.6, ACC-3.7, the reset during the breach check, the guest's 404 |
| `account/routes.ts` 167, 173 | the columns of two `SELECT … ` that are only counted or locked → `{}` | none: equivalent | ✅ Simplify the code | `44dfe213` |
| `account/routes.ts` 241, 242 | the 401 guard of `PATCH /workspace`: the condition, the block and both texts | none: `ownWorkspace` gives the same 401 | ✅ Simplify the code | `44dfe213` |
| `cleanup.ts` 39 | `rows[0]?.locked` → `rows[0].locked` | none: a `SELECT` without `FROM` always answers one row | ✅ Accept it | `// Stryker disable` on the line |
| `cleanup.ts` 53 | the column of the `notExists` subquery → `{}` or `""` | none: equivalent | ✅ Simplify the code | `44dfe213` |
| `cleanup.ts` 93 | the default clock `now` → gives nothing | [ACC-7.2](../../requirements/ACC-accounts-and-guest-mode.md#acc-7) | ✅ Kill it | "ACC-7.2: without a clock of its own it cleans by the real time" |
| `cleanup.ts` 99 | `if (cleaned)` → always | [ADR 0036](../../decisions/0036-scalability-and-isolation.md), decision 9: one instance cleans | ✅ Kill it | "ADR 0036, decision 9: logs no counts while another one holds the lock" |
| `password/routes.ts` 51 | `if (perIp === 0)` → always | [LIM-4.9](../../requirements/LIM-limits.md#lim-4) and 2.3: a request refused for the address takes no try of the email | ✅ Kill it | "LIM-4.9: a try refused for the address takes none from the email" |
| `password/routes.ts` 58 | `"Limit unavailable"` → `""` | [LIM-4.11](../../requirements/LIM-limits.md#lim-4) | ✅ Kill it | the LIM-4.11 case |
| `password/routes.ts` 94 | `&&` → `\|\|` | none: the schema refuses the passwords Better Auth's other errors are about, and a test of a too long password gets `invalid_input` | ✅ Accept it | `// Stryker disable` on the line |
| `password/routes.ts` 95 | `error.body?.code` → `error.body.code` | none: every error of `resetPassword` has a body | ✅ Accept it | `// Stryker disable` on the line |
| `password/routes.ts` 95 | the fallback `?? ""` → another text | none: equivalent | ✅ Simplify the code | `44dfe213` |
50. **The second run, on the files left from PH-18b,** in two parts so that a lost run loses less. Lines are those of `5033539f`; the last run of the task confirms the kills. **Part 1** (`auth/{sign-up,verify,breach,session}.ts`, `registration/routes.ts`, `email/templates.ts` under `apps/api/src/`, and `apps/web/src/api/auth.ts`): 87.98% of all mutants and 88.19% of the covered ones; 416 mutants, 366 killed, 49 survived, 1 without coverage.

| File and line | Mutant | What decides | Way out | Test or commit |
|---|---|---|---|---|
| `sign-up.ts` 34, 35 | the message for a field that only the server sets → nothing | none; only a hand-made request sees it | ✅ Ask the owner, settled by the proposal: keep "Invalid request." (proposal) or the schema library's "Invalid input"; not asked, the user never sees it | "a refused body answers the schema's message…" |
| `sign-up.ts` 68 | `"INVALID_BODY"` → `""` | none; the web does not read the code | ✅ Ask the owner, settled by the proposal: keep the code (proposal) or none; not asked, the user never sees it | the same test |
| `sign-up.ts` 69 | `??` → `&&` | the PH-18b spec: a refused field answers 400 with its message | ✅ Kill it | the same test |
| `sign-up.ts` 69 | the fallback "Invalid request." and `?.` | none: a failed parse has at least one issue | ✅ Simplify the code, ✅ Accept it for `?.` | `a3ac25de`, `// Stryker disable` |
| `sign-up.ts` 49 | `rows.length > 0` → always | [ACC-2.11](../../requirements/ACC-accounts-and-guest-mode.md#acc-2): a converted guest is no longer the registering guest | ✅ Kill it | "ACC-2.11: a converted guest's browser is not the registering guest" |
| `sign-up.ts` 99 | the path check → never | the after hook answers for the sign-up only | ✅ Kill it | "a guest that cannot be created is an error…" |
| `sign-up.ts` 102, 103, 104 | the hook after a sign-up changes a success or another refusal | [ACC-2.5](../../requirements/ACC-accounts-and-guest-mode.md#acc-2): only the lost race is answered as an existing address | ✅ Kill it | "the hook after a sign-up leaves … as it is" |
| `sign-up.ts` 103 | `returned.body?.code` → `returned.body.code` | none: every `APIError` here has a body | ✅ Accept it | `// Stryker disable` on the line |
| `sign-up.ts` 113 | `body.image ?? null` → `&& null` | [ACC-2.5](../../requirements/ACC-accounts-and-guest-mode.md#acc-2): both answers are alike | ✅ Kill it | "two sign-ups at once with an image answer alike" |
| `breach.ts` 31, 34 | the unread error text; `line.trim()` → `line` | none: the text is caught unread, and `Number` ignores the `\r` | ✅ Simplify the code | `a3ac25de` |
| `session.ts` 61, 86 | the messages of `guest_converted` and `session_ended` → `""` | [ADR 0079](../../decisions/0079-registration-phase-details.md), decision 6, and the spec 1.4 point 1 | ✅ Kill it | the ACC-2.11 and ACC-3.8 cases of `session.test.ts` |
| `verify.ts` 41, 43 | the status and message of a link whose account is gone → `""` | the PH-18b spec: a refused link, as Better Auth words it | ✅ Kill it | "the hook run for an account deleted meanwhile…" |
| `verify.ts` 49, 50, 51 | the guard for no registering guest, and `rows[0]?.` | none: equivalent | ✅ Simplify the code | `a3ac25de` |
| `verify.ts` 68 | the path check → never | none: `auth.ts` runs the hook for this path only; [ADR 0079](../../decisions/0079-registration-phase-details.md) keeps the guard | ✅ Accept it | `// Stryker disable` on the line |
| `email/templates.ts` 16, 18, 19 | `&`, `>` and `"` not escaped | the PH-18b spec: the link is escaped | ✅ Kill it | "says what the link is for, and escapes…" |
| `email/templates.ts` 41 | the first line of the verification email → `""` | the PH-18b spec, "The emails" | ✅ Kill it | the same test |
| `registration/routes.ts` 36 | `if (perIp === 0)` → always | [LIM-4.9](../../requirements/LIM-limits.md#lim-4) | ✅ Kill it | "LIM-4.9: a try refused for the address takes none from the email" |
| `registration/routes.ts` 43 | the log line's error and text → nothing | [LIM-4.11](../../requirements/LIM-limits.md#lim-4) | ✅ Kill it | the LIM-4.11 case |
| `web/src/api/auth.ts` 35, 88, 97, 104, 111, 123, 155, 176 | the method named in an error without a message → `""` | the web's own error messages name the request | ✅ Kill it | "an error without a message names the request" |
| `web/src/api/auth.ts` 125 | a reset's answer `"breached"`, and which refusal gives it | [ACC-3.7](../../requirements/ACC-accounts-and-guest-mode.md#acc-3) | ✅ Kill it | "resetPassword" |
| `web/src/api/auth.ts` 153, 173 | the time limit of the two reads → none | [NET-1.4](../../requirements/NET-connectivity.md#net-1) | ✅ Kill it | "NET-1.4: the reads abort after the time limit" |
| `web/src/api/auth.ts` 160, 183, 184 | an answer in an unknown shape is let through, or says nothing | the web's rule that an unexpected answer is an error (`auth.ts`'s summary) | ✅ Kill it | "an answer in an unknown shape throws" |
| `web/src/api/auth.ts` 177 | a converted guest answered as an empty workspace | [ACC-2.11](../../requirements/ACC-accounts-and-guest-mode.md#acc-2) | ✅ Kill it | "ACC-2.11: getWorkspace for a converted guest" |

**Part 2** (`apps/web/src/api/client.ts`): 86.91% of all mutants and 89.10% of the covered ones; 489 mutants, 424 killed, 1 timed out, 52 survived, 12 without coverage. The tests are in `client.test.ts`.

| File and line | Mutant | What decides | Way out | Test or commit |
|---|---|---|---|---|
| `client.ts` 203, 233 | another status than 401 [Unauthorized] with `guest_converted` goes to `/login`, or with `session_ended` is read again | [ACC-2.11](../../requirements/ACC-accounts-and-guest-mode.md#acc-2) and the file's summary: only a 401 does | ✅ Kill it | "ACC-2.11: only a 401 with guest_converted goes to /login", "a read answered … is not repeated" |
| `client.ts` 234 | any 401 is read again | the file's summary: only `session_ended` is | ✅ Kill it | "a read answered … is not repeated" |
| `client.ts` 225 | `.data?.error` → `.data.error` | the web's rule that a failed answer is an `ApiRequestError` | ✅ Kill it | "a 401 without the API's error shape is a failed request" |
| `client.ts` 235 | the repeated read has no time limit | [NET-1.4](../../requirements/NET-connectivity.md#net-1) | ✅ Kill it | "NET-1.4: a repeated read with no answer…" |
| `client.ts` 290, 292, 293 | a changed template is read as a list, or its shape is not checked | the file's summary: a template's answer gets a list's shape | ✅ Kill it | "a renamed template comes back in a list's shape", "a success in a shape this page does not know" |
| `client.ts` 391, 392 | a template's item is read as a list's, or loses its fields | the same | ✅ Kill it | "an added item comes back unchecked" |
| `client.ts` 298, 299, 343, 344, 526, 527, 617, 618, 632, 633, 704, 705 | an answer in an unknown shape is let through, or says nothing | the web's rule that an unexpected answer is an error | ✅ Kill it | "a success in a shape this page does not know" |
| `client.ts` 409, 426, 443, 456, 476, 505, 514, 523, 541, 553, 567, 577, 590, 603, 614, 628, 641, 668, 680, 693, 718, 731, 741, 754, 761, 774, 787, 801, 811, 826 | the method named in an error without a message → `""` | the web's own error messages name the request | ✅ Kill it | "a failure with no error body names the request" |

51. 🟠 **Tests that broke the database could leave it broken,** and the mutation run then counted false kills. Expected: a test leaves the database as it found it. A test that renamed `sessions` or added a trigger restored it in `finally`, which a test that timed out never reached; the worker's database is only emptied between mutants, so every later test there failed and "killed" its mutant. ✅ Fixed: the restore is in `onTestFinished`. The runs after the fix, on all the files that had survivors, showed what had been hidden; one more survivor of the web came with them. Scores of those runs: the API 99.78% (460 mutants, one survived), the web with `limiter.ts` 99.85% (689 mutants, one survived); both survivors are rows here.

| File and line | Mutant | What decides | Way out | Test or commit |
|---|---|---|---|---|
| `password/routes.ts` 106 | "This link no longer works." → `""` | [2.3](../2026-12-23-PH-29-accounts-settings-cleanup.md#23-the-api), the API's error answers | ✅ Kill it | the `invalidToken` cases compare the message |
| `password/routes.ts` 61, 115 | `{ err: error }` → `{}` | [LIM-4.11](../../requirements/LIM-limits.md#lim-4) | ✅ Kill it | "a count that cannot be cleared is logged…" and the LIM-4.11 case |
| `password/routes.ts` 88 | the message of `password_breached` → `""` | [ACC-3.7](../../requirements/ACC-accounts-and-guest-mode.md#acc-3) | ✅ Kill it | the ACC-3.7 case |
| `limits/limiter.ts` 107 | the subject `"emails"` → `""` | none: equivalent, a key no counter uses counts the same | ✅ Accept it | `// Stryker disable` on the line |
| `web/src/api/client.ts` 208 | any failure with the account marker goes to `/login?ended` | [ACC-3.8](../../requirements/ACC-accounts-and-guest-mode.md#acc-3): only an ended session does | ✅ Kill it | "with the marker, a failure that is not a 401 opens no page" |

From task 15's review, all of them for the fix round of `/finish-phase`:

52. ⚪ **`import.test.ts` can still leave its trigger behind:** it drops `fail_guest_delete` in `finally`, which a test that timed out never reaches, the defect of point 51. It matters because the test also runs for mutants of files that are mutated. ✅ Fixed in `7518a83c`: `onTestFinished`, as in `sign-up.test.ts`.
53. ⚪ **The accepted `&&` → `||` in `password/routes.ts` is not equivalent:** `testing.md` accepts a mutant only when no test could tell it apart, and a fake `auth` that throws another error does. With the mutant, a failure of ours would be answered as a used link. ✅ Fixed in `7518a83c`: that test stands in the place of the comment.
54. ⚪ **New cases in `client.test.ts` put globals and timers back in their last lines,** which a failed assertion skips, so one failure can cause others; the file's other block uses `afterEach`. One case also repeats `stubLocation()`. ✅ Fixed in `7518a83c`: `afterEach` and the shared helper.

From the whole-branch review (Opus 5.6, `a00b37d4..245c8177`: ready to merge with fixes, nothing critical):

55. 🟠 **A deletion that was refused said "Your account was deleted.":** [ACC-6](../../requirements/ACC-accounts-and-guest-mode.md#acc-6) and any user expect that sentence to be true. The web took every 401 [Unauthorized] for a deletion, but when the password was changed on another device the session is over, the API answers 401 and deletes nothing. The user would have no reason to come back, and the data would stay. ✅ Fixed in `a2ab7395`: a 401 counts as a deletion only after a try that got no answer; otherwise it opens `/login?ended`.
56. ⚪ **"Your data was deleted." to a guest whose lists had moved to an account:** the same rule for 401 `guest_converted`, which every other call sends to the login page. ✅ Fixed in `a2ab7395`.
57. ⚪ **Three documents did not match the code:** `visual-design.md` described, with an old picture, a "Checkboxes" group that the list's menu no longer has; `stack-overview.md` spoke of the cleanup's lock as of something to come; [NFR-4](../../requirements/NFR-non-functional-requirements.md#nfr-4).12 listed three of the six paths as if they were all. ✅ Fixed; the picture is removed.
58. ⚪ **File summaries against `file-summaries.md`:** the one of `e2e/support/mailpit.ts` leaves out a user of the file, three have a line over 80 characters, and two are wrapped badly. ✅ Fixed in `907a3659` and `96c255be`.
59. ⚪ **"Couldn't change the password. Check your connection and try again." for a moment,** when the session ended elsewhere, before the login page opens; the two windows of a deletion stay quiet. A user could expect no error at all, since the next page says what happened. ✖️ Dropped: no document asks for it, every other form of the app does the same, and the message is gone as soon as the page loads. In a deletion the silence matters more: any sentence there would be read as the answer to "is it deleted?".
60. 🟠 **Two end-to-end journeys failed at random in the PR's first CI run** (found on [#583](https://github.com/luiki-dev/szop/pull/583); each passed on its retry, and a flaky test fails the run): "a guest saves, loads, gives and deletes categories orders" and "a guest turns sorting off and on…". Expected ([testing.md](../../development/testing.md)): a flaky test is a bug. Both opened another page by its address right after a change, which cancels a request still on its way: the recordings show the `PATCH` as aborted, and the next page without the change. The second one is this phase's (the settings moved to a page of their own), the first is older. In the app the menu's links do not reload the page, so nothing is lost there. ✅ Fixed in `a9fe8d40`: both wait for the server's answer first. With slowed saves the old versions fail at the same lines and the new ones pass; then 60 of 60 runs passed in the three browsers.
61. 🟠 **CodeQL reports six new alerts of high severity, which block the merge** ([CI/CD](../../development/ci-cd.md#codeql)). Read one by one, none is a fault of the code:
    - **"Password hash with insufficient computational effort", three times,** in `account/routes.test.ts` (lines 490 and 836) and `password/routes.test.ts` (513): the tests build the SHA-1 answer of the breach check's service. The same kind was dismissed by the owner in [ADR 0079](../../decisions/0079-registration-phase-details.md).
    - **"Missing rate limiting", twice,** in `account/routes.ts` (145 and 211), the change of the password and the deletion of the account: both are under the limit of all requests (`request-limit.ts`) and under the count of wrong passwords ([LIM-4](../../requirements/LIM-limits.md#lim-4).12), which CodeQL does not recognize as limits.
    - **"Clear text storage of sensitive information", once,** in `registered-address.ts` (12): only the email address is kept in the browser, for "Send the link again". CodeQL follows it from `usePasswordFields`, which holds the password beside it.

    ✖️ Dismissed by the owner as no faults (2026-12-24); the CodeQL check has passed since.

From the owner's hand checks (`/demo-check`, 2026-12-25):

62. ⚪ **A used reset link opened the form, and "Link not valid" came only after a submit.** Expected: 1.6 point 3, "Open the same link again: 'Link not valid'", and any user's expectation, since `/verify` says it at once. The page asked the server nothing on opening, so someone typed a new password twice before learning that the link was dead; the link itself never worked twice. ✅ Fixed: `POST /api/password/reset/check` looks the link up without using it, and the page asks it on opening. Decided alone: the form shows at once and gives way to "Link not valid", with no waiting state to design; a check that fails leaves the form, as the submit still tells; the check has no limit of its own beyond the one of all requests, like the reset, since the random token cannot be guessed.
