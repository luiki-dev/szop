# PH-18c Login and logout Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Implementers:** read [`docs/superpowers/plans/CLAUDE.md`](CLAUDE.md) before your task.

**Goal:** A registered user logs in and out on any device, from the screens PH-18b designed, with the registration's loose ends tidied.

**Architecture:** Better Auth's `/sign-in/email` and `/sign-out` used as they are, behind the allowlist, pinned by integration tests (equal answers, one password hash, verification checked after the password, the guest left alone). A pino `err` serializer strips Drizzle's query parameters from every logged error. In the SPA, `signIn` and `signOut` in `api/auth.ts`, the `/login` form with its states, Log out in the account box, a "could not reach" state on `/verify`, focus and Cancel rules on the journey's forms, and two CSS fixes (the primary button's hover, the toasts' default anchor).

**Tech Stack:** Better Auth 1.7.25 (email and password, anonymous plugin), Drizzle 0.45 and PostgreSQL, Fastify and pino, React 19 and React Router, TanStack Query, Vitest and Testing Library, Playwright with Mailpit.

**Spec:** [`docs/superpowers/specs/2026-11-28-PH-18c-login-and-logout-design.md`](../specs/2026-11-28-PH-18c-login-and-logout-design.md); decisions in [ADR 0081](../../decisions/0081-login-and-logout-phase-details.md). The criteria are in the spec's [Acceptance criteria](../specs/2026-11-28-PH-18c-login-and-logout-design.md#acceptance-criteria), the docs to update in its [Documentation](../specs/2026-11-28-PH-18c-login-and-logout-design.md#documentation); each task below names the docs it updates.

## Order of work

