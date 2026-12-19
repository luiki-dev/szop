# dnd-kit

dnd-kit is a React library for **drag and drop**. It tracks the pointer, the finger or the keyboard, works out over which row a dragged row is, and tells the page where it would land; the page draws the rows and decides what a drop means. Its `sortable` package adds the common case of reordering one list.

## Why Szop uses it

- **Reordering categories by hand** ([CAT-2](../../requirements/CAT-categories.md#cat-2), [PH-27](../../roadmap.md#ph-27-categories)): the order of a store's aisles. A drag that works by mouse, by a long press on a phone and by the keyboard, with what a screen reader says at each step, is a lot of code to write and test alone; dnd-kit brings all three, and the sentences are the page's own.
- **Small and unstyled:** it draws nothing, so the rows stay the house elements, and it injects no `<style>` element, so the Content Security Policy (CSP) stays as it is: its hidden helpers use the style property, which the CSP allows.
- **Rejected:** the browser's own HTML drag and drop, which has no touch and no keyboard; and libraries that draw their own list.

## How the repo uses it

- **Where:** a runtime dependency of `apps/web`, three packages pinned together: `@dnd-kit/core` 6.3.1, `@dnd-kit/sortable` 10.0.0 and `@dnd-kit/utilities` 3.2.2. The newer `@dnd-kit/react` has a different API; these docs and the code are for 6.x.
- **One place:** `apps/web/src/catalog/sortable-level.tsx`, in the catalog's category mode. The handle, the floating row and the dashed slot are house elements in `apps/web/src/components/ui/drag.tsx` ([visual-design.md](../../architecture/visual-design.md)).
- **One context per level:** each open level of the tree has its own `DndContext` and `SortableContext`, so a row can be dropped only among its siblings and never moves to another parent.
- **Sensors:** `MouseSensor` for the mouse; `TouchSensor` with a 250 ms delay and 5 px tolerance, so a finger has to press and hold on the handle and a swipe over the handles still scrolls; `KeyboardSensor` with `sortableKeyboardCoordinates` (Space picks up and drops, the arrows move, Escape puts it back). Not `PointerSensor`: it answers a touch at once, without the long press.
- **The screen reader:** `accessibility.announcements` and `screenReaderInstructions` give the sentences of the mockup ("Picked up Yogurt, position 3 of 5 in Dairy & eggs. …").
- **A drop** sends the level's whole new order to the API (`PUT /api/catalog/categories/order`); the order is written into the cache at once and put back on a failure.
- **Tests:** the unit tests in `sortable-level.test.tsx` drive the keyboard sensor in jsdom; the E2E walk in `e2e/tests/categories.spec.ts` drags with the mouse and the keyboard. It waits for the handle's `aria-pressed="true"`, which dnd-kit sets once a pick-up is ready, before pressing an arrow. No automated test covers the touch long press: it is a hand check on a phone.
