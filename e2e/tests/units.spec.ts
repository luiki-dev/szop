// What is tested: the Units page in a real browser, as a guest: adding,
// renaming, using and deleting a unit.
//
// Cases:
// - UNT-1.2, UNT-1.3, UNT-1.5, UNT-1.6, UNT-1.7: a guest adds a unit with a
//   step, renames it, gives it to a product, meets a taken name, deletes it
//   and sees the item keep its label; axe finds nothing on the form and the
//   dialog

import { expectAccessible } from "../support/accessibility.ts";
import { addItem, guestList } from "../support/list.ts";
import { openMenu } from "../support/menu.ts";
import { expect, test } from "../support/test.ts";

test("UNT-1.2, UNT-1.3, UNT-1.5, UNT-1.6, UNT-1.7: a guest adds a unit with a step, renames it, gives it to a product, meets a taken name, deletes it and sees the item keep its label", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Units" }).click();
  const form = page.getByRole("dialog", { name: "Add unit" });

  await page.getByRole("button", { name: "Add unit" }).click();
  await form.getByLabel("Name").fill("box");
  await form.getByLabel("Step").fill("6");
  await expectAccessible(page);
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole("button", { name: /^box/ })).toContainText(
    "step 6 · 0 products",
  );

  // A taken name is refused under the field, whatever the letter case.
  await page.getByRole("button", { name: "Add unit" }).click();
  await form.getByLabel("Name").fill("BOX");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(
    form.getByText("A unit named box already exists."),
  ).toBeVisible();
  await form.getByRole("button", { name: "Cancel" }).click();

  const edit = page.getByRole("dialog", { name: "Edit unit" });
  await page.getByRole("button", { name: /^box/ }).click();
  await edit.getByLabel("Name").fill("crate");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toBeHidden();

  // A product takes the unit, and an item of it on a list.
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Add product" }).click();
  const product = page.getByRole("dialog", { name: "Add product" });
  await product.getByLabel("Name").fill("Tea");
  await product
    .getByRole("combobox", { name: /^Unit/ })
    .selectOption({ label: "crate" });
  await product.getByRole("button", { name: "Save" }).click();
  await expect(product).toBeHidden();
  await guestList(page);
  const list = page.url();
  await addItem(
    page.getByRole("combobox", { name: "Add an item to Weekend groceries" }),
    "Tea",
  );
  // The unit shows beside a quantity.
  await page.getByRole("button", { name: /Tea/ }).click();
  const sheet = page.getByRole("dialog", { name: "Edit item" });
  await sheet.getByRole("textbox", { name: "Quantity" }).fill("2");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("button", { name: /Tea/ })).toContainText(
    "2 crate",
  );

  // Delete: the dialog counts the product, and the item keeps the label.
  await page.goto("/units");
  await expect(page.getByRole("button", { name: /^crate/ })).toContainText(
    "1 product",
  );
  await page.getByRole("button", { name: /^crate/ }).click();
  await edit.getByRole("button", { name: "Delete unit" }).click();
  const dialog = page.getByRole("alertdialog");
  await expect(dialog).toContainText(
    "1 catalog product will have no unit. Items on your lists keep “crate” as their label. This can't be undone.",
  );
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /^crate/ })).toHaveCount(0);
  await page.goto(list);
  await expect(page.getByRole("button", { name: /Tea/ })).toContainText(
    "2 crate",
  );
});