1. [Task 1: Sign-in and sign-out on the API](#task-1-sign-in-and-sign-out-on-the-api) — 🛑 stop
2. [Task 2: Tokens out of the log (SEC-04)](#task-2-tokens-out-of-the-log-sec-04) — 🛑 stop
3. [Task 3: The login page](#task-3-the-login-page)
4. [Task 4: Log out in the account box (and OP-151)](#task-4-log-out-in-the-account-box-and-op-151) — 🛑 stop
5. [Task 5: A failed verification call (OP-149)](#task-5-a-failed-verification-call-op-149)
6. [Task 6: Focus and Cancel on the forms (OP-150)](#task-6-focus-and-cancel-on-the-forms-op-150)
7. [Task 7: The hovered primary button (#459)](#task-7-the-hovered-primary-button-459)
8. [Task 8: Toasts centered on the content (#465)](#task-8-toasts-centered-on-the-content-465)
9. [Task 9: The E2E journeys](#task-9-the-e2e-journeys)

## Global Constraints

- The branch is `feat/ph-18c-login-and-logout`. Scopes: `api` (Tasks 1, 2), `web` (Tasks 3 to 8), `e2e` (Task 9); subjects lowercase.
- **Rhythm** ([ADR 0081](../../decisions/0081-login-and-logout-phase-details.md), decision 1): stop after Task 1 (Better Auth's sign-in proven as the spec reads it), after Task 2 (SEC-04), and after Task 4 (the account box compared with its mockup: the owner rules on each difference listed). The other tasks go on without a stop.
- **Task 1 proves Better Auth's sign-in** before any screen is built on it: one hash on every failing path, the same 401 body, 403 `EMAIL_NOT_VERIFIED` only after the right password, no email sent, the guest untouched. If one does not behave as the spec reads, stop and report; do not work around it with a hook.
- **No log line holds an email address, a password, a token or a query parameter** ([ADR 0078](../../decisions/0078-sending-email-phase-details.md), decision 5; SEC-04).
- Better Auth's options stay as they are except the allowlist: `rememberMe` default, `emailVerification.sendOnSignIn` unset, no hook on `/sign-in/*`.
- Copy is the mockups' ([`ph-18b-journey-v5.html`](../../architecture/visual-design/ph-18b-journey-v5.html), sections 1 and 4; [`ph-18c-verify-failed.html`](../../architecture/visual-design/ph-18c-verify-failed.html)) and the spec's [The screens](../specs/2026-11-28-PH-18c-login-and-logout-design.md#the-screens). Copy this plan fixes where the spec leaves it: on a 429 at `/login`, "Too many tries. Wait a minute and try again."
- API tests: each sign-in sends its own `x-forwarded-for` (Better Auth's default limit on `/sign-in/email` is 3 in 10 seconds per IP), and each test registers a unique address (`${randomUUID()}@example.com`).
- **Decisions this plan takes where the spec left them to the builder, to record in ADR 0081's "Settled while building" in the task that makes them:**
  1. `createAuth` and `AppDeps` gain `password?: { hash, verify }`, passed to `emailAndPassword.password`, Better Auth's own hasher when left out; the ACC-3.2 test wraps `hashPassword` and `verifyPassword` from `better-auth/crypto` with counters (Task 1).
  2. The `err` serializer lives in `apps/api/src/security/log.ts` beside `requestSerializer`; a test makes the session query fail by building the app on a database whose pool is ended (Task 2).
  3. Cancel's destination: `AppShell` records the last location outside the journey in `use-cancel.ts`, and Cancel navigates there, `/` when there is none (Task 6).
  4. A refused submit's focus: `focusRefusal(form)` in `form.tsx`, called after the errors render (`flushSync`) (Task 6).
  5. The toasts' default anchor: CSS fallbacks of the existing variables, no script: from `lg`, the center at `50% + 8rem` (half the 16 rem sidebar) and the width from `min(100% - 16rem, 720px)`; on a phone, `50%` and `min(100%, 720px)` (Task 8).
  6. A sign-in sent with a dead cookie loses its session cookie in Better Auth 1.7.25, so the SPA calls `get-session` first; the API test pins Better Auth's behaviour (Task 1).
- `pnpm check` passes after every task.

## Review Focus

1. **Logging in while a stale or expired cookie is sent** (an old session row deleted). Expected: Better Auth 1.7.25's anonymous plugin clears the session cookie of a sign-in sent with a dead cookie, so the SPA calls `get-session` first (it clears the dead cookie) and then signs in with none, which sets the account's cookie. Task 1 pins both behaviours with a cookie whose session row is gone; Task 3 tests the order of the calls.
2. **Log out clicked twice, or in two tabs** (the second sign-out finds no session). Expected: both end on Lists as a new guest, no error toast. Task 4 tests a 401 from sign-out as success.
3. **An address typed with spaces or in another case** (` Ada@Example.com `) on `/login`. Expected: the account is found: the page trims, Better Auth lowercases. Task 3 tests that the trimmed address is sent; Task 1 tests a sign-in in another case.
4. **A Drizzle error wrapped twice, or not an `Error` at all** (a string thrown, a cause cycle). Expected: the serializer does not throw or loop, and other errors log as before. Task 2 tests a cause chain two levels deep and a cycle.
5. **`/login` opened by a converted guest** (`guest_converted` on every request). Expected: the form shows, logging in works, and `failure` does not send the page to `/login?confirmed` again. Task 3 tests a converted guest's session showing the form.

---

## File Structure

| File | Responsibility |
|---|---|
| `apps/api/src/auth/routes.ts` | The allowlist gains `POST /api/auth/sign-in/email` |
| `apps/api/src/auth/auth.ts`, `apps/api/src/app.ts` | The `password` hasher option |
| `apps/api/src/auth/sign-in.test.ts` | ACC-2.8, ACC-3.1, 3.2, 3.11, 3.12, NFR-4.12 against PostgreSQL |
| `apps/api/src/test/registration.ts` | `verifiedAccount`, `signInRequest` helpers |
| `apps/api/src/security/log.ts`, `log.test.ts` | `errorSerializer` |
| `apps/web/src/api/auth.ts`, `auth.test.ts` | `signIn`, `signOut`, `verifyEmail`'s three outcomes |
| `apps/web/src/registration/login-page.tsx`, `login-page.test.tsx` | `/login` and its states |
| `apps/web/src/shell/account-box.tsx`, `account-box.test.tsx` | Log out, OP-151 |
| `apps/web/src/registration/verify-page.tsx`, `verify-page.test.tsx` | The failed state |
| `apps/web/src/registration/form.tsx`, `use-cancel.ts`, the three forms | `focusRefusal`, Cancel's destination |
| `apps/web/src/components/ui/button.tsx`, `apps/web/src/index.css` | The primary hover |
| `apps/web/src/shell/toasts.tsx` | The default anchor |
| `e2e/support/registration.ts`, `e2e/tests/login.spec.ts`, `e2e/tests/registration.spec.ts` | The shared `register` helper, the login journeys |

---

### Task 1: Sign-in and sign-out on the API

**Files:**
- Modify: `apps/api/src/auth/routes.ts`, `apps/api/src/auth/auth.ts`, `apps/api/src/app.ts`, `apps/api/src/test/registration.ts`, `apps/api/src/auth/routes.test.ts`
- Create: `apps/api/src/auth/sign-in.test.ts`
- Modify: `docs/architecture/architecture.md` (login and logout, the guest left on login), `docs/architecture/threat-model.md` (`/sign-in/email` as an entry point, equal answers on a failed login), `docs/architecture/stack-overview.md` (user enumeration and the dummy hash), `docs/glossary.md` (user enumeration, if missing), ADR 0081 "Settled while building" (decision 1 of the Global Constraints)

**Interfaces:**
- Produces, in `apps/api`:

  ```ts
  // auth.ts and AppDeps
  password?: { hash(password: string): Promise<string>; verify(input: { hash: string; password: string }): Promise<boolean> }
  // test/registration.ts
  verifiedAccount(app, fake, options?: { cookie?: string; ip?: string }): Promise<{ email: string; password: string }>
  signInRequest(app, body: { email: string; password: string }, options?: { cookie?: string; ip?: string }): Promise<LightMyRequest.Response>
  ```

- [x] **Step 1: The tests.** `sign-in.test.ts`, each case on its own IP and address, with `fakeEmail()` and a counting hasher (`{ hash: (p) => { hashes++; return hashPassword(p); }, verify: (i) => { verifies++; return verifyPassword(i); } }`):
  - `ACC-3.1: a verified account signs in, and after sign-out the next request is a new guest` — 200 with a `set-cookie`; `get-session` with it returns the account's email, `isAnonymous` false; `POST /api/auth/sign-out` with it answers 200 and clears the cookie; `get-session` with the old cookie returns `null`; `POST /api/auth/sign-in/anonymous` with no cookie makes a user with no workspace.
  - `ACC-3.2: an unknown address, a guest's and a wrong password answer the same, each with one password hash` — the three answers share status 401 and an identical body (`code: "INVALID_EMAIL_OR_PASSWORD"`); `hashes + verifies` grows by exactly 1 for each.
  - `ACC-3.11: an unverified account with the right password answers 403 EMAIL_NOT_VERIFIED and sends no email` — `fake.sent` unchanged; with a wrong password, the 401 body of ACC-3.2.
  - `ACC-3.12: signing in with a guest's cookie leaves the guest and its workspace untouched` — the guest made a list; after the sign-in the guest's `users` row and workspace still exist, unchanged, and `GET /api/lists` with the new cookie does not list the guest's list.
  - `ACC-2.8: the account's lists read from two sign-ins are the same` — a list created with the first cookie is in `GET /api/lists` with the second.
  - Review Focus 1: (a) pin Better Auth 1.7.25's behaviour: a sign-in with a cookie whose session row is gone answers 200 but its `set-cookie` clears `session_token`; (b) `GET /api/auth/get-session` with that cookie, then the sign-in with the cookies it left (none), answers 200 with the account's session cookie, and `get-session` with it returns the account.
  - Review Focus 3: a sign-in with the address in upper case answers 200.
  - Review Focus 5: a sign-in with a converted guest's cookie (`converted_at` set) answers 200, and `GET /api/lists` with the new cookie answers 200, not `guest_converted`.
  - No line of `captureLog()` holds the address or the password, for a failed and a successful sign-in.
  - `routes.test.ts`: `NFR-4.12: /sign-in/email is open` (not 404), and an unlisted path still 404.
- [x] **Step 2: Run** `pnpm --filter @szop/api test src/auth` → FAIL (404 on `/sign-in/email`).
- [x] **Step 3: Implement.** Add the path to `allowed`; thread `password` through `AppDeps` → `createAuth` → `emailAndPassword.password` (only when given). Nothing else in `auth.ts` changes.
- [x] **Step 4: Run** `pnpm --filter @szop/api test` → PASS. If an ACC-3.2 or ACC-3.11 case fails, stop and report (Global Constraints).
- [x] **Step 5: Docs and commit:** `feat(api): open email sign-in, pinned by tests of its answers`. 🛑 Stop for the owner.

### Task 2: Tokens out of the log (SEC-04)

**Files:**
- Modify: `apps/api/src/security/log.ts`, `apps/api/src/app.ts` (`serializers: { req: requestSerializer, err: errorSerializer }`)
- Create or modify: `apps/api/src/security/log.test.ts`; Modify: `apps/api/src/auth/sign-in.test.ts` or `session.test.ts` (the integration case)
- Modify: `docs/architecture/architecture.md` (the `err` serializer), `docs/architecture/threat-model.md` (SEC-04's wording; the Auth row loses "until PH-18c fixes it"; the serializer covers `DrizzleQueryError` only), ADR 0081 "Settled while building" (decision 2)

**Interfaces:**
- Produces: `errorSerializer(error: unknown): pino.SerializedError` in `security/log.ts`, wrapping `pino.stdSerializers.err` on a copy of the chain.

- [x] **Step 1: Unit tests**, `log.test.ts`:
  - a `DrizzleQueryError("select … where token = $1", ["tok-123"], cause)` serializes with `message` = `Failed query: select … where token = $1`, no `params` key, and no `tok-123` anywhere in `JSON.stringify` of the result;
  - the same error as the cause of the cause of an `Error("request failed")`: no `tok-123` in the output, the outer message kept;
  - an error whose cause is itself (a cycle) serializes without throwing;
  - a plain `Error("x")` serializes as `pino.stdSerializers.err` does (deep equal).
- [x] **Step 2: The integration test:** `SEC-04: a failing session query leaves no token in the log` — an app on a database whose pool is ended, logging to `captureLog()`; `GET /api/auth/get-session` with a cookie holding a known token answers 500, and no log line contains that token.
- [x] **Step 3: Run** → FAIL (the token is in the line).
- [x] **Step 4: Implement** `errorSerializer`: walk `cause` (with a visited set); for each `DrizzleQueryError` (`instanceof`, from `drizzle-orm/errors`) make a copy with the message cut at `\nparams:` and no `params`; pass the copied head to `pino.stdSerializers.err`. Set it in `buildApp`'s logger options.
- [x] **Step 5: Run** `pnpm --filter @szop/api test` → PASS.
- [x] **Step 6: Docs and commit:** `fix(api): drop query parameters from logged errors`. 🛑 Stop for the owner.

### Task 3: The login page

**Files:**
- Modify: `apps/web/src/api/auth.ts`, `auth.test.ts`; `apps/web/src/registration/login-page.tsx`, `login-page.test.tsx`
- Modify: `docs/architecture/visual-design.md` (the login page)

**Interfaces:**
- Consumes: `resendLink`, `saveRegisteredAddress`, `registeredAddress`, `forgetRegisteredAddress`, `emailError` (from `register-page.tsx`), `Field`, `FormCard`, `useCancel`.
- Produces, in `apps/web/src/api/auth.ts`:

  ```ts
  type SignInResult = "signed-in" | "wrong" | "unverified";
  signIn(email: string, password: string): Promise<SignInResult> // throws ApiRequestError (429, 5xx) or the timeout's Error
  ```

- [x] **Step 1: Client tests**, `auth.test.ts`: `signIn` posts `{ email, password }` to `/api/auth/sign-in/email`; 200 → `"signed-in"`; 401 → `"wrong"`; 403 with `code: "EMAIL_NOT_VERIFIED"` → `"unverified"`; 429 and 500 throw an `ApiRequestError` with the status; the deadline aborts after `timeLimit`; `signIn` calls `getSession()` (from `apps/web/src/api`) first and posts only after it answers, a test checks the order (Review Focus 1).
- [x] **Step 2: Page tests**, `login-page.test.tsx` (replacing the PH-18b placeholder's first test):
  - `ACC-3.1: the form logs in, resets the cache and goes to Lists with no toast` — fields "Email", "Password" (Show), "Log in", Cancel, "No account yet? Create account"; no "Forgot your password?", no "Logging in comes with the next update."; on success `resetQueries` was called, the registered address is gone, the route is `/` (replaced), no toast.
  - `ACC-3.2: a refused login shows one message, keeps the email and clears the password` — "Wrong email or password." in a `role="alert"`.
  - `ACC-3.11: an unverified account shows "Confirm your address first"` with the address typed, "Send the link again" and Cancel, no form; "Send the link again" calls `resendLink` with the address, saves it, goes to `/register/sent`; a failed resend shows `/register/sent`'s error alert ("The link wasn't sent. Wait a minute and try again.") on this state.
  - Could not reach: a 500, a timeout → "Couldn't log in. Check your connection and try again."; a 429 → "Too many tries. Wait a minute and try again."; the form stays filled.
  - `ACC-2.11: /login?confirmed` keeps the notice and fills the email from `registeredAddress()`.
  - An account's session → `/` (replaced); a guest's, a converted guest's (Review Focus 5) and a loading session show the form.
  - Review Focus 3: ` Ada@Example.com ` is sent trimmed.
  - Field checks: an empty or invalid email shows `emailError`'s message; an empty password "Enter your password." No call.
- [x] **Step 3: Run** `pnpm --filter @szop/web test src/api src/registration` → FAIL.
- [x] **Step 4: Implement** `signIn` with `send` and `deadline()` like `signUp`: it first calls `getSession()`, which clears a dead cookie, then posts (no guest sign-in), and `LoginPage` on `FormCard` with a state `"form" | "unverified"` and a failure message; the session check as `RegisterPage` does it (`useQuery(["session"])`, `<Navigate to="/" replace />`).
- [x] **Step 5: Run** → PASS; `pnpm check`.
- [x] **Step 6: Docs and commit:** `feat(web): log in from the login page`.

### Task 4: Log out in the account box (and OP-151)

**Files:**
- Modify: `apps/web/src/api/auth.ts`, `auth.test.ts`; `apps/web/src/shell/account-box.tsx`, `account-box.test.tsx`
- Modify: `docs/architecture/visual-design.md` (the account box with Log out)

**Interfaces:**
- Produces: `signOut(): Promise<void>` in `api/auth.ts`: 200 and 401 resolve; anything else throws.

- [x] **Step 1: Tests.** `auth.test.ts`: `signOut` posts `{}` to `/api/auth/sign-out`; 200 and 401 resolve; 500 and a timeout reject. `account-box.test.tsx`:
  - `ACC-3.1: Log out ends the session, resets the cache and goes to Lists` — "Log out" (outline) under the name and email; after a click `resetQueries` was called, the route is `/`, `onNavigate` was called; with a cached list in the query client, Lists shows no list afterwards (the spec's Risks).
  - Review Focus 2: a 401 from sign-out does the same, with no toast.
  - A 500 or a timeout: nothing changes, a toast "Couldn't log out. Check your connection and try again." (`showError`).
  - OP-151: on its own page an entry has `aria-current="page"` and none of `buttonVariants()`'s hover classes.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement**; the button disabled while the request runs.
- [x] **Step 4: OP-151 in a browser** (Chrome DevTools, `pnpm dev`): the box against section 1 of `ph-18b-journey-v5.html`, light and dark, on `/login`, `/register` and Lists, as a guest and logged in: padding, gap, text size, the button's height, the link colour. Fix what differs; list each difference better kept as built, with a screenshot pair, in the task's report for the owner.
- [x] **Step 5: Run** `pnpm check` → PASS. **Step 6: Docs and commit:** `feat(web): log out from the account box`. 🛑 Stop: the owner rules on the listed differences.

### Task 5: A failed verification call (OP-149)

**Files:**
- Modify: `apps/web/src/api/auth.ts`, `auth.test.ts`; `apps/web/src/registration/verify-page.tsx`, `verify-page.test.tsx`
- Modify: `docs/architecture/visual-design.md` (`/verify`'s failed state, linking `ph-18c-verify-failed.html`)

**Interfaces:**
- Produces: `verifyEmail(token: string): Promise<"verified" | "refused" | "failed">` (replaces the boolean): 2xx with `{ verified: true }` → verified; a 4xx or 2xx with `{ verified: false }` (a spent link) → refused; no answer, the time limit, a 5xx or an unreadable 2xx → failed.

- [x] **Step 1: Tests.** `auth.test.ts`: each outcome above, `INVALID_TOKEN`, `TOKEN_EXPIRED` and a 401 as refused. `verify-page.test.tsx`:
  - a refused token → "Link not valid", as today;
  - a 500 or a timeout → the hourglass, heading "Your address isn't confirmed yet." focused, "We couldn't reach Szop. Check your connection and try again." in a `role="alert"` region, "Try again", "Your link still works: you can also open it from the email again.";
  - "Try again" calls `verifyEmail` with the same token, shows "Confirming your address…", and on "verified" goes on as today (toast, reset, `/`);
  - the address bar has no token before the first call; with no token, "Link not valid" and no call.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement** with a state `"pending" | "refused" | "failed"`; the token stays in `useState`; the call in a function the effect and "Try again" both run.
- [x] **Step 4: Run** → PASS. **Step 5: Docs and commit:** `feat(web): let a failed verification be tried again`.

### Task 6: Focus and Cancel on the forms (OP-150)

**Files:**
- Modify: `apps/web/src/registration/form.tsx`, `use-cancel.ts`, `register-page.tsx`, `resend-page.tsx`, `login-page.tsx`, their tests; `apps/web/src/shell/app-shell.tsx`
- Modify: ADR 0081 "Settled while building" (decisions 3 and 4)

**Interfaces:**
- Produces: `focusRefusal(form: HTMLFormElement): void` in `form.tsx` (the first `[aria-invalid="true"]`, else the first `[role="alert"]`); `journey: readonly string[]` and `useRememberOrigin(): void` in `use-cancel.ts`; `useCancel()` keeps its signature.

- Owner's addition (2026-11-28): the main button stands 24 px below the last field on every `FormCard` form, Cancel 12 px under it, once in `form.tsx` (`Actions`); agreed in text, no mockup; ADR 0081 decision 10.
- [x] **Step 1: Tests.**
  - On each of the three forms: a submit with an invalid field focuses the first invalid field; a refusal from the server (register's failure alert, login's "Wrong email or password.") focuses the alert, which has `tabIndex={-1}`.
  - `use-cancel`: from Lists to `/register`, then `/register/sent`, then "Wrong address? Start again", Cancel lands on Lists; from a list's page to `/login`, Cancel lands on that list; `/login?confirmed` opened directly, Cancel lands on `/`. The same on `/register/sent`'s and `/register/resend`'s Cancel where they have one.
- [x] **Step 2: Run** → FAIL. **Step 3: Implement:** `useRememberOrigin` called once in `AppShell`, storing `pathname + search` of every location whose pathname is not in `journey` in a module variable; `useCancel` navigates to it, `/` when empty. `focusRefusal` after `flushSync` of the errors or the failure.
- [x] **Step 4: Run** → PASS. **Step 5: ADR and commit:** `fix(web): focus the reason and leave the journey on cancel`.

### Task 7: The hovered primary button (#459)

**Files:**
- Modify: `apps/web/src/components/ui/button.tsx` (the `default` variant's hover), `apps/web/src/index.css` (a token, if one is added), `e2e/tests/registration.spec.ts` (the `page.mouse.move(0, 0)` workaround and its comment go)
- Modify: `docs/architecture/visual-design.md` (the primary button's hover)

- [x] **Step 1: The check.** In `registration.spec.ts`'s `NFR-2.1` test, remove the mouse move, so axe runs with "Back to my lists" hovered, in both schemes as the suite does. Run `pnpm --filter @szop/e2e test registration` → FAIL at 4.46:1 in light.
- [x] **Step 2: Implement** a hover background from the existing tokens (such as `color-mix` of `--primary` with `--foreground` in light) that keeps at least 4.5:1 with `--primary-foreground` in light and dark; state both ratios in the commit body.
- [x] **Step 3: Run** → PASS; `pnpm check`. **Step 4: Docs and commit:** `fix(web): keep the hovered primary button readable`.

### Task 8: Toasts centered on the content (#465)

**Files:**
- Modify: `apps/web/src/shell/toasts.tsx` (the viewport's classes and its comment); `e2e/tests/shell.spec.ts`
- Modify: `docs/architecture/visual-design.md` (the toasts' default anchor), ADR 0081 "Settled while building" (decision 5)

- [x] **Step 1: The E2E test** in `shell.spec.ts`: on a desktop (1280 × 800) and a phone (390 × 844), a toast on Lists (an error toast from a failed request routed with `page.route`) has its horizontal center within 2 px of `main`'s; on a list's page it stays centered on the haul and above the add bar, as `items.spec.ts` checks now. Run → FAIL on the desktop.
- [x] **Step 2: Implement** the fallbacks of Global Constraints decision 5; `list-page.tsx` is unchanged.
- [x] **Step 3: Run** → PASS. **Step 4: By hand** (Chrome DevTools, `pnpm dev`): a toast on Lists, a list, `/register/sent`, `/register/resend`, `/verify`, `/login`, the log-out toast and `/design`, phone and desktop; note each screen in the commit body.
- [x] **Step 5: Docs and commit:** `fix(web): center toasts on the content column`.

### Task 9: The E2E journeys

**Files:**
- Create: `e2e/support/registration.ts` (`password()`, `register(page, email, secret?)` moved from `registration.spec.ts`); `e2e/tests/login.spec.ts`
- Modify: `e2e/tests/registration.spec.ts` (imports the helper)
- Modify: `docs/requirements/` (the criteria ✅, the counts and the index), [UC-8](../../requirements/UC-use-cases.md#uc-8-guest-becomes-a-user) completed, `docs/architecture/architecture.md` if a detail changed while building

- [ ] **Step 1: The journeys**, `login.spec.ts`, each with its own address:
  - `ACC-3.1: register, verify, log out to an empty guest, log in again and see the lists` — after Log out, Lists shows no list and the account box offers "Log in".
  - `ACC-2.8: a second browser context logs in and sees the same lists` (`browser.newContext()`).
  - `ACC-3.2: a wrong password shows "Wrong email or password."`
  - `ACC-3.11: an unverified account's right password shows "Confirm your address first"`, and "Send the link again" reaches `/register/sent` with a second email in Mailpit.
  - `NFR-2.1: /login's states and /verify's failed state pass axe` — the form, failed, not confirmed; `/verify` with the call answered 500 by `page.route`; each with the main button hovered.
- [ ] **Step 2: Run** `pnpm --filter @szop/e2e test` → PASS.
- [ ] **Step 3: Docs** (the criteria ✅ with their tests) **and commit:** `test(e2e): cover logging in and out`. Then `/finish-phase`.
