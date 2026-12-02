# PH-19 Guest data on login: design

## Contents

- [Goal](#goal)
- [Decisions](#decisions)
- [The design](#the-design)
  - [The screens](#the-screens)
  - [Remembering the guest at sign-in](#remembering-the-guest-at-sign-in)
  - [When the question is asked](#when-the-question-is-asked)
  - [The API](#the-api)
  - [The copy](#the-copy)
  - [Matching categories and units](#matching-categories-and-units)
  - [Discarding](#discarding)
  - [The page in the web client](#the-page-in-the-web-client)
  - [Two tabs and other edge cases](#two-tabs-and-other-edge-cases)
- [Acceptance criteria](#acceptance-criteria)
- [Tests](#tests)
- [Documentation](#documentation)
- [Demo check](#demo-check)
- [Risks](#risks)
- [Out of scope](#out-of-scope)
- [Left to the builder](#left-to-the-builder)

## Goal

Logging into an existing account from a browser whose guest has lists asks which of them to import and imports them, or discards them, with every item's category and unit matched to the account's ([PH-19](../../roadmap.md#ph-19-guest-data-on-login)).

## Decisions

[ADR 0083](../../decisions/0083-guest-data-on-login-phase-details.md#decisions).

## The design

### The screens

The approved mockup is [`ph-19-import.html`](../../architecture/visual-design/ph-19-import.html); it builds on `/import` of [`ph-18b-journey-v5.html`](../../architecture/visual-design/ph-18b-journey-v5.html), whose over-limit state goes to [PH-20](../../roadmap.md#ph-20-quotas-and-rate-limits). Wording not on the mockup is the builder's, in the tone of the others.

| Screen or state | What it shows |
|---|---|
| `/import` · all ticked | The card "Lists in this browser": "This browser has N lists from before you logged in.", "N of N ticked" with "Deselect all", one row per guest list (a label around its checkbox, the list's name, "N items" or "No items"), the sentence "Your account has M lists. Importing adds these N next to them; names stay as they are.", "Import N lists" as the main button, "Discard them" under it. Every list is ticked when the page opens; ticks are not remembered between visits. |
| `/import` · some ticked | The counts on the line, in the sentence and on the button follow the ticks ("1 list" in the singular); "Select all" replaces "Deselect all"; the sentence adds "The unticked list is deleted." (plural when more than one). |
| `/import` · none ticked | "Import 0 lists" disabled; the sentence gives way to "Tick the lists you want to keep, or discard them." |
| `/import` · importing | "Importing…" on the button; checkboxes, Select all and Discard disabled until the answer. |
| `/import` · failed | A `role="alert"` banner at the top of the card, "The lists weren't imported. Nothing has changed: check your connection and try again." (for Discard, "The lists weren't discarded."); the ticks are kept; the next try removes the banner. |
| `/import` · confirm discard | The house `AlertDialog` of deleting a list: "Discard N lists?" (every guest list, ticked or not), "They and their items are deleted for good.", Discard and Cancel; Cancel returns with the ticks as they were. |
| Lists, after the answer | A toast "N lists imported" or "N lists discarded"; the imported lists among the account's. `/import` does not come back. |

- **The buttons do not move while ticking.** Every wording of the text above the buttons sits in one grid cell, only the current one visible, so the area keeps the height of its tallest wording at any width.
- **No list opens from this page;** a tap anywhere on a row toggles its checkbox, as in the lists page's selecting mode, which here is always on.
- On a desktop, the card is 400 px wide at most, at the top of the content column.

### Remembering the guest at sign-in

- **`sessions.guest_user_id`**, a nullable `uuid` referencing `users(id)` `ON DELETE SET NULL`: a plain Drizzle column of `sessions` in `db/auth-schema.ts`, with its migration. It is not declared to Better Auth: nothing reads or writes it through Better Auth, and our code reads it with SQL, as `sessionHook` reads `converted_at`.
- **Set in the anonymous plugin's `onLinkAccount({ anonymousUser, newUser, ctx })`**, which Better Auth 1.7.25 calls after any sign-in from a browser whose cookie holds a live guest session, once the new session row is inserted: `UPDATE sessions SET guest_user_id = <anonymousUser.user.id> WHERE id = <newUser.session.id>`. A failure there is caught and logged (message only), so the login still works and only the question is lost; left uncaught, the answer would be a 500 with the cookie already set. Only on `ctx.path === "/sign-in/email"`: the hook also runs on `/verify-email`, where the registering browser's guest was either moved ([ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2).7) or is left to expire ([ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2).10), and another browser's guest is not touched ([ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2).11). `disableDeleteAnonymousUser` stays, so the guest outlives the sign-in.
- **Per browser.** The guest is recorded on this browser's session, not on the account, so only this browser is asked; two browsers with their own guests ask about their own lists, and each import is independent.
- **The dead cookie.** The SPA's `get-session` before a sign-in ([ADR 0081](../../decisions/0081-login-and-logout-phase-details.md), "Settled while building", decision 6) clears only a cookie whose session row is gone; a live guest's cookie stays, so the plugin sees the guest. A test pins it.

### When the question is asked

- `GET /api/import` answers the guest's lists when the session's `guest_user_id` points to an anonymous user not converted (`converted_at IS NULL`: a guest whose registration was verified with "Keep" unticked or in another browser is left to expire, [ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2).10, [ACC-2](../../requirements/ACC-accounts-and-guest-mode.md#acc-2).11) whose workspace has at least one `lists` row, even an empty list ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).1); otherwise 204, a guest that never wrote (no workspace) included.
- **The shell asks it** for an account session (not a guest, and not a session still loading: `useSession`'s `loading` tells them apart), right after a login and at every start of the app; with lists, it navigates to `/import` with `replace: true`. The query is read once per start and session: `staleTime: Infinity`, no refetch on focus or reconnect, and the redirect fires only on its first answer; Import and Discard invalidate it. "Right after a login" comes from the login page's `resetQueries()` and the query turning on when the session becomes an account's. While the answer is loading, the app shows what it shows today, so Lists may show for a moment before `/import`; a deep link opened at a start with an unanswered question is replaced by `/import`.
- **An unanswered question comes back** ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).8) at every start of the app in this browser, until Import or Discard, or until the guest is deleted when its data expires ([ACC-7](../../requirements/ACC-accounts-and-guest-mode.md#acc-7), from [PH-31](../../roadmap.md#ph-31-automatic-cleanup)), which sets `guest_user_id` to null. Navigating away from `/import` within the same start is allowed; the page does not come back until the next start.
- `/import` opened directly with nothing to import goes to Lists.

### The API

The routes live in `apps/api/src/import/`, under `/api`, with the session hook as their `preHandler`, like the lists routes. Each answers 401 without a session and 404 for a guest's session. `SessionUser` gains the session's ID and whether the user is anonymous, both in `getSession`'s answer already; the routes read `guest_user_id` by the session's ID with SQL.

- **`GET /api/import`** → 200 `{ lists: [{ id, name, itemCount }], accountListCount }`, the lists in the lists page's order (`created_at DESC, id DESC`), or 204.
- **`POST /api/import`** with `{ listIds }`: a non-empty array of distinct UUIDs, each a list of the session's guest (Zod in `packages/shared`); otherwise 400. 200 `{ imported: N }`; when the session has no guest any more, 409 `nothing_to_import`.
- **`POST /api/import/discard`** with an empty object `{}`, as `signOut` sends (Fastify refuses a JSON request with no body): 200 `{ discarded: N }`; when the session has no guest, 409 `nothing_to_import`.
- On 409 the page goes to Lists without a toast and without an error. Both POSTs follow the security baseline of the other writes (`jsonOnly`, `crossSite`).

### The copy

`POST /api/import` runs in one transaction, in TypeScript with Drizzle:

1. **Lock the session row** (`SELECT guest_user_id FROM sessions WHERE id = … FOR UPDATE`) and read the guest again, with the conditions of `GET /api/import` (anonymous, not converted); none → 409.
2. **The account's workspace** through `ownWorkspace`, which creates it with the seed catalog when the account has none yet, as on the first change.
3. **Read** the guest's chosen lists and their items, and both workspaces' category trees and units (`readCatalog` with a `WorkspaceContext` for the guest's workspace, found by `findOwnWorkspace`).
4. **Remap** with a pure function (no database): new UUIDv7 IDs for the lists and the items, generated in the originals' order (lists by `created_at, id`; items by `id`) as `uuidv7(start + index)`, since `uuidv7` is random within one millisecond and so not ordered by itself; the lists page and the items keep their order; each item's `list_id` to its new list, its `category_id` and `unit_id` by [the matching rule](#matching-categories-and-units).
5. **Insert** the lists and the items (multi-row inserts). Copied as they are: list `name`, `sort_by_category`, `created_at`; item `name`, `quantity`, `price`, `note`, `checked_at`, `created_at`. `updated_at` is now. The guest's catalog (products) is not copied ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).2).
6. **Delete the guest user**; its workspace, lists, items, catalog and sessions go by cascade, and `guest_user_id` becomes null by `SET NULL` ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).4). Unticked lists go with it.

Any failure rolls the whole transaction back: nothing is copied and nothing is deleted. Duplicate list names in the account are allowed; nothing is renamed.

### Matching categories and units

[ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).3, the full rule of [OP-041](https://github.com/luiki-dev/szop/issues/100) now, so it holds after [PH-27](../../roadmap.md#ph-27-categories)'s own categories:

- **The import sets references only.** No category or unit is copied, merged or renamed: each item's `category_id` and `unit_id` are set to a row the account already has, or to null. The account's catalog stays as it was.
- **By names only, never by ID.** The default data's categories and units have the same ID in every workspace (a UUIDv5 of the name, [ADR 0060](../../decisions/0060-workspace-from-default-data-phase-details.md), decision 2), but a renamed row keeps its ID while its meaning may change ("Dairy" renamed "Cleaning"), so an ID would put items silently in the wrong category. An item left uncategorized shows, and is fixed with one change.
- **A category** is described by its **full path**, the names from the root down to it. An item keeps its category when exactly one account category has the same full path; else when exactly one account category has the same name as the item's category (the last name of the path); otherwise it has none. A guest category with a broken parent chain matches by its name alone.
- **A unit** is kept when exactly one account unit has the same name; otherwise the item has none ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).6).
- **"The same name"** is equality after `sameNameKey(name)` = `name.trim().normalize("NFC").toLowerCase()`, one function in `packages/shared/src/names.ts`, the comparison of the seed's unique names; [PH-23](../../roadmap.md#ph-23-smart-input) extends it with full case folding for [ITM-4](../../requirements/ITM-list-items.md#itm-4).
- The matching is pure functions over the two trees and unit lists, tested with trees that differ.

### Discarding

`POST /api/import/discard` runs steps 1 and 6 of the copy in one transaction: lock the session row, recheck the guest, delete it. The page asks first in the dialog; its count is every guest list. A failed discard closes the dialog and shows the card's banner, "The lists weren't discarded.", as the mockup says.

### The page in the web client

- Import and Discard are React Query mutations, like `useDeleteLists`, so the shell's leave-lock (`useBlocker` while a mutation runs) holds during the request; the navigation to Lists, and the 409's, happen in the mutation's callbacks, not in an effect.
- The rows reuse the lists page's label-around-checkbox markup only; its selecting mode (history state, long press) is not reused, since here the ticks are plain component state, always on.
- The toasts "N lists imported" and "N lists discarded" are neutral ones (`toastManager.add({ description })`), a kind `toasts.tsx` has no helper for yet; the discard dialog follows `DeleteListsDialog`'s shape.

### Two tabs and other edge cases

Accepted with the owner:

- **Two tabs answer at once.** The session row's lock makes the second wait; it finds no guest and answers 409; its page goes to Lists without an error.
- **Logging out without answering** drops `guest_user_id` with the session row; the guest's lists stay until they expire ([ACC-7](../../requirements/ACC-accounts-and-guest-mode.md#acc-7)). The next login from this browser starts from a new guest.
- **The guest changes lists after the login** can't happen: the browser's cookie is the account's.

## Acceptance criteria

The texts are in [ACC](../../requirements/ACC-accounts-and-guest-mode.md) as reviewed in the brainstorm; [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4)'s list stays not finalized ([PH-28](../../roadmap.md#ph-28-templates) adds templates).

- [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).1: in part (lists; templates in [PH-28](../../roadmap.md#ph-28-templates)).
- [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).2: in part (lists; templates in [PH-28](../../roadmap.md#ph-28-templates)).
- [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).3: whole, as written.
- [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).4: whole.
- [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).6 (new): "An imported item keeps its unit when the account has a unit with the same name, and only one; otherwise it has none." Whole.
- [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).7 (new): "The question lists every guest list with a checkbox, all ticked at first; only the ticked lists are imported, and the unticked ones are deleted with the rest of the guest's data." Whole.
- [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).8 (new): "An unanswered question is asked again at every start of the app in this browser, until it is answered or the guest's data expires." Whole.
- [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).5 moves to [PH-20](../../roadmap.md#ph-20-quotas-and-rate-limits), with the mockup's over-limit state.

## Tests

Following [testing.md](../../development/testing.md), each test of a criterion named with its ID:

- **Unit (`packages/shared`, `apps/api`):** `sameNameKey` (spaces, NFC and NFD forms, case); the category matching over differing trees: a renamed default category with the guest's ID (none, not the renamed one), the same path, the same path in another case, a moved category found by its unique name, a name used twice in the account (none), a missing category (none), a broken guest chain; the unit matching (same name, a renamed unit with the guest's ID, none, two with the name); the remap: new IDs in the originals' order, items under their new lists, every field copied ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).2, .3, .6).
- **Integration (API, PostgreSQL):**
  - The guest at sign-in: a sign-in with a live guest's cookie sets `guest_user_id` on the new session, and the guest survives; a sign-in without a guest leaves it null; a verification in the registering browser and in another browser sets nothing; a converted guest's lists are not offered (`GET` 204, the POSTs 409); `get-session` before the sign-in keeps a live guest's cookie.
  - [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).1: `GET /api/import` answers the lists with item counts and the account's count for a guest with an empty list, and 204 for a guest without lists or no guest; 401 without a session, 404 for a guest's session.
  - [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).2, .3, .6, .7: importing two of three lists into an account with categories that differ from the guest's copies them with their items and fields, maps categories and units by the rule, creates the account's workspace when it had none, and deletes the guest with the third list.
  - [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).4: after import or discard, the guest, its workspace and lists are gone, `GET /api/import` answers 204, and a second POST answers 409.
  - `POST /api/import` refuses an empty array, a repeated ID and another guest's list with 400 and changes nothing; a failure after the insert (a stubbed step) leaves both workspaces as they were.
  - Two imports at once on the same session: one 200, one 409, the lists copied once.
  - Two browsers, each with its own guest, logging into one account: each session asks about its own guest's lists only.
- **Component (web):** `/import`'s states as in the mockup (all, some and none ticked, the counts and singular, Select/Deselect all, importing, failed with the ticks kept, the discard dialog and its Cancel); the text area's height the same in the three ticking states; the toasts; 409 to Lists without a toast; the shell's redirect after a login and at start, and none for a guest or a 204.
- **E2E (Playwright, Mailpit):** a guest makes two lists, logs into an existing account, unticks one, imports, and sees the other among the account's lists with its items; a reload does not ask again ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).1, .2, .4, .7). A guest with a list logs in, reloads without answering and is asked again, then discards and confirms ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).4, [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).8, [UC-9](../../requirements/UC-use-cases.md#uc-9-log-in-on-a-device-with-guest-data)).
- **Accessibility:** the axe checks on `/import`'s states and the discard dialog, light and dark.

## Documentation

- [ACC](../../requirements/ACC-accounts-and-guest-mode.md), [UC](../../requirements/UC-use-cases.md) ([UC-9](../../requirements/UC-use-cases.md#uc-9-log-in-on-a-device-with-guest-data) completed) and the [index](../../requirements/functional-requirements.md): ACC-4.6, ACC-4.7 and ACC-4.8 added, ACC-4.5 to [PH-20](../../roadmap.md#ph-20-quotas-and-rate-limits) and the statuses, in this commit; the criteria ✅ as they are delivered.
- [`architecture.md`](../../architecture/architecture.md): "Data model highlights" gets `sessions.guest_user_id` and the full-path matching rule; "Anonymous guests" loses the unsettled note of [OP-038](https://github.com/luiki-dev/szop/issues/97) and describes the import as built; a section on the import routes and the copy.
- [`threat-model.md`](../../architecture/threat-model.md): the import routes as an entry point, guarded by the session's own `guest_user_id`, never an ID from the request.
- [`stack-overview.md`](../../architecture/stack-overview.md): copying rows between workspaces with remapped references, and the row lock that serializes two tabs.
- [`visual-design.md`](../../architecture/visual-design.md): `/import` with its mockup, the text area that keeps its height.
- [`glossary.md`](../../glossary.md): NFC, if not there yet.

## Demo check

- **Local (the production-like environment):** a guest with lists logs in and is asked; untick one, import, and see the others with their items, categories and units; reload, not asked again; a guest with a list logs in, reloads and is asked again, discards after the confirmation; the ticking states don't move the buttons, on a phone and a desktop, light and dark; two tabs on `/import` press Import and Discard at once.
- **AWS:** none; nothing in this phase depends on AWS.

Checked by hand: [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).1, [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).2, [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).4, [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).7, [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).8.

## Risks

- **A Better Auth upgrade changes `onLinkAccount`**: when it fires, what it receives, or `disableDeleteAnonymousUser`. The integration test of the guest at sign-in fails CI if it does.
- **No cleanup before [PH-31](../../roadmap.md#ph-31-automatic-cleanup):** until guests expire, an unanswered question comes back for as long as the account's session lives (30 days, renewed on use). Accepted: it reminds rather than loses lists.
- **A large guest workspace** makes one long transaction. Without quotas until [PH-20](../../roadmap.md#ph-20-quotas-and-rate-limits) a guest's lists are bounded only by what a person types; multi-row inserts keep it a few statements.
- **A pending registration by the deleted guest.** When this browser's guest earlier registered another address with "Keep" and that account is not verified yet, deleting the guest sets its `registered_by_guest` to null: its later verification moves nothing (the data is gone anyway), and a new sign-up from this browser no longer replaces it as the same guest's. Accepted as harmless; such an account still expires unverified after 7 days.
- **A default category renamed in the account** loses the guest's items to "uncategorized", though it has the same ID. Accepted with the owner: a wrong category would be silent, a missing one shows.
- **Two categories with the same full path** in the account (possible after [PH-27](../../roadmap.md#ph-27-categories)) give none rather than a guess, by the "exactly one" rule.

## Out of scope

- Templates in the import: [PH-28](../../roadmap.md#ph-28-templates).
- The import's quotas and the over-limit state ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).5): [PH-20](../../roadmap.md#ph-20-quotas-and-rate-limits).
- Copying the guest's own products or categories into the account's catalog.
- Merging an imported list into an account list of the same name.
- Asking about a guest on another device, or after a logout.

## Left to the builder

- The names of files, functions and test helpers, and the migration's name.
- Where the shell's import query lives, and how its redirect fires only once.
- How the failure step is stubbed in the rollback test, and how the two-tab test sends two requests at once on one cookie.
- The exact wording of messages the mockup does not show.
