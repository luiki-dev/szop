# ADR 0100 — Offline state phase details

- **Status:** ✅ Accepted
- **Date:** 2026-12-24
- **Completes:** [ADR 0002](0002-technical-architecture.md), decision 19
- **Refines:** [ADR 0070](0070-resilient-changes-phase-details.md), decision 5
- **Settles:** [OP-040](https://github.com/luiki-dev/szop/issues/99) (its last part, the journey with the network cut or hanging), [OP-135](https://github.com/luiki-dev/szop/issues/400) (a failed change brings back an item), [OP-136](https://github.com/luiki-dev/szop/issues/401) (a rename undoes a newer sort), [OP-137](https://github.com/luiki-dev/szop/issues/402) (a screen's code that fails to load), [OP-140](https://github.com/luiki-dev/szop/issues/410) (the sort holds the screen) and [OP-173](https://github.com/luiki-dev/szop/issues/526) (the catalog, the add field and the browser after late answers)

## Context

**Problem:** without a connection Szop looked as if it worked. A tick or an add showed at once, was undone up to 10 seconds later, and only then a message said why, so in a store with a weak signal a person could walk on with a list that was never saved. The browser's own "offline" does not help on a shop's Wi-Fi without internet: there it says "online".

**Problem:** six smaller faults showed only when answers came late or not at all, in the same code.

[PH-22](../roadmap.md#ph-22-offline-state) completes [NET-1](../requirements/NET-connectivity.md#net-1). The [spec](../specs/2026-12-24-PH-22-offline-state.md) holds the design and the mockup, its log every decision and finding.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | When the app is offline | The browser's word only; any failed request; the browser's word, or a request and a check both without an answer. | **The browser says so, or a request got no answer and a check of the server (`GET /api/live`, 5 seconds) got none either.** The browser misses a Wi-Fi without internet, and one failed request may be a tunnel. The owner chose it. |
| 2 | Who is right when they disagree | The browser; the server. | **The server.** The browser's "offline" shows the banner at once and starts a check; an answer, a 5xx included, takes it away. The browser's "online" only starts a check. A computer with a virtual network card may claim to be offline when it is not. Claude, in the spec. |
| 3 | How it ends | A "Try again" button; by itself. | **The check repeats every 5 seconds and the banner goes by itself.** The owner chose it. |
| 4 | Where the state lives | A context of our own; TanStack Query's `onlineManager`. | **`onlineManager`, fed by `api/connection.ts`** in place of the library's own listener, so queries pause and reload with the same state the buttons read. No new dependency. Claude, in the spec. |
| 5 | What the person sees | A line in each form; a message on a tap; the banner alone. | **One amber banner, "No connection. Changes are off until it is back.", at the top and over open windows.** It pushes the page down and covers nothing: its height is in `--banner-height`, which the frame, the sticky rows and the windows start below. On a desktop it takes the content column. The owner chose it on the mockup. |
| 6 | What is off | The whole screen; the changes alone; the changes and what only starts one. | **Every control that changes data, and every control that only starts a change ("New list", "Add product", "Log in"), at half opacity. A control that also shows something stays on, as do moving, searching and typing.** The owner chose what is off and named "Log in"; the rule for the other openers is Claude's. |
| 7 | A list's name | Keeping an unsaved name; bringing the old one back. | **It cannot be edited offline, and leaving the field after the connection went brings the old name back**, since it saves itself on leaving and has no button to turn off. It keeps its full opacity: it is the page's title. The owner chose the first part. |
| 8 | A change on its way when the connection goes, and one still waiting behind it | The library's default (held and sent later); both sent; cancelling the one on its way. | **`networkMode: "always"` on every mutation: the one on its way ends in its answer or its error, and one still waiting is refused before it is sent** (`send` in `api/client.ts`), so nothing goes out after the banner and nothing is sent later by itself ([NET-1.3](../requirements/NET-connectivity.md#net-1)). Cancelling stays rejected ([ADR 0070](0070-resilient-changes-phase-details.md), decision 5): the server may have saved it. Claude, in the spec; the second half after the whole-branch review. |
| 9 | Keeping the rule as the app grows | A review's eye; a lint rule; a test per screen. | **A sweep: one row per screen and window lists the controls that stay on offline** (`offline.test.tsx`), and a control missing from the list, or listed but off, fails it. A lint rule cannot tell a control that changes data from one that does not. Claude, in the spec. |
| 10 | The sort setting and leaving the screen ([OP-140](https://github.com/luiki-dev/szop/issues/410)) | Every change holds the screen; the sort does not. | **A mutation with `meta: { mayLeave: true }` does not hold the screen, and only the sort has it**, since its failure is a message that shows on any screen ([NET-1.8](../requirements/NET-connectivity.md#net-1)). Claude, in the spec. |
| 11 | A catalog browser's add whose answer was lost ([OP-173](https://github.com/luiki-dev/szop/issues/526)) | Clearing the ticks silently; saying it. | **"The products were added."** when the reloaded list holds the whole batch, until the next tick. Claude, in the spec; the text has no mockup. |
| 12 | Two saves of one product | At once; one after the other. | **A product's saves, its removal and the Undo share one mutation scope, its ID**, so they reach the server in the order made. Claude, in the spec. |
| 13 | The focus when a window closes and its opener is off | A target named by each window; one fallback. | **The page's `<main>` takes it (`FocusFallback`)**, in the form window and the confirmation dialog, so the next Tab does not start at the top of the document. Claude, during the build. |
| 14 | What the screen goes back to when two changes of one thing both fail | What it showed when the later change was made (the earlier, unsaved change); the last state the server is known to hold; reloading alone. | **The last state the server is known to hold:** when a change settles, the first one still waiting gets that state to put back (`lib/pass-on.ts`), for items, the sort setting, a list's name, the currency, the batch tick and the categories' order. Reloading alone fails exactly when there is no connection. Claude, after the whole-branch review. |

## Consequences

- An offline tab sends one small request every 5 seconds to a route that touches no database.
- A network that hangs shows the banner after about 15 seconds: 10 for the request and 5 for the check. Shorter limits would call a slow connection offline.
- A server that answers with an error is not a lost connection: no banner, only the ordinary "not saved" messages.
- A new screen, window or menu needs a row in the sweep.
- In development, stopping the API shows no banner, since Vite's proxy still answers.
- Opening Szop with no connection at all still shows the browser's own page, and a screen whose code was never downloaded shows "This page could not be loaded".
