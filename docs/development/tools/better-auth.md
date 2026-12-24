# Better Auth

Better Auth is a TypeScript authentication library: it creates users and sessions, stores them through a database adapter and sends the browser a session cookie. Szop uses its **anonymous plugin**, which gives a guest a user and a session without an email or password, and its email and password login for accounts, with the address's verification and the password reset.

## Contents

- [Why Szop uses it](#why-szop-uses-it)
- [Configuration](#configuration)
- [Mounted on Fastify](#mounted-on-fastify)
- [Regenerating the tables after an upgrade](#regenerating-the-tables-after-an-upgrade)
- [Official documentation](#official-documentation)

## Why Szop uses it

- **Sessions, cookies and later registration without writing them ourselves:** [ADR 0002](../../decisions/0002-technical-architecture.md) and [ADR 0012](../../decisions/0012-security-baseline.md).
- **Anonymous sessions are a plugin:** [ADR 0057](../../decisions/0057-guests-first-list-phase-details.md), decisions 11 to 13.

## Configuration

`createAuth` in `apps/api/src/auth/auth.ts` is the whole configuration:

- **`secret`** (`BETTER_AUTH_SECRET`, at least 32 characters): signs the session cookie. Never logged. The demo's comes from SSM.
- **`baseURL` and `trustedOrigins`** (`APP_ORIGIN`): the address the browser opens, with no path. Better Auth's own origin check refuses a request from any other origin, on top of the API's cross-site check.
- **`database`:** the Drizzle adapter (`provider: "pg"`). Its `schema` is keyed by our table names (`users`, `sessions`, `accounts`, `verifications`), which `modelName` also names.
- **`session`:** `expiresIn` 31 days, `updateAge` 1 day. A read after a day moves `expires_at` back to 31 days ahead and answers a fresh `Set-Cookie`. It is a day more than the 30 days a guest's lists stay ([ACC-7](../../requirements/ACC-accounts-and-guest-mode.md#acc-7).2): a session is renewed at most once a day, so with 30 a guest could lose the lists after 29 days. The cleanup deletes a guest without a valid session ([PH-31](../../roadmap.md#ph-31-automatic-cleanup)). No `cookieCache`, so a deleted session row stops working at once.
- **The cookie:** on an `https` origin it is named `__Host-better-auth.session_token` (`advanced.cookies.session_token.name`) and every cookie is `Secure` (`advanced.defaultCookieAttributes`). `advanced.useSecureCookies` is `false` on purpose: left unset it follows the https `baseURL` and adds `__Secure-` in front of the name. On `http` (development, CI) it is `better-auth.session_token`, with no prefix and no `Secure`. Always `HttpOnly`, `SameSite=Lax`, `Path=/`, no `Domain`.
- **`advanced.ipAddress.trustedProxies`:** the API's `TRUSTED_PROXIES`. Better Auth stores the client's address in `sessions.ip_address`, read from `X-Forwarded-For`; without the proxies it stores a forged entry the client wrote, or none.
- **`rateLimit: { enabled: false }`:** Better Auth's own limiter is off. `authRoutes` counts the sign-in endpoints in Redis ([`src/limits`](../../../apps/api/src/limits)), by the client address Fastify resolves from `TRUSTED_PROXIES`.
- **The password reset** ([PH-29](../../roadmap.md#ph-29-password-reset-and-change)): the link works for an hour (`resetPasswordTokenExpiresIn`) and ends every session of the account (`revokeSessionsOnPasswordReset`). `sendResetPassword` sends the link and `onPasswordReset` tells the owner, clears the count of wrong passwords and deletes the account's other links.
- **`verification.storeIdentifier: "hashed"`:** the `verifications` table holds a hash of each reset token, never one that works. `deleteResetLinks` (`password/reset-links.ts`) finds an account's links by the user's ID in `value`: whoever turns on another feature that keeps the user's ID there must look at it first, or a password reset deletes that feature's rows too.
- **`advanced.database.generateId: "uuid"`:** Better Auth leaves the ID to the database, whose default is `uuidv7()`. `uuidv7()` in `@szop/shared` is for IDs the browser creates.

## Mounted on Fastify

- **`auth/routes.ts`:** a catch-all `/api/auth/*` for GET and POST. It turns the Fastify request into a Fetch `Request`, calls `auth.handler` and copies the answer back, keeping every `Set-Cookie` header separate. It is registered after the web baseline, so the cross-site and JSON-only checks run before Better Auth.
- **Six endpoints only:** `auth/routes.ts` lets through the ones the app uses and answers 404 [Not Found] to the rest. The routes for the password and the account are our own (`password/`, `account/`) and call `auth.api` in the server, so their endpoints stay closed.
- **`auth/session.ts`:** `sessionHook(auth, db)`, a `preHandler` for the routes that need a user (the items routes run it on `onRequest`, before the body is parsed). It sets `request.user` to `{ id }` or `null` and forwards Better Auth's `Set-Cookie`, so a guest who only reads keeps a cookie as long-lived as the row. A cookie we signed whose session is gone answers 401 [Unauthorized] `session_ended` ([ACC-3](../../requirements/ACC-accounts-and-guest-mode.md#acc-3).8). Routes outside its scope set no cookie ([ACC-1](../../requirements/ACC-accounts-and-guest-mode.md#acc-1).3).

## Regenerating the tables after an upgrade

`apps/api/src/db/auth-schema.ts` was generated once and is now ours. After upgrading `better-auth`, run the CLI against `src/auth/cli.ts` into a scratch file and compare the columns: `pnpm dlx @better-auth/cli generate --config src/auth/cli.ts` in `apps/api`. Copy over only what a new version added, then run `pnpm --filter @szop/api db:generate` ([Drizzle](drizzle.md)).

## Official documentation

- [Better Auth: introduction](https://www.better-auth.com/docs/introduction)
- [Anonymous plugin](https://www.better-auth.com/docs/plugins/anonymous)
- [Fastify integration](https://www.better-auth.com/docs/integrations/fastify)
