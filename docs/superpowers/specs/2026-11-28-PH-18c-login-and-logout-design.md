# PH-18c Login and logout: design

## Contents

- [Goal](#goal)
- [Decisions](#decisions)
- [The design](#the-design)
  - [The screens](#the-screens)
  - [Logging in](#logging-in)
  - [The unverified sign-in](#the-unverified-sign-in)
  - [Logging out](#logging-out)
  - [Tokens out of the log (SEC-04)](#tokens-out-of-the-log-sec-04)
  - [A failed verification call (OP-149)](#a-failed-verification-call-op-149)
  - [Focus and Cancel on the forms (OP-150)](#focus-and-cancel-on-the-forms-op-150)
  - [The account box against its mockup (OP-151)](#the-account-box-against-its-mockup-op-151)
  - [The hovered primary button (#459)](#the-hovered-primary-button-459)
  - [Toasts centered on the content (#465)](#toasts-centered-on-the-content-465)
- [Acceptance criteria](#acceptance-criteria)
- [Tests](#tests)
- [Documentation](#documentation)
- [Demo check](#demo-check)
- [Risks](#risks)
- [Out of scope](#out-of-scope)
- [Left to the builder](#left-to-the-builder)

## Goal

A registered user logs in and out on any device, from the screens [PH-18b](../../roadmap.md#ph-18b-registration) designed, with the registration's loose ends tidied ([PH-18c](../../roadmap.md#ph-18c-login-and-logout)).

## Decisions

[ADR 0081](../../decisions/0081-login-and-logout-phase-details.md#decisions).

## The design

### The screens

The approved mockups are [`ph-18b-journey-v5.html`](../../architecture/visual-design/ph-18b-journey-v5.html), section 4 (the login states) and section 1 (the account box with Log out), and [`ph-18c-verify-failed.html`](../../architecture/visual-design/ph-18c-verify-failed.html) (the new state of `/verify`). Wording not on a mockup is the builder's, in the tone of the others.

| Screen or state | What it shows |
|---|---|
| `/login` | The form card of `/register`: "Email", "Password" (with Show), "Log in" as the main button, Cancel, "No account yet? Create account". "Forgot your password?" is [PH-29](../../roadmap.md#ph-29-password-reset-and-change)'s and is not shown. Opened as `/login?confirmed`, PH-18b's notice "Your address was confirmed in another browser. Log in here to see your lists." stays above the form, and the email field is filled from the registered address kept in `localStorage`. The line "Logging in comes with the next update." goes. |
| `/login` · failed | "Wrong email or password." as an alert above the form; the email stays, the password is cleared. The same for an unknown address, a guest's address, a wrong password and any other 401. |
| `/login` · not confirmed | Only after the right password: "Confirm your address first. Open the link we sent to <the address>.", "Send the link again" as the main button, Cancel. The form is not shown. |
| `/login` · could not reach | A timeout, no answer, a 429 or a 5xx: an alert in the style of `/register`'s ("Couldn't log in. Check your connection and try again."; for 429, wait a minute); the form stays filled. |
| The account box, logged in | The name, the email under it, "Log out" as an outline button (38 px in the mockup, the house `Button` here). |
| `/verify` · failed | [OP-149](#a-failed-verification-call-op-149). |

### Logging in

- **The API.** `POST /api/auth/sign-in/email` joins the allowlist of `apps/api/src/auth/routes.ts` ([NFR-4](../../requirements/NFR-non-functional-requirements.md#nfr-4).12); `POST /api/auth/sign-out` is already on it. Better Auth's handler is used as it is: in 1.7.25 it hashes the given password when the address is unknown or has no password (a guest), so every failure costs one scrypt and answers 401 `INVALID_EMAIL_OR_PASSWORD`, and it checks `emailVerified` only after the password ([ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).2, [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).11; the login part of [OP-055](https://github.com/luiki-dev/szop/issues/109)). No hook of ours runs on sign-in, and `emailVerification.sendOnSignIn` stays unset (false), so an unverified sign-in sends no email. `rememberMe` is left at its default (a persistent cookie). Better Auth's default limit on `/sign-in/email` applies; per-email limits are [PH-20](../../roadmap.md#ph-20-quotas-and-rate-limits)'s.
- **No log line holds the address or password** of a sign-in: the logger already passes Better Auth's messages only, at `warn` and above (`auth.ts`); a test pins it for a failed and a successful sign-in.
- **The guest stays.** A sign-in from a browser with a guest session leaves the guest and its workspace untouched: the anonymous plugin has `disableDeleteAnonymousUser` and no `onLinkAccount`. The browser's cookie becomes the account's; the guest's lists stay in the database, unseen, until [PH-19](../../roadmap.md#ph-19-guest-data-on-login) asks ([ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).12). A converted guest's cookie (`guest_converted`) is replaced the same way.
- **The web client.** `signIn(email, password)` in `apps/web/src/api/auth.ts`, a plain `fetch` with `deadline()` like `signUp`, returns one of: logged in, wrong credentials (401), not verified (403 `EMAIL_NOT_VERIFIED`), or throws for anything else. On success the page resets the query cache (`resetQueries`, as `/verify` does), forgets the registered address, and navigates to Lists with `replace: true`. No toast.
- **Already logged in.** `/login` opened with an account session goes straight to Lists; a guest, a converted guest or a session still loading sees the form. `useSession` already tells them apart (`user` is null for a guest).

### The unverified sign-in

On 403 `EMAIL_NOT_VERIFIED` the page shows the "not confirmed" state with the address typed. "Send the link again" calls the existing `resendLink(email)` (`/api/registration/resend`, which answers the same for any address), stores the address as the registered one, as the sign-up does, and goes to `/register/sent`, as [`ph-18b-journey-v5.html`](../../architecture/visual-design/ph-18b-journey-v5.html) notes ("sends at once, without this page"). A failed resend shows `/register/sent`'s existing error alert on the not-confirmed state. Cancel leaves as on the form.

### Logging out

"Log out" in the account box calls `POST /api/auth/sign-out` (Better Auth deletes the session row and clears the cookie), then resets the query cache and navigates to Lists. The next request finds no session and `withSession` signs in a new guest, so the browser is a new guest with no lists ([ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).1). No confirmation. On a phone the menu sheet closes (`onNavigate`). A 401 from sign-out (the session already gone) counts as logged out. If sign-out fails otherwise (timeout, 5xx), nothing changes and a toast says "Couldn't log out. Check your connection and try again." Only this browser's session ends; other devices stay logged in.

### Tokens out of the log (SEC-04)

[#344](https://github.com/luiki-dev/szop/issues/344), as [SEC-04](../../audits/2026-11-01-security-audit.md#sec-04-session-tokens-can-reach-the-log-and-are-stored-in-plain-text) proposes: an `err` serializer on the API's pino logger (`apps/api/src/logger.ts` or where the logger options live) that, for a `DrizzleQueryError` anywhere in the error's `cause` chain, drops its `params` and the "params: …" part of its message, keeping the query text, so the request log can show what failed but no parameter value. It is set in the root pino options, so it applies to every logged error, the request log's `err` included, not only the session lookup. Better Auth's own logging is already message-only (PH-18b). Session tokens stay stored as issued; the threat model already says so (PH-43, [#353](https://github.com/luiki-dev/szop/issues/353)), and hashing them is not done ([ADR 0081](../../decisions/0081-login-and-logout-phase-details.md), decision 8). The threat model's Auth row loses "until PH-18c fixes it".

### A failed verification call (OP-149)

[OP-149](https://github.com/luiki-dev/szop/issues/460), from [`ph-18c-verify-failed.html`](../../architecture/visual-design/ph-18c-verify-failed.html):

- `verifyEmail(token)` tells three outcomes apart: verified, refused (Better Auth's 4xx: `INVALID_TOKEN`, `TOKEN_EXPIRED`, a 401 for a replaced account), and failed (no answer, the time limit, a 5xx, a failed workspace move). Today it returns a boolean and both of the last two are "Link not valid".
- Failed shows the new state on the same card: the hourglass, "Your address isn't confirmed yet." as its heading, "We couldn't reach Szop. Check your connection and try again.", "Try again" as the main button, and "Your link still works: you can also open it from the email again." Heading and text are in an `role="alert"` region and focus moves to the heading.
- The token is still removed from the address bar before the first call ([NFR-4](../../requirements/NFR-non-functional-requirements.md#nfr-4).8); the page keeps it in its state, so "Try again" repeats the call ("Confirming your address…" again, then on as today). A reload has no token and shows "Link not valid", as today.

### Focus and Cancel on the forms (OP-150)

[OP-150](https://github.com/luiki-dev/szop/issues/461):

- **Focus on a refused submit**, on `/register`, `/register/resend` and `/login`: to the first invalid field when a field's own check fails, else to the failure alert (which gets `tabIndex={-1}`), so a keyboard or screen-reader user lands on the reason.
- **Cancel returns to the page before the journey.** The journey's pages are `/register`, `/register/sent`, `/register/resend` and `/login`; Cancel on any of them goes to the last page outside them, Lists if there is none, as after a reload or a page opened directly, such as `/login?confirmed` from another tab (today it goes one step back, so after "Wrong address? Start again" it lands on `/register/sent`; [ADR 0079](../../decisions/0079-registration-phase-details.md), decision 9).
- **Spacing.** On every form of `FormCard`, the main button stands 24 px below the last field (Cancel stays 12 px under it), so it does not read as another field. Agreed in text with the owner, who declined a mockup ([ADR 0069](../../decisions/0069-ask-before-a-mockup.md)); [ADR 0081](../../decisions/0081-login-and-logout-phase-details.md), "Settled while building", decision 10.

### The account box against its mockup (OP-151)

[OP-151](https://github.com/luiki-dev/szop/issues/462): with Log out in place, the box is compared in a browser (Chrome DevTools) with section 1 of [`ph-18b-journey-v5.html`](../../architecture/visual-design/ph-18b-journey-v5.html), light and dark, on `/login`, `/register` and Lists, as a guest and logged in. The current page's entry stops looking pressable (no `buttonVariants()` hover on it); padding, gap, text size, the button's height and the link colour follow the mockup. A difference that is better kept as built is listed for the owner, not changed.

### The hovered primary button (#459)

[#459](https://github.com/luiki-dev/szop/issues/459): the `default` variant of `apps/web/src/components/ui/button.tsx` gets a hover background that keeps 4.5:1 with `text-primary-foreground` in both schemes ([NFR-2](../../requirements/NFR-non-functional-requirements.md#nfr-2).2), from the existing tokens (for example a darker mix of `--primary` in light). The E2E workaround that moves the mouse away in `e2e/tests/registration.spec.ts` goes, and the axe check runs with the button hovered.

### Toasts centered on the content (#465)

[#465](https://github.com/luiki-dev/szop/issues/465): the toast viewport (`apps/web/src/shell/toasts.tsx`) is centered on the shell's content column by default, on a phone and a desktop, so no screen has to set anything; a list's screen still narrows it to its haul and raises it above the add bar, as `list-page.tsx` does now. Every screen that shows a toast is checked: Lists, a list, `/register/sent`, `/register/resend`, `/verify`, `/login`, the log-out toast and the design page.

## Acceptance criteria

The texts are in [ACC](../../requirements/ACC-accounts-and-guest-mode.md) as reviewed in the brainstorm; [ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2)'s list is finalized with this phase.

- [ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2).8: whole.
- [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).1, .2, .11, .12: whole.

## Tests

Following [testing.md](../../development/testing.md), each test of a criterion named with its ID:

- **Unit:** the `err` serializer: a `DrizzleQueryError` with params, alone and as the cause of another error two levels down, loses its params and their copy in the message and keeps the query; any other error passes unchanged.
- **Integration (API, PostgreSQL):** each case registers and verifies its own address (or uses the existing helpers) and, against Better Auth's per-IP limit, its own client IP.
  - [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).1: a verified account signs in with a session cookie; `get-session` returns it; sign-out clears it, and the next request without a cookie gets a new guest with no workspace.
  - [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).2: an unknown address, a guest's (no password) and a wrong password answer the same status and body, and each computes one password hash (a spy on `ctx.password.hash`/`verify`, or the configured hasher); no timing measured.
  - [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).11: an unverified account with the right password answers 403 `EMAIL_NOT_VERIFIED` and sends no email; with a wrong password, the 401 of the case above.
  - [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).12: signing in with a guest's cookie whose guest has a list leaves that guest and its workspace untouched, and the account's lists are its own.
  - [ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2).8: the account's lists read from two cookies (two sign-ins) are the same.
  - [NFR-4](../../requirements/NFR-non-functional-requirements.md#nfr-4).12: `/sign-in/email` answers; a path still closed stays 404.
  - SEC-04: a failing session query (the pool closed, or a stubbed adapter) leaves no token in the captured log; no log line holds the address or password of a sign-in.
- **Component (web):** `/login`'s states as in the mockup (form, failed with the password cleared, not confirmed, could not reach, `?confirmed` with the email filled, already logged in); "Send the link again" to `/register/sent`; the account box's Log out (reset, to Lists; a failure's toast); `/verify`'s failed state, its focus and "Try again"; focus on a refused submit on the three forms; Cancel's destination after "Start again"; the toast viewport's default anchor.
- **E2E (Playwright, Mailpit):** register and verify, log out (an empty guest), log in again and see the lists ([ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).1); log in from a second browser context and see the same lists ([ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2).8); a wrong password shows the one message ([ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).2); an unverified account's right password shows "Confirm your address first" ([ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).11).
- **Accessibility:** the axe checks on `/login`'s states and `/verify`'s failed state, with a primary button hovered.

## Documentation

- [ACC](../../requirements/ACC-accounts-and-guest-mode.md), [UC](../../requirements/UC-use-cases.md) ([UC-8](../../requirements/UC-use-cases.md#uc-8-guest-becomes-a-user) completed) and the [index](../../requirements/functional-requirements.md): ACC-3.12 added and the statuses, in this commit; the criteria ✅ as they are delivered.
- [`architecture.md`](../../architecture/architecture.md): login and logout, the guest left on login, the `err` serializer.
- [`threat-model.md`](../../architecture/threat-model.md): `/sign-in/email` as an entry point, equal answers on a failed login, SEC-04's wording.
- [`stack-overview.md`](../../architecture/stack-overview.md): user enumeration and the dummy hash that keeps a failed login's time equal.
- [`visual-design.md`](../../architecture/visual-design.md): the login page, the account box with Log out, `/verify`'s failed state with its mockup, the toasts' default anchor, the primary button's hover.
- [`glossary.md`](../../glossary.md): user enumeration, if not there yet.

## Demo check

- **Local (the production-like environment):** log in and out; a wrong password; an unverified account's login and "Send the link again"; log in in a private window and see the same lists; a guest with a list logs in and its list is not in the account; `/verify` with the API stopped shows the failed state, and "Try again" after starting it confirms; the toasts' position on Lists and a list, on a phone and a desktop; the account box against the mockup; the hovered button's contrast.
- **AWS:** none; nothing in this phase depends on AWS.

Checked by hand: [ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2).8, [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).1, [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).11, [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).12.

## Risks

- **A Better Auth upgrade drops the dummy hash or reorders the checks.** [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).2 and [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).11 rest on Better Auth's sign-in code; the integration tests pin both, so an upgrade that changes them fails CI.
- **The anonymous plugin on sign-in.** Its after hook runs on `/sign-in/*`; with `disableDeleteAnonymousUser` and no `onLinkAccount` it should do nothing. The [ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).12 test checks the guest after a sign-in.
- **Logging out leaves the old guest's cached data on screen** if a query is not reset; the component test checks Lists is empty after Log out.
- **The serializer misses a Drizzle error shape** (another driver error that quotes parameters). It covers `DrizzleQueryError`, the one Drizzle 0.45 raises; the threat model says so.
- **A replaced registration's password** ([PH-18b](../../roadmap.md#ph-18b-registration)'s Risks): with login in place, a stranger who signed up another person's address and got it verified by that person can now log in. Accepted then, unchanged here; PH-20's limits narrow it.

## Out of scope

- The `/import` question after login: [PH-19](../../roadmap.md#ph-19-guest-data-on-login).
- "Forgot your password?", reset and change, and revoking other sessions: [PH-29](../../roadmap.md#ph-29-password-reset-and-change).
- Per-email login limits: [PH-20](../../roadmap.md#ph-20-quotas-and-rate-limits).
- Logging out of every device, and a list of sessions.
- Hashing session tokens in the database.

## Left to the builder

- The names of files, functions and test helpers.
- Where the `err` serializer lives, and how a test makes the session query fail.
- How Cancel knows the page before the journey (navigation state carried through the journey, or `replace` on the journey's own links), as long as the rule above holds.
- The hover colour of #459, within 4.5:1 and the design tokens.
- How the toast viewport finds the content column (a CSS variable the shell sets, or the viewport placed inside the content column).
- The exact wording of messages the mockups do not show.
