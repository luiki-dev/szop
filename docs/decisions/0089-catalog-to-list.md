# ADR 0089 — From the catalog to the list

- **Status:** ✅ Accepted
- **Date:** 2026-12-14
- **Refines:** [ADR 0087](0087-autonomous-phases.md), decision 10 (the stop at about 95% of a 5-hour window, the resume 2 minutes after the reset); [ADR 0062](0062-urgent-security-fixes.md), decision 2 (one address takes 256 KiB)

Built as one spec, [PH-26, PH-23 and PH-24](../specs/2026-12-13-PH-26-catalog-to-list.md): its part 1 holds the full decisions, part 4 the log.

## Context

- **Problem:** every item had to be typed in full, although the catalog already held most of the names.
- **Problem:** the catalog was read-only: no own products and no prices, so a list could not say what a thing costs until the person typed the price on it.
- **Problem:** adding the same name twice gave two rows with no word, and adding many products meant typing each one.

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | What ties an item to a product | A product reference on each item; the name | **The name,** unique in a workspace ignoring case (a unique index on `lower(name)`) _(the owner's choice)_. An item needs no new column and typed items match too. Renaming a product breaks the match with older items; accepted. |
| 2 | The order of suggestions | A table of purchases; counting the items that have the name now | **Counted from the items on every catalog read** (`timesListed`), the best one nearest the field _(the owner's choice)_. No new table; a deleted list no longer counts. |
| 3 | Picking | Ask for the quantity first; add at once | **The product is added at once, then the quantity is asked,** and the question can be turned off _(the owner's choice)_. Enter adds the typed text and never a guess. |
| 4 | A name already on the list | Merge; add again; ask | **Ask: increase or add separately,** for the haul too and whatever the units _(the owner's choice)_. The increase is one atomic update in the database, so two tabs both count. |
| 5 | Two quick presses of "Increase" | Count both; count the first and close at once; count the first and keep the question for a moment | **Only the first press counts, and the question stays 500 ms more,** so the second press of a double click does nothing and never lands on what is behind it _(the owner's choice)_. Counting both was built first and taken out, and [ITM-4.3](../requirements/ITM-list-items.md#itm-4) is dropped: there is no way to take back a press too many. To add more than a step, the person would type the quantity, as after a pick; not planned. |
| 6 | Steps | Per product; per unit | **Per unit,** stored in thousandths on the unit _(the owner's choice)_. The migration gives kg, g and ml their steps; others get 1. |
| 7 | A repeated request | An error; the stored row | **The browser makes the ID, and a repeated ID answers the row that is stored,** for products and for batches, so a lost answer is safe to send again. A repeat does not apply changed fields: the form compares the answer with what it sent and sends the difference. |
| 8 | Adding many | One request per item; one batch | **One batch, all or nothing, in one transaction,** with the rows written in the order of their IDs so two batches cannot deadlock. IDs stay the same for one set of ticks. |
| 9 | The batch's body size | Keep 16 KiB; split the batch; a larger limit on one address | **256 KiB on the batch address only,** where the session is checked before the body is parsed _(the owner's choice)_. 16 KiB held about 60 to 79 items, and a list takes 500. Every other address keeps 16 KiB. |
| 10 | The suggestion list | Own code; Base UI's `Autocomplete` | **`Autocomplete`,** already installed: its keyboard and screen-reader behavior is not ours to write. The add field keeps its text as plain state, not in the form library, so the focus moves inside the same tap and a phone's keyboard stays open. |
| 11 | Asking before leaving the browser | A blocker per page; one in the shell | **One blocker in the shell,** which a page tells what it wants, since React Router allows one. The question comes from more than 3 ticks; a reload or closing the tab does not ask _(the owner's choice)_. |
| 12 | The page's memory | The query string; `sessionStorage` per history entry | **`sessionStorage` per history entry** (`use-entry-state.ts`): Back brings the open categories and the search, a new visit starts clean. |
| 13 | The import | Import the guest's own products; only warn | **Only warn** how many products will be lost _(the owner's choice)_. The import is [OP-172](https://github.com/luiki-dev/szop/issues/525). |
| 14 | The limits of a build | The stop at 85 to 90% and the resume 10 minutes after the reset; later and sooner | **The stop at about 95%, the resume 2 minutes after the reset** _(the owner's choice, 2026-12-14)_. Less of each window is left unused. |

## Consequences

- **The catalog read now counts items** on every load, with no index on the item's side; not measured at a full quota.
- **The first screen's JavaScript grew** from 173.8 to 189.6 KB of the 200 KB allowed ([NFR-3.1](../requirements/NFR-non-functional-requirements.md#nfr-3)), although the catalog page is a download of its own. The next phase that adds to the list page may have to split it.
- **A workspace made by the old version in the minute both versions run** keeps a step of 1 for kg, g and ml; accepted, since the demo has no lasting data.
- **Mutation testing:** one run on the eight new files with logic, 99.12%, and 100% of the code looked at again after the last survivors were settled.
