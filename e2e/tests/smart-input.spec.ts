// What is tested: the list's add field in a real browser, on a phone and a
// desktop: typing at once after Create, the suggestions, the quantity step,
// the duplicate question, "Save to catalog", two tabs that increase together,
// and editing an item from the haul.
//
// Cases:
// - LST-1.10: a new list takes the typing at once, and Back and a reload do
//   not take the focus
// - ITM-2.1, ITM-2.2, ITM-2.5, ITM-4.1, ITM-4.2, ITM-3.1, ITM-3.2: the add
//   field journey on a phone and on a desktop
// - ITM-4.3: two tabs press Increase at the same moment and both count
// - ITM-4.3: a double click (a double tap on a phone) on Increase counts
//   twice, opens no item's window and keeps the focus in the field
// - ITM-6.2, ITM-6.4, ITM-6.6: an item of the haul is edited from the drawer
//   and its catalog price is updated

import { expectAccessible } from "../support/accessibility.ts";
import { addItem, guestList, listWith } from "../support/list.ts";
import { expect, test } from "../support/test.ts";

type BrowserContext = import("@playwright/test").BrowserContext;
type Page = import("@playwright/test").Page;
type Response = import("@playwright/test").Response;

const addField = (page: Page) =>
  page.getByRole("combobox", { name: "Add an item to Weekend groceries" });

const increaseRequest = /\/increase$/;
const itemRequest = /\/items\/[^/]+$/;

// Resolves when `count` writes of this kind have succeeded. Start it before the
// action that sends them: a reload or a second tab must not outrun a write.
function written(page: Page, method: string, path: RegExp, count = 1) {
  return new Promise<void>((resolve) => {
    let seen = 0;
    const onResponse = (response: Response) => {
      if (
        response.request().method() === method &&
        path.test(new URL(response.url()).pathname) &&
        response.ok() &&
        ++seen === count
      ) {
        page.off("response", onResponse);
        resolve();
      }
    };
    page.on("response", onResponse);
  });
}

test("LST-1.10: a new list takes the typing at once, and Back and a reload do not take the focus", async ({
  page,
}) => {
  // Back must lead to a page of the app, so the journey starts on the lists.
  await page.goto("/");
  await page.getByRole("link", { name: "New list" }).click();
  const name = page.getByRole("textbox", { name: "List name" });
  await name.fill("Weekend groceries");
  await name.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  const list = page.url();

  // No click: the field takes the focus when the list is drawn, and the keys
  // go to it.
  await expect(addField(page)).toBeFocused();
  await page.keyboard.type("Oat");
  await expect(addField(page)).toHaveValue("Oat");
  await expect(addField(page)).toBeFocused();

  await page.goBack();
  await expect(page).toHaveURL("/");
  // The address changes before the screen does: wait for the lists to draw.
  await expect(page.getByRole("link", { name: "New list" })).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(list);
  await expect(addField(page)).toBeVisible();
  await expect(addField(page)).not.toBeFocused();

  await page.reload();
  await expect(addField(page)).toBeVisible();
  await expect(addField(page)).not.toBeFocused();
});

