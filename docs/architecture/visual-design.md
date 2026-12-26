# Szop — Visual Design

Living description of what Szop looks like and how its screens are built: the look, the components and styling, the design tokens, the brand, and the layout and interaction principles every phase follows. The decisions behind it, with the alternatives considered, are in [ADR 0013](../decisions/0013-visual-design.md) and [ADR 0022](../decisions/0022-ring-tail-redesign.md), which replaced its look, color and font; the non-functional requirements it serves are [NFR-1](../requirements/NFR-non-functional-requirements.md#nfr-1) (browsers), [NFR-2](../requirements/NFR-non-functional-requirements.md#nfr-2) (accessibility) and [NFR-3](../requirements/NFR-non-functional-requirements.md#nfr-3) (performance). Acronyms are explained in the [glossary](../glossary.md).

This page is the guide to the design system, not a description of the screens: **concrete rules per element**, the house elements in code that carry them and the tokens they use ([ADR 0086](../decisions/0086-visual-design-standard-phase-details.md), decisions 2 and 4). Each phase designs the screens it builds ([ADR 0004](../decisions/0004-implementation-process.md), decision 4) from these elements and updates this page when it changes the system. **The pictures of [section 6](#6-the-standard-house-elements-and-interaction-patterns) are screenshots of the real app**, the baselines of the screenshot comparison; the older pictures in sections 1 and 5 are mockups drawn during a brainstorm or earlier built screens, where the decisions (tokens, font, layout) are binding and the pixel details are illustrations. A screen that needs an element the house elements lack follows [section 7](#7-how-a-phase-designs-its-screens).

## Contents

- [1. The look](#1-the-look)
- [2. Components and styling](#2-components-and-styling)
  - [Under the Content Security Policy](#under-the-content-security-policy)
- [3. Design tokens](#3-design-tokens)
  - [Color](#color)
  - [Dark mode](#dark-mode)
  - [Typography](#typography)
  - [Spacing, size, shape and motion](#spacing-size-shape-and-motion)
- [4. Icons and brand](#4-icons-and-brand)
- [5. Layout and navigation](#5-layout-and-navigation)
  - [The page frame](#the-page-frame)
  - [The lists panel](#the-lists-panel)
  - [The list and the cart](#the-list-and-the-cart)
  - [Items on the list](#items-on-the-list)
  - [The tree](#the-tree)
- [6. The standard: house elements and interaction patterns](#6-the-standard-house-elements-and-interaction-patterns)
  - [House elements and tokens](#house-elements-and-tokens)
  - [Loading and transitions](#loading-and-transitions)
  - [Overlays and layers](#overlays-and-layers)
  - [Action rows](#action-rows)
  - [Text actions](#text-actions)
  - [Cards, forms and checkboxes](#cards-forms-and-checkboxes)
  - [Error messages and toasts](#error-messages-and-toasts)
  - [Pictures](#pictures)
  - [Colors, type and shapes](#colors-type-and-shapes)
  - [Feedback](#feedback)
  - [Forms and focus](#forms-and-focus)
  - [The confirmation dialog](#the-confirmation-dialog)
  - [The selection bar](#the-selection-bar)
  - [The title field](#the-title-field)
  - [The not-found pages](#the-not-found-pages)
  - [The registration pages](#the-registration-pages)
  - [The login page](#the-login-page)
  - [The pages of a forgotten password](#the-pages-of-a-forgotten-password)
  - [The account box](#the-account-box)
  - [The keyboard](#the-keyboard)
  - [The settings page](#the-settings-page)
  - [The information for guests](#the-information-for-guests)
  - [The import page](#the-import-page)
  - [The peeking raccoon](#the-peeking-raccoon)
  - [Writing](#writing)
- [7. How a phase designs its screens](#7-how-a-phase-designs-its-screens)

## 1. The look

**Ring tail**: a fur-gray page holds white, generously rounded category cards, and a dark tray at the bottom, **the cart**, collects what is already in the basket ([The list and the cart](#the-list-and-the-cart)). Sage is the one accent, and color is used sparingly. Rows are 56 px high with large round checkboxes, for one hand on a phone in a store. The look comes from a design exploration ([its screenshot](../ideas/visual-design/ring-tail.png)), adjusted in [ADR 0022](../decisions/0022-ring-tail-redesign.md).

![The list screen in light and dark mode: white category cards on a fur-gray page, large round checkboxes, quantities and prices on the right, the add bar, and the dark cart at the bottom with its progress bar and chips](visual-design/list-screen.png)

## 2. Components and styling

- **[shadcn/ui](https://ui.shadcn.com/) on [Base UI](https://base-ui.com/).** shadcn's command-line tool copies styled component source into `apps/web/src/components/ui/`; the code is ours to read and change. Components are added one by one as phases need them, never all up front. Base UI underneath provides the behavior and accessibility: focus handling, keyboard use, dialogs, menus and toasts.
- **[Tailwind CSS](https://tailwindcss.com/) v4**, through `@tailwindcss/vite`, configured in CSS. Utility classes (`px-4 min-h-14 border-t`) are compiled at build time into one stylesheet holding only the classes used. Long class lists live inside components, not on pages.
- **shadcn's `cn()` helper** merges class lists without conflicts. **`prettier-plugin-tailwindcss`** keeps class order consistent, and the **Tailwind CSS IntelliSense** extension completes classes in VS Code.
- **[Lucide](https://lucide.dev/)** for icons (see [section 4](#4-icons-and-brand)).

### Under the Content Security Policy

The CSP ([ADR 0012](../decisions/0012-security-baseline.md), decision 8) allows no `<style>` elements, so every style must come from the built stylesheet:

- Base UI's `CSPProvider` is set with **`disableStyleElements`**; the CSS it would inject (hiding native scrollbars in scroll areas and selects) is in our stylesheet instead.
- **Toasts use Base UI's Toast**, not Sonner, shadcn's default, which injects a `<style>` element.
- **Setting styles through the DOM** (React's `style` prop, `element.style`) is allowed and stays usable for dynamic values.
- **Every E2E journey fails on a CSP violation**, so a library that injects styles is caught the first time a test opens it. Check a new library for injected styles before adopting it.

## 3. Design tokens

Tokens are CSS custom properties in two tiers, all in `apps/web/src/index.css` ([Tailwind CSS](../development/tools/tailwind-css.md) explains the file). The public page **`/design`** shows every role, the palette, the type, the buttons, the icons and the shapes in the current color scheme, for checking them in the browser ([ADR 0048](../decisions/0048-design-system-phase-details.md)). **The palette** is Tailwind's built-in colors plus two of Szop's own, `fur` and `sage`; **semantic roles** point into it, and components use only the roles (`bg-primary`, `text-muted-foreground`), never a raw color. A new brand color, dark mode or a future theme then changes tokens only. The roles are shadcn/ui's, plus `warning` and the `haul-*` roles of the cart; a phase adds a role when it needs one and records it here.

### Color

The accent is **sage**; neutrals come from Tailwind's **`gray`**, and the light page is **`fur`**. The two custom colors, defined next to Tailwind's palette:

- **`fur`**: `#CBD0D6`.
- **`sage`**, only the steps used: `sage-100 #E3EEE7`, `sage-300 #86C29C`, `sage-500 #5F9273` (the logo's tile), `sage-700 #3F7357`, `sage-800 #2F5A43` (sage text on the page, [ADR 0048](../decisions/0048-design-system-phase-details.md)), `sage-950 #10261A`. A phase that needs another step adds it here and checks its contrast.

| Role | Used for | Light | Dark |
|---|---|---|---|
| `background` / `foreground` | The page and its text | `fur` / `gray-800` | `gray-900` / `gray-200` |
| `card` / `card-foreground` | Category cards, inputs on the page, the sidebar, and their text | `white` / `gray-800` | `gray-800` / `gray-200` |
| `muted` | The tinted band of category rows below the top level ([The tree](#the-tree)) | `gray-50` | `gray-800` and `gray-700` mixed half and half (`color-mix(in oklab, …)`) |
| `muted-foreground` | Secondary text: notes, counts, prices | `gray-600` | `gray-400` |
| `border` | Dividers between rows | `gray-200` | `gray-700` |
| `input` | Borders of checkboxes and inputs | `gray-500` | `gray-400` |
| `primary` / `primary-foreground` | The main button, the active menu entry's text | `sage-700` / `white` | `sage-300` / `sage-950` |
| `accent` / `accent-foreground` | The active menu entry's background and text | `sage-100` / `sage-700` | `sage-950` / `sage-300` |
| `link` | Sage text on the page itself: links, text actions, ghost buttons | `sage-800` | `sage-300` |
| `primary-hover` | The main button's hover and pressed color | `sage-800` | `primary` and 15 % of `foreground` mixed |
| `hover` | A highlighted row, a ticked row, the hover of a quiet control | `sage-100` | `sage-950` |
| `destructive-hover` | The destructive button's hover and pressed color | `red-700` | `red-300` |
| `destructive-text` / `destructive-surface` | The red box's text and fill, the load error's ⚠ and heading | `red-700` / `red-50` | `red-300` / `red-950` |
| `backdrop` | The one backdrop of every overlay ([Overlays and layers](#overlays-and-layers)) | 40 % black | 40 % black |
| `ring` | The focus ring | `sage-700` | `sage-300` |
| `haul` / `haul-foreground` | The cart tray and drawer, and their text | `gray-800` / `white` | `gray-950` / `white` |
| `haul-muted` | Secondary text in the cart: prices, the caption | `fur` | `gray-400` |
| `haul-chip` | Chips, the ↶ buttons, the progress bar's track, the handle | `gray-700` | `gray-800` |
| `haul-accent` | The progress fill, the focus ring inside the cart | `sage-300` | `sage-300` |
| `destructive` / `destructive-foreground` | Deleting, and the text on it | `red-600` / `white` | `red-400` / `gray-950` |
| `warning` / `warning-foreground` | The offline banner ([NET-1](../requirements/NET-connectivity.md#net-1)) and its text | `amber-100` / `amber-900` | `amber-950` / `amber-200` |
| `status-warning` | The amber dot of the menu's Server line when it says "problem" ([APP-1](../requirements/APP-app-wide-behavior.md#app-1).11) | `amber-700` | `amber-500` |
| `hint` / `hint-foreground` | The keys that F draws on the controls ([The keyboard](#the-keyboard)), and their letters | `amber-100` / `amber-950` | `amber-200` / `amber-950` |

**The hover and pressed colors are tokens** (`primary-hover`, `hover`, `destructive-hover`), so no component mixes or fades a color of its own. The main button's hover darkens in light and lightens in dark: 6.4:1 and 8.4:1 against `primary-foreground`, where the earlier `primary/90` over the fur page was 4.46:1 in light ([#459](https://github.com/luiki-dev/szop/issues/459)). Every text pair and ring of these states is checked by the E2E contrast test ([NFR-2](../requirements/NFR-non-functional-requirements.md#nfr-2).9).

**Contrast:** every text pair meets 4.5:1 and every UI part (checkbox borders, the focus ring, the progress fill) 3:1 against its background, in both schemes ([NFR-2](../requirements/NFR-non-functional-requirements.md#nfr-2)). The narrowest are `primary` on `accent` (4.6:1) and the focus ring on the fur page (3.6:1); every pair is listed in the [redesign spec](../superpowers/specs/2026-10-07-ring-tail-redesign-design.md#contrast), except the hovered main button: its colour mixes `primary` with 15 % of `foreground` and gives 6.4:1 (light) and 8.4:1 (dark) against `primary-foreground` ([ADR 0081](../decisions/0081-login-and-logout-phase-details.md), "Settled while building", entry 11). `gray-400` borders on white are only about 2.5:1, which is why `input` is `gray-500` in light mode, and `primary` on the fur page is only 3.6:1, which is why sage text on the page uses `link`. axe checks every page in light and dark, and an E2E test checks every pair of the roles, UI parts included, in both schemes ([testing guide](../development/testing.md#the-token-contrast-test)); a new pair joins its table.

### Dark mode

**The user chooses the color scheme**: System (the default), Light or Dark, with three labelled options in the "This device" card of [Settings](#the-settings-page) ([APR-1](../requirements/APR-appearance.md#apr-1), [ADR 0049](../decisions/0049-app-shell-phase-details.md), decision 6). Dark mode is **the class `dark` on `<html>`**, which Tailwind's `dark:` variant and the dark roles (`:root.dark` in `index.css`) follow, so components use the roles and never ask which scheme is on. The choice is kept in `localStorage` under `szop-color-scheme` (System removes it; when the storage is blocked, the choice holds for the visit only). **`apps/web/public/color-scheme.js`**, a few lines loaded first in `<head>` as a file (the CSP forbids inline scripts), sets the class before the page paints; **`src/shell/color-scheme.ts`** holds the same rules for the app, and while the choice is System it follows the system setting as it changes. **The cart stays the darkest surface in both schemes**: `gray-800` on the fur page in light mode, `gray-950` on the `gray-900` page in dark mode, so the screen keeps its shape.

### Typography

- **[Gabarito](https://fontsource.org/fonts/gabarito)**, self-hosted from `@fontsource-variable/gabarito`, under the SIL Open Font License (OFL): one variable font for every weight, 36 KB for Latin, with Latin Extended downloaded only when a character needs it, such as a Polish product name. Bundled by Vite and served from our origin; `font-display: swap`, with the system font as the fallback.
- **[Onest](https://fontsource.org/fonts/onest) for Cyrillic letters,** which Gabarito does not have, under the OFL too ([LNG-2.6](../requirements/LNG-language.md#lng-2)). `index.css` declares its one Cyrillic file with a `unicode-range`, so a browser downloads it only for a page with such letters.
- **Tailwind's default type scale.** Item names and inputs are 16 px (`text-base`); the small size is 14 px (`text-sm`), and 13 px is not used; nothing is smaller than 12 px (`text-xs`). Weights 400, 600, 700 and 800; 800 is for the screen title and the cart's amount.
- **Tabular figures** (`tabular-nums`) for quantities, prices and totals, so they line up in columns.

### Spacing, size, shape and motion

| Token | Value |
|---|---|
| Spacing | Tailwind's 4 px grid |
| Tap targets | At least 48 px for anything tappable; list rows 56 px |
| `--radius-inner` (`rounded-inner`) | 8 px for small parts inside a control: the form checkbox, the segmented controls, the dialog's media box |
| `--radius-control` (`rounded-control`) | 12 px for buttons and inputs; the list's round checkboxes, chips and pills fully round (`rounded-full`) |
| `--radius-surface` (`rounded-surface`) | 18 px for category cards and the page card |
| `--radius-sheet` (`rounded-sheet`) | 24 px for the top corners of every sheet and the cart |
| Layers | The z scale `z-page` < `z-raised` < `z-overlay` < `z-toast`: a toast never shares a layer with a dialog |
| Elevation | Flat; one shadow level, only for floating elements (dialogs, menus, toasts) |
| Motion | 150–200 ms for checking items off; every dialog, sheet, menu and screen change fades in and out in `--duration-fade` (200 ms), the one token the house elements use (a screen fades as one picture, in place, with nothing sliding, and only when the path changes, not for a change inside one screen); none when the system asks for reduced motion (`motion-safe:`, and no view transition) |

## 4. Icons and brand

- **Icons:** Lucide's line icons, imported one by one as React components, so only the icons used reach the bundle.
- **The brand mark** is the owner's **flat raccoon head** on a sage rounded square (`sage-500`): *szop* is Polish for raccoon. A dark mask with the eyes in its upper part, white brows and muzzle, a black nose, ears with white rims and white cheek ruffs, in five flat tones. The master is the owner's artwork in [`brand-source/`](visual-design/brand-source/README.md), which the app never uses directly; the app's files are made from it: `apps/web/src/brand/logo.svg` (the menu's logo) and the icons in `apps/web/public/` (`favicon.svg`, `favicon.ico` with 16 and 32 px, `apple-touch-icon.png` at 180 px, square, since iOS rounds the corners itself).
- **The wordmark** is "szop" in lowercase Gabarito Bold, in the `link` role (`sage-800`, `sage-300` in dark mode), next to the mark: `sage-700` is under 4.5:1 on `fur` ([ADR 0048](../decisions/0048-design-system-phase-details.md), decision 8). On the list screen the mark alone sits at the right of the header.

![The raccoon at 128, 32 and 16 px, in a browser tab, and next to the wordmark on light and dark headers](visual-design/brand.png)

## 5. Layout and navigation

- **Mobile first.** Styles are written for the phone; wider screens add to them, using Tailwind's default breakpoints.
- **The lists are the home screen.** Everything else (archive, catalog, units, templates, settings) is in one menu: **a drawer opened from ☰ on phones, a permanent sidebar from `lg` (1024 px)**, with the setup screens grouped under their own heading. The menu ends with the **Server line** (`shell/api-status.tsx`): a ghost button with a dot and a word ("Server: ok", "problem" in the `status-warning` amber, "down" in the destructive color), which opens a dialog with the API, Database, Redis, Version and Schema version rows; a polite live region announces a change of state.
- **The shell as built** ([ADR 0049](../decisions/0049-app-shell-phase-details.md)): every page is a child of one layout route, `AppShell` in `apps/web/src/shell/`. On a phone, a header bar holds ☰ and the page's title, cut with "…" when too long; ☰ opens the menu as a modal drawer from the left (focus trapped, Esc or a tap on the dimmed page closes it, focus returns to ☰, following a link closes it). From `lg`, the menu is a sidebar and the title tops the content column. Only one of the two is rendered. The menu is one component (`shell/menu.tsx`): the logo and wordmark (a link to the lists page), **only the pages that exist** (Lists and Archive; Catalog, Units and Templates under "Setup"; Design system under "Developer"; each phase adds its own), and at the bottom, under a line, Settings, [the account box](#the-account-box) and the API's status. Each route names its title in its `handle`, which the shell shows as the `h1` and in the tab ("Lists · Szop").
- **Inside a list**, the menu gives way to a back arrow, and the add bar and the cart sit at the bottom ([below](#the-list-and-the-cart)).
- **Desktop content is at most about 720 px wide**, so rows don't stretch across a wide screen.
- **On phones, a screen's main action** ("New list", the add bar) **is pinned at the bottom**, within thumb reach. Sticky bars never cover the focused element.

### The page frame

Every screen puts its fixed parts at the same place, so moving between pages never makes the title or the buttons jump ([ADR 0057](../decisions/0057-guests-first-list-phase-details.md), "Settled while building"). `e2e/tests/frame.spec.ts` checks it on a phone and on a desktop.

- **The title row is 48 px high, at the top.** On a phone it starts 8 px from the top, with ☰ 8 px from the left edge and the title from 64 px; inside a list, ← takes ☰'s place and the name field the title's. From `lg` it tops the content column, the title at the column's left edge; inside a list, ← stands there and the name follows it. The row keeps its 48 px whether or not it holds an action.
- **The title** is Gabarito 800, 20 px on a phone and 24 px from `lg`, cut with "…". A list's name field looks the same at rest and starts its text where the title does.
- **The right end of the row** holds the screen's actions: from `lg`, the main action ("New list"); in a list, ⋮ and, on a phone only, the raccoon tile (48 px, the size of the sidebar's), 12 px apart. From `lg` the sidebar shows the tile, so a list's header does not repeat it.
- **On a phone, the main action** fills a bar fixed to the bottom of the screen, 16 px from each side and 12 px from the bottom, as on the [navigation mockup](visual-design/navigation.png); the content leaves room below it so the bar never covers the last row, and a row reached with Tab scrolls clear of it: the bar's `data-pinned-bar` and the `useBarOffset` hook set `--bar-offset` to its real height, which `index.css` turns into the page's scroll padding (the browser's sticky bar on a desktop does the same).
- **The content** starts 16 px below the row on every page, in a column at most 720 px wide; no page adds a top margin of its own (the shell gives the 16 px: `pt-4` on `<main>` on a phone, `mb-4` under the title row from `lg`), so Lists, a list, the cards and the not-found pages start at 72 px on a phone and 88 px on a desktop. The page always keeps the scrollbar's gutter (`scrollbar-gutter: stable`), so a long page does not shift the centered column sideways. While a dialog or the menu is open, the page's background takes the backdrop's tint, since a backdrop cannot paint over the gutter ([#424](https://github.com/luiki-dev/szop/issues/424)). The body fills at least the window's height, so the tinted background shows only in the gutter: below a short page the backdrop dimmed it a second time, a dark band. And the tint goes as soon as the backdrop starts to fade out, not when it is gone, which Firefox otherwise kept ([#476](https://github.com/luiki-dev/szop/issues/476)).
- **Layers center on the column.** The shell sets `--column-center` and `--column-width`; the toasts, dialogs and the cart use them ([Overlays and layers](#overlays-and-layers)).
- **A page never draws its own title row.** It names its title and action in its route's `handle`, and the shell draws them; a list's screen asks for the list header (`header: "list"`). A new kind of header is added to the shell or beside the list header, never inside one page.
- **A page's mode tints the title row.** A page in a mode (the category mode of the catalog) asks the frame for it with `useHeaderMode(label)`: the row turns the accent color with rounded bottom corners, says the mode's name in place of the title, and on a phone drops ☰. The page's buttons go into the row's slot (`useHeaderSlot`, on a phone as well as from `lg`): Done, and from `lg` Add category. From `lg` the mode's row stays at the top while the page scrolls (`sticky`, `z-raised`, marked `data-mode-bar`), and `index.css` sets `scroll-padding-top` so a row reached with Tab scrolls into view below it. In every title row the title takes the free width, so the page's buttons stand together at the right.

![The lists page on a phone in the standard's look: the title row, the lists panel 16 px under it, the main action at the bottom of the phone](visual-design/standard-lists-light-phone.png)

![The lists page on a desktop: the sidebar, the title at the column's left edge, the lists panel](visual-design/standard-lists-light-desktop.png)

![A list on a phone: ← and the name in the title row, the first card at the same height as the lists panel](visual-design/standard-list-light-phone.png)

![A list on a desktop](visual-design/standard-list-light-desktop.png)

### The lists panel

Decision 9. The lists page shows **one panel**: its first row holds the count ("3 lists") and Select; the lists follow as 56 px rows divided by lines, each with a chevron (the spinner of the busy control in its place while the row's move is pending). The panel's top is where a list's first card is (72 px from the top on a phone), so the first element of Lists and of a list stands at one height. Without lists the panel is not drawn and the empty state shows. Selecting is described under [The selection bar](#the-selection-bar).

![The lists page in selection mode on a phone: the panel's first row holds ✕, "1 of 3 selected", Deselect all and Delete, the ticked row shaded green](visual-design/standard-lists-selection-phone.png)

![Selection mode on a desktop](visual-design/standard-lists-selection-desktop.png)

### The list and the cart

The main screen's pattern, decided in [ADR 0022](../decisions/0022-ring-tail-redesign.md), decisions 3 to 8: **checked items leave the list and drop into the cart**, a dark tray at the bottom, so the list shows only what is left. The list phases build it and design their screens on top of it.

![Three phones: the cart's drawer open at 75% of the screen, scrolled to its "Put all back" button; the cart before anything is checked; and the cart folded to one line while typing in the add bar](visual-design/haul-drawer.png)

From top to bottom, on a phone:

1. **Header**: ← back (to Lists, or to Archive while the list is archived), the list's name (Gabarito 800, cut with "…" when too long), the raccoon tile. List actions (rename, sort setting and so on) are placed by the phases that add them.
2. **Category cards with the unchecked items only**, ordered as [ORD-2](../requirements/ORD-list-display-and-ordering.md#ord-2) and [ORD-3](../requirements/ORD-list-display-and-ordering.md#ord-3) say. The card's header shows the category and "N left". A card disappears when all its items are checked.
3. **The add bar**, pinned above the cart, on the page: a catalog button that opens [the catalog browser](#the-tree) (greyed out while a change is in flight, as [←](#the-title-field) is), a white field "+ Add item" and a sage "Add" button, disabled while the name is empty. What stands above the field, and the quantity step, are in [The add bar's panel](#items-on-the-list) ([PH-23](../roadmap.md#ph-23-smart-input)). While the phone's keyboard is open for the field, the cart folds to one line ("Cart · €28.47"), so the keyboard leaves room for the list; with the keyboard closed, and always on a desktop, it stays open ([ADR 0073](../decisions/0073-list-items-polish-phase-details.md), decision 3). While the keyboard is open, everything above the add bar is dimmed with 40 % black (150 ms fade): a tap there only closes the keyboard, and the list still scrolls.
4. **The collapsed cart**, a dark tray with rounded top corners and a fixed height:
   - a handle;
   - "Cart" and the amount, "€28.47 of €36.54";
   - the progress bar, with "8 of 11 items" and "€8.07 to go" under it;
   - **one row of chips, most recently checked first**, as many as fit, then "+N more". A chip shows the name and the line total, or the name alone without a price. **Tapping a chip puts the item back** in the list.
5. **The drawer**, the cart pulled up to **75% of the screen's height**:
   - opened by dragging the handle up, tapping the cart's header or tapping "+N more"; closed by dragging it down, tapping the dimmed list or pressing Esc;
   - the list behind it is dimmed; the drawer traps focus while open and returns it when closed;
   - **the header stays pinned**: handle, amount, bar and caption, as in the collapsed cart;
   - then "Newest first · ↶ puts an item back", and **rows**: name, quantity and unit, line total and a **↶ button**. Only the button puts an item back; a tap on the rest of the row opens the item's edit over the open cart, the item stays checked, and closing the edit returns to the cart with the focus on the row ([PH-23](../roadmap.md#ph-23-smart-input));
   - at the end, a **"Put all back"** button ([LST-5](../requirements/LST-shopping-lists.md#lst-5)), off offline: the drawer closes, every item returns to the list at once, and the toast "8 items put back" offers "Undo" for 10 seconds, which returns only those items to the cart.

**Checking an item**: its row leaves its card and its chip appears first in the cart, in 150 to 200 ms, without motion when the system asks for reduced motion. Putting an item back reverses it: the item returns to its place in its card.

**An archived list** ([LST-3](../requirements/LST-shopping-lists.md#lst-3)) is read-only: the cards stay as they stood, each item a line of text (`ArchivedItemCards`), a checked one with a check mark and the others with an empty place of the same width so every name starts at one spot; a tap does nothing, and there is no add bar and no cart. A bar says the list is archived and offers Unarchive.

**Amounts.** Since [PH-21](../roadmap.md#ph-21-shop-in-a-store) the cart shows all three totals of [ITM-8](../requirements/ITM-list-items.md#itm-8):

- **"€28.47"**: the checked items;
- **"of €36.54"**: all items;
- **"€8.07 to go"**: the unchecked items.

**A price is written in the currency chosen in [Settings](#the-settings-page)** ([ACC-5](../requirements/ACC-accounts-and-guest-mode.md#acc-5)), with its sign where that currency puts it ("€28.47", "28.47 zł"); this guide's examples are in euro. Items without a price are left out of all three, and when there are any, "3 items have no price" (or "1 item has no price") stands on the line of "of €36.54", under "Cart". The folded cart says "Cart · €28.47". When no item has a price, the money is not shown, and the header keeps the count ("8 of 11 items"). The progress bar always follows the count of items, not the money.

**Desktop.** The same pattern inside the content column of at most 720 px, next to the sidebar from `lg`: the add bar and the cart are pinned at the bottom of the column, and the drawer covers 75% of the window's height, within the column. One row of chips holds more chips.

**States:**

| State | List area | Cart |
|---|---|---|
| Loading | Skeleton cards | A skeleton header |
| Empty list | "Nothing on this list yet", pointing at the add bar | Hidden |
| Nothing checked yet | The cards | Header with an empty bar; "Check items off to drop them here" instead of chips |
| Everything checked | "Everything's in the cart" | Unchanged |
| Long names | Rows wrap to two lines | Chips cut with "…" at about 12 characters; drawer rows wrap |
| Offline | The amber banner at the top, the one reason; checkboxes disabled | Chips, ↶ and "Put all back" disabled; "+N more" and the drawer's header on |
| Dark mode | `gray-900` page, `gray-800` cards | `gray-950`, the darkest surface |

**Accessibility.**

- Chips and ↶ buttons are buttons named "Put *item* back". "+N more" is named "Show all N items in the cart".
- The drawer is a modal dialog named "Cart": focus moves into it, is trapped, and returns to what opened it. Dragging is never the only way: the header and "+N more" open it, Esc and the dimmed list close it.
- The progress bar is a `progressbar` with its value and maximum, labelled by the caption.
- The handle is decoration: it shows the cart can be pulled up, but the header is the control, so it needs no 3:1 contrast.

### Items on the list

Decided in [ADR 0071](../decisions/0071-list-items-phase-details.md) for [PH-17](../roadmap.md); the approved mockups are in [the spec's folder](../superpowers/specs/2026-11-06-PH-17-list-items/). The images below are the built screens, on a phone, light then dark. The cart's amounts above arrive with [PH-21](../roadmap.md); until then the cart shows counts only.

- **The row.** The name, then the note under it in `muted-foreground`; the quantity and unit over the line total on the right. The checkbox is on the **right** by default and on the **left** by Handedness in [Settings](#the-settings-page) ([APR-2](../requirements/APR-appearance.md#apr-2)). The row has two targets: the checkbox checks, the rest opens the edit sheet.

  ![The list on a phone with the checkboxes on the right](visual-design/standard-list-light-phone.png) ![The same list in dark mode](visual-design/standard-list-dark-phone.png) ![The checkboxes on the left, one item in the cart](visual-design/standard-list-checkboxes-left-phone.png)

- **The add bar's panel** ([PH-23](../roadmap.md#ph-23-smart-input)). One thing at a time stands above the field, the first that applies: the quota's refusal (the red box), the duplicate question, the suggestions, the "Save to catalog" offer.
  - **The suggestions:** up to five catalog products, the best one lowest, nearest the field. A row holds the name with the typed text marked, its category under it with the one above it ("Milk › Plant-based"), and the price and unit on the right ("€1.29 / l", or the unit alone). A long name is cut with "…". ↑ from the field reaches the lowest row; the highlighted row has the ring drawn whole, also at the box's rounded corners. Esc closes the box and keeps the text.
  - **The duplicate question and the offer** share one panel: the text, its buttons and ✕. On a phone the buttons stand under the text as an [action row](#action-rows); on a desktop all stand in one row, ✕ last. Esc or ✕ closes it and keeps what was typed.
  - **The quantity step:** after a pick the field becomes "Quantity" of the named item, empty, with its unit and a "Done" button; Enter or "Done" returns to the add field.

- **The edit sheet and the category picker.** A bottom sheet on a phone and a dialog from `lg`: name, quantity with − and + (by the unit's step, such as 0.5 for kg, and never to zero), unit, price per unit with the line total under it ("6 × €0.33 = €1.98"; the line is always there, empty without a quantity or a price, and the price's error takes its place, so the form keeps its height), "Update catalog price" for an item whose name is in the catalog (a `Checkbox` whose hint says "Same as in the catalog", then disabled, or "€1.29 / l → €1.49 / l", and keeps its line empty while the price is unreadable, so the box always takes two lines; [PH-26](../roadmap.md#ph-26-catalog-and-units)), category, note; Remove on the left, Cancel and Save on the right. The category field opens a second sheet with a search field and the category tree; a row's chevron opens its subcategories, the rest of the row picks it and returns to the sheet. The title and the search stay put: only the bordered tree scrolls, with a thin browser scroll bar inside its border (`scrollbar-width: thin`), in the phone sheet and the desktop dialog ([ADR 0073](../decisions/0073-list-items-polish-phase-details.md), decision 10). When the sheet closes, the focus goes back to the item, with its ring only when the item was opened from the keyboard ([ADR 0073](../decisions/0073-list-items-polish-phase-details.md), decision 8).

  ![The edit sheet on a phone](visual-design/standard-list-item-editor-phone.png) ![The category picker over the edit sheet on a phone](visual-design/standard-list-category-picker-phone.png)

- **The toast and the sort setting.** Removing an item shows "Removed *name*" with Undo above the add bar for 10 seconds ([Error messages and toasts](#error-messages-and-toasts)). Every toast is centered on the cart, at 75 % of its width on a phone and 60 % from `lg` ([ADR 0073](../decisions/0073-list-items-polish-phase-details.md), decision 5). A list's screen sets the cart; every other screen has none, so its toast is centered on the content column, the window less the 16 rem sidebar from `lg`, up to 720 px ([ADR 0081](../decisions/0081-login-and-logout-phase-details.md), decision 11 and settled entry 5). A failure ("*name* wasn't saved. …") takes the destructive color (`destructive` with `destructive-foreground`) and a warning icon first, so it is not told by color alone, and is announced at once ([APP-3](../requirements/APP-app-wide-behavior.md#app-3).4); the Undo toast keeps the `foreground` look. "Sort by category" is a checkable item of the list's ⋮ menu, and "Ask for quantity" ([PH-23](../roadmap.md#ph-23-smart-input); on by default, kept on the device for every list) is another under it; "Categories order", with the order's name under it, a separator and the list's actions follow. The checkboxes' side is Handedness in [Settings](#the-settings-page). With the sorting off, the list is one card without category headings.

  ![The toast after Remove on a phone, with Undo and ✕](visual-design/standard-list-toast-phone.png)

- **The cart without sums.** The cart shows the count ("2 of 4 items"), the progress bar, chips with the name and the line total (the name alone without a price) and, in the drawer, rows with the name, the quantity and unit, the line total and the ↶ button ([ADR 0071](../decisions/0071-list-items-phase-details.md), decision 12).

  ![The open cart drawer on a phone; the collapsed cart is at the bottom of the list's pictures above](visual-design/standard-list-haul-drawer-phone.png)

### The tree

Decided in [ADR 0050](../decisions/0050-seed-catalog-phase-details.md), decision 9 and following, for the Catalog page of [PH-15a](../roadmap.md#ph-15a-seed-catalog-read-only). It is the pattern for every screen that shows categories with things inside them: the catalog browser ([PH-24](../roadmap.md#ph-24-catalog-browser)) is built on it, and the categories screen ([PH-27](../roadmap.md#ph-27-categories)) starts from it. The [mockups](../superpowers/specs/2026-10-25-PH-15a-seed-catalog/) are the reference; the built page differs in two details (a matching category stays collapsed, and products sort alphabetically).

- **A category** is one button with `aria-expanded`, in a nested `<ul>`: the disclosure pattern, not an ARIA tree. Each top-level category is a `card`. A row is 56 px high at the top level and 52 px below it, with a chevron in `link` (right when closed, down when open), the name in semibold and a count pill in `accent` / `accent-foreground`. Rows below the top level sit on the `muted` band. The accessible name holds the count: "Dairy & eggs, 31 products".
- **A product** is a 48 px row with a small bullet in `muted-foreground`, the name in regular weight and, on the right in `muted-foreground`, the price and unit ("€1.29 / l"), the one it has, or nothing. On `/catalog` the whole row is a button that opens "Edit product"; a product just saved has its categories opened, is scrolled to and shaded for about two seconds, then the shade fades out (`transition-shade`) ([PH-26](../roadmap.md#ph-26-catalog-and-units)).
- **"No category"** is the last group, shown only when it holds a product.
- **Picking products** ([PH-24](../roadmap.md#ph-24-catalog-browser)). In the browser (`/lists/:id/add`) a product's row is a `Checkbox` with the square last, so its whole width ticks; a product already on the list or in the cart says "On the list" or "In the cart" and is disabled. A closed category with ticked products shows "2 selected" in a second pill. From the first tick the counts line says "4 selected" with a "Deselect all" `TextAction`. "Add items" (disabled at 0), then "Add 1 item", "Add 4 items", stands in the bottom bar. With 4 or more ticked, leaving and "Deselect all" ask first with the `AlertDialog`.
- **The bottom bar** of the browser and of `/catalog` on a phone is the lists page's one (`BottomBar` in `lists/list-screen.tsx`). On a desktop the browser's button stays in view at the right under the tree, and the catalog's "Add product" stands at the right of the header row.
- **Indent** is 20 px per level, set by classes chosen by depth, never by a `style` attribute (the CSP). Within a category, products come before subcategories. Long names wrap. Counts use `tabular-nums`.
- **Expand all** and **Collapse all** are icon buttons on a phone, with the names as `aria-label` and a tooltip, and show their label from `lg`. All categories start collapsed.
- **Search** narrows the tree: the matches on their opened paths, the matched text in a `<mark>` in the pill's `accent` pair. See [Forms and focus](#forms-and-focus) for the field.
- **The category mode** ([PH-27](../roadmap.md#ph-27-categories)). "Edit categories" in the catalog's title row turns the page into the mode ([the title row](#the-page-frame) tints): subcategories show and products do not, "No category" is hidden, and the search and counts give way to "Expand all" and "Collapse all". A row is the drag handle, the name, the count pill (the products of its whole subtree) and ⋮ with Edit, Add subcategory, Move up, Move down and Delete. A drag stays within its level: the row lifts and a dashed slot shows where it lands (the drag elements of [House elements and tokens](#house-elements-and-tokens)); the keyboard picks up with Space on the handle. A move is saved at once and silently; a failure puts the row back and says so in a toast. Offline the handles and the writes are off, and Done still works.
- **A flat list of setup rows** (the Units page, [PH-51](../roadmap.md#ph-51-units)) is one card of rows in name order: the name, "step 0.5" and "61 products" in `muted-foreground`; a tap opens the edit form. "Add unit" takes the catalog's "Add product" places.

## 6. The standard: house elements and interaction patterns

This section is the standard itself, **rules per element, not per screen** ([ADR 0086](../decisions/0086-visual-design-standard-phase-details.md), decisions 2 and 4). Each rule names the house element that carries it; a screen uses the element and never restyles it. The pictures are screenshots of the real app, the baselines of the screenshot comparison ([testing guide](../development/testing.md#writing-a-screenshot-test)): the phone is a Pixel 7, the desktop is Chromium, light unless the caption says dark. The mockups the rules were agreed on are in [the PH-50 spec's folder](../superpowers/specs/2026-12-05-PH-50-visual-design-standard-design/); where a built screen differs from its mockup, the guide and the app are right, and the ADR's "Settled while building" says why.

### House elements and tokens

The standard lives in code as house elements in `apps/web/src/components/ui/` and as tokens in `index.css`. A screen uses them and never restyles them: no hand-written radii, sizes, colors, z-indexes, backdrops or column formulas in a page.

**A lint rule guards it** (decision 20): ESLint's `no-restricted-syntax` in `apps/web/src`, outside `components/ui/` and the tests, fails a class string with a Tailwind arbitrary value (the `data-[…]` and `aria-[…]` variants allowed), a numeric z-index, a radius other than the four named ones (`rounded-full` allowed), `backdrop-blur` or `color-mix`, and a `style` prop with anything but a value computed at run time. An exception is an `eslint-disable-next-line` with its reason ([ESLint](../development/tools/eslint.md)).

| Element | What it is, and when it is used |
|---|---|
| `Button` | Every button. Its busy state (P3): full color, label kept, a spinner, clicks ignored, `aria-busy`, width unchanged. On a full-width button the spinner stands before the label; on a button of its own width it replaces the label, which stays in the layout but invisible. Only for an action that waits on the network: opening a sheet or a menu needs none. Its blocked state (`blocked`): while an error blocks a form's action, the button looks disabled (`aria-disabled`, half opacity) but stays focusable and its click still runs, so the form moves the focus to the error ([Forms and focus](#forms-and-focus)). |
| `TextAction` | A link or a button that reads as a link: [Text actions](#text-actions). |
| `ActionRow` | The buttons of a form or an overlay: [Action rows](#action-rows). |
| `Card` | The page card of login, register, sent, resend, verify, `/import` and the load-error card: [Cards, forms and checkboxes](#cards-forms-and-checkboxes). |
| `Section` | One of the several cards of a page that holds more than one, such as [Settings](#the-settings-page): a region named by its title (`h2`, 18 px, weight 700), as wide as the column, `rounded-surface`, 16 px padding, its content 12 px apart. A page's one centered box is a `Card`. While its data loads, `SectionSkeleton` holds its place. |
| `Field` | A label, a control and its error as one block. |
| `FormField` | A label and an error around a form's own control (a select, a stepper, a textarea, a price box), with `fieldControl`, the class of a plain control (half opacity when `disabled`), and `fieldBox`, the same look around a bare input and what stands beside it: the price field's currency sign is inside the box, and a tap anywhere in the box focuses the input. `Field` is for the text inputs of the pages (login, register, resend): it brings the hint and the Show button and builds its own input. `optional` adds " (optional)" to the label ([Forms and focus](#forms-and-focus)). |
| `FieldRow` | Fields side by side (Quantity and Unit): each field takes three subgrid rows (label, control, error), so the labels share the tallest one's height and the controls start at the same top. |
| `Checkbox` | The 24 px square in a 48 px row, for picking several things and for a form's yes/no. `end` is a text at the right, read with the label; `boxLast` puts the square at the right; `busy` ignores changes and keeps the focus while a request runs. |
| `RadioGroup` | One choice among several, for a dialog (Categories order): a native radio in a 48 px row, drawn as a 24 px circle that shows a thick ring in the primary color when picked; no option picked is allowed (`value` null). A long list scrolls in a `max-h-options` box (40% of the screen's height). |
| `SelectionBar` | The flat, full-width bar of a selection's actions at the bottom of the Lists, Archive and Templates pages: each action an icon over its label, equal widths, Delete in red text, the same space above and below, the top corners rounded (`rounded-surface`) from `lg`, the most used action under the thumb (listed in the order of use, reversed for Right [Handedness](../requirements/APR-appearance.md#apr-2)). |
| `FormError` | The red box of a form or a dialog: [Error messages and toasts](#error-messages-and-toasts). |
| `InfoLine` | A quiet line with an icon that says what a form will do (New list's "Copy of «…»: 17 items, all unchecked, with its settings."): 14 px muted text, a 16 px icon at its first line, no box. Its screenshot comes with the PH-25 end-to-end task. |
| `LoadError` | The load-error card of lists, a list and the catalog. |
| `OfflineBanner` | The amber strip that says "No connection. Changes are off until it is back." (`shell/offline-banner.tsx`): the `warning` colors, a 20 px icon, 14 px text, no button, no ✕. Drawn once for the whole app, only while the connection is lost. On a phone it takes the full width and pushes everything down, the sticky header included; from `lg` it takes the content column with its lower corners rounded, and the side menu does not move. It is there above an open window too. |
| `RouteError` | The error element of the routes inside the shell (`shell/route-error.tsx`), for a page whose code could not be loaded: a centered "This page could not be loaded", a line that asks for the connection to be checked and a full-width Reload button. Offline the line says that the page can be loaded when the connection is back, and Reload is off. |
| `CardPicture` | The 208 × 144 picture box: [Pictures](#pictures). |
| `Sheet` | The one bottom sheet, for the item editor, the category picker, the cart drawer and the menu drawer: [Overlays and layers](#overlays-and-layers). The scrolling part of a bottom sheet (not of the side menu) is 4 px wider than the content at each side, so a field's focus ring is not cut. |
| `FormWindow` | The window of a form: the sheet on a phone, the centered dialog from `lg`. Used by Edit item, Add product and Edit product; no field takes the focus on opening, except Name in Add product (`initialFocus`). `wide` makes it as wide as the content column, for a window that shows much (the ? window). `picking` says the category picker is open: in the desktop dialog the picker then takes the form's place. |
| `AlertDialog` | The confirmation dialog, in the standard's look. |
| `DragHandle`, `DragGrip`, `LiftedRow`, `dragSlot` | Reordering rows by dragging (`drag.tsx`, the category mode's levels): the 32 × 48 px grip button a drag starts from, which selects no text, opens no iOS callout on a long press and fades when disabled; the grip drawn alone; the row that floats under the pointer (the card surface, `shadow-lg`, `rounded-control`); and the dashed `outline-input` slot the dragged row leaves in its place. |
| `Kbd` | One key, framed, 12 px: [The keyboard](#the-keyboard). |
| `CountPill` | The accent pill with a row's count, on the catalog's category rows. |
| Toasts | `shell/toasts.tsx`: [Error messages and toasts](#error-messages-and-toasts). |
| The navigation bar, `Skeleton` | The loading rule's two signs: [Loading and transitions](#loading-and-transitions). |

**Tokens added by PH-50** in `index.css`:

| Token | Value |
|---|---|
| `--radius-inner`, `--radius-control`, `--radius-surface`, `--radius-sheet` | 8, 12, 18, 24 px: [Colors, type and shapes](#colors-type-and-shapes) |
| `--primary-hover`, `--hover`, `--destructive-hover` | The hover and pressed colors, light and dark ([Color](#color)) |
| `--destructive-text`, `--destructive-surface` | The text and fill of the red box, with the load error's ⚠ and heading |
| `--backdrop` | 40 % black, the one backdrop of every overlay |
| `--column-center`, `--column-width` | The content column's center and width, set by the shell; toasts, dialogs and the cart take theirs from them |
| The z scale `z-page`, `z-raised`, `z-overlay`, `z-toast` | The layers in order (`z-behind` is the decorative raccoon's) |
| `--breakpoint-xs` | 360 px, where the selection row can say "1 of 3 selected" instead of "1/3" |

**The gap scale:** field to field 12 px, the last field to the action row 24 px, button to button 8 px, card padding 16 px, the content 16 px under the title row. A page never writes a gap of its own between these parts.

### Loading and transitions

[NFR-3](../requirements/NFR-non-functional-requirements.md#nfr-3).4 and bug [#433](https://github.com/luiki-dev/szop/issues/433), built as decisions 5 to 7:

- **Every route with data has a `loader`** that prefetches the queries its page reads into TanStack Query's cache (lists, a list with the catalog, the catalog, the import summary, the session where a page needs it). A loader never throws for a failed request, so the page's `useQuery` still shows the load-error card. Pages keep `useQuery` and find the data in the cache. The route table is `createRoutes(queryClient)`.
- **The old screen stays** while the loaders and the route's code run: route `lazy` replaces `React.lazy` with `Suspense`, so the router awaits the chunk too, and no empty page shows. A change of state or search on the same path does not run the loaders again.
- **The bar** shows at the top when `useNavigation()` has been away from `idle` for 300 ms and goes when it returns. It is decorative for screen readers; the busy control carries the state.
- **The busy control:** the button or row that started the move reads the same navigation state and shows P3 (a list row: highlighted, a spinner in place of its arrow). A form that waits on its mutation shows P3 for the whole wait; a confirmation dialog's main button is busy, Cancel disabled, and the dialog cannot be closed until the answer.
- **First load** (a reload, a link, the app's start): the route's `HydrateFallback` draws the frame and the title at once, and the page's `Skeleton` shows only after 300 ms, then for at least 500 ms (`useDelayedShow`); a load faster than 300 ms shows none. The auth pages and `/import` get a card skeleton.
- **After a change** the mutation writes its result into the cache with `setQueryData` before it navigates (a created list, an import, a logout), so no stale or empty frame shows.
- **`/verify`** keeps "Confirming your address…" behind the same 300 ms delay.

![The lists page on a phone while a list opens: the thin green bar at the top, the old Lists screen kept, the tapped row highlighted with a spinner in place of its arrow](visual-design/standard-loading-bar-phone.png)

![The same move on a desktop: the bar across the top, the old screen kept, the busy row](visual-design/standard-loading-bar-desktop.png)

![A first load on a phone, after 300 ms: the frame and the title, and the lists panel as a skeleton](visual-design/standard-loading-skeleton-phone.png)

![A first load on a desktop, after 300 ms: the frame and the lists panel as a skeleton](visual-design/standard-loading-skeleton-desktop.png)

![A busy main button: the confirmation dialog while the server deletes the list, the red Delete button with a spinner and its label kept, Cancel disabled](visual-design/standard-loading-button-phone.png)

These loading pictures are taken locally with a delay set on the API's answer, so their rendering differs a little from the CI baselines; the mockup [`g1-loading`](../superpowers/specs/2026-12-05-PH-50-visual-design-standard-design/g1-loading.png) shows the rule frame by frame. The bar is the mockup's short segment crossing the column; with reduced motion it stays still at the left, as in the pictures ([ADR 0086](../decisions/0086-visual-design-standard-phase-details.md), "Settled while building", item 7).

### Overlays and layers

Decisions 10 and 11 ([OP-155](https://github.com/luiki-dev/szop/issues/480)):

- **One backdrop:** `--backdrop`, 40 % black, no blur, for every sheet, the confirmation dialog and the menu drawer. A sheet over another dims what is below it once more: only the top layer looks active.
- **The sheet:** the handle, then the title (18 px, weight 700) at the left and ✕ on its line at the right, the same distances in the item editor, the category picker, the cart drawer and the menu drawer; radius `rounded-sheet` (24) at the top. The cart keeps its dark surface (it passes its surface color) and has the ✕ too. A tall sheet (the picker, the editor beside it) and a middle one (the cart) take their heights from `h-sheet-tall` and `h-sheet-mid`. From `lg` the category picker is no second layer: it takes the editor dialog's place, with ← back to the editor where the sheet has ✕, so nothing is dimmed twice.
- **The confirmation dialog** stays centered, without ✕ (Cancel closes it), its title 18/700 at the left, its buttons an `ActionRow`. A tap on the backdrop never closes it; while `busy` (the request runs) Escape does nothing either.
- **Closing** gives the focus back to what opened the window. When that is gone or disabled, as an opener is while offline, the page's `<main>` takes the focus (`FocusFallback`, in `FormWindow` and `AlertDialog`), so the next Tab does not start at the top of the document.
- **The offline banner is above every layer,** a window's backdrop included: windows and sheets start below it (`--banner-height`).
- **Layers:** toasts, dialogs, sheets and the cart take the content column's center and width from `--column-center` and `--column-width`, never from a formula of their own; the z scale puts toasts above overlays and overlays above the page.

![The item editor on a phone: a sheet with its handle, the title and ✕ on one line, the fields and the action row](visual-design/standard-list-item-editor-phone.png)

![The category picker over the editor on a phone: the editor dimmed under the picker's own backdrop](visual-design/standard-list-category-picker-phone.png)

![The cart drawer on a phone: the dark sheet with the same header and ✕](visual-design/standard-list-haul-drawer-phone.png)

![The confirmation dialog on a phone, centered, its buttons stacked](visual-design/standard-list-confirmation-dialog-phone.png)

![The menu drawer on a phone: the same sheet from the left, its boxes at 12 px from the edge and their content at 24 px](visual-design/standard-menu-drawer-phone.png)

![The item editor on a desktop: a centered dialog on the column](visual-design/standard-list-item-editor-desktop.png)

![The cart drawer on a desktop, within the content column](visual-design/standard-list-haul-drawer-desktop.png)

### Action rows

Decision 12 ([OP-154](https://github.com/luiki-dev/szop/issues/479)): `ActionRow` holds the buttons of a form or an overlay.

- **Phone:** the main button on top at full width, Cancel under it, 8 px apart; a destructive action that is not the main one (the editor's "Remove item") is red text below them, apart.
- **Desktop:** one row at the right, the main button last, a destructive side action at the far left; no divider line.
- **The DOM follows the order the eye sees**, so Tab and screen readers read the same order: `ActionRow` switches its markup with `useMediaQuery`.
- **Destructive is red wherever it is:** buttons, text actions and menu entries, the list's ⋮ "Delete" too, also when highlighted.

The phone rows are in the pictures of [the editor and the confirmation dialog](#overlays-and-layers) above; the desktop ones:

![The confirmation dialog on a desktop: Cancel and the main button in one row at the right](visual-design/standard-list-confirmation-dialog-desktop.png)

![The import page on a phone: Import as the main button, "Discard them" under it](visual-design/standard-import-phone.png)

![The import page on a desktop: the action row at the right, "Discard them" in Cancel's place](visual-design/standard-import-desktop.png)

### Text actions

Decision 13: `TextAction` is a link or a button that reads as a link: link color, semibold, underlined, the size of the text around it, at least 48 px of tap height, the buttons' focus ring. It is used for Select all and Deselect all (the lists panel and `/import`), "Send the link again", the password's "Show", the account box's link, the toast's Undo (the toast's own text color, since the toast is a dark surface), the links on the registration and login pages and `/design`, and "Decide later".

- **The line under the card** ("No account? Create account", "Have an account? Log in") is `CardFooterLine`: always under the card, never in it; on `/verify` it moves out of the card too. Its question is the caller's text.
- **Ghost buttons** stay only for icons (✕, ☰).

![The login page on a phone: the card, and the line "No account? Create account" under it with its link as a text action](visual-design/standard-login-light-phone.png)

![The sent page on a phone: "Send the link again" as a text action in the card](visual-design/standard-register-sent-phone.png)

![The login page on a desktop](visual-design/standard-login-light-desktop.png)

### Cards, forms and checkboxes

Decision 14:

- **One `Card`** for login, register, sent, resend, verify, `/import` and the load-error card: the content's width on a phone, 400 px centered in the column on a desktop (the title stays at the column's left edge), `rounded-surface`, 16 px padding, so the card does not jump in size from login to `/import`.
- **One `Field`:** a label above (14 px, weight 600), a 48 px input with a 2 px `input` border and the control radius, the sage focus ring, a hint under it (12 px, `muted-foreground`). Its error belongs to the field: [Error messages and toasts](#error-messages-and-toasts). Labels are always visible ([Forms and focus](#forms-and-focus)).
- **The gaps** are the scale of [House elements and tokens](#house-elements-and-tokens); a field's error stays inside its field block and the card grows below it.
- **Checkboxes by meaning:** picking several things (the lists' selection, `/import`'s lists) and a form's yes/no use the `Checkbox`, a 24 px square (`rounded-inner`) in a 48 px row; the native input stays the control (`appearance-none`, named by its label, the hint as its description). A disabled `Checkbox` is drawn at half opacity, as a disabled button is. Ticking an item on a list keeps the round box: a state, not a selection.

![The register page on a phone: the card, its fields 12 px apart, the main button 24 px below the last field](visual-design/standard-register-phone.png)

![The register page on a desktop: the card centered in the column, the title at the column's left edge](visual-design/standard-register-desktop.png)

### Error messages and toasts

Decision 15:

- **A field's error:** the field's border red, one line under it with an icon, 14 px semibold, tied to the control with `aria-describedby`, in registration, login, the item editor and the list's name field alike.
- **A form's or a dialog's error:** `FormError`, the red box: red border, `destructive-surface` fill, ⚠, 14 px semibold, `role="alert"`, focused when it appears, above the action row. A refusal by a limit or a quota is this box too. In the add bar and the new list's name field it stands at the field (above the add bar's field, under the name) and the focus stays in the field, so the person can go on typing; the refused name is back in the empty add field, and the box goes when the text changes. Its text and fill pass 4.5:1 in light and dark ([NFR-2](../requirements/NFR-non-functional-requirements.md#nfr-2).2, [NFR-2](../requirements/NFR-non-functional-requirements.md#nfr-2).9).
- **A load error:** `LoadError`, one card for lists, a list and the catalog: a red ⚠ and a red h2, grey text, "Try again" as the green primary button.
- **The login warn banner** keeps its yellow, at 14 px.
- **Toasts:** 10 s; ✕ on every toast, a 48 px tap target that closes it at once; radius 12; the text at the left, wrapping; Undo and ✕ one block pinned at the right, on one line. The error toast stays the one filled red surface, with a warning icon.
- **An element focused by script only** (`tabIndex={-1}`, such as a heading focused so it is read at once) shows no focus outline (`outline-none`).

![The lists page's load-error card on a phone](visual-design/standard-lists-load-error-phone.png)

![The lists page's load-error card on a desktop](visual-design/standard-lists-load-error-desktop.png)

![A failed import on a phone: the red box above the action row, "Decide later" kept under the card](visual-design/standard-import-failed-phone.png)

![A failed import on a desktop](visual-design/standard-import-failed-desktop.png)

![A toast on a list's screen on a phone: the text at the left, Undo and ✕ pinned at the right](visual-design/standard-list-toast-phone.png)

![A toast on a list's screen on a desktop](visual-design/standard-list-toast-desktop.png)

### Pictures

Decision 16: `CardPicture` is a fixed 208 × 144 box, centered, the picture fitted inside it (contain); 32 px from the card's top to the box, 28 px from the box to the heading, so narrow and wide pictures take the same room. The mailbox (sent), the broken link (verify failed), the hourglass (verify pending) and the trash can (not found) use it. The not-found pages stay without a card, the box 32 px under the content's top, and "Back to lists" is the green primary button; a list that cannot be opened uses the same layout.

![The sent page on a phone: the mailbox in its box, 32 px under the card's top](visual-design/standard-register-sent-phone.png)

![The failed verification on a phone: the broken link in the same box](visual-design/standard-verify-failed-phone.png)

![The not-found page on a phone: no card, the trash can in the same box, the green "Back to lists"](visual-design/standard-not-found-phone.png)

![The not-found page on a desktop](visual-design/standard-not-found-desktop.png)

![The sent page on a desktop](visual-design/standard-register-sent-desktop.png)

### Colors, type and shapes

Decision 17:

- **Type:** 13 px goes: the warn banner and the account box use 14 px, the small size of the scale; nothing is below 12 px.
- **The menu drawer and the sidebar:** every box (an entry's highlight, the account box) at 12 px from the edge, every text and icon at 24 px; the bottom block's gaps 12 px; the drawer scrolls where its entries do not fit.
- **Hover and pressed colors** are the tokens `--primary-hover`, `--hover` and `--destructive-hover`, never `color-mix` or `/90` in a component; `e2e/tests/design.spec.ts` checks every pair against 4.5:1 ([NFR-2](../requirements/NFR-non-functional-requirements.md#nfr-2).9).
- **Radii:** `rounded-inner` (8) for small parts inside a control (the form checkbox, the segmented controls, the dialog's media box), `rounded-control` (12), `rounded-surface` (18), `rounded-sheet` (24) for sheets and the cart. The menu drawer, dropdowns and toasts take one of them; none is written by hand.
- **Dark mode** uses the dark roles of [Color](#color) and nothing of its own: the screens below are the same screens in the other scheme.

![The lists page in dark mode on a phone](visual-design/standard-lists-dark-phone.png)

![A list in dark mode on a phone](visual-design/standard-list-dark-phone.png)

![The login page in dark mode on a desktop](visual-design/standard-login-dark-desktop.png)

![The lists page in dark mode on a desktop](visual-design/standard-lists-dark-desktop.png)

### Feedback

- **Changes are optimistic**: checking, adding, editing and renaming a list show at once, with no spinner; a failure rolls the change back and says so ([architecture](architecture.md#optimistic-updates)).
- **Where a save's state shows** ([ADR 0073](../decisions/0073-list-items-polish-phase-details.md), decision 4): a change that can be undone is silent while in flight and speaks only on a failure, through the error toast; an action the person waits for (create, delete) shows its state in its own button, which is busy (P3) with its label kept; a message about a save's state never moves the content.
- **Messages are toasts** (Base UI Toast, [their rules](#error-messages-and-toasts)) that say what happened and what to do. Never a generic "Something went wrong"; limits explain themselves ([LIM-3](../requirements/LIM-limits.md#lim-3), [LIM-4](../requirements/LIM-limits.md#lim-4)).
- **Undo rather than "Are you sure?"** for reversible actions; a confirmation dialog only for what cannot be undone, such as deleting an account. Which actions get undo is decided by their phases ([OP-051](https://github.com/luiki-dev/szop/issues/103)).
- **Loading:** [the loading rule](#loading-and-transitions): the old screen stays during a move, skeletons only on a page's first load, never a full-screen spinner.
- **Empty states:** every empty page says what it is for and offers the next action ("Create your first list" with "New list" on the lists page). An illustration is optional: the raccoon, in grayscale at 55% opacity.
- **Offline ([NET-1](../requirements/NET-connectivity.md#net-1)):** an amber `warning` banner stays at the top while the connection is lost ([`OfflineBanner`](#house-elements-and-tokens)) and is the one visible reason: no line in a form, no message on a tap. **Off, at half opacity:** every control that changes data, and one that only starts a change ("New list", "Add product", "Log in"). **On:** moving, opening what also shows something (Edit item, a ⋮ menu, the cart), searching, folding, and typing, so nothing typed is lost; an open window stays, with its Cancel on. A list's name is the exception: it cannot be edited offline and keeps its full opacity, as it is the page's title.

### Forms and focus

- **Labels are always visible**, never placeholder-only. The one exception is the list's add bar, which works like a search field: its accessible name says which list it adds to, and its button says "Add" ([ADR 0022](../decisions/0022-ring-tail-redesign.md), decision 13). **The catalog's search field is the second exception**: a placeholder and the accessible name "Search the catalog", a magnifier icon and a clear button ([ADR 0050](../decisions/0050-seed-catalog-phase-details.md), decision 10). **The list's name field is the third**: the placeholder and accessible name "List name", since a label would push the header down. Errors appear under their field, in words.
- **When an error shows and when it goes** (`shownError` in `registration/form.tsx`, one rule for the forms of the account pages and of Settings):
  - leaving a filled field judges it; leaving an empty one changes nothing, since the person may only be passing through; only the submit judges every field;
  - a shown error follows the typing: it goes as soon as the value is right or the field is cleared;
  - "The passwords don't match." follows the new password too, not only its repeat;
  - a value the server refused ("Wrong password.", a leaked password) keeps its message until it changes, so the same value is not sent twice.
- **Optional fields say so:** a form with both kinds marks the optional ones with " (optional)" in the label (`FormField`'s `optional`, in the muted text color, part of the label's text so the accessible name carries it) and the required ones with `aria-required="true"`. A form whose fields are all required (login, register, resend) marks nothing. Two or more fields in a line use `FieldRow`.
- **The action button of a form in a dialog or a sheet (Edit item, product, unit, category, Change password, Delete account) is `blocked` while a field shows an error; the forms that are pages (login, register, resend, the forgotten password's) and the name in Settings keep a plain button:** a blocked button looks disabled but stays in the tab order, and a click moves the focus to the first field with an error, which tells a screen reader user what is wrong. A `disabled` button would be skipped by Tab and say nothing about why.
- **A visible focus ring** (`ring`) on everything focusable. Dialogs and drawers trap focus and return it when closed (Base UI does this). **The ring is drawn in the `ring` color on links as on buttons**, so the menu's links draw it too ([NFR-2](../requirements/NFR-non-functional-requirements.md#nfr-2).8).

### The confirmation dialog

Deleting lists asks first, in an alert dialog ([APP-3](../requirements/APP-app-wide-behavior.md#app-3).3). The title names what goes: `Delete list "<name>"?` or `Delete <N> lists?`, and the body says "This can't be undone." Cancel (outline) has the focus when it opens; Delete is the destructive button, in the dialog's `ActionRow`. While the request runs Delete is busy with its label kept, Cancel is disabled and Esc does nothing; on failure the dialog stays open with a `FormError` above the buttons, "Couldn't delete the list. Check your connection and try again." ("the lists" for several), focus on it, and Delete tries again. A click outside does not close it. Both buttons keep the 48 px tap target and the focus ring.

**Deleting an account or a guest's data** ([PH-30](../roadmap.md#ph-30-settings-and-account-deletion)) is the same dialog, with a list of what goes under "This can't be undone. It deletes at once:". The account's asks for the password too, in a `Field` above the buttons; a wrong one stands at that field and blocks the button until it changes. A guest has no password, so theirs asks for none. After the deletion the app is on Lists as a new guest, with a toast that says what was deleted.

The layout and the layer are in [Overlays and layers](#overlays-and-layers).

### The selection bar

On the lists page, "Select" (in the panel's first row, shown only when there are lists) starts selecting; on a phone a long press of about 500 ms on a list does too. The page keeps its header and the panel stays where it was; its first row becomes the selection row, which keeps the 56 px height: ✕ ("Cancel selection"), "`N` of `M` selected" (`aria-live="polite"`; "N/M" below 360 px), "Select all" or "Deselect all" (a `TextAction`) and Delete (destructive, disabled at zero). Each row is a label around a `Checkbox` (the 24 px square), so a tap anywhere on it toggles it and Space works on the focused one; a ticked row is shaded with `hover`. The pinned "New list" is hidden. Every control keeps the 48 px tap target and the focus ring (inset, since the panel clips its corners). Rows are not text-selectable on a long press (`select-none`, no touch callout) so the browser's own menu does not compete with the mode.

### The title field

The name of a list is one field, on the new list's screen and on the list's. **At rest** it reads as the title (Gabarito 800, 20 px, cut with "…") with a dotted 2 px underline in `input`, the only hint that it can be edited. **Focused**, it becomes a `card` field with `rounded-control` corners and the 3 px `ring`. Enter saves, Esc puts the old name back, an empty name is never saved, and a too-long one is a short message under the field, in `destructive`. On the list's screen Enter and leaving the field both save, and Enter also leaves it; the rename is optimistic: the new name shows at once, with no "Saving…", and a failure puts the old name back and shows the error toast "*name* wasn't saved. …". On the new list's screen the field is read-only while the list is made, Create is busy while the list is made, and a failure shows "Not saved. Check your connection and create again." under the field (a refusal shows its own message). While a change is in flight, ← is greyed out (`aria-disabled`, half opacity) and does nothing.

**On the new list's screen** the list does not exist yet, so the field never turns into the title: it stays a `card` field with a 2 px `input` border, focused or not. **Create** (the primary button, 48 px) makes the list, as Enter does, and is disabled while the name is empty or too long, and busy while the create is in flight. On a phone it is pinned at the bottom in the same bar as "New list" on the lists page; from `lg` it stands right after the field, in its row.

### The not-found pages

A path that is not a page, and a list that cannot be opened, show one layout: the trash can (`brand/trash-can.svg`, centered, decorative), "Nothing here" as a bold heading, one line of what is wrong in `muted-foreground`, and "Back to lists" as the green primary button of the usual 48 px height, the picture in the [`CardPicture`](#pictures) box. The trash can is a grey, old-style metal can lying on its side, its open end to the right and its lid leaning on its left, drawn in the raccoon's five colours in flat shapes, so it reads on the light and the dark page. It was traced from the owner's image ([ADR 0066](../decisions/0066-managing-lists-phase-details.md), "Settled while building"); the earlier sketch `visual-design/not-found-trash-can.svg` is superseded.

### The registration pages

`/register`, `/register/sent` and `/register/resend` are pages in the shell, each a [`Card`](#cards-forms-and-checkboxes) with its [fields](#cards-forms-and-checkboxes) and an [`ActionRow`](#action-rows). The approved mockup is [`ph-18b-journey-v5.html`](visual-design/ph-18b-journey-v5.html) ([PH-18b](../superpowers/specs/2026-11-20-PH-18b-registration-design.md#the-screens)); the text of each screen is there. What these screens add to the rules above:

- **A password field** has "Show" inside its right edge, a `TextAction` in `link`, weight 600; it reads "Hide" while the password shows. Each has its own accessible name ("Show password", "Show repeat password").
- **The checkbox "Keep this browser's lists"** is the form's `Checkbox` with its hint beside it. It shows only when the guest has a workspace.
- **Buttons:** "Create account" and "Send link" are the primary button, "Cancel" the outline button below it. The line under the card holds the other way out ("Already have an account? Log in"), a `CardFooterLine`.
- **The sent page** is headed by the mailbox (`brand/mailbox.svg`, the raccoon diving into a mailbox) and keeps "Send the link again" inside its card, after "Wrong address? Start again". The hourglass of `/verify` and the broken link of the verification pages sit in the same [picture box](#pictures).

### The login page

`/login` is the registration pages' card and form style ([`ph-18b-journey-v5.html`](visual-design/ph-18b-journey-v5.html), section 4): "Email" and "Password" (with Show), "Log in" as the primary button, "Cancel" below it, and "No account yet? Create account" under the card. A refused login is the red box above the fields, "Wrong email or password.", since the app can't say which was wrong; the email stays and the password is cleared. A right password on an unconfirmed address replaces the form with the warn banner of the mockup, "Confirm your address first. Open the link we sent to \<address\>." (`warning` and `warning-foreground`, the `rounded-surface` shape, 14 px), "Send the link again" as the main button and "Cancel". The banner is focusable (`tabIndex={-1}`) and takes the focus when the state shows, since the form that held it is gone. "Forgot password?", a `TextAction` under the password, opens [the page that sends the link](#the-pages-of-a-forgotten-password) with the typed email filled in. When something else brought the person here, one line above the fields says what (`role="status"`, weight 600): "You were logged out. Log in again." after a session that has ended, "Your password was changed. Log in with the new one." after a reset. A refused login is the `FormError`, which takes the focus when it appears.

### The pages of a forgotten password

`/forgot-password`, `/forgot-password/sent` and `/reset-password` ([PH-29](../roadmap.md#ph-29-password-reset-and-change), [ACC-3](../requirements/ACC-accounts-and-guest-mode.md#acc-3); "Forgotten password" in [the approved mockup](../specs/2026-12-23-PH-29-accounts-settings-cleanup/mockups/accounts-settings-cleanup.html)) are the registration pages' cards, with the same pictures:

- **The request:** the email and "Send the link"; under the card "Remember it? Log in".
- **The sent page:** the mailbox, how long the link works, "Back to log in" and "Send the link again" in the card. It says the same whether the address has an account or not.
- **The new password:** the password and its repeat, an `InfoLine` "You will be logged out on every device." and "Set the password", which ends at the login page.
- **A link that no longer works:** the broken link, "Link not valid" and "Send a new link".

### The account box

The menu's `AccountBox` (`shell/account-box.tsx`) sits at the bottom of the menu, above the API status, in the phone's drawer and the desktop's sidebar alike ([`ph-18b-journey-v5.html`](visual-design/ph-18b-journey-v5.html)). It is a `muted` box of the `rounded-surface` shape with 10 px of padding and 6 px between its parts, as the mockup has them. **A guest** (no session, or an anonymous one) sees "Keep your lists on every device." (14 px), "Log in" as the main button, and "No account? Create account" (14 px) below it, the link a `TextAction`. On `/login` and on `/register` the page's own entry takes the current-page look of the menu (`accent`, in `link` for the button) and `aria-current="page"`, with no hover of a pressable button; the other entry stays as it was, since switching is useful. **An account** sees its name (bold, 14 px; a name saved in Settings shows here at once), its email under it (14 px, `muted-foreground`) and "Log out", the house `outline` button; a click ends this browser's session with no confirmation, resets the cached data and goes to Lists, where the next request makes a new, empty guest ([ADR 0081](../decisions/0081-login-and-logout-phase-details.md), decision 9). A failure shows the toast "Couldn't log out. Check your connection and try again." and changes nothing. The buttons and the link keep the 48 px tap target, taller than the mockup's 38 px, and the house button's 16 px semibold text. The session is `useSession` (`shell/use-session.ts`), the query `["session"]` the registration page reads too; the verify page's `resetQueries()` refreshes it, so the box shows the account with no reload.

`/verify` has a third state for a verification call that fails with no answer, the time limit, a 5xx or a 2xx the page cannot read ([`ph-18c-verify-failed.html`](visual-design/ph-18c-verify-failed.html), [ADR 0081](../decisions/0081-login-and-logout-phase-details.md), decision 10): the same hourglass as "Confirming your address…", the heading "Your address isn't confirmed yet." and "We couldn't reach Szop. Check your connection and try again." in one `role="alert"` region with focus on the heading, the main button "Try again" (the call again with the token kept in memory, back to "Confirming…" meanwhile) and "Your link still works: you can also open it from the email again." (14 px). A refused token stays "Link not valid": a 4xx, and a spent link, which answers 200 `{ verified: false }` and which a retry could never confirm.

### The keyboard

Every screen works without the mouse and without Tab ([KEY](../requirements/KEY-keyboard.md), agreed on [the keyboard mockup](../specs/2026-12-25-PH-45-languages-and-keyboard/mockups/keyboard.html)). A new screen, window or control follows these rules, and [the keyboard sweep](../development/testing.md#writing-a-component-test) fails when one does not:

- **A list's rows** say `data-row` and their main control `data-row-main`. ↑, ↓, J, K, Home and End move between them. The row in focus has the ring on its main control and **a shade over the whole row**: `accent`, and `haul-chip` in the cart's dark drawer. `index.css` draws it; a page adds nothing.
- **Other controls** come after the last row as stops of ↑ and ↓. In a window every control is a stop, in the order it is read. ← and → go to the neighbouring stop, except where they mean something: in a text, a group of choices, an open menu.
- **Passing a control never changes it.** The arrows walk past a group of choices and a closed select; Space chooses or opens.
- **A shortcut is a control's `data-shortcut`,** with its key in `keyboard/shortcuts.ts`. Pressing it clicks the control, so it asks the same question and is off when the control is. One key has one meaning in the whole app. No shortcut uses Ctrl, Alt or the Windows or Command key: those are the browser's.
- **What can be done with a row** is given once, to `useRowActions`: it makes the letters and the menu that M opens.
- **Esc goes back one level:** the way back of a screen, a mode or a step in a window carries `data-shortcut="back"`.
- **A key is drawn with `Kbd`:** a small framed letter, in the ? window, in the menus and on the labels of F. Menus and Settings show them only under **the `mouse:` variant** (a mouse or a touchpad is there, so probably a keyboard too), so a phone never sees them.
- **The labels of F** are `Kbd` in the `hint` colors, over the controls, until the next key, click or scroll.
- **After G** a strip at the bottom names the screens and their letters, in the cart's colors with a border.

### The settings page

`/settings` ([PH-30](../roadmap.md#ph-30-settings-and-account-deletion), "Settings" in [the approved mockup](../specs/2026-12-23-PH-29-accounts-settings-cleanup/mockups/accounts-settings-cleanup.html)) is a column of `Section` cards, 12 px apart. An account sees Account, Language, Prices, This device and Delete account; a guest sees Language, Prices, This device and Your data as a guest. While the session loads, only the two everyone has are there.

- **Account:** the name with its own Save beside the field, the email as text (it can't be changed here), and the password as dots with "Change password", which opens a `FormWindow`.
- **Prices:** the currency, a native select ([ACC-5](../requirements/ACC-accounts-and-guest-mode.md#acc-5)). Its hint says that the numbers stay as they are.
- **Language:** a native select of the languages under their own names, stored with the user; outside English the title also says "(Language)" ([LNG-1](../requirements/LNG-language.md#lng-1)). While some starting names of the catalog are in another language, a line under it says how many would change, with a button. It is never called a translation: the names are the user's own data ([LNG-4](../requirements/LNG-language.md#lng-4)).
- **This device:** the color scheme, Handedness ([APR-1](../requirements/APR-appearance.md#apr-1), [APR-2](../requirements/APR-appearance.md#apr-2)) and, with a mouse or a touchpad, the switch "Keyboard shortcuts" ([KEY-3](../requirements/KEY-keyboard.md#key-3)), kept in this browser.
- **Delete account** and **Your data as a guest:** what goes, then a destructive `TextAction` that opens [the confirmation](#the-confirmation-dialog).

A choice (the language, the currency, the color scheme, Handedness, the shortcuts) is saved when it is made; what is typed is saved by its own button.

### The information for guests

A guest is told where their lists live and when they are deleted ([ACC-7](../requirements/ACC-accounts-and-guest-mode.md#acc-7).3, "Guest information" in [the approved mockup](../specs/2026-12-23-PH-29-accounts-settings-cleanup/mockups/accounts-settings-cleanup.html)): an ⓘ icon button, "About guest mode", opens a panel (`shell/guest-info.tsx`). It is **not a dialog**: nothing is dimmed, the page works beside it, and ✕ gives the focus back to the icon.

- **On a phone** the icon is in the title row and the panel under it, in the page's flow. A list's own screen has no title row, so neither shows there.
- **From `lg`** both stand in the bottom right corner, above a list's add bar; the panel is 320 px wide and scrolls inside in a low window. While it is open the page gets room at its end to scroll clear of it, and a focused control stops above it.
- **It is open by itself** only while the browser has no data yet, and folds when the person moves to another page or changes something. After a log out or a deletion that starts again.
- **Not shown** to an account, before the session is known, or on the pages for people without a session (login, registration, the forgotten password).

### The import page

`/import`, "Lists in this browser", is a [`Card`](#cards-forms-and-checkboxes) with the guest's lists in it ([ADR 0083](../decisions/0083-guest-data-on-login-phase-details.md), [ADR 0086](../decisions/0086-visual-design-standard-phase-details.md), decisions 14, 18 and settled item 29; approved mockups [`ph-19-import.html`](visual-design/ph-19-import.html) and, for the panel, `g7-import-rows`). The count and "Select all" or "Deselect all" (a `TextAction`) are on a line of the card; the lists are in a bordered panel of their own below it (`rounded-control`, rows divided by lines like the Lists panel), each row a label around a `Checkbox` with the list's name and "N items" under it, no link; a ticked row is shaded with `hover`. **The text above the buttons does not change while ticking**, so the buttons never move: "Tick what you want to keep, or discard it.", then one paragraph with the number of own catalog products that will be imported whatever is ticked, and what will be lost, each only when it applies (picture 7.1 of [the bundle's mockup](../specs/2026-12-20-PH-25-archive-orders-templates/mockups/archive-orders-templates.html), [ADR 0094](../decisions/0094-archive-orders-and-templates-phase-details.md), decision 27). Import and "Discard them" are an `ActionRow`. A failed import is the `FormError` above the buttons; a failed discard stays in the dialog, as Delete lists does, with its own `FormError`. The discard confirmation is the house alert dialog of [The confirmation dialog](#the-confirmation-dialog).

**A way out** ([ACC-4](../requirements/ACC-accounts-and-guest-mode.md#acc-4).9, [OP-158](https://github.com/luiki-dev/szop/issues/492), decision 18): under the card, "Not sure yet? Decide later" (a `TextAction` link) and "We'll ask each time you open Szop, until you log out." on the next line, centered under the card on a desktop too. Decide later moves to Lists inside the app and changes nothing on the server; the guest's lists stay, and the question comes back at the next start of the app, until a log-out ends it ([ACC-4](../requirements/ACC-accounts-and-guest-mode.md#acc-4).8). While Import or Discard runs it is inert, like the other controls; while Lists loads it is busy; after a failure it stays, under the red box.

![The import page on a phone: the card, the lists panel, the action row and "Decide later" under the card](visual-design/standard-import-phone.png)

### The peeking raccoon

An empty list shows the grayscale raccoon (200 px, 55% opacity) peeking in, only the top of its head visible, up to just below the eyes. On a phone it comes from the left edge, halfway down, turned 90° to the right, so the add bar at the bottom does not cover it; from `lg` it comes from under the sidebar's right edge with the same rotation, offset, opacity and grey, and the sidebar paints over it. It is decorative (`aria-hidden`) and sits behind the page.

### Writing

Plain, friendly, short English in **sentence case**: "New list", not "Create New List". Every text is written in Polish and Ukrainian too, by [the rules for a translation](../development/tools/lingui.md#everyday-use); both are often longer than English, so a screen is looked at in Polish as well.

## 7. How a phase designs its screens

1. **The phase brainstorm designs its screens as mockups**, HTML pages shown to the owner as the tool can, by Claude as private artifacts ([`docs/specs/AGENTS.md`](../specs/AGENTS.md#the-file)), using the tokens on this page. **Every UI or UX element being decided gets one**, not only a new screen: a change to an existing screen, a control, a state, an interaction, wherever it is decided (a brainstorm, while building, a review's triage, a bug fix). The owner sees it before the spec describes it, or before the code changes when it comes up later; the agent asks the owner before making each mockup, and a refusal skips it: the element is agreed in text with the owner's explicit consent, and the spec notes it ([ADR 0069](../decisions/0069-ask-before-a-mockup.md)); otherwise a design agreed in text only is not approved. A mockup is static, one picture per state, with the dynamic changes described (what appears, disappears or moves, and what triggers it); a change between states is shown as a before-and-after pair at the same scale, so whatever moves is visible ([ADR 0068](../decisions/0068-mockups-before-ui.md)).
2. **The approved mockups are committed** as their HTML files in `docs/specs/<spec-name>/mockups/`, and the spec links each file and its artifact ([ADR 0087](../decisions/0087-autonomous-phases.md), decision 12). Mockups of phases before it are screenshots next to their spec in `docs/superpowers/specs/`.
3. **The spec lists each screen's states:** empty, loading ([the loading rule](#loading-and-transitions)), error, offline (which controls are off, by [the rule](#feedback); a new screen or window gets its row in the sweeps, [testing](../development/testing.md#writing-a-component-test)), long content (a 40-character product name), Polish texts and dark mode. It also says what the arrows, Enter and the shortcuts do there, by [the rules of the keyboard](#the-keyboard).
4. **The PR shows screenshots of what was built**: phone in light and dark, desktop in light ([definition of done](../development/definition-of-done.md), item 11).
5. **This page is updated** when the phase adds a token, a role, a pattern or a component convention.
6. **Extending the standard** ([ADR 0086](../decisions/0086-visual-design-standard-phase-details.md), decision 2): when a new screen needs an element the house elements lack, the element is added **first**, to `apps/web/src/components/ui/` (or its token to `index.css`), to the table and rules of [section 6](#6-the-standard-house-elements-and-interaction-patterns) and with its screenshot, and gets a step in the screenshot comparison (`e2e/tests/screenshots.spec.ts`, whose baselines the `e2e-baselines` workflow takes: [testing guide](../development/testing.md#writing-a-screenshot-test)); only then does the screen use it. A page never writes the value itself: the lint rule fails it. A change made on purpose to the look updates the baselines in the same PR, and the reviewer sees the new pictures.
