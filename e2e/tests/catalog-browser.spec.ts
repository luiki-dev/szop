// What is tested: the catalog browser (/lists/:id/add) in a real browser, on
// a phone and a desktop size: ticking products, the browser's Back, adding in
// one batch and the order on the list; and what only a real browser shows:
// leaving by Back, going offline, the size of the rows.
//
// Cases:
// - ITM-5.1 to ITM-5.3, ITM-5.5, ITM-5.6, LST-1.10: the walk on a phone and on
//   a desktop: tick five products in two categories, a collapse and a search
//   keep the ticks, Back asks, adding shows them in order and Back from the
//   list does not return to the browser
// - ITM-5.4: a name on the list and one in the haul are marked and cannot be
//   ticked
// - ITM-5.6: 3 ticks leave by Back without a question, 4 ask
// - ITM-5.2: offline the message shows and the ticks stay; online the next
//   press adds them
// - ITM-5.3: a lost answer: the server holds the batch, the page marks the
//   products as on the list; a repeat press sends the same IDs, so each
//   product is stored once

import { expectAccessible } from "../support/accessibility.ts";
import { addItem, guestList } from "../support/list.ts";
import { expect, test } from "../support/test.ts";
import { written } from "../support/written.ts";

type Page = import("@playwright/test").Page;

const batchRequest = /\/items\/batch$/;
const itemRequest = /\/items\/[^/]+$/;

const addField = (page: Page) =>
  page.getByRole("combobox", { name: "Add an item to Weekend groceries" });
const itemNames = (page: Page) => page.locator("button[data-item-id]");
const product = (page: Page, name: string) =>
  page.getByRole("checkbox", { name: new RegExp(`^${name}`) });
const category = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name}`) });
const leaveQuestion = (page: Page) =>
  page.getByRole("alertdialog", { name: "Leave without adding?" });

// From the list, through the catalog button, with the categories opened that
// the products below stand in.
async function openBrowser(page: Page) {
  await page.getByRole("link", { name: "Add from the catalog" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}\/add$/);
  await expect(
    page.getByRole("heading", { name: "Add to Weekend groceries" }),
  ).toBeVisible();
}

async function openCategories(page: Page) {
  for (const name of ["Fruit & vegetables", "Fresh fruit", "Bakery", "Bread"]) {
    await category(page, name).click();
    await expect(category(page, name)).toHaveAttribute("aria-expanded", "true");
  }
}

for (const size of [
  { name: "phone", width: 390, height: 700 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  test(`ITM-5.1 to ITM-5.3, ITM-5.5, ITM-5.6, LST-1.10: the walk of the catalog browser on a ${size.name}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    // The page before the list, which Back from the list must reach.
    await page.goto("/");
    await guestList(page);
    await openBrowser(page);
    await openCategories(page);

    // Five products in two categories; Wholegrain bread is unticked and
    // ticked again, so it was ticked last.
    for (const name of [
      "Wholegrain bread",
      "Apples",
      "Rye bread",
      "Bananas",
      "Pears",
    ]) {
      await product(page, name).click();
    }
    await product(page, "Wholegrain bread").click();
    await expect(product(page, "Wholegrain bread")).not.toBeChecked();
    await product(page, "Wholegrain bread").click();
    await expect(product(page, "Wholegrain bread")).toBeChecked();
    await expect(page.getByText("5 selected")).toBeVisible();
    const add = page.getByRole("button", { name: "Add 5 items" });
    // The first build had no button on a desktop.
    await expect(add).toBeVisible();
    await expect(add).toBeInViewport();

    // ITM-5.2: every row's tap target (its label) is at least 48 px tall;
    // axe finds nothing.
    for (const row of await page.locator("li[data-product-id] > *").all()) {
      const box = await row.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(48);
    }
    await expectAccessible(page);

    // A collapse and a search keep the ticks.
    await category(page, "Fresh fruit").click();
    await expect(category(page, "Fresh fruit")).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await expect(page.getByText("3 selected")).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Search the catalog" });
    await search.fill("cheese");
    await expect(page.getByText(/products · 5 selected/)).toBeVisible();
    await expect(add).toBeVisible();
    await search.clear();
    await expect(add).toBeVisible();
    await category(page, "Fresh fruit").click();
    await expect(product(page, "Apples")).toBeChecked();

    // The browser's Back asks; Cancel stays with the ticks.
    await page.goBack();
    const question = leaveQuestion(page);
    await expect(question).toBeVisible();
    await expect(question).toContainText("5 products are selected");
    await expectAccessible(page);
    await question.getByRole("button", { name: "Cancel" }).click();
    await expect(question).toBeHidden();
    await expect(page).toHaveURL(/\/add$/);
    await expect(product(page, "Apples")).toBeChecked();
    await expect(add).toBeVisible();

    // Adding never asks, and returns to the list.
    const stored = written(page, "POST", batchRequest);
    await add.click();
    await stored;
    await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
    // Sorted by category: the categories' order, then the names.
    const sorted = [
      /^Apples/,
      /^Bananas/,
      /^Pears/,
      /^Rye bread/,
      /^Wholegrain bread/,
    ];
    await expect(itemNames(page)).toHaveText(sorted);
    await page.reload();
    await expect(itemNames(page)).toHaveText(sorted);

    // Sorting off shows the order of ticking: the item unticked and ticked
    // again is last.
    await page.getByRole("button", { name: "List actions" }).click();
    const sorting = written(page, "PATCH", /\/lists\/[^/]+$/);
    await page
      .getByRole("menuitemcheckbox", { name: "Sort by category" })
      .click();
    await sorting;
    await expect(itemNames(page)).toHaveText([
      /^Apples/,
      /^Rye bread/,
      /^Bananas/,
      /^Pears/,
      /^Wholegrain bread/,
    ]);

    // Back from the list does not return to the browser.
    await page.goBack();
    await expect(page).toHaveURL("/");
  });
}

