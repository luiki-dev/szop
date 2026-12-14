// What is tested: what the user sees when a list is full.
//
// Cases:
// - LIM-3.1: adding an item to a full list shows the quota's box above the
//   field, and room made lets the add pass

import { expectAccessible } from "../support/accessibility.ts";
import { guestList } from "../support/list.ts";
import { expect, test } from "../support/test.ts";

// The E2E server sets 50 items a list (start-server.ts).
const limit = 50;
const message = `You've reached the limit of ${String(limit)} items on this list. Delete some to make room.`;

test("LIM-3.1: adding an item to a full list shows the quota's box above the field, and room made lets the add pass", async ({
  page,
}, testInfo) => {
  await guestList(page);
  const id = /\/lists\/([0-9a-f-]{36})$/.exec(page.url())?.[1] ?? "";
  // Filled through the API, by the page's own fetch: the same guest session,
  // and the same-origin header the API demands of a write.
  const statuses = await page.evaluate(
    async ([listId, count]) => {
      const out: number[] = [];
      for (let i = 1; i <= Number(count); i++) {
        const answer = await fetch(`/api/lists/${String(listId)}/items`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            id: crypto.randomUUID(),
            name: `Item ${String(i)}`,
          }),
        });
        out.push(answer.status);
      }
      return out;
    },
    [id, limit],
  );
  expect(statuses.every((status) => status === 201)).toBe(true);
  await page.reload();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(limit);

  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  await add.fill("Bananas");
  await add.press("Enter");

  const box = page.getByRole("alert").filter({ hasText: message });
  await expect(box).toBeVisible();
  // The box is above the field, tied to it; the name is back, the focus stays.
  expect(
    await box.evaluate(
      (el, field) =>
        el.compareDocumentPosition(field) & Node.DOCUMENT_POSITION_FOLLOWING,
      await add.elementHandle(),
    ),
  ).toBeTruthy();
  await expect(add).toHaveAttribute(
    "aria-describedby",
    (await box.getAttribute("id")) ?? "",
  );
  await expect(add).toHaveValue("Bananas");
  await expect(add).toBeFocused();
  await expect(page.getByRole("button", { name: /Bananas/ })).toHaveCount(0);

  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme });
    await testInfo.attach(`quota-box-${colorScheme}`, {
      body: await page.screenshot(),
      contentType: "image/png",
    });
  }
  await expectAccessible(page);

  // Make room: remove one item, then the same name is added.
  await page
    .getByRole("button", { name: /Item 1\b/ })
    .first()
    .click();
  await page
    .getByRole("dialog", { name: "Edit item" })
    .getByRole("button", { name: "Remove item" })
    .click();
  await expect(page.getByText("Removed Item 1")).toBeVisible();
  await add.press("Enter");
  await expect(page.getByRole("button", { name: /Bananas/ })).toBeVisible();
  await expect(box).toHaveCount(0);
});
