# Offline state (PH-22)

The spec of the offline state: the app notices that it has no connection, says so in a banner and turns off what cannot be saved, and six open points about slow, lost or late answers are settled with it. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
- [2. Design](#2-design)
- [3. Plan and progress](#3-plan-and-progress)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

In a store with a weak signal you see at once that Szop has no connection, and you do not tick, add or write things that would be lost. When the connection is back, the banner goes by itself and everything works again, with what you had typed still there. With this [NET-1](../requirements/NET-connectivity.md#net-1) is complete.

### 1.2 Scope

1. **In:**
   1. [PH-22](../roadmap.md#ph-22-offline-state), whole.
   2. Open points: [OP-040](https://github.com/luiki-dev/szop/issues/99) (its last part, the end-to-end test with the network cut and with a network that hangs), [OP-135](https://github.com/luiki-dev/szop/issues/400) (a failed change brings back an item that was never added), [OP-136](https://github.com/luiki-dev/szop/issues/401) (a rename's answer undoes a newer sort), [OP-137](https://github.com/luiki-dev/szop/issues/402) (a screen's code that fails to load), [OP-140](https://github.com/luiki-dev/szop/issues/410) (the sort holds you on the screen), [OP-173](https://github.com/luiki-dev/szop/issues/526) (the catalog, the add field and the catalog browser after slow or lost answers).
2. **Out:** changes made offline and sent later (rejected by [NET-1.3](../requirements/NET-connectivity.md#net-1)); opening Szop with no connection at all (the browser shows its own page, as today).

### 1.3 Key decisions

The numbers in brackets are the brainstorm's (`.sessions/brainstorm/2026-12-24-ph-22-offline-state/`). The approved mockup: [the file](2026-12-24-PH-22-offline-state/mockups/offline-banner.html), [the page](https://claude.ai/artifact/5WyTjp8mgqn4rdTJdTJAMa) (4).

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | Offline means: the browser says so, or a request got no answer and a quick check of the server got none either (1) | The browser alone does not notice a store's Wi-Fi without internet | The browser's word only; any single failed request |
| 2 | While offline the app asks the server every few seconds and takes the banner away by itself (1) | Nobody has to reload or press anything | A "Try again" button in the banner |
| 3 | The banner is the only visible reason, pinned at the top and over open windows too (2) | One place to look, on every screen | A line in each form; a message on a tap |
| 4 | Its text: "No connection. Changes are off until it is back." (4) | It says what happened, what it means and that it ends by itself | — |
| 5 | On a phone it pushes the page down; on a desktop it takes the content column, and the menu at the side stays as it is (4) | It never covers a header or a button | A banner over the page |
| 6 | Every control that changes data is off, at half opacity; moving between screens, looking at things and typing in a field stay on, and what was typed can be saved later (4) | You can still read the list in the store | Locking the whole screen |
| 7 | A list's name cannot be edited offline; if the connection goes while you edit it, leaving the field brings the old name back (4) | The name saves itself on leaving the field, so there is no button to turn off | Keeping an unsaved name on the screen |
| 8 | "Log in" in the menu is off too (8, 11) | The form it opens cannot be sent | Leaving it on, as in the first mockup |
| 9 | All six open points come along (3) | They touch the same code | Leaving some for later |

### 1.4 Refinements against the conversation

What I decided beyond your answers:

1. **What else is off besides "Log in".** You left this to me. The rule I took: a control that only starts a change is off, like the change itself; a control that also shows something stays on. So "Create account", "New list", "New template", "Add product", the ⋮ menu's Rename, Duplicate, Delete, Categories order and Save as template, the openers of "Change password" and "Delete account", and "Log out" are off. Opening an item, a product or a category to look at it, "+N more" in the haul, selecting, the links between the login pages, and the settings kept on the device (colors, Handedness, "Ask for quantity") stay on.
2. **The server's answer beats the browser's word.** Some computers claim to be offline when they are not (a virtual network card, for example). The banner shows at once, and the check that follows takes it away when the server does answer.
3. **A network that hangs shows the banner after about 15 seconds:** 10 for the request that gets no answer and up to 5 for the check. Shorter limits would call a slow connection offline.
4. **A screen opened offline for the first time** shows its skeleton under the banner and fills in by itself when the connection is back. When its code was never downloaded, it says "This page could not be loaded", and Reload is off until then: a reload with no connection would lose the app.
5. **[NET-1.8](../requirements/NET-connectivity.md#net-1) gets an exception:** the list's sort setting no longer holds you on the screen ([OP-140](https://github.com/luiki-dev/szop/issues/410)), since its failure is a message that shows on any screen.
6. **The catalog browser after a lost answer:** when the products were added after all, it says "The products were added." instead of silently clearing the ticks ([OP-173](https://github.com/luiki-dev/szop/issues/526)). The text is mine and has no mockup; it uses the line where that screen's error stands today.
7. **No new screenshot baselines,** since only you can start the workflow that makes them. The end-to-end tests measure instead that the banner covers no header, menu or window.

### 1.5 Acceptance criteria

1. **Whole:** [NET-1.1, NET-1.2](../requirements/NET-connectivity.md#net-1), both reworded to say what 1.3 decided.
2. **Changed:** [NET-1.8](../requirements/NET-connectivity.md#net-1) (1.4 point 5).
3. **Outside the requirements:** the open points of 1.2.

### 1.6 How the owner validates

1. **Local, about 10 minutes.** Turn the connection off in the browser's developer tools (Network, "Offline"): turning the Wi-Fi off changes nothing locally, since the server is on the same computer.
   1. On a list with a few things in the haul: go offline, look at the banner, try the checkboxes, Add, the haul and the ⋮ menu; type a name in the add field; go back online and add it.
   2. Open an item, go offline with its window open, change the price, go back online, save.
   3. Open the menu, the login page and the catalog offline.
   4. Stop the API (Ctrl+C in its terminal) and tick an item: in development the web server still answers, so this shows the ordinary "not saved" message and no banner. That is right: a broken server is not a lost connection.
2. **AWS or the local production build, about 5 minutes, on an Android phone:** airplane mode on and off, on a list and with the keyboard open.
3. **Checked by hand:** the banner on a real phone with the keyboard open, and its announcement by a screen reader ([NET-1.1](../requirements/NET-connectivity.md#net-1)).

### 1.7 How it is built, time and risks

1. **Method and models:** 9 tasks. The detection (1) and the banner (2) natively on Opus 5.6, since every later task stands on them and the layout has to be looked at; the gates and the open points (3 to 6) by subagents on Sonnet 5.6, one after another, each reviewed; the end-to-end tests, the docs and the mutation run (7 to 9) natively. The whole-branch review on Opus 5.6.
2. **Review level: `standard`.** The detection is new; there is no data model, no security and no AWS change.
3. **Mutation testing: yes,** one narrow run on the detection and the files whose logic the open points change.
4. **Time:** about 2 to 4 hours, most of it test runs, in one or two five-hour windows. When it runs late, the mutation run goes first, to an open point.
5. **Weekly limit:** 75% used; you reset it this evening, so 🟢 on track.
6. **Risks:**
   1. **A control I miss** would fail as today: the change is undone and a message says so. A test per screen compares every control that stays on offline with a written list, so one added later is noticed too.
   2. **A false banner** needs two failures in a row, the request and the check, and lasts until the next check, at most about 5 seconds after the server answers again.
   3. The branch stands on [PH-29](../roadmap.md#ph-29-password-reset-and-change)'s, which is not merged yet: this one can be merged only after it.
7. **Lenses:**
   1. Does it need building: TanStack Query already keeps an online state, which about 25 buttons listen to; I feed it better and add the banner. No new dependency.
   2. Cost: a request every 5 seconds from each open tab that is offline, to a route that touches no database.

## 2. Design

### 2.1 The connection's state (`apps/web/src/api/connection.ts`)

1. The state itself stays in TanStack Query's `onlineManager`, which `useOnline()` reads and which pauses queries while offline and refetches the stale ones when it ends. The new module only feeds it.
2. **`connectedFetch(input, init?)`** has `fetch`'s signature and result. A rejected `fetch` (no network, or the deadline of `client.ts`) starts a check and rethrows the same error. Any answer, a 5xx included, passes through untouched and starts nothing. Every `fetch(` in `api/client.ts` and `api/auth.ts` becomes `connectedFetch(`; the check itself calls `fetch`.
3. **The check** is `fetch("/api/live")` with its own limit of 5 s (an `AbortController` with a timer, as `deadline()` in `client.ts`, because of Vitest's fake timers).
   1. An answer, whatever its status: `setOnline(true)`, and no further check.
   2. No answer: `setOnline(false)`, and the next check 5 s later.
   3. One at a time: a call while one runs or is planned after a failure does nothing, except the browser's events (point 4), which drop the running one and start afresh. A dropped check's late result changes nothing.
4. **`followConnection()`**, called once in `main.tsx`, replaces the manager's own listener through `onlineManager.setEventListener`:
   1. the window's `offline`: `setOnline(false)` at once, then a fresh check;
   2. the window's `online`: a fresh check; the state changes only with its answer, so the banner does not flicker;
   3. at the start, `navigator.onLine === false` is treated as an `offline` event, since the manager starts as online without reading it;
   4. the setup returns a cleanup: without one the manager runs it again for every new subscriber.
5. **The page's loaders** (`makePrefetch` in `routes.tsx`) skip their queries while offline: a paused query would hold the move for as long as the connection is lost. The page then draws its skeleton, and its own query runs when the connection is back.
6. **The error screen** (`RouteError`) offline: the text "It can be loaded when the connection is back." in place of "Check your connection and try again.", and Reload disabled.

### 2.2 The banner (`apps/web/src/shell/offline-banner.tsx`)

1. `<OfflineBanner />` stands after `<Toasts />` in `app.tsx` and in `test/render-app.tsx`. Outside the router, so it outlives the first load's frame and an error screen.
2. An element with `aria-live="polite"` that is always there, empty while online, so a screen reader announces the text when it comes. No `role="status"`: the tests and pages look their own status up by that role. Base UI hides everything but `aria-live` elements behind a modal window, so the banner stays readable over one.
3. The look is the mockup's: `bg-warning text-warning-foreground`, Lucide's `WifiOff` at 20 px, 14 px text on 20 px lines, "No connection." in bold, `z-toast`, padding 10 px by 16 px. From 64rem: the content column's place and width (`--column-center`, `--column-width`), padding 24 px at the sides, the bottom corners with the surface's radius.
4. **Its height** goes into `--banner-height` on `html`, measured by a `ResizeObserver` as `useBarOffset()` does, since the text wraps at 320 px or with a large font. The default is `0px` in `:root`.
5. What uses the variable, so that nothing is under the banner:

   | Place | With the banner |
   |---|---|
   | `Frame` on a phone | the page starts under it; a page with its own header is as high as the rest of the screen |
   | `Frame` on a desktop | `main`'s top padding grows by it; a mode's row keeps `top: 0` and grows by it too, so its color shows behind the banner's round corners |
   | `html`'s `scroll-padding-top`, with and without a mode's row | grows by it |
   | The loading bar | starts under it |
   | The left drawer | starts under it, to the bottom of the screen |
   | The tall sheets and windows (`h-sheet-tall`, `max-h-sheet-tall`, the bottom sheet's 90dvh) | at most the screen without the banner |
   | Centered windows (`form-window`, `alert-dialog`) | centered in the screen without the banner |
   | The guest's panel (`guest-panel-fit`) | its greatest height shrinks by it |

### 2.3 What is off while offline

1. **The pattern** is the one about 25 controls use today: `const online = useOnline()` and `disabled={!online || …}`. No new prop on the house elements. A disabled submit button also stops Enter in its form.
2. **A link that opens a form** ("New list", also in a template's row; "Log in" and "Create account" in the menu, the guest's panel and the settings, but not the links between the login pages) gets `inertLink`, one props object exported by `components/ui/text-action.tsx`: `aria-disabled`, `tabIndex: -1` and an `onClick` that prevents the move, with half opacity; `CardFooterLine` uses the same object for its own disabled state.
3. **An action in a toast** is off in one place, `ToastList`: every one is an Undo that writes, except "Open" after Save as template, which only moves. That toast carries `data: { opens: true }` and its action stays on.
4. **The add field:** Add is off; Enter and a tapped suggestion do nothing and keep the text. **The quantity after an add:** Done and Enter do nothing; leaving the field saves nothing and keeps the step open with the number, so it can be saved later.
5. **The title field** (`TitleField`, on a list and a template): `readOnly` when the connection was lost before the focus; when it is lost during the editing, leaving the field or Enter puts the last saved name back.
6. **Off,** by screen. A listed control that is already off today only needs its line in the sweep.

   | Screen | Off |
   |---|---|
   | Lists, Archive | New list; Delete in the selection and in its window; the archive's and the template's Undo |
   | New list | Create list |
   | A list | the checkboxes; the title; in ⋮: Sort by category, Categories order, Duplicate, Save as template, Rename, Delete; in the add bar: Add, a suggestion's tap, Done, Increase, Add separately, Save to catalog; the haul's chips and ↶ |
   | Edit item | Save, Remove item, and what saves a product from it |
   | The catalog browser | its Add button |
   | Templates, a template | New template; "New list" in a template's row; the title; in ⋮: Sort by category, Categories order, Rename, Delete; Delete in the selection and in its window |
   | Catalog, categories, units, saved orders | Add product; the product form's Save and Remove product; Save in a category's and a unit's form |
   | Settings | the currency; Save name; the openers and the submit buttons of Change password, Delete account and Delete my data; a guest's Create account |
   | Import | Import, Discard and its window |
   | Login, registration, reset, verification | every submit and "send again" button |
   | The menu, the guest's panel | Log in, Create account, Log out |

7. **On:** what 1.4 point 1 names, every Cancel and Close, and "Try again" on a load error, which reads.
8. **The safety net stays:** a change that slips through fails with its message, as [NET-1.3](../requirements/NET-connectivity.md#net-1) says.

### 2.4 The open points

1. **[OP-135](https://github.com/luiki-dev/szop/issues/400),** `use-items.ts`, `useItemMutation`'s `onError`: when the item is not in the cache any more and the failed change is not a removal, the item stays out.
2. **[OP-136](https://github.com/luiki-dev/szop/issues/401),** `use-lists.ts`, `useRenameList`'s `onSuccess`: only `name` and `createdAt` of the answer go into `["lists", id]`; a create still keeps the whole answer.
3. **[OP-137](https://github.com/luiki-dev/szop/issues/402):** the pages' own chunks already end in `RouteError`, which gets a test. **Problem:** "New template" in the desktop header is a `lazy()` component outside the `errorElement`, so its failed chunk breaks the whole shell. **To do:** the Templates page draws the button into the header's slot (`useHeaderSlot()` and `createPortal`, as `units-page.tsx`), and `routes.tsx` loses the `lazy()` and the action. The two `lazy()` windows of `lists-page.tsx` fail into `RouteError`, inside the shell: they stay.
4. **[OP-140](https://github.com/luiki-dev/szop/issues/410):** `useSortByCategory` gets `meta: { mayLeave: true }`, and one predicate `holdsScreen` (a mutation without that flag), exported by `shell/holds-screen.ts`, is used in the three places that hold the screen: the shell's `useBlocker`, `ListHeader`'s ← and the add bar's catalog link.
5. **[OP-173](https://github.com/luiki-dev/szop/issues/526):**
   1. `useSaveProduct(productId?)` takes the product's ID as the mutation's scope, so two saves of one product go in order; a create has none. The product form gives `product?.id`; Edit item the ID of the product its name matches at the last draw, which is the one its save sends.
   2. `OfferForm` finds its item in the query cache at the moment of the answer, not through a ref of the bar, which may be gone.
   3. `useAddItems` calls `refetchIfLast` when it settles, so an item change that failed beside a successful batch is loaded again.
   4. The catalog browser: when an add failed and the list then holds the batch's items (all of its IDs: the server stores a batch whole or not at all; `use-ticks.ts` keeps them after the ticks fall), the line at the bottom says "The products were added." until the next tick.
   5. `use-entry-state.ts` takes a check of the stored value's shape and uses the initial value when it does not hold.

### 2.5 Tests

1. **Unit and component:** names start with NET-1.1, NET-1.2 or NET-1.8 where one applies. `test/server.ts` gets a default handler for `/api/live`, since a rejected request in any test now starts a check. A test that goes offline puts the manager back online in its cleanup.
2. **The sweep,** `apps/web/src/offline.test.tsx`: for each screen of 2.3 point 6, opened with its data and its windows, it goes offline and compares the accessible names of all enabled buttons, links, checkboxes, switches and menu items in the page with a written list.
3. **End to end,** `e2e/tests/offline.spec.ts`, on the shopping use case ([UC-3](../requirements/UC-use-cases.md#uc-3-shop-in-a-store)): the network cut (`context.setOffline`), a network that hangs (a route that never answers, the clock moved forward), the bounding boxes of 2.2 point 5, and axe with the banner in light and dark.

### 2.6 Living docs

[NET-connectivity.md](../requirements/NET-connectivity.md) and the requirements' index; [architecture.md](../architecture/architecture.md) (Offline, In flight, Chunks); [visual-design.md](../architecture/visual-design.md) (the banner as an element, layers, the haul's states, the rule of 1.4 point 1); [testing.md](../development/testing.md) (the sweep, going offline in a test); the roadmap; one ADR at the end.

## 3. Plan and progress

**Approval of part 1:** the owner asked on 2026-12-24 for the whole phase without this stop and reviews the spec, the decisions and the result at the end ("zrobił fazę PH-22 Offline state całkowicie sam"). The mockup was approved the same day, with the correction in 1.3 point 8.

### 3.1 Review Focus

What the spec implies and a task's own cases would most likely miss; each has its test in the task named:

1. **A check that answers after the browser said offline:** started online, answered late, it must not take the banner away (task 1).
2. **A move while offline** to a page never opened: the old page must not stay frozen until the connection is back (task 1).
3. **The connection lost with a window open and text typed:** the window stays, the text stays, and the same press saves it once the connection is back (tasks 4 and 5).
4. **The connection lost while the title is being edited,** then Escape, Enter and leaving the field: never a request, always the saved name (task 4).
5. **A wrapped banner** (320 px, a large font) and a mode's row on a desktop: nothing under it (tasks 2 and 7).

### 3.2 Rules for every task

1. An implementer reads `CLAUDE.md` and its task's section, and runs `graphify query` before exploring code. A UI task also reads sections 6 and 7 of `visual-design.md`.
2. Every step list ends with the same two steps, not repeated: `pnpm --filter @szop/web typecheck`, `pnpm exec eslint apps/web e2e`, `pnpm exec prettier --check` on the changed files and `pnpm test --project web` pass; commit and push, with the boxes ticked and part 4 updated.
3. Test names start with the criterion's ID where one applies.
4. A task runs the end-to-end tests its change can reach (`pnpm test:e2e tests/<file>`), except the screenshots, and repairs what it broke.
5. Offline in a component test is `act(() => onlineManager.setOnline(false))`, as the existing tests do.

### 3.3 Tasks

### Task 1: the connection's state

- **Files:** Create `apps/web/src/api/connection.ts`. Modify `apps/web/src/api/{client,auth}.ts`, `apps/web/src/main.tsx`, `apps/web/src/routes.tsx`, `apps/web/src/test/server.ts`. Test `apps/web/src/api/connection.test.ts`, `apps/web/src/routes.test.tsx`.
- **Interfaces:** produces `connectedFetch(input: string, init?: RequestInit): Promise<Response>` and `followConnection(): void`.
- **Steps:**
  - [x] `connection.test.ts`, NET-1.1: a rejected request whose check is answered leaves the app online; one whose check is not makes it offline; a 500 [Internal Server Error] starts no check; the error thrown is `fetch`'s own; a check that hangs is given up after 5 s; offline, the next check comes 5 s after the last and an answer ends it, with no further check; two requests rejected together start one check.
  - [x] The browser's events, NET-1.1: `offline` turns the state at once and an answered check turns it back; `online` changes nothing before the check's answer; a check started before `offline` and answered after it changes nothing; `navigator.onLine === false` at the start counts as `offline`.
  - [x] The module; `client.ts` and `auth.ts` through `connectedFetch`; `main.tsx`; the default `/api/live` handler.
  - [x] `routes.test.tsx`: offline, a move from Lists to Templates draws the Templates page's skeleton at once, and its data when the connection is back; the loader skips its queries.
- **Method and model:** native, Opus 5.6: every later task stands on it.
- **Read:** 2.1; `docs/decisions/0070-resilient-changes-phase-details.md`.
- **Decided before the start:** nothing beyond 2.1.
- **Record:** `e7ad21c9..` the task's commit "feat(web): find out when the connection is lost and back"; Opus 5.6, native; no fix rounds. `/api/live` has a default answer in `test/server.ts`, so a test that answers with `HttpResponse.error()` stays online; a component test goes offline through `onlineManager`.

### Task 2: the banner

- **Files:** Create `apps/web/src/shell/offline-banner.tsx`. Modify `apps/web/src/{app.tsx,index.css}`, `apps/web/src/test/render-app.tsx`, `apps/web/src/shell/app-shell.tsx`, `apps/web/src/components/ui/{navigation-bar,sheet,form-window,alert-dialog}.tsx`. Test `apps/web/src/shell/offline-banner.test.tsx`.
- **Interfaces:** consumes `useOnline()`. Produces `<OfflineBanner />` and the CSS variable `--banner-height`.
- **Steps:**
  - [x] `offline-banner.test.tsx`, NET-1.1: online, no text; offline, "No connection. Changes are off until it is back." in an `aria-live="polite"` element; back online, gone; with a modal window open it is still in the accessibility tree; `--banner-height` follows the measured height and goes with the component.
  - [x] The component and the layout of 2.2 point 5.
  - [x] Looked at in the browser against the mockup's eight pictures and at 320 px, and the boxes measured.
- **Method and model:** native, Opus 5.6: the layout has to be looked at.
- **Read:** 2.2; the mockup's pictures.
- **Decided before the start:** nothing beyond 2.2.
- **Record:** `8cd88922..` the task's commit "feat(web): show that the connection is lost"; Opus 5.6, native; no fix rounds. The end-to-end file of task 7 starts here, with the case that measures the boxes (4.2 point 1). On a phone an open window keeps the banner readable and pressable around it; `renderApp` draws the banner, so a page's test finds it by "No connection.".

### Task 3: a screen that cannot load

- **Files:** Modify `apps/web/src/shell/route-error.tsx`, `apps/web/src/routes.tsx`, `apps/web/src/templates/templates-page.tsx`. Test `apps/web/src/shell/route-error.test.tsx`, `apps/web/src/templates/templates-page.test.tsx`.
- **Interfaces:** consumes `useOnline()`, `useHeaderSlot()`.
- **Steps:**
  - [x] `route-error.test.tsx`: online, today's text and Reload on; offline, "It can be loaded when the connection is back." and Reload disabled; back online, Reload on.
  - [x] OP-137: a route whose `lazy` rejects shows `RouteError` inside the shell, with the menu still there.
  - [x] `templates-page.test.tsx`: on a desktop "New template" stands in the header's row, once; on a phone in the bottom bar, once.
  - [x] The code of 2.1 point 6 and 2.4 point 3.
- **Method and model:** subagent, Sonnet 5.6.
- **Read:** 3.2; 2.1 point 6; 2.4 point 3; sections 6 and 7 of `docs/architecture/visual-design.md`.
- **Decided before the start:**
  1. Offline, `RouteError` keeps its heading, "This page could not be loaded", and changes only the sentence and the button.
  2. On a desktop the button is in the header's row always, as today: while the templates load, after a failed load, with no template, with rows and while selecting. So both returns of the page draw it. The phone's bottom bar stays as it is.
  3. `templates-page.tsx` imports `NewTemplateButton` already, for the phone; `routes.tsx` loses the `lazy()`, its comment and the `Suspense` around it, and `lazy`/`Suspense` from its imports when nothing else uses them.
  4. `RouteHandle.action` stays: "New list" uses it.
- **Record:** `f413e697..415178cb`; Sonnet 5.6, one fix round (native, Opus 5.6); review verdict: changes needed, all three findings fixed (the log's 4.3 points 9 to 11). For tasks 4 and 5: the page itself draws "New template" on a desktop too, through `useHeaderSlot()`, so a test finds it only once the page is in; and an element drawn by two returns of one component needs a key, or its state is lost when one return follows the other.

### Task 4: a list offline

- **Files:** Modify `apps/web/src/components/ui/text-action.tsx`, `apps/web/src/shell/toasts.tsx`, `apps/web/src/lists/{list-screen,list-page,lists-page,new-list-page,delete-lists-dialog}.tsx`, `apps/web/src/lists/items/{add-bar,suggestions,edit-item,haul,item-checkbox}.tsx`, `apps/web/src/lists/browser/browser-page.tsx`, `apps/web/src/templates/use-templates.ts`. Create `apps/web/src/offline.test.tsx`. Test also the files' own tests.
- **Interfaces:** consumes `useOnline()`. Produces `inertLink` (2.3 point 2) and the sweep's table, which task 5 extends.
- **Steps:**
  - [x] The sweep (2.5 point 2) for Lists with a selection, Archive, New list, a list with its ⋮ menu, a list with the haul's drawer open, Edit item, the add bar with suggestions, with the duplicate question, with the offer and with the quantity, the catalog browser with a tick. Each fails first on the controls of 2.3 point 6.
  - [x] The add field, NET-1.2: offline, Enter and a suggestion's tap send nothing and keep the text; back online Enter adds it. The quantity: Enter and leaving send nothing, the step and its number stay, Done saves it online.
  - [x] `TitleField`, NET-1.2: offline before the focus, `readOnly`; offline during it, Enter and leaving put the saved name back and send nothing; Escape as today.
  - [x] Edit item, NET-1.2: a price typed offline is still there online, and Save sends it.
  - [x] A toast's Undo is off offline and works online again; "Open" after Save as template stays on.
  - [x] The gates.
- **Method and model:** subagent, Sonnet 5.6.
- **Read:** 3.2; 2.3; 2.5 points 1 and 2; 3.1 points 3 and 4; sections 6 and 7 of [`visual-design.md`](../architecture/visual-design.md); the Record of task 1 (the check a rejected request starts) and of task 3.
- **Decided before the start:**
  1. **The title offline:** `readOnly={!online && !focused}`, where a focus that starts offline does not count as `focused`, or the tap itself would make the field editable. While `readOnly` it loses its dotted underline, the only hint that it can be edited, and keeps its full opacity: it is the page's title (the log's 4.1 point 10).
  2. **The suggestions:** `disabled` on `Autocomplete.Item`, with half opacity. In Base UI 1.9 a disabled item takes neither a tap nor Enter and does not change the field's text, which an early return in `onPick` would not stop. The sweep also compares the names of the enabled options.
  3. **Enter in the add field:** the disabled Add button already stops it; `submit()` gets no check of its own unless a test shows that Enter still reaches it.
  4. **The quantity:** one value of `online`, that of the render the blur comes from, decides both the save and whether the step stays, so a change sent just before the connection went still closes its step. Leaving still tells the page (`onFocusChange(false)`), so the haul unfolds.
  5. **The offer and the duplicate question:** the panel stays and closes as today; only its buttons are off. The product form it opens is task 5's.
  6. **A menu's items:** `disabled` on `DropdownMenuItem` and `DropdownMenuCheckboxItem`, as Archive has it. "Ask for quantity" is kept on the device and stays on.
  7. **Windows already open** (Delete, Edit item, Save as template): Cancel and Close work, only the button that sends is off, and what was typed or picked stays.
  8. **The gate is not repeated:** a handler gets a check only where no `disabled` can stop it (the title, leaving the quantity).
- **Record:** `da2b2309..a61d6d03`; Sonnet 5.6, one fix round (native, Opus 5.6); review verdict: approved, all four minor findings fixed (the log's 4.3 points 13 to 16). End to end: offline, catalog-browser, items, smart-input, lists, archive and templates pass. For task 5: the sweep's form and `inertLink`'s classes, in its own section; for task 7: `catalog-browser.spec.ts` is already rewritten for the gates.

### Task 5: every other screen offline

- **Files:** Modify `apps/web/src/templates/{template-page,templates-page,new-template,delete-templates-dialog}.tsx`, `apps/web/src/catalog/{catalog-page,product-form,category-form}.tsx`, `apps/web/src/units/unit-form.tsx`, `apps/web/src/settings/{prices-card,account-card,guest-data,delete-account,change-password}.tsx`, `apps/web/src/import/{import-page,discard-dialog}.tsx`, `apps/web/src/registration/{login,resend,forgot-password,sent,register,forgot-sent,reset-password,verify}-page.tsx`, `apps/web/src/shell/{account-box,guest-info}.tsx`. Test `apps/web/src/offline.test.tsx` and the files' own tests.
- **Interfaces:** consumes `inertLink` and the sweep's table.
- **Steps:**
  - [x] The sweep for Templates with a selection, a template with its ⋮ menu, the Catalog, the product form of a new and of an existing product, a category's and a unit's form, Units, Categories, Saved orders, Settings as a guest and as an account with each window open, Import with its discard window, the eight registration pages, the menu as a guest and as an account, the guest's panel.
  - [x] NET-1.2: a login form filled in offline keeps its text and is sent with the same press online.
  - [x] The gates.
- **Method and model:** subagent, Sonnet 5.6.
- **Read:** 3.2; 2.3; 2.5 points 1 and 2; 3.1 point 3; 1.4 point 1; sections 6 and 7 of [`visual-design.md`](../architecture/visual-design.md); the Record of task 4.
- **Decided before the start:**
  1. **Openers that only start a change are off,** as 1.4 point 1 says: "Discard them" on the import, "Delete my data", "Delete my account", "Change password", "Add product". A window already open when the connection goes stays, with its text, its Cancel on and its sending button off.
  2. **Moves stay on:** "Decide later" on the import, "Forgot password?", "Send a new link", "Log in" and "Create account" on the login pages' own footers, a template's row itself.
  3. **`onNavigate` in the menu:** `inertLink` stands after the link's own `onClick`, so a press on "Log in" or "Create account" offline neither moves nor closes the menu.
  4. **The verification page** sends its check by itself when it opens; that stays. When it fails, "Try again" is off until the connection is back.
  5. **The gate is not repeated** in a handler that a `disabled` button already protects.
  6. **The sweep's form:** a row of `screens` in `offline.test.tsx` is `{ name, open, on }`; `open` serves the data and opens the window while online, `on` lists the enabled controls as "role: name", and the test sorts both. A window does not hide the page behind it from jsdom in every case, so a window's row may list controls of the page too; those must be ones that stay on by 2.3.
  7. **`inertLink` brings its own `className`:** a link with classes of its own joins them, `className={cn(…, inert?.className)}`, as `NewListLink` in `lists-page.tsx` does; the spread stands after the link's own `onClick`.
  8. **A toast's action** needs nothing more: `ToastList` turns it off, unless the toast's `data` has `opens: true`.
- **Record:** `4f47ff9b..bd52be02`; Sonnet 5.6, one fix round (native, Opus 5.6); review verdict: one important finding (a missing row of the sweep) and two minor ones, all fixed (the log's 4.3 points 19 to 21). End to end: every file but the screenshots passes on the three projects. The connection check's fault in Firefox (4.3 point 18) was fixed beside it, and `e2e/tests/offline.spec.ts` already holds task 7's cases. For task 6: a new control or window on a screen of the sweep needs its row's `on` list looked at.

### Task 6: the open points

- **Files:** Create `apps/web/src/shell/holds-screen.ts`. Modify `apps/web/src/lists/{use-items,use-lists}.ts`, `apps/web/src/lists/list-screen.tsx`, `apps/web/src/lists/items/{add-bar,edit-item}.tsx`, `apps/web/src/lists/browser/{browser-page.tsx,use-ticks.ts}`, `apps/web/src/catalog/{use-products.ts,product-form.tsx,catalog-view.tsx}`, `apps/web/src/shell/{app-shell.tsx,use-entry-state.ts}`. Test the files' own tests.
- **Interfaces:** produces `holdsScreen(mutation: Mutation): boolean`, `useSaveProduct(productId?: string)`, `useEntryState(name, initial, valid)`.
- **Steps:**
  - [x] OP-135: an add and a tick of the same item, both failing, leave the list without it; a failed removal still puts the item back in its place.
  - [x] OP-136: a rename answered after a newer sort setting leaves the sort as it was set; the new name shows.
  - [x] OP-140, NET-1.8: with a sort on its way ← and the catalog link are on and the screen can be left; a failed sort then shows its message on the next screen; with a tick on its way the screen is still held.
  - [x] OP-173, one test per part of 2.4 point 5: two saves of one product are sent one after the other; an offer saved after the list was left still gives the item its category, unit and price; a failed item change beside a successful batch is loaded again; the browser says "The products were added." after a lost answer whose batch was stored, and the next tick takes the line away; a stored page state of a wrong shape gives the initial value.
  - [x] The code of 2.4 points 1, 2, 4 and 5.
- **Method and model:** subagent, Sonnet 5.6.
- **Read:** 3.2; 2.4 points 1, 2, 4 and 5; 3.1; 1.4 point 6; the issues' bodies (`gh issue view <N> --repo luiki-dev/szop --json title,body`: 400, 401, 410, 526).
- **Decided before the start:**
  1. **[OP-135](https://github.com/luiki-dev/szop/issues/400):** the condition is "the item is not in the cache and the failed change is not a removal". A tick that fails while a removal of the same item waits behind it leaves the item out too, which is right: the removal's own failure puts it back.
  2. **[OP-136](https://github.com/luiki-dev/szop/issues/401):** the overview (`["lists"]`) is still loaded again after a rename, as today; only the single list's entry changes its merge.
  3. **[OP-140](https://github.com/luiki-dev/szop/issues/410):** the flag holds only for the sort. A tick or an add that waits behind it still holds the screen, since `holdsScreen` looks at each mutation. `useIsMutating({ predicate: holdsScreen })` on the two screens, `queryClient.isMutating({ predicate: holdsScreen })` in the blocker.
  4. **[OP-173](https://github.com/luiki-dev/szop/issues/526), the offer:** the shell holds the screen while the product is saved, so the bar goes from under an open offer another way: the list is loaded again and is archived now. The old copy still has the item, so "the item still gets its category, unit and price" passes before the change too and only guards it. The test that fails first: the bar is gone, the item is then taken off the list, the save answers, and no change of that item is sent. `latestItems` goes when nothing else reads it.
  5. **[OP-173](https://github.com/luiki-dev/szop/issues/526), the browser's line:** a plain `<p role="status" className="font-semibold">` in the place of the red box, as the login page's notices. It shows only while the add has failed, no product is ticked and the list holds every ID of the batch, never after a success, when the page is about to leave. The next tick takes the line away, and unticking does not bring it back: the page resets the failed add at every tick, as today (the log's 4.1 point 15).
  6. **[OP-173](https://github.com/luiki-dev/szop/issues/526), the stored state:** the third argument is a type guard, `(value: unknown) => value is T`; the three checks (an array of strings, a string, `null` or an array of strings) stand in `catalog-view.tsx`.
  7. **Edit item's scope:** `useSaveProduct(product?.id)` moves below the `findProduct` line, since a hook needs the product first.
- **Record:** `b20c64be..6d7445fc`; Sonnet 5.6, one fix round (native, Opus 5.6); review verdict: changes needed, one important finding (a case of the plan without its test) and two minor ones, no fault in the behavior; all fixed (the log's 4.3 points 23 to 25). For task 7: a batch add now loads the list again after a success too, and the line "The products were added." was checked only in component tests. For task 9: `use-ticks.ts` is back as it was before the phase, so it leaves the mutation run.

### Task 7: end to end

- **Files:** Create `e2e/tests/offline.spec.ts`. Modify the tests the gates changed (`catalog-browser.spec.ts` first).
- **Steps:**
  - [x] NET-1.1, NET-1.2, [UC-3](../requirements/UC-use-cases.md#uc-3-shop-in-a-store): on a list the network is cut; the banner shows, a checkbox and Add are off, a typed name stays; back online the banner goes, the name is added, an item is ticked, and both are there after a reload.
  - [x] NET-1.1, NET-1.4: every answer hangs; a tick is undone after 10 s and the banner shows after the check's 5; the answers come again and the banner goes within 5 s.
  - [x] The boxes: on a phone (390 and 320 px) the banner is above the header, the drawer, a tall sheet and a list's own header; on a desktop above the title's row, a mode's row and a form's window, and the side menu does not move.
  - [x] axe with the banner, light and dark.
  - [x] The whole suite passes on the three projects.
- **Method and model:** native, Opus 5.6: it checks the layout of task 2.
- **Read:** 2.2 point 5; 2.5 point 3.
- **Decided before the start:** nothing beyond them.
- **Record:** the tests came with the tasks they belong to (`offline.spec.ts` in tasks 2 and 5, 4.2 point 1 of the log); Opus 5.6, native. The whole suite but the screenshots at `59588fa4`: 386 passed, 28 skipped on the three projects. The skipped ones are written for a phone or a desktop only. The screenshots are compared in CI.

### Task 8: the living docs

- **Files:** Modify the documents of 2.6 but the ADR.
- **Steps:**
  - [x] Each document says what the code now does; the criteria stay 🚧 until `/finish-phase`.
- **Method and model:** native, Opus 5.6: small, and it needs the whole picture.
- **Read:** 2.6.
- **Decided before the start:** nothing beyond it.
- **Record:** the commit `docs: describe the offline state (task 8)`; Opus 5.6, native, no fix round. Beyond 2.6: `stack-overview.md` (how the app knows that the connection is lost) and `tools/vite.md` (the New template button is no chunk of its own any more). Every relative link and anchor in the changed documents was checked. The requirements, the roadmap and the ADR stay for `/finish-phase`.

### Task 9: the mutation run

- **Files:** `apps/web/src/api/connection.ts`, `apps/web/src/shell/{offline-banner.tsx,holds-screen.ts,use-entry-state.ts}`, `apps/web/src/lists/{use-items,use-lists}.ts`, `apps/web/src/catalog/use-products.ts`, `apps/web/src/components/ui/focus-fallback.tsx`; under [NET-1](../requirements/NET-connectivity.md#net-1) and [ADR 0070](../decisions/0070-resilient-changes-phase-details.md).
- **Steps:**
  - [x] `pnpm exec stryker run --mutate <the files>`; every survivor triaged into 4.3.
- **Method and model:** native, Opus 5.6.
- **Read:** the "Mutation testing" section of `testing.md`.
- **Decided before the start:** `lists/browser/use-ticks.ts` is not in the run: the phase no longer changes it (task 6's Record). `apps/web/src/components/ui/focus-fallback.tsx`, new since the plan, is.
- **Record:** `0c996266..b691cdb8`; Opus 5.6, native. 72 survivors in the first run, none in the second (4.3, points 26 to 31): 60 killed by tests or gone with needless code, 12 accepted with a comment. No fault found in the code. The first attempt with 15 workers ran out of memory beside another session's tests, so the runs used 4 and 2.

## 4. Log

Sections 4.1 to 4.3 are in [the log](2026-12-24-PH-22-offline-state/2026-12-24-PH-22-offline-state.log.md).

### 4.4 Questions waiting for the owner

None.

### 4.5 The state at a limit stop

Stopped on 2026-12-24 at 13:40 UTC for the 5-hour limit, after task 9; resumed by Claude Code at 14:42 UTC and finished the same day.

The [PR](https://github.com/luiki-dev/szop/pull/584) was opened the same day. After it the flaky test was fixed (log 4.3, point 44) and [PH-29's branch](https://github.com/luiki-dev/szop/pull/583) merged in again, with its new screenshot baselines.

### 4.6 The summary

**Delivered.** When the connection is lost, an amber banner says "No connection. Changes are off until it is back.", at the top and over open windows, and goes by itself. Every control that changes data is off meanwhile; moving, looking and typing stay on. This completes [NET-1](../requirements/NET-connectivity.md#net-1). All six open points are settled: [OP-040](https://github.com/luiki-dev/szop/issues/99), [OP-135](https://github.com/luiki-dev/szop/issues/400), [OP-136](https://github.com/luiki-dev/szop/issues/401), [OP-137](https://github.com/luiki-dev/szop/issues/402), [OP-140](https://github.com/luiki-dev/szop/issues/410) and [OP-173](https://github.com/luiki-dev/szop/issues/526). The decisions are in [ADR 0100](../decisions/0100-offline-state-phase-details.md).

**Decided alone** ([log 4.1](2026-12-24-PH-22-offline-state/2026-12-24-PH-22-offline-state.log.md), 18 points). The ones worth your look:

1. **Which openers are off besides "Log in"** (point 1): "New list", "Add product", "New template" and the others that only start a change. What also shows something, like an item's window or a menu, still opens.
2. **A list's name keeps its full opacity offline** and only loses the dotted underline (point 10).
3. **A quantity left offline is not sent when the connection is back** (point 11): it waits, with the typed number, for Done.
4. **"The products were added."** in the catalog browser, when the answer was lost but the list has them. The text had no mockup (1.4).
5. **Nothing announces the end of the offline state to a screen reader** (point 4).
6. **A change waiting behind another one is refused once the app is offline,** and two changes that both fail go back to what the server holds, in six places (points 16 and 17).

**Deviations** (log 4.2): one. The end-to-end file was started in task 2, not 7, since the banner's layout cannot be measured in a component test.

**Significant changes:**

1. `apps/web/src/api/connection.ts`: finds out that the connection is lost and back; the only place that sets the state.
2. `apps/web/src/shell/offline-banner.tsx` and `index.css` (`--banner-height`): the banner, and everything that starts below it.
3. `apps/web/src/shell/use-online.ts` and `components/ui/text-action.tsx` (`inertLink`): how a button and a link turn off.
4. `apps/web/src/offline.test.tsx`: the sweep. A new screen or window needs a row in it.
5. `apps/web/src/api/client.ts` (`send`): offline no write leaves the browser.
6. `apps/web/src/lib/pass-on.ts`: what a failed change goes back to when several wait.
7. `apps/web/src/shell/holds-screen.ts`: the sort setting no longer keeps you on the screen.
8. `apps/web/src/catalog/use-products.ts`: the saves of one product go in order.
9. `apps/web/src/components/ui/focus-fallback.tsx`: where the focus goes when a window closes and its opener is off.
10. `apps/web/src/shell/route-error.tsx` and `routes.tsx`: a screen that cannot load stays inside the shell, with Reload off while offline.

**Findings** ([log 4.3](2026-12-24-PH-22-offline-state/2026-12-24-PH-22-offline-state.log.md), 44 points): ✅ 37 fixed, ⏳ none deferred, ✖️ 7 dropped. The whole-branch review said "ready to merge with fixes" and found four 🟠 Important ones, all fixed in `67dceabc`: an empty page for a list first opened offline (32), a page whose code did not load without a check (33), waiting changes sent after the banner (34) and an unsaved change left on the screen (35).

**Hand checks of 1.6** (2026-12-25): ✅ passed. The owner checked a list, the item window and the other screens locally with the browser's "Offline", and on the AWS demo of `37748398`, shared with [PH-29](../roadmap.md#ph-29-password-reset-and-change), Firefox on Android with airplane mode, the keyboard open and TalkBack. The agent checked that a change with the API stopped gives the usual message and no banner, `pnpm check:prodlike`, and the demo's health, redirect and console. Lighthouse on `/`: ❌ LCP 3.0 to 3.1 s against the 2.5 s limit, the known bug [#387](https://github.com/luiki-dev/szop/issues/387) (3.0 s on PH-29's branch); CLS 0. Found on the way: [#589](https://github.com/luiki-dev/szop/issues/589), ⚪ minor and local only, a session cookie of the production-like environment that the dev server does not clear.

**Waiting for the owner:** ⬜ your look at this spec and the result; ✅ the hand checks; ⬜ the merge, only after [PH-29's PR](https://github.com/luiki-dev/szop/pull/583), on which this branch stands. That PR's new screenshot baselines are merged in here, and this phase needs none of its own (1.4, point 7).

**Pictures:** five in [`screenshots/`](2026-12-24-PH-22-offline-state/screenshots/): the list, the menu, an open window and the catalog browser's message on a phone, and a window on a desktop. With a connection nothing looks different: the 79 pictures of the screenshot tests, taken on this machine from [PH-29](../roadmap.md#ph-29-password-reset-and-change)'s code and from this branch's, match with no differing pixel.

**Checks on the final head** (`bb1e7c9a`, 2026-12-25; the later commit changes this file only): `pnpm check` ✅ passed (3351 unit and integration tests); `pnpm test:e2e` ✅ passed (465 passed, 69 skipped, none failed or flaky), without comparing the screenshots; [the PR's CI](https://github.com/luiki-dev/szop/actions/runs/51683507178) ✅ passed, the screenshots and CodeQL included. After PH-29's fix `3585a0d4` was merged in (`37748398`): `pnpm check` ✅ passed (3358 tests) and [the PR's CI](https://github.com/luiki-dev/szop/actions/runs/51837117997) ✅ passed; the end-to-end tests ran in CI only.

**Weekly limit:** 🟢 on track: 72% when this phase started, 91% at its end, shared with the last steps of [PH-29](../roadmap.md#ph-29-password-reset-and-change); the owner resets it on the evening of 2026-12-24.