test("ITM-5.4: a name on the list and one in the haul are marked and cannot be ticked", async ({
  page,
}) => {
  await guestList(page);
  await addItem(addField(page), "apples");
  await addItem(addField(page), "bananas");
  const checkedOff = written(page, "PATCH", itemRequest);
  await page.getByRole("checkbox", { name: "Bananas" }).click();
  await expect(page.getByText("1 of 2 items")).toBeVisible();
  await checkedOff;

  await openBrowser(page);
  await category(page, "Fruit & vegetables").click();
  await category(page, "Fresh fruit").click();
  const rows = page.locator("li[data-product-id]");
  await expect(rows.filter({ hasText: "Apples" })).toContainText("On the list");
  await expect(rows.filter({ hasText: "Bananas" })).toContainText(
    "In the haul",
  );
  await expect(product(page, "Apples")).toHaveCount(0);
  await expect(product(page, "Bananas")).toHaveCount(0);
  await expect(product(page, "Pears")).toBeVisible();
  await expect(page.getByRole("button", { name: "Add items" })).toBeDisabled();
  await expectAccessible(page);
});

test("ITM-5.6: 3 ticks leave by Back without a question, 4 ask", async ({
  page,
}) => {
  await guestList(page);
  await openBrowser(page);
  await openCategories(page);
  for (const name of ["Apples", "Bananas", "Pears"]) {
    await product(page, name).click();
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await expect(leaveQuestion(page)).toHaveCount(0);

  // Leaving cleared the ticks: the next visit starts with none.
  await openBrowser(page);
  await openCategories(page);
  await expect(product(page, "Apples")).not.toBeChecked();
  for (const name of ["Apples", "Bananas", "Pears", "Rye bread"]) {
    await product(page, name).click();
  }
  await page.goBack();
  await expect(leaveQuestion(page)).toBeVisible();
  await expect(page).toHaveURL(/\/add$/);
  await leaveQuestion(page).getByRole("button", { name: "Leave" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await expect(itemNames(page)).toHaveCount(0);
});

test("ITM-5.2: offline the message shows and the ticks stay; online the next press adds them", async ({
  context,
  page,
}) => {
  await guestList(page);
  await openBrowser(page);
  await openCategories(page);
  await product(page, "Apples").click();
  await product(page, "Rye bread").click();

  await context.setOffline(true);
  await page.getByRole("button", { name: "Add 2 items" }).click();
  await expect(
    page.getByRole("alert").filter({ hasText: "Not saved." }),
  ).toHaveText("Not saved. Check your connection and try again.");
  await expect(page).toHaveURL(/\/add$/);
  await expect(product(page, "Apples")).toBeChecked();
  await expect(product(page, "Rye bread")).toBeChecked();

  await context.setOffline(false);
  const stored = written(page, "POST", batchRequest);
  await page.getByRole("button", { name: "Add 2 items" }).click();
  await stored;
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await page.reload();
  await expect(itemNames(page)).toHaveText([/^Apples/, /^Rye bread/]);
});

// Two products ticked in the browser, the batch's address watched.
async function tickTwo(page: Page) {
  await guestList(page);
  await openBrowser(page);
  await openCategories(page);
  await product(page, "Apples").click();
  await product(page, "Rye bread").click();
}

const listRequest = /\/api\/lists\/[0-9a-f-]{36}$/;
const lostMessage = "Not saved. Check your connection and try again.";

test("ITM-5.3: a lost answer leaves the batch stored once; the page shows it as on the list", async ({
  page,
}) => {
  await tickTwo(page);
  // The server stores the batch; the page never hears.
  await page.route(batchRequest, async (route) => {
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("button", { name: "Add 2 items" }).click();

  // The list is asked again, and the message goes with the ticks: both names
  // are taken, the ticks are gone.
  const rows = page.locator("li[data-product-id]");
  await expect(rows.filter({ hasText: "Apples" })).toContainText("On the list");
  await expect(rows.filter({ hasText: "Rye bread" })).toContainText(
    "On the list",
  );
  await expect(page.getByRole("button", { name: "Add items" })).toBeDisabled();
  await page.unroute(batchRequest);
  await page.goto(page.url().replace(/\/add$/, ""));
  await expect(itemNames(page)).toHaveText([/^Apples/, /^Rye bread/]);
});

test("ITM-5.3: a press repeated after a lost answer sends the same IDs, so each product is stored once", async ({
  page,
}) => {
  await tickTwo(page);
  // The list's refetch after the failure never answers, so the ticks stay.
  await page.route(listRequest, () => undefined);
  await page.route(batchRequest, async (route) => {
    await route.fetch();
    await route.abort();
  });
  await page.getByRole("button", { name: "Add 2 items" }).click();
  await expect(page.getByRole("alert")).toHaveText(lostMessage);
  await expect(product(page, "Apples")).toBeChecked();
  await expect(product(page, "Rye bread")).toBeChecked();

  await page.unroute(batchRequest);
  const stored = written(page, "POST", batchRequest);
  await page.getByRole("button", { name: "Add 2 items" }).click();
  await stored;
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await page.unroute(listRequest);
  await page.reload();
  await expect(itemNames(page)).toHaveText([/^Apples/, /^Rye bread/]);
});
