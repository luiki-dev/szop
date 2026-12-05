# PH-50 Visual design review and standardization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Implementers:** read [`docs/superpowers/plans/CLAUDE.md`](CLAUDE.md) before your task.

**Goal:** Every screen built so far follows one design standard, built from house elements and written down as a guide, guarded by screenshot comparison and a lint rule, and moving between screens no longer flashes.

**Architecture:** Tokens in `apps/web/src/index.css` and house elements in `apps/web/src/components/ui/` carry the standard; pages only compose them, and an ESLint rule fails hand-written values outside `components/ui/`. Data loading moves into React Router: the route table becomes `createRoutes(queryClient)`, each route with data gets a `loader` that fills TanStack Query's cache, and route `lazy` replaces `React.lazy`, so the old screen stays while the next one loads; `useNavigation()` drives the top bar and the busy control. Playwright `toHaveScreenshot` guards the screens; `visual-design.md` becomes the guide.

**Tech Stack:** React 19, React Router 7 (data router: `loader`, `lazy`, `HydrateFallback`, `useNavigation`), TanStack Query 5, Base UI (Button, Dialog, AlertDialog, Drawer, Toast), Tailwind CSS v4, ESLint `no-restricted-syntax`, Vitest with Testing Library and fake timers, Playwright with axe.

**Spec:** [`docs/superpowers/specs/2026-12-05-PH-50-visual-design-standard-design.md`](../specs/2026-12-05-PH-50-visual-design-standard-design.md); decisions in [ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md); the approved mockups in [`2026-12-05-PH-50-visual-design-standard-design/`](../specs/2026-12-05-PH-50-visual-design-standard-design/). The criteria are in the spec's [Acceptance criteria](../specs/2026-12-05-PH-50-visual-design-standard-design.md#acceptance-criteria), the docs to update in its [Documentation](../specs/2026-12-05-PH-50-visual-design-standard-design.md#documentation).

## Order of work

