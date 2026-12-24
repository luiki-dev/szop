# Log: Offline state (PH-22)

Sections 4.1 to 4.3 of [the spec](../2026-12-24-PH-22-offline-state.md).

## 4.1 Decided alone

1. **Which openers are off** (the spec's 1.4 point 1): the owner decided only the menu's "Log in" and left the rest to the agent. If wrong, single gates are added or removed; nothing else depends on it.
2. **The check goes to `/api/live`,** the route the load balancer asks: it touches no database and no rate limit, and a working server with a broken database is not a lost connection.
3. **The banner has no `role="status"`,** only `aria-live="polite"`: 11 lookups in the tests find a page's own status by that role, and a live region works without it.
4. **Nothing announces the end of the offline state** to a screen reader: the banner just goes, as it does for the eye. If wrong, one hidden sentence is added.
5. **"Try again" on a load error stays on offline:** it only reads, and the query runs by itself when the connection is back.
6. **No screenshot baselines** (the spec's 1.4 point 7).
7. **What the spec's review asked** (4.3 points 1 and 2): "New list" in a template's row is off like the other openers of that form, the links between the login pages stay on, and "Open" after Save as template stays on, since it only moves.

8. **A pop-up that opens upward in a very low window** (a menu, a select's options) may reach under the banner's 40 px: Base UI keeps it inside the window, not under the banner. No such case at 320 × 568 or 1280 × 720, so nothing was added for it.
9. **On the app's first load of Templates, "New template" comes with the page,** not before it: the page draws the button, so the header has none while the page's chunk loads (it had a disabled one, then the real one). Moves between pages do not change, since the old page stays. If wrong, the title row needs a placeholder of its own.
10. **Offline a list's name keeps its full opacity** and only loses its dotted underline, the hint that it can be edited: it is the page's title and not only a control, and half of it would be hard to read. If wrong, one class is added.
11. **A quantity left offline keeps its step after the connection is back,** with the typed number: nothing is sent by itself ([NET-1.3](../../requirements/NET-connectivity.md#net-1)). Done saves it, and so does focusing and leaving the field. What it costs: until then the bar shows the quantity and not the add field. If wrong, the step closes on reconnect and the number is dropped.
12. **"Add «name»" after a search that finds nothing is off too** (task 5): it opens the same form as "Add product", though 2.3 does not name it.
13. **A plain field takes half opacity when off** (task 5): the currency's select is the first field that is turned off. The look is in the fields' shared style (`fieldControl`), not on the screen.
14. **When a window closes and nothing can take the focus, the page takes it** (task 5's review): one small part, `FocusFallback`, in the form window and the confirmation dialog, not a check in each of the windows. It also covers an opener that is gone for another reason. If wrong, a case is found where the page should not have the focus, and that window names its own target.
15. **The browser does not forget a stored batch by itself** (task 6's review): the plan asked for it, so that unticking would not bring "The products were added." back. The page already resets the failed add at every tick, which takes the line away for good, so the extra code changed nothing and is gone. If wrong, the line comes back after a tick and an untick, which a test of the page checks.

## 4.2 Deviations

1. **`e2e/tests/offline.spec.ts` started in task 2,** not in task 7: its first case measures the boxes of 2.2 point 5, which a component test cannot (jsdom has no layout). Task 7 extends it.

## 4.3 Findings

### The spec's review (Sonnet, before the build)

1. ✅ **Three rules of 2.3 could be read two ways:** which "Log in" and "Create account" links, "New list" in a template's row, and the toast's "Open", which the spec called an Undo. Settled in 2.3 points 2, 3 and 6.
2. ✅ **"Add product" and Save in a category's and a unit's form** were in no table and no task, though 1.4 point 1 and [NET-1.2](../../requirements/NET-connectivity.md#net-1) turn them off. Added to 2.3 point 6 and task 5.
3. ✅ **"The removal's window" of a product** does not exist: the form removes at once and offers Undo. Corrected in 2.3 point 6.
4. ✅ **Two of [OP-173](https://github.com/luiki-dev/szop/issues/526)'s parts left a choice open:** which ID scopes a product's save, and where the batch's IDs come from. Settled in 2.4 point 5.
5. ✅ **The manager runs a setup that returns no cleanup again for every subscriber.** Written into 2.1 point 4.
6. ✖️ **"The registration pages' mutations pause offline and are sent later"**, against [NET-1.3](../../requirements/NET-connectivity.md#net-1): not so. The lines named are `useQuery`; the forms call `api/auth.ts` directly, and `useMutation` is not used in `registration/`.
7. ✖️ **An add and its removal that both fail put the item back** until the next load of the list, though it may never have been stored. Expected: the list shows what the server holds. Left as it is: after a failed removal nobody knows whether the server has the item, the removal's own message says it failed, and the list is loaded again as soon as there is a connection.

### Found while building

8. ✅ **`shell.spec.ts`, "a toast is centered on the content column", failed now and then** (once in task 1's run, on a desktop Chromium). Expected: a test fails only when the app is wrong ([`testing.md`](../../development/testing.md)). The test fakes an account's session, so the shell also asks `/api/import`; the real server answers 401 [Unauthorized] and the app goes to `/login?ended`. When that came between opening the menu and pressing Log out, the button was gone. Shown by holding that answer back until the menu was open: it failed the same way, and passed with the request answered by the test, which is the fix (task 2's commit).
9. ✅ **The New template window closed by itself and lost the typed name** when a list of templates that had failed to load loaded after all, or the other way round (task 3's review). Expected: an open form's window stays until the user closes it or it succeeds. The page drew the button at different places of its two returns, so React made a new one. On a desktop it came with task 3, on a phone it was there before. Both have a key now, with a test for each (`415178cb`).
10. ✅ **`shell/header-slot.ts` said that a page's button is not in the header after a failed load** (task 3's review), untrue since task 3. Expected: a file's summary is corrected with the change that makes it untrue. Corrected in `415178cb`.
11. ✅ **The `RouteError` row of `visual-design.md` did not know the offline text** (task 3's review). Expected: the document is updated with the design system. Corrected in `415178cb`, not left to task 8.
12. ✅ **Two older tests expected a write to be on offline:** the selection's Delete (`archive.test.tsx`) and the catalog browser's Add, which an end-to-end test pressed offline and then waited for "Not saved". Expected now: both are off ([NET-1.2](../../requirements/NET-connectivity.md#net-1), 2.3 point 6). Both tests check that; the "Not saved" message is still covered by the lost-answer tests (task 4).
13. ✅ **A list's name turned read only in the middle of a word** (task 4's review): focused offline, typed after the connection came back, then lost again. Expected: typing stays on (2.3 point 5). The code counted only a focus that began online; it now counts typing too. Fixed in `a61d6d03`.
14. ✅ **This log said something that cannot happen** (task 4's review): 4.1 point 11 let "the next add" replace a quantity left offline, but the add field is not there while the quantity is. Corrected in `a61d6d03`.
15. ✅ **The mutation run would have reported class names again** (task 4's review): the comments that leave them out no longer stood above their lines in `NewListLink`. Expected: a change keeps them in place ([`testing.md`](../../development/testing.md#mutation-testing)). Fixed in `a61d6d03`.
16. ✅ **No test failed when "New list" still moved offline** (task 4's review): the sweep reads only that the link says it is off. A test now presses it; it fails without the guard. Added in `a61d6d03`.
17. ✅ **The verification page could no longer be rendered to a string,** which one test does (task 5): `useOnline` gave React no server snapshot. Added to the hook.
18. ✅ **An offline Firefox answered the connection's check from its own cache** (found by task 7's end-to-end test, which was written early). Expected: offline shows the banner until the server answers ([NET-1.1](../../requirements/NET-connectivity.md#net-1)). Once a check had been answered, the next one got that stored answer without a connection, so the banner went away or never came. The check now asks past the cache (`cache: "no-store"`), with a unit test; the end-to-end test passes on all three projects.
19. ✅ **No test failed when the templates' Delete window sent offline** (task 5's review). Expected: the sweep opens each screen with its windows (2.5 point 2). It has a row for that window now.
20. ✅ **Cancel offline lost the focus when the button that opened the window was off** (task 5's review: Add product; the same for the selections' Delete, New template, Change password, Delete account and Delete my data). Expected: a keyboard or a screen reader goes on from the same place, as `catalog-page.tsx` says for its own buttons. The window gave the focus to a disabled button, which takes none, so the next Tab began at the top of the page. The page's `<main>` takes it now, with a test for four of the windows (4.1 point 14).
21. ✅ **The currency's look when off was written on the screen** (task 5's review). Expected: a screen writes no look of its own (`visual-design.md`, section 6). Moved to the fields' shared style (4.1 point 13).
22. ✅ **Part of [OP-135](https://github.com/luiki-dev/szop/issues/400) no longer happened** (task 6): an add and a tick of the same item, both failing, already left the list without it, since a failed add drops the changes that wait behind it. The test for it passed before the code changed and stays as a guard. The new rule of 2.4 point 1 is tested by a tick that fails after its item left the list another way.
23. ✅ **A case of the plan had no test** (task 6's review): an offer saved after the add bar is gone still gives the item its category, unit and price ([ITM-3.2](../../requirements/ITM-list-items.md#itm-3)). Only the opposite case was tested, an item taken off meanwhile, so code that never changed the item would have passed. The case is in `add-bar.test.tsx` now and fails without the code. Fixed in `6d7445fc`.
24. ✅ **Two summaries and comments did not match the code or the format** (task 6's review): `app-shell.tsx` said every change being saved holds the screen, and since this task a sort does not. Expected: a summary is corrected with the change (`file-summaries.md`). Three lines were also longer than 80 characters. Fixed in `6d7445fc`.
25. ✅ **Three pieces of code had no test** (task 6's review): the product's ID that the product form and Edit item give their saves, without which two saves of one product could overtake each other, and the forgetting of a stored batch. The first two have a test each, which fails without the ID; the third was not needed and is gone (4.1 point 15). Fixed in `6d7445fc`.
