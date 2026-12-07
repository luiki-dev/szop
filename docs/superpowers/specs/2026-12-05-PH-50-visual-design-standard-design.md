# PH-50 Visual design review and standardization: design

## Contents

- [Goal](#goal)
- [Decisions](#decisions)
- [The design](#the-design)
  - [The mockups](#the-mockups)
  - [House elements and tokens](#house-elements-and-tokens)
  - [Loading and transitions](#loading-and-transitions)
  - [The page frame and the lists panel](#the-page-frame-and-the-lists-panel)
  - [Overlays and layers](#overlays-and-layers)
  - [Action rows and text actions](#action-rows-and-text-actions)
  - [Cards, forms and checkboxes](#cards-forms-and-checkboxes)
  - [Error messages and toasts](#error-messages-and-toasts)
  - [Pictures](#pictures)
  - [Colors, type and shapes](#colors-type-and-shapes)
  - [A way out of /import](#a-way-out-of-import)
  - [The screenshot comparison](#the-screenshot-comparison)
  - [The guide and its screenshots](#the-guide-and-its-screenshots)
  - [The screens and their states](#the-screens-and-their-states)
- [Acceptance criteria](#acceptance-criteria)
- [Tests](#tests)
- [Documentation](#documentation)
- [Demo check](#demo-check)
- [Risks](#risks)
- [Out of scope](#out-of-scope)
- [Left to the builder](#left-to-the-builder)

## Goal

Every screen built so far follows one design standard, built from house elements and written down as a guide, guarded by screenshot comparison, and moving between screens no longer flashes ([PH-50](../../roadmap.md#ph-50-visual-design-review-and-standardization)).

## Decisions

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md#decisions).

## The design

### The mockups

The approved mockups are committed as screenshots in [`2026-12-05-PH-50-visual-design-standard-design/`](2026-12-05-PH-50-visual-design-standard-design/), one per group; the ADR's decisions name them. Each shows today next to the standard, and its notes describe what moves. Two parts were agreed in text, with the owner's consent, without a mockup ([ADR 0069](../../decisions/0069-ask-before-a-mockup.md)): the layers centered on the content column ([ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 11) and the checkboxes by meaning (decision 14).

| Screenshot | What it settles |
|---|---|
| `g1-loading.png` | The loading rule frame by frame, the busy control (P3), a busy list row, a first load's skeleton |
| `g2-g10-frame-errors.png` | The page frame, the desktop cards centered, the first error options |
| `g2-g10-v2.png` | The lists panel and its selection row, the field and form errors, the toast's layout |
| `g10-load-error.png` | The load-error card |
| `g3-overlays.png` | The sheet, its header, the haul's ✕, the confirmation dialog, stacked overlays |
| `g11-dialog-busy.png` | The confirmation dialog waiting for the server (main button busy, Cancel disabled, not closable) and after a failure |
| `g5-action-rows.png` | Action rows on a phone and a desktop |
| `g6-text-action.png` | The text action and the line under the card |
| `g7-cards-forms.png` | The gap scale, the card, the form checkbox |
| `g8-pictures.png`, `g8-pictures-real.png` | The 208 × 144 picture box with the four real pictures, the not-found pages |
| `g9-details.png` | 14 px, the menu insets, the hover tokens, the radii |
| `op158-import-exit.png` | "Decide later" under the `/import` card, also after a failure |
| `g7-import-rows.png` | `/import`'s lists in a panel of their own, a ticked row green (added at the owner's review of Tasks 2 to 11, ADR 0086 item 29) |

### House elements and tokens

The standard lives in code as house elements in `apps/web/src/components/ui/` and as tokens in `index.css`. A screen uses them and never restyles them: no hand-written radii, sizes, colors, z-indexes, backdrops or column formulas in a page.

**A lint rule guards it** ([ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 20): ESLint's `no-restricted-syntax` in `apps/web/src`, outside `components/ui/` and the tests, fails a class string with a Tailwind arbitrary value (the `data-[…]` and `aria-[…]` variants allowed), a numeric z-index, a radius other than the four named ones (`rounded-full` allowed), `backdrop-blur` or `color-mix`, and a `style` prop with anything but a value computed at run time. An exception is an `eslint-disable-next-line` with its reason.

| Element | What it is |
|---|---|
| `Button` | Gains the busy state (P3): full color, label kept, a spinner before it, clicks ignored, `aria-busy`, its width unchanged. |
| `TextAction` | A link or a button that reads as a link (decision 13). |
| `ActionRow` | The row of a form's or an overlay's buttons, stacked on a phone and in a row on a desktop, with an optional destructive action apart (decision 12). |
| `Card` | The page card: 16 px padding, radius 18, the content's width on a phone, 400 px centered in the column on a desktop. |
| `Field` | A label, a control and its error, one block; fields 12 px apart, 24 px above the action row. |
| `Checkbox` | The 24 px square, in a 48 px row, for a form's yes/no and for picking several things. |
| `FormError` | The red box of a form or a dialog. |
| `LoadError` | The load-error card of lists, a list and the catalog. |
| `CardPicture` | The 208 × 144 picture box with its distances. |
| `Sheet` | One bottom sheet with its handle, header and ✕ (decision 10), for the item editor, the category picker and the haul drawer; the haul passes its surface color. |
| `AlertDialog` | Restyled to the standard: the house backdrop, title 18/700 at the left, its buttons an `ActionRow`. |
| Toasts | 10 s, ✕ on every toast, radius 12, the actions pinned at the right. |
| The navigation bar | The thin bar at the top during a move. |
| `Skeleton` | A first load's placeholder, with the delay and the minimum. |

Tokens added to `index.css`: the radii `--radius-inner` (8) and `--radius-sheet` (24) next to control (12) and surface (18); `--primary-hover`, `--hover` and `--destructive-hover` in light and dark; a backdrop color; the content column's center and width as CSS variables set by the shell; a z scale `page`, `overlay`, `toast`.

### Loading and transitions

[NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3).4 and bug [#433](https://github.com/luiki-dev/szop/issues/433), built as [ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decisions 5 to 7 say:

- **Every route with data has a `loader`** that calls `queryClient.prefetchQuery` for the queries its page reads (lists, a list with the catalog, the catalog, the import summary, the session where a page needs it). A loader never throws for a failed request, so the page's `useQuery` still shows the load-error card. Pages keep `useQuery` and find the data in the cache.
- **The old screen stays** while the loaders and the route's code run: route `lazy` replaces `React.lazy` with `Suspense` for the list's screen and the registration pages, so the router awaits the chunk too, and no empty page or bare list header shows.
- **The bar** shows at the top when `useNavigation()` has been away from `idle` for 300 ms, and goes when it returns. It is decorative for screen readers; the busy control carries the state.
- **The busy control:** the button or row that started the move reads the same navigation state (the pending location matches its target) and shows P3. A form submit that waits on its mutation before it moves shows P3 for the whole wait.
- **First load** (a reload, a link, the app's start): the route's `HydrateFallback` draws the frame and the title at once, and the page's skeleton only after 300 ms, then for at least 500 ms; the auth and `/import` pages get a card skeleton instead of today's empty area.
- **After a change** the mutation writes its result into the cache with `setQueryData` before it navigates: creating a list puts it into `["lists"]`, so Back to lists draws it with no stale "Create your first list" frame; the import writes the account's lists before it goes to Lists.
- **Logging out** sets the session and the lists in the cache to the guest's empty state before the move, instead of resetting the cache, so Lists does not flash its skeleton.
- **`/verify`** keeps its "Confirming your address…" state behind the same 300 ms delay, so a fast confirmation goes straight to the lists.

The session gate (`useSession`, the shell's import redirect) runs before any page; the builder checks how it sits with the loaders and `HydrateFallback`, so the redirect after a login does not show the account's empty lists first (finding 20 of the review).

### The page frame and the lists panel

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decisions 8 and 9 say:

- **The content starts 16 px under the title row** on every page; no page adds a top margin of its own (today `/import`, the not-found page and the error cards do).
- **On a desktop the title stays at the column's left edge** and the form cards are centered in the column.
- **Lists in one panel.** The lists page shows one panel: its first row holds the count ("3 lists") and Select; in selection mode the same row holds ✕, "1 of 3 selected" (or "1/3" where the phone row is too narrow), Select all or Deselect all as a text action, and Delete. The lists follow as rows divided by lines, each with the square checkbox in selection mode. The panel's top is at a list's first card (72 px from the top on a phone), so the first element of Lists and of a list stands at one height. Without lists the panel is not drawn, and the empty state shows as today. This replaces today's separate Select row (findings 16 and 17).
- **`e2e/tests/frame.spec.ts`** gains the content's top: the first element of Lists, a list, the cards and the not-found page, on a phone and a desktop.

### Overlays and layers

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decisions 10 and 11 (and [OP-155](https://github.com/luiki-dev/szop/issues/480)) say:

- **One backdrop:** 40 % of the backdrop color, no blur, for every sheet, the confirmation dialog and the menu drawer. When an overlay opens over another, the backdrop moves under the top one, so the overlay below is dimmed with the page; only the top layer looks active.
- **The sheet's header:** the handle, then the title (18/700) at the left and ✕ on its line at the right, the same distances in the editor, the category picker and the haul drawer. The haul keeps its green surface and gets the ✕. Radius 24 at the top.
- **The confirmation dialog** stays centered, without ✕ (Cancel closes it), its title 18/700 at the left, its buttons an action row, without the shadcn ring, centered text and zoom it has today.
- **Layers:** toasts, dialogs, sheets and the haul take the content column's center and width from the shell's CSS variables, not from their own formulas; the z scale puts toasts above overlays, overlays above the page.

### Action rows and text actions

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decisions 12 and 13 (and [OP-154](https://github.com/luiki-dev/szop/issues/479)) say:

- **Action row, phone:** the main button on top at full width, Cancel under it, 8 px apart; a destructive action that is not the main one (the editor's "Remove item") is red text below them, apart.
- **Action row, desktop:** one row at the right, the main button last, a destructive side action at the far left; no divider line.
- **Destructive** is red wherever it is: buttons, text actions and menu entries (the list's ⋮ "Delete" today is not).
- **Text action:** link color, semibold, underlined, the size of the text around it, at least 48 px of tap height, the buttons' focus ring. It replaces the seven hand-made links of the review (finding 4): Select all on the lists panel and on `/import`, "Send the link again", the password's "Show", the account box's link, the toast's Undo, the links on the registration and login pages and on `/design`.
- **The line "No account? Create account" or "Have an account? Log in"** always sits under the card; on `/verify` it moves out of the card.
- **Ghost buttons** stay only for icons (✕, ☰).

### Cards, forms and checkboxes

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 14 says:

- **One `Card`** for login, register, sent, resend, verify, `/import` and the load-error card: the content's width on a phone, 400 px centered in the column on a desktop, 16 px padding, so the card does not jump in width or height from login to `/import` (finding 21).
- **The gaps:** field to field 12, the last field to the action row 24, button to button 8, card padding 16. A field's error sits inside its field block; the card grows below it.
- **Checkboxes by meaning:** picking several things (the lists' selection, `/import`'s lists) and a form's yes/no use the 24 px square in a 48 px row; `/import`'s native box goes. Ticking an item on a list keeps the round box: a state, not a selection.

### Error messages and toasts

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 15 says:

- **A field's error:** the field's border red, one line under it with an icon, 14 px semibold, tied to the control with `aria-describedby`, in registration, login, the item editor and the list's name field alike.
- **A form's or a dialog's error:** the red box (`FormError`): red border, light red fill, ⚠, 14 px semibold, `role="alert"`, focused when it appears, above the action row. It replaces the import's red line, the dialogs' plain text and the registration `Alert`. Its text and fill pass 4.5:1 in light and dark ([NFR-2](../../requirements/NFR-non-functional-requirements.md#nfr-2).2); the PH-19 tinted banner failed that, so the pair is chosen with the contrast test.
- **A load error:** one `LoadError` card for lists, a list and the catalog: a red ⚠ and a red h2, grey text, "Try again" as the green primary button.
- **The login warn banner** keeps its yellow and becomes 14 px.
- **Toasts:** 10 s; ✕ on every toast, a 48 px tap target, closing at once (`Toast.Close`); radius 12; the text at the left, wrapping; Undo and ✕ one block pinned at the right, on one line, never wrapping with the text. The error toast stays the one filled red surface.

### Pictures

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 16 says:

- **`CardPicture`:** a fixed 208 × 144 box, centered, the picture fitted inside it (contain); 32 px from the card's top to the box, 28 px from the box to the heading. The mailbox (sent), the broken link (verify failed), the hourglass (verify pending) and the trash can (not found) use it.
- **The not-found pages** stay without a card, the box 32 px under the content's top. Their "Back to lists" becomes the green primary button; a list that cannot be opened uses the same layout.

### Colors, type and shapes

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 17 says:

- **Type:** 13 px goes; the warn banner and the account box use 14 px, the small size of the scale.
- **The menu drawer and the sidebar:** every box (an entry's highlight, the account box, the controls) at 12 px from the edge, every text and icon at 24 px; the bottom block's gaps 12 px; the drawer scrolls where its controls do not fit.
- **Hover and pressed colors:** `--primary-hover`, `--hover` and `--destructive-hover`, light and dark, replace `color-mix` in `button.tsx`, `hover:bg-accent` and `/90` per place.
- **Radii:** `rounded-inner` (8) for small parts inside a control (the form checkbox, the segmented controls, the dialog's media box), `rounded-control` (12), `rounded-surface` (18), `rounded-sheet` (24) for sheets and the haul; the menu drawer, dropdowns and toasts take one of them. None written by hand.

### A way out of /import

[ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).9, [OP-158](https://github.com/luiki-dev/szop/issues/492), [ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 18:

- **Under the card:** "Not sure yet? Decide later" (a text action) and "We'll ask again next time you open Szop." on the next line, centered under the card on a desktop too.
- **Decide later** moves to Lists inside the app and changes nothing on the server; the guest's lists stay, and the question comes back at the next start of the app ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).8), as after leaving with ☰ today.
- **While Import or Discard runs**, Decide later is disabled like the other controls; after a failure it stays, under the red box.

### The screenshot comparison

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 3 says:

- **Playwright `toHaveScreenshot`** in the E2E journeys, at the key steps of the flows: Lists (empty, with lists, selection mode), a list (with items, the item editor, the category picker over it, the haul drawer), the confirmation dialog, a toast, login, register, sent, verify, `/import` (and after a failure), the load-error card, a not-found page, the menu drawer.
- **Pixel 7 and desktop Chromium, light; a few in dark;** Firefox runs the journeys without screenshots, since its rendering differs.
- **Stable pictures:** animations off, a fixed clock, fixed data, the caret hidden, and dynamic parts (dates, IDs) masked; a small pixel tolerance.
- **The baselines are taken after the screens follow the standard**, in the same environment as CI, and committed. A change made on purpose updates them in its PR; a CI failure uploads the expected, actual and difference pictures in the report.

### The guide and its screenshots

[ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decisions 2 and 4 say:

- **[`visual-design.md`](../../architecture/visual-design.md) becomes the guide:** concrete rules per element, not per screen: the house elements and when each is used, the tokens, the gap scale, the loading rule, the layers, the error messages, the pictures, the checkboxes by meaning.
- **Screenshots of the real app** show every part of the standard (frame, overlays, layers, action rows, text actions, cards and forms, pictures, colors and shapes, errors, loading), phone and desktop, in `docs/architecture/visual-design/`, taken once the standard is built.
- **Extending the standard:** section 7 says that an element a new screen needs and the house elements lack is added to them and to the guide first, with its screenshot, and gets a step in the screenshot comparison.

### The screens and their states

Every screen built so far changes; [`visual-design.md`](../../architecture/visual-design.md), section 7.3 lists the states each shows:

| Screen | Empty | Loading | Error | Offline | Long content | Dark |
|---|---|---|---|---|---|---|
| Lists | no panel, the empty state | first load: the lists panel as a skeleton (its count row and three empty list rows); a move: the old screen and the bar | `LoadError` | as today ([PH-22](../../roadmap.md#ph-22-offline-state)) | a 40-character list name cut with "…" in its row | yes |
| A list | the empty list | the same | `LoadError`; a list that cannot be opened as a not-found page | as today | a 40-character item name in the editor and its card | yes |
| Overlays (editor, picker, haul, dialog) | — | the editor, the picker and the haul never wait (their changes show at once); the dialog's main button busy (P3), Cancel disabled, the dialog not closable until the answer | `FormError` in the dialog; field errors in the editor | as today | a long title cut in the header | yes |
| Login, register, sent, resend, verify | — | first load: a card skeleton; a submit: the busy button | field errors, `FormError` | as today | a long email address wraps | yes |
| `/import` | goes to Lists | a card skeleton | `FormError` above the actions | as today | a 40-character list name cut | yes |
| Catalog | — | skeleton | `LoadError` | as today | a long product name | yes |
| Not found | — | — | — | — | — | yes |
| Menu drawer and sidebar | — | — | — | — | — | yes |

## Acceptance criteria

New, delivered whole by this phase, added to the requirements with the spec:

- [NFR-2](../../requirements/NFR-non-functional-requirements.md#nfr-2).9 (whole): Every pair of color roles meets its contrast in the hover, pressed and focused states too, in light and dark mode; a unit test checks every pair.
- [NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3).4 (whole): Moving between screens inside the app keeps the old screen until the new one is ready, with a thin bar at the top after 300 ms and the control that started the move shown busy; skeletons show only on a page's first load, after 300 ms and for at least 500 ms.
- [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).9 (whole): The question can be left without an answer ("Decide later"), which goes to Lists and changes nothing; it is asked again as [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).8 says.

The existing [NFR-2](../../requirements/NFR-non-functional-requirements.md#nfr-2) criteria (axe, contrast, 48 px, the focus ring, focus in dialogs) must keep passing on every changed screen.

## Tests

Following [testing.md](../../development/testing.md), each test of a criterion named with its ID:

- **Unit:** the contrast of every text and background pair of `index.css`, the hover, pressed and focused states included, light and dark, against 4.5:1 for text and 3:1 for the parts of controls ([NFR-2](../../requirements/NFR-non-functional-requirements.md#nfr-2).9); the skeleton's timing with fake timers: nothing before 300 ms, then at least 500 ms however soon the data comes ([NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3).4).
- **Component:** `Button`'s busy state (spinner, `aria-busy`, clicks ignored, label kept); `TextAction` as a link and as a button; `ActionRow`'s order; `Field` ties its error to the control; `FormError` is an alert and takes focus; `LoadError`'s Try again; the toast's ✕ closes it and it lasts 10 s; the lists panel's count row and selection row; the sheet's ✕ closes the haul drawer; `/import`'s Decide later goes to Lists without a request, and is disabled while Import runs ([ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).9). The existing tests of the screens keep passing, changed where the markup changes.
- **E2E (Playwright):**
  - [NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3).4: with the API slowed for one request, a move from Lists to a list keeps Lists on screen with the row busy, the bar appears after 300 ms, and no skeleton shows; creating the first list in a fresh session and going back shows no skeleton and no "Create your first list"; a logout shows no skeleton; a reload of a list shows the skeleton only when the data takes longer than 300 ms.
  - [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).9: a guest with a list logs in, chooses Decide later, lands on Lists without the guest's list, reloads and is asked again.
  - The frame: `frame.spec.ts` checks the content's top on Lists, a list, the cards and the not-found page, on a phone and a desktop.
  - The screenshot comparison at the steps listed above.
- **Lint:** the rule fails on a sample of each forbidden form (shown once while building, not kept as a file) and passes on the whole app once the screens follow the standard; CI's lint job runs it.
- **Accessibility:** the axe checks on every changed screen and overlay, light and dark, the selection row and `/import`'s new line included.

## Documentation

- [NFR](../../requirements/NFR-non-functional-requirements.md), [ACC](../../requirements/ACC-accounts-and-guest-mode.md) and the [index](../../requirements/functional-requirements.md): NFR-2.9, NFR-3.4 and ACC-4.9 added at 🚧 in this commit; ✅ as they are delivered.
- [`visual-design.md`](../../architecture/visual-design.md): the guide, with the house elements, the tokens, the gap scale, the loading rule, the layers, the errors, the pictures, the checkboxes and the screenshots of the real app; section 7 gets the step for extending the standard; "The page frame" the content's top and the lists panel; the radius table the four radii.
- [`architecture.md`](../../architecture/architecture.md): the frontend's data loading through route loaders and the cache, the navigation state.
- [`stack-overview.md`](../../architecture/stack-overview.md): route loaders and pending navigation in React Router, prefetching into TanStack Query's cache, screenshot comparison.
- [`testing.md`](../../development/testing.md) and [Playwright](../../development/tools/playwright.md): writing a screenshot test, updating the baselines, reading a failed comparison.
- [`ci-cd.md`](../../development/ci-cd.md): the screenshot pictures in the E2E report of a failed run, if the job changes.
- [ESLint](../../development/tools/eslint.md): the rule against hand-written values, what it forbids and how to make an exception.
- [`glossary.md`](../../glossary.md): baseline (screenshot), loader, if not there yet.

## Demo check

- **Local (the production-like environment):** move between Lists, a list, the catalog and the auth pages on a slowed network (DevTools): the old screen stays, the busy control and the bar show, nothing flashes; reload each: the skeleton only past 300 ms and not as a blink; create the first list in a fresh session and go back; log out from a list; log in with guest lists, choose Decide later, reload and be asked again; open the editor, the category picker over it, the haul drawer and a confirmation dialog, close each with ✕, and see each level dim what is below it once more; decide whether the loading bar's pulse stays or the moving segment of `g1-loading` comes back ([ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), item 7); see the errors (a field, a form, a dialog, a load error with the API stopped, a toast with Undo and ✕) on a phone and a desktop, light and dark; walk every screen against the guide's screenshots.
- **AWS:** none; nothing in this phase depends on AWS.

Checked by hand: [NFR-3](../../requirements/NFR-non-functional-requirements.md#nfr-3).4, [ACC-4](../../requirements/ACC-accounts-and-guest-mode.md#acc-4).9.

## Risks

- **Screenshots that differ between machines** (fonts, anti-aliasing, the browser's version) fail CI without a change. The baselines are taken in CI's environment, only Chromium takes them, and a Playwright upgrade updates them in its own PR.
- **Baselines updated without looking:** a wrong picture becomes the standard. The PR shows the changed pictures, and the reviewer checks them.
- **Route loaders and the session gate:** a loader that runs before the session is known could fetch as the wrong user, or the import redirect could still show the account's empty lists. The E2E journeys of login, logout and the import cover it.
- **A slow network looks frozen:** the old screen stays until the data comes. The busy control and the bar say it is working; the requests' own time limit still ends a hung request with the load-error card.
- **Many screens change at once:** existing component and E2E tests break where markup changes; each is changed for the new markup, not deleted.
- **The phase is large:** past the limits of [ADR 0014](../../decisions/0014-roadmap.md), decision 6, by the owner's choice; the plan's stops let the owner see each part on screen.

## Out of scope

- New screens or features; the standard is applied to what exists.
- The offline state ([PH-22](../../roadmap.md#ph-22-offline-state)).
- Screenshots in Firefox.

## Left to the builder

- The names of the files, components, variables and tokens beyond those named here; every house element lives in `components/ui/`, the folder the lint rule spares.
- The lint rule's exact selectors and messages, within [ADR 0086](../../decisions/0086-visual-design-standard-phase-details.md), decision 20.
- Which existing component (Base UI, shadcn) each house element wraps.
- How the busy control matches the pending location, and how the bar is drawn (CSS only).
- The exact pixel tolerance of the screenshot comparison, the masks and how the clock is fixed.
- How the guide's screenshots are taken (a script or the comparison's pictures).
- The red box's exact colors, within the contrast test.
- Wording not on the mockups, in the tone of the others.