1. [Task 1: Tokens, the button's hover and busy states](#task-1-tokens-the-buttons-hover-and-busy-states) — 🛑 stop
2. [Task 2: Route loaders, the bar and the busy control](#task-2-route-loaders-the-bar-and-the-busy-control) — 🛑 stop
3. [Task 3: First loads and the moves after a change](#task-3-first-loads-and-the-moves-after-a-change) — 🛑 stop
4. [Task 4: The page frame and the lists panel](#task-4-the-page-frame-and-the-lists-panel) — 🛑 stop
5. [Task 5: Action rows and text actions](#task-5-action-rows-and-text-actions) — 🛑 stop
6. [Task 6: Cards, fields, checkboxes and pictures](#task-6-cards-fields-checkboxes-and-pictures) — 🛑 stop
7. [Task 7: Error messages and toasts](#task-7-error-messages-and-toasts) — 🛑 stop
8. [Task 8: Overlays and layers](#task-8-overlays-and-layers) — 🛑 stop
9. [Task 9: Colors, type and shapes](#task-9-colors-type-and-shapes) — 🛑 stop
10. [Task 10: A way out of /import](#task-10-a-way-out-of-import) — 🛑 stop
11. [Task 11: The lint rule](#task-11-the-lint-rule) — 🛑 stop
12. [Task 12: The screenshot comparison](#task-12-the-screenshot-comparison) — 🛑 stop
13. [Task 13: The guide and its screenshots](#task-13-the-guide-and-its-screenshots) — 🛑 stop
14. [Task 14: Mutation testing](#task-14-mutation-testing)

## Global Constraints

- The branch is `feat/ph-50-visual-design-standard`. Scopes: `web` (Tasks 1 to 11), `e2e` (Task 12), `accounts` (Task 10), no scope for the guide and the tool pages (`docs: …`, Task 13); subjects lowercase. Unit and component tests run from the root with `pnpm test <path filter>`, E2E with `pnpm test:e2e` (or `pnpm --filter @szop/e2e exec playwright test <file>` after `pnpm build`).
- **Rhythm** ([ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 1): ❔ proposed: a stop after each task from 1 to 13, since each one changes what the owner sees; at a stop, show the changed screens (phone and desktop) next to their mockup and list each difference for the owner to rule on. The owner sets it before the execution starts.
- **The mockups are the reference:** each task names the screenshot it follows; a difference from it is either fixed or put to the owner, never kept silently.
- **No hand-written values in a page** from Task 1 on: a new radius, size, color, z-index, backdrop or column formula goes into `index.css` or a house element first. Task 11 turns this into the lint rule.
- **Existing tests are changed for the new markup, never deleted** (spec, Risks); a test of a criterion keeps its ID in its name.
- **axe** (`expectAccessible`) keeps passing on every screen a task changes, light and dark; each task runs the E2E files of the screens it touches.
- **The loaders never throw for a failed request** and never refetch fresh data: `queryClient.prefetchQuery({ ...options, staleTime: Infinity })` fetches only what the cache lacks, and the page's `useQuery` refetches as today and shows `LoadError` on a failure.
- **Decisions this plan takes where the spec left them to the builder, to record in ADR 0086's "Settled while building" in the task that makes them:**
  1. The route table becomes `createRoutes(queryClient: QueryClient): RouteObject[]` in `routes.tsx`; `app.tsx` and `src/test/render-app.tsx` (and the tests that build a router) pass their client (Task 2).
  2. The house elements' files and names: `button.tsx` (busy), `text-action.tsx`, `action-row.tsx`, `card.tsx` (`Card`, `CardPicture`), `field.tsx` (`Field`), `checkbox.tsx`, `form-error.tsx`, `load-error.tsx`, `skeleton.tsx`, `navigation-bar.tsx`, `sheet.tsx` (one sheet for the menu and the item overlays), `alert-dialog.tsx`, all in `components/ui/`; `registration/form.tsx` keeps only `focusRefusal` (Tasks 1 to 8).
  3. [NFR-2](../../requirements/NFR-non-functional-requirements.md#nfr-2).9's test extends the existing token contrast test in `e2e/tests/design.spec.ts`, not a Vitest unit test: Tailwind's palette is OKLCH, and that test already lets the browser convert it (Task 1). ❔ The spec says "unit"; the owner confirms this before Task 1.
  4. The baselines come from a manual workflow, `.github/workflows/e2e-baselines.yml` (`workflow_dispatch` on a branch), which runs the screenshot tests with `--update-snapshots` on CI's runner and uploads the pictures as an artifact; they are reviewed and committed by hand (Task 12). ❔ The owner confirms this before Task 12.
  5. Screenshot tests carry the tag `@screenshot` and skip Firefox (`test.skip(browserName === "firefox")`) (Task 12).
- `pnpm check` passes after every task.

## Review Focus

1. **A move whose data fails** (the API answers 500 for a list). Expected: the move completes, the page shows `LoadError`, the bar and the busy control go; nothing stays busy. Task 2 tests it.
2. **A second click while a move is pending** (a list row, then another row before the first loads). Expected: the second move wins, only its control is busy, and the first page never shows. Task 2 tests it.
3. **Data that comes just before or after the skeleton's delay** (at 299 ms, at 301 ms, at 350 ms). Expected: no skeleton at 299 ms; at 301 ms and at 350 ms it shows from 300 ms and stays until 800 ms. Task 3's unit test uses these times.
4. **Back and Forward to a page already in the cache.** Expected: it draws at once from the cache, no bar, no skeleton, and refreshes in the background as today. Task 2 tests Back from a list to Lists.
5. **Escape or a tap on the backdrop while a confirmation dialog waits, and after it fails.** Expected: nothing closes while it waits; after the failure both close it. Task 8 tests both for the Delete lists dialog.

---

### Task 1: Tokens, the button's hover and busy states

Follows `g1-loading.png` (P3) and `g9-details.png` (hover tokens, radii).

**Files:**
- Modify: `apps/web/src/index.css`, `apps/web/src/components/ui/button.tsx`, `apps/web/src/design/roles.ts`, `e2e/tests/design.spec.ts`
- Test: `apps/web/src/components/ui/button.test.tsx` (create)
- Docs: ADR 0086 "Settled while building" (decision 3 of the Global Constraints)

**Interfaces:**
- Produces, in `index.css`: radii `--radius-inner: 8px` and `--radius-sheet: 24px` in `@theme` (classes `rounded-inner`, `rounded-sheet`); roles `--primary-hover`, `--hover`, `--destructive-hover`, `--backdrop` in `:root` and `:root.dark`, mapped in `@theme inline`; `--z-page`, `--z-overlay`, `--z-toast` as `@theme` z-index values (classes `z-page`, `z-overlay`, `z-toast`); `--column-center` and `--column-width` on `:root` (the shell's column: centered in the window on a phone, past the 16rem sidebar from `lg`) replacing `--haul-center` and `--haul-width` in Task 8; `--container-column: 720px` (class `max-w-column`).
- Produces, in `button.tsx`: `Button` gains `busy?: boolean`. Busy: the variant's full color, the children kept, a `LoaderCircle` spinner (`aria-hidden`, `motion-safe:animate-spin`) before them, `aria-busy="true"`, clicks and Enter ignored without `disabled`, the width unchanged. Hover uses `hover:bg-primary-hover`, `hover:bg-hover` and `hover:bg-destructive-hover`; no `color-mix` and no `/90`.

- [ ] **Step 1: Write the failing tests:**
  - `button.test.tsx`: `"a busy button keeps its label, shows a spinner and is aria-busy"`; `"a busy button ignores clicks"` (`onClick` not called after `userEvent.click`); `"a busy button is not disabled"` (`not.toBeDisabled()`, still focusable).
  - `design.spec.ts`, `"NFR-2.9: every hover, pressed and focused pair meets its contrast in light and dark"`: the pairs `primary-foreground` on `primary-hover` 4.5, `foreground` on `hover` 4.5, `link` on `hover` 4.5, `destructive-foreground` on `destructive-hover` 4.5, `ring` on `primary-hover` 3, `ring` on `hover` 3, `ring` on `destructive-hover` 3; the same loop as NFR-2.2.
- [ ] **Step 2: Run** `pnpm test components/ui/button` → FAIL.
- [ ] **Step 3: Implement** the tokens and the button; add the new roles to `roles.ts` so `/design` shows them. Pick the hover values so the pairs pass (the sage and red steps next to today's).
- [ ] **Step 4: Run** `pnpm check` and `design.spec.ts` → PASS.
- [ ] **Step 5: Docs, then commit:** `feat(web): add the standard's tokens and the busy button`. 🛑 Stop: `/design` in light and dark, a busy button.

### Task 2: Route loaders, the bar and the busy control

[NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3).4 (part: moves); follows `g1-loading.png`.

**Files:**
- Modify: `apps/web/src/routes.tsx`, `apps/web/src/app.tsx`, `apps/web/src/test/render-app.tsx`, the tests that call `createMemoryRouter(routes, …)` (13 files), `apps/web/src/shell/app-shell.tsx`, `apps/web/src/lists/lists-page.tsx` (`ListRow`), `apps/web/src/shell/menu.tsx` (its links)
- Create: `apps/web/src/components/ui/navigation-bar.tsx`, `apps/web/src/shell/use-pending-to.ts`
- Test: `apps/web/src/routes.test.tsx` (create), `apps/web/src/shell/shell.test.tsx`, `e2e/tests/loading.spec.ts` (create)
- Docs: ADR 0086 "Settled while building" (decision 1)

**Interfaces:**
- Produces: `createRoutes(queryClient: QueryClient): RouteObject[]`, the same tree as `routes` today. Loaders: `/` → `["lists"]`; `/lists/:id` → `["lists", id]` and `["catalog"]`; `/catalog` → `["catalog"]`; `/import` → `["import"]`; every page that reads `["session"]` → `["session"]`. Each loader calls `queryClient.prefetchQuery({ queryKey, queryFn, staleTime: Infinity })` with the same `queryFn` as the page's hook, and returns `null`. `lists/:id` and the registration pages use route `lazy` (`lazy: async () => ({ Component: (await import(...)).ListPage })`); the `Suspense` and `Loading` wrappers go.
- Produces: `NavigationBar()`, rendered once in `AppShell`: a thin bar at the top of the content column, shown when `useNavigation().state !== "idle"` for 300 ms, gone when it returns to idle; `aria-hidden="true"`.
- Produces: `usePendingTo(to: string): boolean`: true while `useNavigation().location?.pathname` equals `to`. `ListRow` and the menu's links pass it to their busy state (P3; a row: highlighted, the spinner in place of its arrow).

- [ ] **Step 1: Write the failing tests:**
  - `routes.test.tsx`: `"NFR-3.4: a move keeps the old page until the next one's data is in"` (a deferred `getList`; after clicking a row, Lists is still on screen and the row is `aria-busy`; after resolving, the list shows); `"NFR-3.4: a failed loader request still opens the page with its load error"` (500 → the list's error card, no busy row); `"NFR-3.4: the second of two moves wins"`; `"Back to a page in the cache draws at once"` (no busy state, no bar).
  - `shell.test.tsx`, with fake timers: `"NFR-3.4: the bar shows only after 300 ms of a pending move"` (absent at 299, present at 300, absent once idle).
  - `loading.spec.ts`, `"NFR-3.4: a move from Lists to a list keeps Lists on screen"`: `page.route` holds `GET /api/lists/*` for 1 s; the row is `aria-busy`, the bar appears, no skeleton shows, then the list.
- [ ] **Step 2: Run** `pnpm test routes shell` → FAIL.
- [ ] **Step 3: Implement** `createRoutes`, the loaders, route `lazy`, `NavigationBar`, `usePendingTo` and the busy row and links; check how the session gate (`useSession`, `useImportRedirect`) sits with the loaders (spec, finding 20).
- [ ] **Step 4: Run** `pnpm check` and `loading.spec.ts`, `lists.spec.ts`, `items.spec.ts`, `catalog.spec.ts` → PASS.
- [ ] **Step 5: Docs, then commit:** `feat(web): load route data before the move`. 🛑 Stop: moves on a slowed network (DevTools).

### Task 3: First loads and the moves after a change

[NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3).4 (rest), bug [#433](https://github.com/luiki-dev/szop/issues/433); follows `g1-loading.png` (the lists panel skeleton, the card skeleton).

**Files:**
- Create: `apps/web/src/components/ui/skeleton.tsx`
- Modify: `apps/web/src/routes.tsx` (`HydrateFallback`), `apps/web/src/lists/lists-page.tsx`, `apps/web/src/lists/items/item-cards.tsx`, `apps/web/src/catalog/catalog-page.tsx` (their skeletons), `apps/web/src/lists/use-lists.ts` (`useCreateList`), `apps/web/src/import/use-import.ts`, the logout in `apps/web/src/shell/account-box.tsx`, `apps/web/src/registration/verify-page.tsx`, the auth pages and `/import` (a card skeleton)
- Test: `apps/web/src/components/ui/skeleton.test.tsx` (create), `use-lists.test.tsx`, `account-box.test.tsx`, `verify-page.test.tsx`, `e2e/tests/loading.spec.ts`

**Interfaces:**
- Produces: `useDelayedShow(loading: boolean, delay = 300, minimum = 500): boolean` in `skeleton.tsx`, and `Skeleton({ loading, children }: { loading: boolean; children: ReactNode })`, which renders `children` (the page's placeholder) only while `useDelayedShow` is true. Every page skeleton goes through it.
- Produces: `HydrateFallback` on the shell route: the frame and the title at once, the page's skeleton through `Skeleton`.
- Changes: `useCreateList`'s `onSuccess` adds the list to `["lists"]` with `setQueryData` before the page navigates; the import writes the account's lists into `["lists"]` before it goes to Lists; logout sets `["session"]` to the guest's and `["lists"]` to `[]` instead of resetting the cache; `/verify` shows "Confirming your address…" through `useDelayedShow`.

- [ ] **Step 1: Write the failing tests:**
  - `skeleton.test.tsx`, fake timers: `"NFR-3.4: nothing shows when the data comes at 299 ms"`; `"NFR-3.4: data at 301 ms keeps the skeleton until 800 ms"`; `"NFR-3.4: data at 350 ms keeps it until 800 ms"`; `"NFR-3.4: data after 1 s hides it at once"`.
  - `use-lists.test.tsx`: `"a created list is in the lists cache before the move"`. `account-box.test.tsx`: `"logging out sets the guest's session and empty lists without a refetch"`. `verify-page.test.tsx`: `"a confirmation within 300 ms never shows Confirming your address"`.
  - `loading.spec.ts`: `"NFR-3.4: creating the first list and going back shows no skeleton and no Create your first list"`; `"NFR-3.4: logging out from a list shows no skeleton"`; `"NFR-3.4: a reload of a list shows the skeleton only past 300 ms"` (the API held 100 ms: none; 1 s: the skeleton); `"logging in with guest lists goes to /import without the account's empty lists first"`.
- [ ] **Step 2: Run** `pnpm test skeleton use-lists account-box verify-page` → FAIL.
- [ ] **Step 3: Implement** them; the Lists skeleton is the lists panel with its count row and three empty list rows (Task 4 draws the panel; until then the panel's outline).
- [ ] **Step 4: Run** `pnpm check` and `loading.spec.ts`, `login.spec.ts`, `import.spec.ts`, `registration.spec.ts` → PASS.
- [ ] **Step 5: Commit:** `fix(web): show skeletons only on a slow first load`. 🛑 Stop: reloads and the flows of #433.

### Task 4: The page frame and the lists panel

Follows `g2-g10-frame-errors.png` and `g2-g10-v2.png`.

**Files:**
- Modify: `apps/web/src/shell/app-shell.tsx` (the content's top, `max-w-column`), `apps/web/src/lists/lists-page.tsx`, `apps/web/src/import/import-page.tsx`, `apps/web/src/not-found/not-found.tsx` and the error cards (their own top margins go)
- Test: `apps/web/src/lists/lists-page.test.tsx`, `e2e/tests/frame.spec.ts`, `e2e/tests/lists.spec.ts`

**Interfaces:**
- Produces, in `lists-page.tsx`: one panel (`rounded-surface bg-card`), its first row the count ("1 list", "3 lists") and Select; in selection mode the row holds ✕ (`aria-label="Stop selecting"`), "1 of 3 selected" (from 360 px; "1/3" below), Select all or Deselect all and Delete; the lists follow as rows divided by `border-border` lines. No panel without lists.

- [ ] **Step 1: Write the failing tests:**
  - `lists-page.test.tsx`: `"the panel's first row shows the count and Select"`; `"in selection mode the row shows ✕, 1 of 3 selected, Select all and Delete"`; `"Select all becomes Deselect all when every list is selected"`; `"without lists there is no panel"`. Change the existing selection tests for the new row.
  - `frame.spec.ts`: `"the content starts 16 px under the title row"` on Lists, a list, login, `/import` and the not-found page, phone and desktop; `"the first element of Lists and of a list stand at one height"` (72 px on the phone).
- [ ] **Step 2: Run** `pnpm test lists-page` → FAIL.
- [ ] **Step 3: Implement** the frame and the panel.
- [ ] **Step 4: Run** `pnpm check`, `frame.spec.ts`, `lists.spec.ts` → PASS.
- [ ] **Step 5: Commit:** `feat(web): put the lists in one panel and align the page frame`. 🛑 Stop.

### Task 5: Action rows and text actions

[OP-154](https://github.com/luiki-dev/szop/issues/479); follows `g5-action-rows.png` and `g6-text-action.png`.

**Files:**
- Create: `apps/web/src/components/ui/action-row.tsx`, `apps/web/src/components/ui/text-action.tsx`
- Modify: the forms and overlays with buttons (registration pages, `/import`, `edit-item.tsx`, `delete-lists-dialog.tsx`, `discard-dialog.tsx`), the seven hand-made links (Select all on the lists panel and on `/import`, "Send the link again", the password's Show, the account box's link, the toast's Undo, the links on the registration and login pages and on `/design`), the list's ⋮ menu (`list-page.tsx`, Delete red)
- Test: `action-row.test.tsx`, `text-action.test.tsx` (create), the changed screens' tests

**Interfaces:**
- Produces: `ActionRow({ primary, cancel, side }: { primary: ReactNode; cancel?: ReactNode; side?: ReactNode })`: phone: `primary` then `cancel` stacked at full width, 8 px apart, `side` centered below, apart; desktop (`desktopQuery`): one row at the right, `cancel` then `primary`, `side` at the far left; no divider.
- Produces: `TextAction(props: ({ to: To } & LinkProps) | ({ to?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>), tone?: "default" | "destructive")`: a `Link` with `to`, else a `button`; link color (red with `tone="destructive"`), semibold, underlined, the surrounding size, 48 px of tap height, the buttons' focus ring.
- Produces: the line under the card, `CardFooterLine` in `text-action.tsx`: "No account? Create account" or "Have an account? Log in", always under the card (on `/verify` it moves out of it).

- [ ] **Step 1: Write the failing tests:** `"ActionRow stacks the main button above Cancel on a phone"`, `"ActionRow puts Cancel before the main button and the side action first on a desktop"`; `"TextAction is a link with to and a button without"`, `"a destructive TextAction is red"` (class); the editor's `"Remove item is a red text action below Save and Cancel"`; the list menu's `"Delete is red"`.
- [ ] **Step 2: Run** `pnpm test action-row text-action edit-item list-page` → FAIL.
- [ ] **Step 3: Implement** both and replace every place above; ghost buttons stay only for icons.
- [ ] **Step 4: Run** `pnpm check` and the E2E files of the changed screens → PASS.
- [ ] **Step 5: Commit:** `feat(web): add the action row and the text action`. 🛑 Stop.

### Task 6: Cards, fields, checkboxes and pictures

Follows `g7-cards-forms.png`, `g8-pictures.png` and `g8-pictures-real.png`.

**Files:**
- Create: `apps/web/src/components/ui/card.tsx`, `field.tsx`, `checkbox.tsx`
- Modify: `apps/web/src/registration/form.tsx` (keeps `focusRefusal` only), the registration pages, `apps/web/src/import/import-page.tsx`, `apps/web/src/not-found/not-found.tsx`, `apps/web/src/lists/lists-page.tsx` (the selection checkbox)
- Test: `card.test.tsx`, `field.test.tsx`, `checkbox.test.tsx` (create), the changed pages' tests, `e2e/tests/frame.spec.ts`

**Interfaces:**
- Produces: `Card({ children, picture, as }: { children: ReactNode; picture?: { src: string; alt: string }; as?: "div" | "form" } & ComponentProps<"form">)`: the content's width on a phone, `max-w-100` centered on a desktop, padding 16, `rounded-surface`; children 12 px apart, the action row 24 px below the last field. `CardPicture({ src, alt })`: a 208 × 144 box, centered, `object-contain`, 32 px from the card's top, 28 px above the heading; also used alone on the not-found pages, 32 px under the content's top.
- Produces: `Field`, today's registration `Field` moved, its error inside the block, tied with `aria-describedby`, the border red (`aria-invalid`), the error line 14 px semibold with an icon.
- Produces: `Checkbox({ checked, onCheckedChange, label, hint? })`: the 24 px square (`rounded-inner`) in a 48 px row; used by the form's yes/no (today's `Tick`), the lists' selection and `/import`'s lists (its native box goes). The item's round tick stays.
- The not-found pages' "Back to lists" becomes the primary button; a list that cannot be opened uses the same layout.

- [ ] **Step 1: Write the failing tests:** `"Field ties its error to the control"`; `"Checkbox is a checkbox with its label and a 48 px row"`; `"Card with a picture puts it before the content"`; `/import`'s `"each list is a Checkbox"`; `frame.spec.ts`: `"the cards keep one width from login to /import"` on a desktop.
- [ ] **Step 2: Run** `pnpm test components/ui registration import not-found` → FAIL.
- [ ] **Step 3: Implement** the elements and move the pages onto them.
- [ ] **Step 4: Run** `pnpm check`, `registration.spec.ts`, `login.spec.ts`, `import.spec.ts`, `frame.spec.ts` → PASS.
- [ ] **Step 5: Commit:** `feat(web): put every card, field and checkbox on house elements`. 🛑 Stop.

### Task 7: Error messages and toasts

Follows `g2-g10-v2.png` and `g10-load-error.png`.

**Files:**
- Create: `apps/web/src/components/ui/form-error.tsx`, `load-error.tsx`
- Modify: the registration pages (the `Alert`), `import-page.tsx` (the red line), the dialogs (their plain text), the load-error cards of `lists-page.tsx`, `list-page.tsx` and `catalog-page.tsx`, `edit-item.tsx` and `list-screen.tsx` (`TitleField`) for field errors, `apps/web/src/shell/toasts.tsx`, `apps/web/src/lists/items/undo-remove.tsx`, the login warn banner
- Test: `form-error.test.tsx`, `load-error.test.tsx` (create), `toasts` and the changed pages' tests

**Interfaces:**
- Produces: `FormError({ children }: { children: string })`: red border, light red fill, ⚠, 14 px semibold, `role="alert"`, `tabIndex={-1}`, focused when it mounts, above the action row. Its colors pass 4.5:1 in light and dark: add the pair to Task 1's contrast test (`destructive-text` on `destructive-surface`, as two new roles).
- Produces: `LoadError({ title, message, onRetry }: { title: string; message: string; onRetry: () => void })`: a red ⚠ and a red h2, grey text, "Try again" as the primary button.
- Toasts: `timeout: 10000`; ✕ (`Toast.Close`, `aria-label="Close"`, 48 px) on every toast; `rounded-control`; text at the left, wrapping; Undo and ✕ one block pinned at the right; the error toast stays filled red. The warn banner becomes 14 px.

- [ ] **Step 1: Write the failing tests:** `"FormError is an alert and takes focus"`; `"LoadError's Try again calls onRetry"`; `"a toast lasts 10 s"` and `"✕ closes a toast at once"` (fake timers); the editor's `"an empty name marks the field and ties the error to it"`.
- [ ] **Step 2: Run** `pnpm test form-error load-error toasts edit-item` → FAIL.
- [ ] **Step 3: Implement** and replace every error above.
- [ ] **Step 4: Run** `pnpm check`, `design.spec.ts` and the E2E files of the changed screens → PASS.
- [ ] **Step 5: Commit:** `feat(web): show every error in its house form`. 🛑 Stop.

### Task 8: Overlays and layers

[OP-155](https://github.com/luiki-dev/szop/issues/480); follows `g3-overlays.png` and `g11-dialog-busy.png`.

**Files:**
- Modify: `apps/web/src/components/ui/sheet.tsx`, `alert-dialog.tsx`, `dropdown-menu.tsx`, `apps/web/src/lists/items/edit-item.tsx`, `category-picker.tsx`, `haul.tsx`, `apps/web/src/lists/delete-lists-dialog.tsx`, `apps/web/src/import/discard-dialog.tsx`, `apps/web/src/shell/toasts.tsx` (viewport), `apps/web/src/index.css` (the `html:has(...)` tints)
- Test: `sheet.test.tsx` (create), `delete-lists-dialog.test.tsx`, `haul.test.tsx`, `category-picker.test.tsx`, `e2e/tests/dialog-gutter.spec.ts`, `e2e/tests/items.spec.ts`

**Interfaces:**
- Produces: one `Sheet` family for the menu drawer and the item overlays: `SheetContent({ title, closeLabel, side?: "left" | "bottom", surface?: "card" | "haul", children })`; a bottom sheet draws the handle, then the title (18/700) at the left and ✕ at the right, `rounded-t-sheet`, at the column's center and width (`--column-center`, `--column-width`). The editor, the category picker and the haul use it; the haul passes `surface="haul"` and gains ✕.
- One backdrop: `bg-backdrop` at 40 %, no blur, for every sheet, the dialog and the menu; a stacked overlay moves the backdrop under the top one (the editor below is dimmed with the page). The `html:has(...)` tints become one rule for the backdrop color.
- Produces, in `alert-dialog.tsx`: centered, no ✕, title 18/700 at the left, no ring, no centered text, no zoom; `AlertDialogContent` gains `busy?: boolean`: while busy, Escape and the backdrop do not close it. The dialogs pass the main button `busy`, disable Cancel, and show `FormError` above the action row on a failure (`g11-dialog-busy.png`).
- Layers: toasts, dialogs, sheets and the haul use `--column-center` and `--column-width` and the z scale (`z-overlay`, `z-toast`); `--haul-center` and `--haul-width` go.

- [ ] **Step 1: Write the failing tests:**
  - `delete-lists-dialog.test.tsx`: `"while deleting, Delete is busy with its label and Cancel is disabled"` (replaces the "Deleting…" test); `"Escape does not close the dialog while it waits"`; `"after a failure the red box shows and Escape closes the dialog"`. The same three for `DiscardDialog` in `import-page.test.tsx`.
  - `haul.test.tsx`: `"✕ closes the haul drawer"`. `sheet.test.tsx`: `"a bottom sheet shows its title and a close button"`.
  - `items.spec.ts`: `"the category picker over the editor leaves one backdrop under the picker"` (one visible backdrop element, the editor's sheet under it).
- [ ] **Step 2: Run** `pnpm test sheet delete-lists-dialog import-page haul` → FAIL.
- [ ] **Step 3: Implement** the sheet, the dialog, the backdrop and the layers.
- [ ] **Step 4: Run** `pnpm check`, `items.spec.ts`, `lists.spec.ts`, `dialog-gutter.spec.ts`, `shell.spec.ts` → PASS.
- [ ] **Step 5: Commit:** `feat(web): put every overlay on one sheet and one backdrop`. 🛑 Stop: the overlays of `g3-overlays.png` and the dialog's three states.

### Task 9: Colors, type and shapes

Follows `g9-details.png`.

**Files:**
- Modify: `apps/web/src/shell/account-box.tsx`, `apps/web/src/registration/login-page.tsx` (13 px → `text-sm`), `apps/web/src/shell/menu.tsx` and `app-shell.tsx` (the drawer and the sidebar's insets), `color-scheme-control.tsx`, `checkbox-side-control.tsx` (`rounded-[8px]` → `rounded-inner`), every remaining `hover:bg-accent`, `/90` and hand-written radius
- Test: `e2e/tests/shell.spec.ts`

- [ ] **Step 1: Write the failing test:** `shell.spec.ts`, `"every box in the menu is 12 px from the edge and every text and icon 24 px"`, in the drawer and the sidebar (bounding boxes against the container's).
- [ ] **Step 2: Run** it → FAIL.
- [ ] **Step 3: Implement** the insets (the bottom block's gaps 12 px; the drawer scrolls where its controls do not fit), the type size and the radii.
- [ ] **Step 4: Run** `pnpm check`, `shell.spec.ts`, `design.spec.ts` → PASS.
- [ ] **Step 5: Commit:** `feat(web): bring type, insets and radii to the standard`. 🛑 Stop.

### Task 10: A way out of /import

[ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).9, [OP-158](https://github.com/luiki-dev/szop/issues/492); follows `op158-import-exit.png`.

**Files:**
- Modify: `apps/web/src/import/import-page.tsx`, `docs/requirements/ACC-accounts-and-guest-mode.md` (ACC-4.9 ✅)
- Test: `apps/web/src/import/import-page.test.tsx`, `e2e/tests/import.spec.ts`

- [ ] **Step 1: Write the failing tests:**
  - `import-page.test.tsx`: `"ACC-4.9: Decide later goes to Lists without a request"`; `"ACC-4.9: Decide later is disabled while Import runs"`; `"ACC-4.9: after a failure Decide later stays under the red box"`.
  - `import.spec.ts`: `"ACC-4.9: a guest with a list logs in, decides later, lands on Lists and is asked again after a reload"`.
- [ ] **Step 2: Run** `pnpm test import-page` → FAIL.
- [ ] **Step 3: Implement** "Not sure yet? Decide later" (a `TextAction`) and "We'll ask again next time you open Szop." under the card, centered on a desktop too.
- [ ] **Step 4: Run** `pnpm check`, `import.spec.ts` → PASS.
- [ ] **Step 5: Commit:** `feat(accounts): let the import question wait for later`. 🛑 Stop.

### Task 11: The lint rule

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 20.

**Files:**
- Modify: `eslint.config.js`, any place it finds
- Docs: [ESLint](../../development/tools/eslint.md): what the rule forbids and how to make an exception

- [ ] **Step 1: Write the rule:** a block for `apps/web/src/**/*.tsx`, ignoring `apps/web/src/components/ui/**` and `**/*.test.tsx`, with `no-restricted-syntax` selectors on string `Literal`s and `TemplateElement`s in `className` and in `cn(...)` / `cva(...)` calls: a Tailwind arbitrary value (`\[[^\]]+\]` not preceded by `data-` or `aria-`), a numeric z-index (`\bz-\d`), a radius other than `rounded-(inner|control|surface|sheet|full)`, `backdrop-blur`, `color-mix`; and a `JSXAttribute[name.name="style"]` whose value is an object of literals only. Each with a message naming the token or house element to use.
- [ ] **Step 2: Show it fails:** put one sample of each forbidden form into a scratch `.tsx` under `apps/web/src`, run `pnpm lint`, see each fail, delete the file (not kept, spec, Tests).
- [ ] **Step 3: Run** `pnpm lint` on the app → fix what remains, or an `eslint-disable-next-line` with its reason (such as Base UI's `--drawer-swipe-movement-y`).
- [ ] **Step 4: Run** `pnpm check` → PASS.
- [ ] **Step 5: Docs, then commit:** `build(web): fail hand-written values outside the house elements`. 🛑 Stop.

### Task 12: The screenshot comparison

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 3.

**Files:**
- Create: `e2e/tests/screenshots.spec.ts`, `e2e/support/screenshot.ts`, `.github/workflows/e2e-baselines.yml`, the baselines under `e2e/tests/screenshots.spec.ts-snapshots/`
- Modify: `e2e/playwright.config.ts` (`expect.toHaveScreenshot`: `animations: "disabled"`, `caret: "hide"`, a small `maxDiffPixelRatio`), `.github/workflows/ci.yml` only if the report upload misses the pictures
- Docs: ADR 0086 "Settled while building" (decisions 4 and 5); [`testing.md`](../../development/testing.md), [Playwright](../../development/tools/playwright.md) (writing a screenshot test, updating the baselines, reading a failed comparison), [`ci-cd.md`](../../development/ci-cd.md) (the workflow, the pictures in the report)

**Interfaces:**
- Produces: `stablePage(page: Page): Promise<void>` in `screenshot.ts`: a fixed clock (`page.clock.setFixedTime`), fixed data, fonts loaded; `masks(page): Locator[]` for dates and IDs.

- [ ] **Step 1: Write the tests** tagged `@screenshot`, Firefox skipped, Pixel 7 and desktop Chromium, light, and dark for Lists, a list and login: Lists (empty, with lists, selection mode), a list (with items, the item editor, the category picker over it, the haul drawer), the confirmation dialog, a toast, login, register, sent, verify, `/import` (and after a failure), the load-error card, a not-found page, the menu drawer.
- [ ] **Step 2: Write `e2e-baselines.yml`:** `workflow_dispatch` with the branch as `ref`; the same setup as `ci.yml`'s `e2e` job; `playwright test --grep @screenshot --update-snapshots --project=pixel --project=desktop-chromium`; upload `e2e/tests/**/*-snapshots/` as an artifact. Run `pnpm check:workflows`.
- [ ] **Step 3: Take the baselines:** the owner (or Claude, with the owner's yes) runs the workflow on the branch; look at every picture against its mockup; commit them.
- [ ] **Step 4: Run** the `e2e` job on the pushed branch → PASS; change one token locally and see the comparison fail with the three pictures in the report; change it back.
- [ ] **Step 5: Docs, then commit:** `test(e2e): compare the key screens with their baselines`. 🛑 Stop: the baselines.

### Task 13: The guide and its screenshots

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decisions 2 and 4.

**Files:**
- Modify: [`visual-design.md`](../../architecture/visual-design.md), [`architecture.md`](../../architecture/architecture.md), [`stack-overview.md`](../../architecture/stack-overview.md), [`glossary.md`](../../glossary.md), `docs/requirements/NFR-non-functional-requirements.md` and the [index](../../requirements/functional-requirements.md) (NFR-2.9, NFR-3.4 ✅)
- Create: the guide's screenshots in `docs/architecture/visual-design/` (phone and desktop)

- [ ] **Step 1: Write the guide** in `visual-design.md` from the spec's [Documentation](../specs/2026-12-05-PH-50-visual-design-standard-design.md#documentation): rules per element, not per screen; section 7 the step for extending the standard; "The page frame" the content's top and the lists panel; the radius table the four radii.
- [ ] **Step 2: Take the screenshots** of the real app (frame, overlays, layers, action rows, text actions, cards and forms, pictures, colors and shapes, errors, loading), from the comparison's pictures or a script, and link each from its rule.
- [ ] **Step 3: Update** the other living docs and the criteria's status; check `## Contents` of every long doc changed.
- [ ] **Step 4: Run** `pnpm format:check` → PASS.
- [ ] **Step 5: Commit:** `docs: write the visual design guide with screenshots of the app`. 🛑 Stop.

### Task 14: Mutation testing

- [ ] **Step 1: Run** `pnpm test:mutation` on the files this phase changed in `apps/web/src`.
- [ ] **Step 2: Triage each survivor** as [`testing.md`](../../development/testing.md#mutation-testing) says; the sources: [NFR-2](../../requirements/NFR-non-functional-requirements.md#nfr-2), [NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3), [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4), [LST](../../requirements/LST-shopping-lists.md) for the lists panel, [ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), [ADR 0013](../../decisions/0013-visual-design.md).
- [ ] **Step 3: Run** `pnpm check` → PASS.
- [ ] **Step 4: Commit:** `test(web): kill the phase's surviving mutants`; then `/finish-phase`.
