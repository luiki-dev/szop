# ADR 0099 — Passwords, settings and automatic cleanup phase details

- **Status:** ✅ Accepted
- **Date:** 2026-12-24
- **Supersedes:** [ADR 0003](0003-abuse-protection.md), decision 4 (how long a guest's data lives); [ADR 0071](0071-list-items-phase-details.md), decision 13 (a fixed €)
- **Refines:** [ADR 0049](0049-app-shell-phase-details.md), decision 6, and [ADR 0094](0094-archive-orders-and-templates-phase-details.md), decision 21 (where the color scheme and Handedness are set); [ADR 0057](0057-guests-first-list-phase-details.md), decision 11 (how long a session lasts); [ADR 0088](0088-redis-and-limits.md), decision 6 (what counts as a failed login)
- **Completes:** [ADR 0036](0036-scalability-and-isolation.md), decision 9 (the cleanup job)
- **Settles:** [OP-133](https://github.com/luiki-dev/szop/issues/398) and [OP-179](https://github.com/luiki-dev/szop/issues/555) (a place for the settings), [OP-162](https://github.com/luiki-dev/szop/issues/499) (what a log out leaves in memory), [OP-166](https://github.com/luiki-dev/szop/issues/503) (a cleared field keeps its error) and bug [#284](https://github.com/luiki-dev/szop/issues/284)

## Context

**Problem:** whoever forgot their password lost their lists for good, and whoever suspected a stranger in their account could neither change the password nor log the other devices out. Nobody could delete their data. Every price was in euro. **Problem:** a guest was never told that only one browser opens their lists, and the database kept every guest, unconfirmed account, ended session and spent link for ever, so it could only grow.

[PH-29](../roadmap.md#ph-29-password-reset-and-change), [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) and [PH-31](../roadmap.md#ph-31-automatic-cleanup) were built as one spec, [`2026-12-23-PH-29-accounts-settings-cleanup.md`](../specs/2026-12-23-PH-29-accounts-settings-cleanup.md), since the settings page, the end of a session and the deletion of a user are shared by all three.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | How long a guest's data lives | Tiers of 3 and 30 days (before); 15 days; 30 days from the last change; 30 days from the last visit | **30 days from the last time they opened Szop, for everyone.** One rule fits in one sentence for the guest. The rate limits already bound what a script can pile up. The owner's choice. |
| 2 | How the last visit is known | A `last_active_at` column; the session's own end | **The session's end: a guest without an unexpired session is one nobody can open.** The session already slides, at most once a day, so it lasts **31 days**, or a guest could lose the lists after 29. No new column. Claude. |
| 3 | How a guest learns it | A pop-up; after the deletion only; a panel that blocks nothing | **A panel behind an ⓘ icon, open by itself while the browser has no data,** folded by ✕, by a move to another screen or by the first change. The owner's choice, on a mockup. |
| 4 | Where the settings are | The menu's footer (before); one page | **One page, `/settings`, for guests and accounts.** The color scheme and Handedness stay on the device; the currency belongs to the workspace. The owner's choice. |
| 5 | The currency | Every currency of the world; ten | **Ten, all with two decimal places; a change replaces the symbol and recalculates nothing.** The database checks only the shape of the code, so more need no migration. The owner's choice. |
| 6 | After a reset | Logged in by the link; a login with the new password | **A login.** The link alone opens nothing. It works once, for an hour, is stored as a hash, and does not confirm the address. A reset and a change log out the other devices, cancel every other reset link and send an email. The owner's choice; the hash and the other links are Claude's. |
| 7 | The limit of wrong passwords | A count per form; one count per account | **One count for the login, the change of the password and the deletion of the account:** ten within 15 minutes, then a full 15 minutes with no password taken. A right password starts the count again, and a reset lifts the block. A guesser gains nothing by changing the form. The owner's choice. |
| 8 | A session that ended elsewhere | A new, empty guest (before); the login page | **The login page, which says "You were logged out. Log in again.".** The server cannot tell whose session a dead cookie was, so the browser keeps a marker in `localStorage` that it had an account's session. Claude's proposal, approved by the owner. |
| 9 | The routes for the password and the account | Better Auth's own endpoints; our routes over its functions | **Our own routes; Better Auth's allowlist stays at six endpoints.** Its change of the password would replace the current session, and with it the unanswered "Import your lists?". Claude. |
| 10 | Deleting an account | A grace period; a link in an email; at once | **At once, after the password, in a dialog that lists what goes;** a guest confirms without one. The app says "deleted" only when the server deleted something, or when an earlier try got no answer. The owner's choice; the last rule is Claude's, from the whole-branch review. |
| 11 | The cleanup | A scheduled task outside the API; an hourly job inside it | **An hourly job in the API, one transaction under a try-lock that ends with it** (`pg_try_advisory_xact_lock`). It deletes guests by decision 1, accounts not confirmed for 7 days, ended sessions and expired links, and keeps a guest whose lists an account has not decided about yet. Nothing new on AWS. The owner's choice; the details are Claude's. |

## Consequences

- **Whoever knows an address can block its password for 15 minutes** with ten wrong ones, again and again, now also for the change and the deletion. A reset lifts it, and devices already logged in keep working. This and the other accepted risks are in [the threat model](../architecture/threat-model.md).
- **The cleanup deletes for good.** Its tests pin who stays as well as who goes, and it logs the counts.
- **A new table that belongs to a workspace needs a foreign key with `ON DELETE CASCADE`** and a row in the deletion's test, which fails until it has one.
- **A call that means something of its own by a 401 [Unauthorized] looks at the status first:** the shared error path takes every other one for a session that ended.
- **Sharing will need the currency on the list:** today it is read from the reader's own workspace.
- **A password reset that fails halfway** leaves the link spent and the old password in force: Better Auth's steps run without a transaction. It costs a new link and opens nothing.
