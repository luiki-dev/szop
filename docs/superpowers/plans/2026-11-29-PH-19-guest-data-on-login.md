# PH-19 Guest data on login Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Implementers:** read [`docs/superpowers/plans/CLAUDE.md`](CLAUDE.md) before your task.

**Goal:** Logging into an existing account from a browser whose guest has lists asks which of them to import and imports them, or discards them, with every item's category and unit matched to the account's.

**Architecture:** The sign-in records this browser's guest on the new session row (`sessions.guest_user_id`, set in the anonymous plugin's `onLinkAccount`). Three routes in `apps/api/src/import/` read that guest by the session's ID: `GET /api/import` (the summary or 204), `POST /api/import` (copy the ticked lists in one transaction under a lock on the session row, remapped by pure functions, then delete the guest) and `POST /api/import/discard`. In the SPA, the shell asks `GET /api/import` once per start and account session and redirects to `/import`, whose page ticks lists and runs Import or Discard as mutations.

**Tech Stack:** Better Auth 1.7.25 (anonymous plugin), Drizzle 0.45 and PostgreSQL, Fastify with Zod, React 19 and React Router, TanStack Query, Base UI toasts, Vitest and Testing Library, Playwright with Mailpit and axe.

**Spec:** [`docs/superpowers/specs/2026-11-29-PH-19-guest-data-on-login-design.md`](../specs/2026-11-29-PH-19-guest-data-on-login-design.md); decisions in [ADR 0083](../../decisions/0083-guest-data-on-login-phase-details.md); mockup [`ph-19-import.html`](../../architecture/visual-design/ph-19-import.html). The criteria are in the spec's [Acceptance criteria](../specs/2026-11-29-PH-19-guest-data-on-login-design.md#acceptance-criteria), the docs in its [Documentation](../specs/2026-11-29-PH-19-guest-data-on-login-design.md#documentation); each task names the docs it updates.

## Order of work

