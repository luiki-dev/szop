# ADR 0081 — Login and logout phase details

- **Status:** ✅ Accepted
- **Date:** 2026-11-28
- **Completes:** [ADR 0012](0012-security-baseline.md), decision 12 (no enumeration on login, see decision 6); [ADR 0079](0079-registration-phase-details.md), decision 9 (Cancel's destination, see decision 13)
- **Settles:** [SEC-04](../audits/2026-11-01-security-audit.md#sec-04-session-tokens-can-reach-the-log-and-are-stored-in-plain-text) ([#344](https://github.com/luiki-dev/szop/issues/344)), [OP-149](https://github.com/luiki-dev/szop/issues/460), [OP-150](https://github.com/luiki-dev/szop/issues/461), [OP-151](https://github.com/luiki-dev/szop/issues/462), the login part of [OP-055](https://github.com/luiki-dev/szop/issues/109)

## Context

[PH-18b](../roadmap.md#ph-18b-registration) built registration, verification and the account box, and drew every screen of login on [`ph-18b-journey-v5.html`](../architecture/visual-design/ph-18b-journey-v5.html) ([ADR 0079](0079-registration-phase-details.md), decisions 2 and 3); its `/login` holds only the "confirmed elsewhere" notice. Better Auth 1.7.25's `/sign-in/email` already hashes the given password for an unknown address or a guest, and checks the address's verification only after the password. PH-18b's finishing triage left three open points on the same forms and shell, and two minor web bugs were triaged into this phase at the start of its brainstorm.

## Changes to the roadmap

- PH-18c also takes [OP-149](https://github.com/luiki-dev/szop/issues/460), [OP-150](https://github.com/luiki-dev/szop/issues/461), [OP-151](https://github.com/luiki-dev/szop/issues/462), [#459](https://github.com/luiki-dev/szop/issues/459) and [#465](https://github.com/luiki-dev/szop/issues/465), and delivers [ACC-3](../requirements/ACC-accounts-and-guest-mode.md#acc-3).12.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | The phase's approach | — | **Full path; one new concept, the secure session (a failed login that tells nothing, tokens kept out of the log); about 9 tasks; stops after named tasks, named in the plan** (for example after a working login and after SEC-04). Claude's recommendation; the owner chose it. |
| 2 | The phase's size | One phase of about 9 tasks; PH-18c of about 5 tasks and a bounded phase for the open points and bugs. | **One phase**, past [ADR 0072](0072-phase-approach-per-phase.md)'s about 8: the open points and bugs touch the forms and shell this phase changes anyway, and bring no second concept. Claude's recommendation; the owner chose it. |
| 3 | The triage of [#459](https://github.com/luiki-dev/szop/issues/459) and [#465](https://github.com/luiki-dev/szop/issues/465) | This phase; a later web phase. | **This phase**, both ⚪ Minor: the login form's axe check meets the hovered button, and login and logout show toasts outside a list. Claude's recommendation; the owner chose it. |
| 4 | [ACC-2](../requirements/ACC-accounts-and-guest-mode.md#acc-2)'s list and the criteria the phase delivers | — | **[ACC-2](../requirements/ACC-accounts-and-guest-mode.md#acc-2).8 and [ACC-3](../requirements/ACC-accounts-and-guest-mode.md#acc-3).1, .2 and .11 kept as written; ACC-2's list finalized.** Reviewed with the owner. |
| 5 | What login does with the browser's guest | A criterion for it; none until PH-19. | **A new criterion, [ACC-3](../requirements/ACC-accounts-and-guest-mode.md#acc-3).12: login goes straight to Lists, and the guest's lists stay in the browser, unseen, until [PH-19](../roadmap.md#ph-19-guest-data-on-login) asks.** The mockup said so but no criterion did, so no test would guard that login neither loses nor moves the guest's data. Claude's proposal; the owner approved it. |
| 6 | Equal answers on a failed login ([ACC-3](../requirements/ACC-accounts-and-guest-mode.md#acc-3).2) | Our own hook with a dummy hash; Better Auth's handler as it is. | **Better Auth's handler as it is**, pinned by a test that checks the same answer and one password hash for an unknown address, a guest's and a wrong password, with no timing measured, which would be flaky. Better Auth 1.7.25 already hashes on both unknown paths and checks verification after the password. Claude's recommendation; the owner approved it. |
| 7 | "Send the link again" on an unverified login | Through `/register/resend`; at once. | **At once:** the existing resend, the address stored as the registered one, then `/register/sent`, as the mockup notes. No new screen. Claude's call. |
| 8 | SEC-04 | A log serializer only; the serializer and session tokens stored hashed. | **A pino `err` serializer that drops a `DrizzleQueryError`'s parameters, and their copy in its message, through the cause chain; tokens stay stored as issued.** It is the audit's fix, and the threat model already describes stored tokens as they are. Hashing would need a layer under Better Auth's adapter, a spike and 2 to 3 more tasks, for a small gain: a dumped token is useless without the secret that signs the cookie. Claude's recommendation; the owner chose it. |
| 9 | Logging out | Sign-out then an immediate guest sign-in; sign-out and a guest at the next request. | **Sign-out, the query cache reset, Lists; `withSession` signs in the new guest at the next request.** No confirmation, as on the mockup; a 401 counts as logged out. Claude's call. |
| 10 | [OP-149](https://github.com/luiki-dev/szop/issues/460): a failed verification call | Its own state; "Link not valid" for every failure (today). | **A state of `/verify` for no answer, the time limit or a 5xx, from [`ph-18c-verify-failed.html`](../architecture/visual-design/ph-18c-verify-failed.html): the hourglass, "Your address isn't confirmed yet.", "Try again" with the token kept in memory, and a note that the link still works.** A refused token stays "Link not valid". The owner approved the mockup; the hourglass and "Try again" are Claude's proposals. |
| 11 | [#465](https://github.com/luiki-dev/szop/issues/465): where toasts sit | Each screen sets the variables (today); the shell's content column as the default anchor. | **The content column by default**, a list's screen narrowing it to its haul, so no other screen sets anything. Claude's call. |
| 12 | [OP-150](https://github.com/luiki-dev/szop/issues/461): focus on a refused submit | — | **To the first invalid field, else to the failure alert**, on `/register`, `/register/resend` and `/login`. Claude's call. |
| 13 | [OP-150](https://github.com/luiki-dev/szop/issues/461): Cancel's destination | One step back (today); the last page outside the journey. | **The last page outside `/register`, `/register/sent`, `/register/resend` and `/login`, Lists if none**, as [ADR 0079](0079-registration-phase-details.md), decision 9, meant. Claude's call. |

## Settled while building

## Consequences

- A verified user logs in on any device; until [PH-19](../roadmap.md#ph-19-guest-data-on-login), a browser's guest lists stay unseen after a login.
- [ACC-3](../requirements/ACC-accounts-and-guest-mode.md#acc-3).2 and .11 rest on Better Auth's sign-in code; an upgrade that changes it fails the integration tests.
- A stranger who replaced someone's pending registration and had it verified can now log in to that account ([PH-18b](../roadmap.md#ph-18b-registration)'s accepted risk); [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits)'s limits narrow it.
- No logged error carries a Drizzle query's parameters; a database dump still holds live session tokens, usable only with the secret.