for (const size of [
  { name: "phone", width: 390, height: 700 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  test(`ITM-2.1, ITM-2.2, ITM-2.5, ITM-4.1, ITM-4.2, ITM-3.1, ITM-3.2: the add field journey on a ${size.name}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await guestList(page);
    const add = addField(page);
    const rows = page.getByRole("main").getByRole("listitem");

    // Suggestions: a pick adds the product and asks for its quantity.
    await add.click();
    await add.fill("milk");
    const suggestions = page.getByRole("listbox", { name: "Suggestions" });
    await expect(suggestions).toBeVisible();
    await expectAccessible(page);
    await suggestions
      .getByRole("option", { name: "Milk Dairy & eggs › Milk l", exact: true })
      .click();
    const quantity = page.getByRole("textbox", {
      name: "Quantity of Milk (optional)",
    });
    await expect(quantity).toBeFocused();
    await quantity.fill("2");
    const quantitySaved = written(page, "PATCH", itemRequest);
    await quantity.press("Enter");
    await quantitySaved;
    await expect(add).toBeFocused();
    await expect(add).toHaveValue("");
    await expect(page.getByRole("button", { name: /^Milk/ })).toContainText(
      "2 l",
    );

    // The same name again asks first; Increase adds one step.
    await add.fill("milk");
    await add.press("Enter");
    const question = page.getByRole("alert").filter({ hasText: "Milk" });
    await expect(question).toHaveText("Milk is already on the list (2 l).");
    await expect(rows).toHaveCount(1);
    await expectAccessible(page);
    const increased = written(page, "POST", increaseRequest);
    await page.getByRole("button", { name: "Increase to 3 l" }).click();
    await increased;
    await expect(question).toHaveCount(0);
    await expect(add).toBeFocused();
    await expect(add).toHaveValue("");
    await expect(page.getByRole("button", { name: /^Milk/ })).toContainText(
      "3 l",
    );
    await expect(rows).toHaveCount(1);

    // An unknown name is added as typed, and offered for the catalog.
    await add.fill("Birthday candles");
    await add.press("Enter");
    await expect(rows).toHaveCount(2);
    const offer = page.getByRole("alert").filter({ hasText: "catalog" });
    await expect(offer).toHaveText("Birthday candles isn't in your catalog.");
    await expect(add).toBeFocused();
    await expectAccessible(page);
    await page.getByRole("button", { name: "Save to catalog" }).click();
    const form = page.getByRole("dialog", { name: "Add product" });
    await expect(form.getByLabel("Name")).toHaveValue("Birthday candles");
    await expectAccessible(page);
    const productSaved = written(page, "POST", /\/catalog\/products$/);
    await form.getByRole("button", { name: "Save" }).click();
    await expect(form).toBeHidden();
    await expect(offer).toHaveCount(0);
    await productSaved;

    // The saved product is suggested at once, and after a reload.
    await add.fill("birthday");
    await expect(
      page
        .getByRole("listbox", { name: "Suggestions" })
        .getByRole("option", { name: /^Birthday candles/ }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: /^Milk/ })).toContainText(
      "3 l",
    );
    await expect(rows).toHaveCount(2);
    await add.fill("birthday");
    await expect(
      page
        .getByRole("listbox", { name: "Suggestions" })
        .getByRole("option", { name: /^Birthday candles/ }),
    ).toBeVisible();
  });
}

// A list holding Milk at 2 l, opened in two tabs of one guest, each with the
// duplicate question about it open.
async function twoTabsAskingAboutMilk(context: BrowserContext, page: Page) {
  await guestList(page);
  const add = addField(page);
  await add.fill("milk");
  await add.press("Enter");
  const quantity = page.getByRole("textbox", {
    name: "Quantity of Milk (optional)",
  });
  await quantity.fill("2");
  const quantitySaved = written(page, "PATCH", itemRequest);
  await quantity.press("Enter");
  await quantitySaved;
  await expect(page.getByRole("button", { name: /^Milk/ })).toContainText(
    "2 l",
  );
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole("button", { name: /^Milk/ })).toContainText(
    "2 l",
  );
  for (const tab of [page, other]) {
    await addField(tab).fill("milk");
    await addField(tab).press("Enter");
    await expect(
      tab.getByRole("button", { name: "Increase to 3 l" }),
    ).toBeVisible();
  }
  return other;
}

test("ITM-4.3: two tabs press Increase at the same moment and both count", async ({
  context,
  page,
}) => {
  const other = await twoTabsAskingAboutMilk(context, page);

  await Promise.all(
    [page, other].map(async (tab) => {
      const increased = written(tab, "POST", increaseRequest);
      await tab.getByRole("button", { name: "Increase to 3 l" }).click();
      await increased;
    }),
  );

  // Each press is one step on the server's value, so the two make 4 l.
  for (const tab of [page, other]) {
    await tab.reload();
    await expect(tab.getByRole("button", { name: /^Milk/ })).toContainText(
      "4 l",
    );
  }
});

for (const size of [
  { name: "phone", width: 390, height: 700 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  test(`ITM-6.2, ITM-6.4, ITM-6.6: an item of the haul is edited from the drawer and its catalog price is updated on a ${size.name}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await guestList(page);
    const add = addField(page);
    await addItem(add, "milk");
    // The check-off's own PATCH must not satisfy the wait for the edit's.
    const checkedOff = written(page, "PATCH", itemRequest);
    await page.getByRole("checkbox", { name: "Milk" }).click();
    await expect(page.getByText("1 of 1 items")).toBeVisible();
    await checkedOff;

    // A tap on the haul's row opens the same edit over the open drawer.
    await page.getByRole("button", { name: /^The haul/ }).click();
    const drawer = page.getByRole("dialog", { name: "The haul" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("button", { name: /^Milk/ }).click();
    const edit = page.getByRole("dialog", { name: "Edit item" });
    await expect(edit).toBeVisible();
    const update = edit.getByRole("checkbox", { name: "Update catalog price" });
    // The price equals the catalog's, which holds none: nothing to update.
    await expect(update).toBeDisabled();
    await expect(edit.getByText("Same as in the catalog")).toBeVisible();

    await edit.getByLabel("Price per unit").fill("1,49");
    await expect(update).toBeEnabled();
    await expect(update).not.toBeChecked();
    await expect(edit.getByText("no price / l → €1.49 / l")).toBeVisible();
    await update.click();
    await expect(update).toBeChecked();
    await expectAccessible(page);
    const itemUpdated = written(page, "PATCH", itemRequest);
    const productUpdated = written(
      page,
      "PATCH",
      /\/catalog\/products\/[^/]+$/,
    );
    await edit.getByRole("button", { name: "Save" }).click();

    // Closing returns to the drawer, and the item stays in the haul.
    await expect(edit).toBeHidden();
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("button", { name: /^Milk/ })).toContainText(
      "€1.49",
    );
    await expect(drawer.getByRole("button", { name: /^Milk/ })).toBeFocused();
    await Promise.all([itemUpdated, productUpdated]);

    // The server holds both: the item's price and the product's.
    await page.reload();
    await page.getByRole("button", { name: /^The haul/ }).click();
    await expect(
      page
        .getByRole("dialog", { name: "The haul" })
        .getByRole("button", { name: /^Milk/ }),
    ).toContainText("€1.49");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "The haul" })).toBeHidden();
    await addField(page).fill("milk");
    await expect(
      page.getByRole("listbox", { name: "Suggestions" }).getByRole("option", {
        name: "Milk Dairy & eggs › Milk €1.49 / l",
        exact: true,
      }),
    ).toBeVisible();
  });
}

