// What is tested: what the user sees when a list is full.
//
// Cases:
// - LIM-3.1: adding an item to a full list shows the quota's box above the
//   field, and room made lets the add pass
// - LIM-1.8: a batch from the catalog browser over the quota adds nothing on
//   a phone and on a desktop; the server's refusal shows, the ticks stay

import { expectAccessible } from "../support/accessibility.ts";
import { guestList } from "../support/list.ts";
import { expect, test } from "../support/test.ts";

type Page = import("@playwright/test").Page;

// The E2E server sets 50 items a list (start-server.ts).
const limit = 50;
const message = `You've reached the limit of ${String(limit)} items on this list. Delete some to make room.`;

// Fills the open list with `count` items through the API, by the page's own
// fetch: the same guest session, and the same-origin header a write demands.
async function fillList(page: Page, count: number) {
  const id = /\/lists\/([0-9a-f-]{36})$/.exec(page.url())?.[1] ?? "";
  const statuses = await page.evaluate(
    async ([listId, total]) => {
      const out: number[] = [];
      for (let i = 1; i <= Number(total); i++) {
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
    [id, count],
  );
  expect(statuses.every((status) => status === 201)).toBe(true);
  await page.reload();
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(count);
}

test("LIM-3.1: adding an item to a full list shows the quota's box above the field, and room made lets the add pass", async ({
  page,
}, testInfo) => {
  await guestList(page);
  await fillList(page, limit);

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

// What the server says of a batch that would pass the limit.
const batchMessage = `Nothing was added. This list has ${String(limit - 2)} items and the limit is ${String(limit)}. Untick some products here.`;

for (const size of [
  { name: "phone", width: 390, height: 700 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  test(`LIM-1.8: a batch from the catalog browser over the quota adds nothing on a ${size.name}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await guestList(page);
    await fillList(page, limit - 2);

    await page.getByRole("link", { name: "Add from the catalog" }).click();
    await page.getByRole("button", { name: /^Fruit & vegetables/ }).click();
    await page.getByRole("button", { name: /^Fresh fruit/ }).click();
    for (const name of ["Apples", "Bananas", "Pears"]) {
      await page
        .getByRole("checkbox", { name: new RegExp(`^${name}`) })
        .click();
    }
    const refused = page.waitForResponse(
      (response) =>
        response.url().endsWith("/items/batch") && response.status() === 409,
    );
    const press = page.getByRole("button", { name: "Add 3 items" });
    await press.click();
    await refused;

    // The server's words, the ticks and the page stay.
    await expect(
      page.getByRole("alert").filter({ hasText: batchMessage }),
    ).toBeVisible();
    await expect(page).toHaveURL(/\/add$/);
    await expect(press).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /^Apples/ })).toBeChecked();
    await expectAccessible(page);

    // Nothing was stored: after a fresh load the list holds what it held.
    await page.goto(page.url().replace(/\/add$/, ""));
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(
      limit - 2,
    );
    await expect(page.getByRole("button", { name: /^Apples/ })).toHaveCount(0);
  });
}
