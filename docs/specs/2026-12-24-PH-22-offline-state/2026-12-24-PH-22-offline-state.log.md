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