for (const size of [
  { name: "phone", width: 390, height: 700 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  test(`ITM-4.3: a double click on Increase counts twice and opens nothing behind it on a ${size.name}`, async ({
    hasTouch,
    page,
  }) => {
    await page.setViewportSize(size);
    // A list that fills the screen, so a row stands behind the question.
    const add = await listWith(page, 20);
    await add.fill("milk");
    await add.press("Enter");
    const quantity = page.getByRole("textbox", {
      name: "Quantity of Milk (optional)",
    });
    await quantity.fill("2");
    const quantitySaved = written(page, "PATCH", itemRequest);
    await quantity.press("Enter");
    await quantitySaved;
    await add.fill("milk");
    await add.press("Enter");
    const increase = page.getByRole("button", { name: "Increase to 3 l" });
    await expect(increase).toBeVisible();

    const increased = written(page, "POST", increaseRequest, 2);
    if (hasTouch) {
      const box = (await increase.boundingBox()) ?? {
        x: 0,
        y: 0,
        width: 0,
        height: 0,
      };
      const x = box.x + box.width / 2;
      const y = box.y + box.height / 2;
      await page.touchscreen.tap(x, y);
      await page.touchscreen.tap(x, y);
    } else await increase.dblclick();
    await increased;

    await expect(
      page.getByRole("alert").filter({ hasText: "Milk" }),
    ).toHaveCount(0);
    await expect(page.getByRole("dialog", { name: "Edit item" })).toHaveCount(
      0,
    );
    await expect(add).toBeFocused();
    await page.reload();
    await expect(page.getByRole("button", { name: /^Milk/ })).toContainText(
      "4 l",
    );
  });
}