1. [Task 1: Remember the guest at sign-in](#task-1-remember-the-guest-at-sign-in)
2. [Task 2: The summary for /import](#task-2-the-summary-for-import)
3. [Task 3: The import](#task-3-the-import) — 🛑 stop
4. [Task 4: The discard](#task-4-the-discard)
5. [Task 5: The page and its redirect](#task-5-the-page-and-its-redirect) — 🛑 stop
6. [Task 6: The E2E journeys and the docs](#task-6-the-e2e-journeys-and-the-docs)

## Global Constraints

- The branch is `feat/ph-19-guest-data-on-login`. Scopes: `api` (Tasks 1 to 4, the `packages/shared` code they add included), `web` (Task 5), `e2e` and `requirements` (Task 6); subjects lowercase. Unit and integration tests run from the root with `pnpm test <path filter>`.
- **Rhythm** ([ADR 0083](../../decisions/0083-guest-data-on-login-phase-details.md), decision 1): stop after Task 3 (the copy and its matching proven against PostgreSQL) and after Task 5 (the page compared with its mockup: list each difference for the owner to rule on). The other tasks go on without a stop.
- **The guest always comes from the session's own `guest_user_id`**, never from an ID in the request; a list ID in `POST /api/import` is accepted only when it is that guest's.
- **Matching by names only, never by ID** ([ADR 0083](../../decisions/0083-guest-data-on-login-phase-details.md), decisions 3, 11 and 18): full path, else a unique name, else none; units by a unique name, else none. "The same name" is `sameNameKey(name) = name.trim().normalize("NFC").toLowerCase()`.
- Copied as they are: list `name`, `sort_by_category`, `created_at`; item `name`, `quantity`, `price`, `note`, `checked_at`, `created_at`; `updated_at` is now. The guest's products and categories are not copied.
- Answers: 401 `unauthorized` without a session, 404 `not_found` for a guest's session, 409 `nothing_to_import` for a POST when the session has no importable guest, 400 for a bad body.
- Copy is the mockup's and the spec's [The screens](../specs/2026-11-29-PH-19-guest-data-on-login-design.md#the-screens). Copy this plan fixes where they leave it: the title "Lists in this browser"; "1 item" in the singular. The builder words the sentence for one ticked list and for an account with no lists, in the mockup's tone.
- API tests: each sign-in on its own IP (`signInRequest` does it), each account a unique address (`verifiedAccount`).
- **Decisions this plan takes where the spec left them to the builder, to record in ADR 0083's "Settled while building" in the task that makes them:**
  1. `WorkspaceContext.user`, `findOwnWorkspace` and `ownWorkspace` take `Pick<SessionUser, "id">`, so the tests that build `{ id }` stay as they are (Task 1).
  2. The import's code: `apps/api/src/import/` holds `routes.ts`, `repository.ts` (SQL), `matching.ts` and `remap.ts` (pure); the shared schemas are `packages/shared/src/import.ts` (Task 2).
  3. The rollback test makes the last step fail with a `BEFORE DELETE` trigger on `users` for the guest's ID only, created and dropped by the test; the two-tab test sends two `app.inject` calls with one cookie through `Promise.all` (Task 3).
  4. The shell's question lives in `apps/web/src/import/use-import-redirect.ts`: a ref, cleared whenever the session is not an account's, makes the redirect fire on the first answer only (Task 5).
- `pnpm check` passes after every task.

## Review Focus

1. **A guest category whose parent chain loops** (a row's parent is itself or a descendant, possible after PH-27's moves if a bug slips in). Expected: no endless loop; the category matches by its name alone, like a broken chain. Task 3 tests a two-row cycle.
2. **Names that differ only by spaces, case or Unicode form** (`" Dairy"`, `"DAIRY"`, `"Café"` in NFD) in categories and units. Expected: they match. Task 3 tests `sameNameKey` and a match with each.
3. **Logging out and in again within one start of the app**, the second time from a new guest with lists. Expected: `/import` is asked again for the new session. Task 5 tests a session going account → guest → account with the ref cleared in between.
4. **Two items or lists created in the same millisecond** in the guest's workspace. Expected: their copies keep their order (`uuidv7(start + index)`). Task 3's remap test gives two lists the same `createdAt` and checks the new IDs sort as the originals.
5. **`/import` opened by a guest's session or with a failed GET** (a deep link, the API down). Expected: the page goes to Lists, no crash and no endless redirect. Task 5 tests 404 and 500 answers sending the page to `/`.

---

## File Structure

| File | Responsibility |
|---|---|
| `apps/api/src/db/auth-schema.ts`, `apps/api/drizzle/0006_*.sql` | `sessions.guest_user_id` and its migration |
| `apps/api/src/auth/auth.ts`, `apps/api/src/auth/guest-at-sign-in.ts` | `onLinkAccount` recording the guest |
| `apps/api/src/auth/session.ts`, `apps/api/src/access/workspace.ts` | `SessionUser` gains `sessionId`, `isAnonymous` |
| `packages/shared/src/import.ts`, `names.ts`, `index.ts` | The import's schemas, `sameNameKey` |
| `apps/api/src/import/repository.ts` | The guest of a session, the summary, the copy's reads and writes |
| `apps/api/src/import/matching.ts`, `remap.ts` | The pure matching and remap |
| `apps/api/src/import/routes.ts`, `apps/api/src/app.ts` | The three routes |
| `apps/web/src/api/client.ts` | `getImportSummary`, `importLists`, `discardGuestLists` |
| `apps/web/src/import/` | `use-import.ts`, `use-import-redirect.ts`, `import-page.tsx`, `discard-dialog.tsx` |
| `apps/web/src/shell/toasts.tsx`, `app-shell.tsx`, `apps/web/src/routes.tsx` | `showNotice`, the redirect, the route |
| `e2e/tests/import.spec.ts` | The journeys and the axe checks |

---

### Task 1: Remember the guest at sign-in

**Files:**
- Modify: `apps/api/src/db/auth-schema.ts`, `apps/api/src/auth/auth.ts`, `apps/api/src/auth/session.ts`, `apps/api/src/access/workspace.ts`, `apps/api/src/db/schema.test.ts` (if it lists the columns)
- Create: `apps/api/drizzle/0006_*.sql` (by `pnpm --filter @szop/api db:generate`), `apps/api/src/auth/guest-at-sign-in.ts`, `apps/api/src/auth/guest-at-sign-in.test.ts`
- Docs: `docs/architecture/architecture.md` ("Data model highlights": `sessions.guest_user_id`), ADR 0083 "Settled while building" (decision 1)

**Interfaces:**
- Produces: `sessions.guestUserId` (Drizzle column `guest_user_id`, `uuid`, nullable, foreign key `sessions_guest_user_id_fkey` to `users(id)` `ON DELETE SET NULL`); `SessionUser { id: string; sessionId: string; isAnonymous: boolean }`, set by `sessionHook` from `response.session.id` and `response.user.isAnonymous`; `rememberGuest(db: Database, log: FastifyBaseLogger)`, returning a function of the plugin's own `onLinkAccount` argument (`{ anonymousUser, newUser, ctx }`), typed from `anonymous`'s options.

- [x] **Step 1: Write the failing tests** in `guest-at-sign-in.test.ts`, with `verifiedAccount`, `signInRequest`, `signIn` and `registerAndGetLink`, reading `guest_user_id` with SQL by the new session's token:
  - `"a sign-in with a live guest's cookie records the guest on the new session, and the guest survives"`: `guest_user_id` equals the guest's ID; the guest's `users` row still exists.
  - `"a sign-in without a guest leaves guest_user_id null"`.
  - `"a verification in the registering browser and in another browser records nothing"`: both verification sessions have `guest_user_id` null.
  - `"get-session before the sign-in keeps a live guest's cookie, so the sign-in records the guest"`: `GET /api/auth/get-session` with the guest's cookie answers no `Set-Cookie` clearing it; the sign-in after it with that cookie records the guest.
  - `"deleting the guest sets guest_user_id to null"`.
- [x] **Step 2: Run** `pnpm test guest-at-sign-in` → FAIL (no column).
- [x] **Step 3: Add the column** in `auth-schema.ts` (with the foreign key in the table's extras, as `users_registered_by_guest_fkey`) and run `pnpm --filter @szop/api db:generate`; read the SQL: one `ALTER TABLE` adding the column and its constraint.
- [x] **Step 4: Implement `rememberGuest`**: only when `ctx.path === "/sign-in/email"`, `UPDATE sessions SET guest_user_id = <anonymousUser.user.id> WHERE id = <newUser.session.id>`; a failure is caught and logged with a message only (`log.error("Couldn't record the guest at sign-in")`). Pass it as `anonymous({ disableDeleteAnonymousUser: true, onLinkAccount: rememberGuest(options.db, log) })`.
- [x] **Step 5: Widen `SessionUser`** in `sessionHook` and narrow `WorkspaceContext.user`, `findOwnWorkspace` and `ownWorkspace` to `Pick<SessionUser, "id">`; update `session.test.ts` where it compares `request.user`.
- [x] **Step 6: Run** `pnpm test apps/api` → PASS, the PH-18c sign-in tests (ACC-3.12 among them) unchanged.
- [x] **Step 7: Docs, then commit:** `feat(api): remember the browser's guest on the session at sign-in`.

### Task 2: The summary for /import

**Files:**
- Create: `packages/shared/src/import.ts`, `apps/api/src/import/repository.ts`, `apps/api/src/import/routes.ts`, `apps/api/src/import/routes.test.ts`
- Modify: `packages/shared/src/index.ts`, `apps/api/src/app.ts`
- Docs: `docs/architecture/threat-model.md` (the import routes as an entry point, the guest from the session only), ADR 0083 "Settled while building" (decision 2)

**Interfaces:**
- Consumes: `SessionUser.sessionId`, `.isAnonymous` (Task 1).
- Produces, in `@szop/shared`: `importSummarySchema = z.object({ lists: z.array(z.object({ id: z.uuid(), name: z.string(), itemCount: z.number().int().min(0) })), accountListCount: z.number().int().min(0) })`, `type ImportSummary`.
- Produces, in `import/repository.ts`: `findImportGuest(db: Executor, sessionId: string, options?: { lock?: boolean }): Promise<string | null>` (the guest's user ID when the session's `guest_user_id` points to a user with `is_anonymous` and `converted_at IS NULL`; with `lock`, `FOR UPDATE OF sessions`); `readSummary(db: Executor, guestId: string, account: Pick<SessionUser, "id">): Promise<ImportSummary | null>` (null when the guest has no workspace or no list; lists by `created_at DESC, id DESC`).
- Produces, in `import/routes.ts`: `importRoutes(app: FastifyInstance, options: ImportRoutesOptions)` with `ImportRoutesOptions { db: Database; auth: Auth; catalog: Catalog }`, registered in `app.ts` under `/api` after the lists routes; its own `preHandler` is `sessionHook`, and a `guard(request, reply)` answers 401 and 404 for every route.

- [x] **Step 1: Write the failing tests** in `routes.test.ts` (a helper `guestThenAccount()` makes a guest with lists, a verified account, and signs in with the guest's cookie, returning the account's cookie and the guest's context):
  - `"ACC-4.1: GET /api/import answers the guest's lists with item counts and the account's count"`: lists with 2 items and 0 items (an empty list is offered), in `created_at DESC` order, `accountListCount` of the account's lists.
  - `"ACC-4.1: GET /api/import answers 204 for a guest without lists, a guest that never wrote, and a sign-in without a guest"`.
  - `"a converted guest's lists are not offered"`: after `UPDATE users SET converted_at = now()` on the guest, 204.
  - `"GET /api/import answers 401 without a session and 404 for a guest's session"`.
  - `"two browsers with their own guests each see their own guest's lists"`: two guests sign into one account; each cookie's GET lists only its guest's.
- [x] **Step 2: Run** `pnpm test import/routes` → FAIL.
- [x] **Step 3: Implement** the schema, `findImportGuest`, `readSummary` (one query for the lists with `count(list_items.id)` grouped, one for the account's count) and the GET route answering 200 with the summary or `reply.code(204).send()`.
- [x] **Step 4: Run** `pnpm test apps/api` → PASS.
- [x] **Step 5: Docs, then commit:** `feat(api): answer the guest's lists to import`.

### Task 3: The import

**Files:**
- Create: `apps/api/src/import/matching.ts`, `matching.test.ts`, `remap.ts`, `remap.test.ts`, `apps/api/src/import/import.test.ts`
- Modify: `packages/shared/src/names.ts`, `names.test.ts`, `import.ts`, `index.ts`; `apps/api/src/import/repository.ts`, `routes.ts`
- Docs: `docs/architecture/architecture.md` ("Data model highlights": the full-path matching rule; "Anonymous guests": the OP-038 note dropped, the import as built; a section on the import routes and the copy), `docs/architecture/stack-overview.md` (copying rows between workspaces with remapped references; the row lock that serializes two tabs), `docs/glossary.md` (NFC, if missing), ADR 0083 "Settled while building" (decision 3)

**Interfaces:**
- Consumes: `findImportGuest` with `lock: true`, `importRoutes`' guard (Task 2); `ownWorkspace`, `readCatalog` and `findOwnWorkspace` as they are.
- Produces, in `@szop/shared`: `sameNameKey(name: string): string`; `importListsSchema = z.object({ listIds: z.array(z.uuid()).min(1) })` refined to distinct IDs (as `deleteListsSchema`); `importedSchema = z.object({ imported: z.number().int() })`; types `ImportLists`.
- Produces, in `matching.ts`: `categoryMatcher(guest: CatalogCategory[], account: CatalogCategory[]): (guestId: string | null) => string | null`; `unitMatcher(guest: CatalogUnit[], account: CatalogUnit[]): (guestId: string | null) => string | null`. A full path is the names from the root, keyed as `JSON.stringify(path.map(sameNameKey))`; a chain with a missing parent or a cycle has no path and matches by name only.
- Produces, in `remap.ts`: `remapLists(input: { lists: GuestList[]; items: GuestItem[]; start: number; category: (id: string | null) => string | null; unit: (id: string | null) => string | null }): { lists: GuestList[]; items: GuestItem[] }`, where `GuestList = Pick<typeof lists.$inferSelect, "id" | "name" | "sortByCategory" | "createdAt">` and `GuestItem = Omit<typeof listItems.$inferSelect, "workspaceId" | "updatedAt">`; new list IDs `uuidv7(start + i)` in the order `createdAt, id`, new item IDs `uuidv7(start + i)` in the order `id`.
- Produces, in `repository.ts`: `readGuestLists(tx: Executor, from: WorkspaceContext, listIds: string[]): Promise<{ lists: GuestList[]; items: GuestItem[] } | null>` (null when any ID is not a list of `from`); `insertCopies(tx: Executor, from: WorkspaceContext, to: WorkspaceContext, rows: { lists: GuestList[]; items: GuestItem[] }): Promise<number>` (reads both catalogs, matches, remaps with `start = Date.now()`, multi-row inserts, an empty item array skipped; answers the number of lists); `deleteUser(tx: Executor, id: string): Promise<void>`.
- Produces the route `POST /api/import` → 200 `{ imported }`.

- [x] **Step 1: Write the failing unit tests:**
  - `names.test.ts`: `sameNameKey(" Café ")` equals `sameNameKey("CAFÉ")` (NFD) and `"café"`.
  - `matching.test.ts`, with small trees built in the test: `"ACC-4.3: the same full path matches"`; `"the same path in another case matches"`; `"a moved category is found by its unique name"`; `"a name used twice in the account gives none"`; `"a missing category gives none"`; `"a renamed default category with the guest's ID gives none"` (same ID, other name); `"a guest category with a broken chain matches by name"`; `"a cycle in the guest chain matches by name and ends"`; `"two account categories with the same path give none"`; `"null stays null"`. Units, `"ACC-4.6: …"`: same name; a renamed unit with the guest's ID gives none; none; two with the name give none.
  - `remap.test.ts`: `"ACC-4.2: new IDs in the originals' order"` (two lists with the same `createdAt`; their new IDs sort as the originals by `createdAt, id`; items likewise by `id`); `"items move under their new lists"`; `"every field is copied and category and unit are mapped"`.
- [x] **Step 2: Run** `pnpm test names matching remap` → FAIL.
- [x] **Step 3: Implement** `sameNameKey`, `categoryMatcher`, `unitMatcher`, `remapLists`.
- [x] **Step 4: Run** the same → PASS.
- [x] **Step 5: Write the failing integration tests** in `import.test.ts`, with Task 2's `guestThenAccount()`:
  - `"ACC-4.2, ACC-4.3, ACC-4.6, ACC-4.7: importing two of three lists copies them with their items and fields, maps categories and units, and deletes the guest with the third"`: the account's workspace has a renamed category and a deleted unit compared with the seed; the two lists and their items are in the account with the copied fields; each item's `category_id` and `unit_id` by the rule; the guest's `users`, `workspaces` and lists rows are gone.
  - `"the import creates the account's workspace when it had none"`.
  - `"ACC-4.4: after an import, GET answers 204 and a second POST 409 nothing_to_import"`.
  - `"POST /api/import refuses an empty array, a repeated ID and another guest's list with 400, and changes nothing"`.
  - `"a failure after the insert leaves both workspaces as they were"`: the trigger of Global Constraints, decision 3; the answer is 500; the account has no new list and the guest still has three.
  - `"two imports at once on one session: one 200, one 409, the lists copied once"`.
  - `"POST /api/import answers 401 without a session and 404 for a guest's session"`.
- [x] **Step 6: Run** `pnpm test import/import` → FAIL.
- [x] **Step 7: Implement** the three functions and the route, in one `db.transaction`: `findImportGuest(tx, sessionId, { lock: true })` (none → 409); the guest's context by `findOwnWorkspace(tx, { id: guestId })` and `readGuestLists` (no workspace or null → 400 `unknown_list`, before anything is written); `ownWorkspace(tx, request.user, catalog)`; `insertCopies`; `deleteUser(tx, guestId)`.
- [x] **Step 8: Run** `pnpm check` → PASS.
- [x] **Step 9: Docs, then commit:** `feat(api): import the ticked guest lists into the account`. 🛑 Stop for the owner.

### Task 4: The discard

**Files:**
- Modify: `apps/api/src/import/routes.ts`, `apps/api/src/import/import.test.ts`, `packages/shared/src/import.ts`, `index.ts`
- Docs: the section on the import routes in `architecture.md` gains the discard

**Interfaces:**
- Consumes: `findImportGuest`, `deleteUser`, the guard (Tasks 2 and 3).
- Produces: `discardedSchema = z.object({ discarded: z.number().int() })`; the route `POST /api/import/discard` with the body `{}` (`z.object({}).strict()`) → 200 `{ discarded }`, the number of the guest's lists.

- [x] **Step 1: Write the failing tests:** `"ACC-4.4: discarding deletes the guest, its workspace and lists; GET answers 204 and a second discard 409"`; `"a discard and an import at once: one 200, one 409"`; `"POST /api/import/discard answers 401 without a session and 404 for a guest's session"`.
- [x] **Step 2: Run** `pnpm test import/import` → FAIL.
- [x] **Step 3: Implement** the route: one transaction, `findImportGuest` with `lock`, count the guest's lists, `deleteUser`.
- [x] **Step 4: Run** `pnpm check` → PASS.
- [x] **Step 5: Docs, then commit:** `feat(api): discard the guest's lists`.

### Task 5: The page and its redirect

**Files:**
- Create: `apps/web/src/import/use-import.ts`, `use-import-redirect.ts`, `import-page.tsx`, `discard-dialog.tsx`, and a test beside each of the last three
- Modify: `apps/web/src/api/client.ts`, `client.test.ts`, `apps/web/src/shell/toasts.tsx`, `toasts.test.tsx`, `apps/web/src/shell/app-shell.tsx`, `apps/web/src/routes.tsx`
- Docs: `docs/architecture/visual-design.md` (`/import` with its mockup, the text area that keeps its height), `docs/architecture/architecture.md` (frontend state: the import query and the redirect), ADR 0083 "Settled while building" (decision 4)

**Interfaces:**
- Consumes: the three routes (Tasks 2 to 4), `importSummarySchema`, `importedSchema`, `discardedSchema`.
- Produces, in `client.ts`: `getImportSummary(): Promise<ImportSummary | null>` (204 → null); `importLists(listIds: string[]): Promise<number>`; `discardGuestLists(): Promise<number>` (sends `{}`); failures through `failure()`, so a 409 is an `ApiRequestError` with `code === "nothing_to_import"`.
- Produces, in `use-import.ts`: `useImportSummary(enabled: boolean)` (key `["import"]`, `staleTime: Infinity`, `refetchOnWindowFocus: false`, `refetchOnReconnect: false`, `retry: false`); `useImportLists()` and `useDiscardGuestLists()` mutations (`networkMode: "always"`), whose `onSuccess` sets `["import"]` to `null` and invalidates `["import"]` and `["lists"]`.
- Produces, in `toasts.tsx`: `showNotice(description: string): void` → `toastManager.add({ description })`.
- Produces: `useImportRedirect(): void`, called in `AppShell`; `ImportPage` at the route `import` with the handle `{ title: "Lists in this browser" }`; `DiscardDialog({ count, open, pending, onOpenChange, onConfirm })` in the shape of `DeleteListsDialog`.

- [x] **Step 1: Write the failing tests:**
  - `client.test.ts`: `getImportSummary` answers null on 204 and the summary on 200; `importLists` sends `{ listIds }` and answers the count; `discardGuestLists` sends `{}`.
  - `import-page.test.tsx`, `"ACC-4.7: …"` for: all ticked on opening ("3 of 3 ticked", "Deselect all", "Import 3 lists"); untick one (counts follow, "Select all", "The unticked list is deleted."); one ticked ("Import 1 list"); none ticked ("Import 0 lists" disabled, the hint); "1 item", "3 items" and "No items"; a tap on the row's name toggles; the three wordings are all in the DOM, the non-current ones `aria-hidden="true"`; importing ("Importing…", checkboxes, Select all and Discard disabled); a failed import shows the `role="alert"` banner with the spec's copy and keeps the ticks, and the next try removes it; success navigates to `/` with the toast "2 lists imported"; a 409 navigates to `/` without a toast; Discard opens "Discard 3 lists?" (every list, ticked or not), Cancel keeps the ticks, confirming shows "Discarding…" then `/` with "3 lists discarded"; a failed discard closes the dialog and shows "The lists weren't discarded."; a 204, a 404 and a 500 from the GET go to `/`.
  - `use-import-redirect.test.tsx` (in the shell, with `renderApp`): `"ACC-4.8: an account session with guest lists is sent to /import at start, with replace"`; a deep link at start is replaced by `/import`; none for a guest's session or a 204; leaving `/import` within the same start does not bring it back; after a login (the session becoming an account's, `resetQueries`) it asks and redirects; a session going account → guest → account asks again.
- [x] **Step 2: Run** `pnpm test apps/web/src/import client toasts` → FAIL.
- [x] **Step 3: Implement** the client functions, `showNotice`, the hooks, `DiscardDialog`, `ImportPage` (ticks in `useState`, every list ticked on mount; the rows the lists page's label-around-checkbox markup, no `Link`; the text area a CSS grid of one cell, each wording `[grid-area:1/1]`, the non-current ones `invisible` and `aria-hidden`; at most 400 px wide from `lg`; navigation and toasts in the `mutate` callbacks) and `useImportRedirect`; add the route and the call in `AppShell`.
- [x] **Step 4: Run** `pnpm check` → PASS.
- [x] **Step 5: Docs, then commit:** `feat(web): ask which guest lists to import after a login`. 🛑 Stop for the owner: compare the page with the mockup and list each difference.

### Task 6: The E2E journeys and the docs

**Files:**
- Create: `e2e/tests/import.spec.ts`
- Modify: `e2e/tests/login.spec.ts` only if a journey there now meets `/import`
- Docs: [ACC](../../requirements/ACC-accounts-and-guest-mode.md) (ACC-4.1 and 4.2 ✅ in part, ACC-4.3, 4.4, 4.6, 4.7, 4.8 ✅), [UC](../../requirements/UC-use-cases.md) (UC-9 completed), the [index](../../requirements/functional-requirements.md) statuses; anything the earlier tasks' docs left

**Interfaces:**
- Consumes: `register`, `password` (`e2e/support/registration.ts`), `guestList`, `listWith` (`e2e/support/list.ts`), `expectAccessible` (`e2e/support/accessibility.ts`), `openMenu`, and the `logIn` steps of `login.spec.ts` (move them to `e2e/support/registration.ts` as `logIn(page, email, secret)` if both specs use them).

- [ ] **Step 1: Write the journeys:**
  - `"ACC-4.1, ACC-4.2, ACC-4.4, ACC-4.7: a guest with two lists logs in, unticks one, imports and sees the other among the account's lists with its items; a reload does not ask again"`: the account made and logged out first in another context; the toast "1 list imported".
  - `"ACC-4.4, ACC-4.8, UC-9: a guest with a list logs in, reloads without answering and is asked again, then discards after the confirmation"`.
  - `"the buttons do not move while ticking"`: the Import button's `boundingBox()` is the same with all, some and none ticked, on the phone and desktop projects.
  - `"/import and the discard dialog pass the axe checks, light and dark"`.
- [ ] **Step 2: Run** `pnpm test:e2e import` → PASS (the code is in place), then `pnpm test:e2e` → PASS.
- [ ] **Step 3: Update the docs** named above; criteria ✅ as delivered.
- [ ] **Step 4: Run** `pnpm check` → PASS.
- [ ] **Step 5: Commit:** `test(e2e): the guest data journeys after a login`, and `docs(requirements): deliver the PH-19 criteria` for the docs.
