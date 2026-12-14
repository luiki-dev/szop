// What is tested: adding, editing and removing catalog products in a real
// browser, as a guest with no list.
//
// Cases:
// - PRD-1.1, PRD-1.2, PRD-1.3: a guest without a list adds a product with a
//   price, edits it, removes it and undoes; axe finds nothing on the form
// - PRD-1.1: on a desktop, Add product in the header adds a product and shows
//   its row
// - PRD-1.2: closing Edit product gives the focus back to the row, with a ring
//   only when it was opened from the keyboard

import { expectAccessible } from "../support/accessibility.ts";
import { expect, test } from "../support/test.ts";

test.use({ viewport: { width: 390, height: 700 } });

test("PRD-1.1, PRD-1.2, PRD-1.3: a guest without a list adds a product with a price, edits it, removes it and undoes", async ({
  page,
}) => {
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Add product" }).click();
  const dialog = page.getByRole("dialog", { name: "Add product" });
  await dialog.getByLabel("Name").fill("Oat drink");
  await dialog.getByLabel("Price per unit").fill("1.29");
  await expectAccessible(page);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);

  const row = page.getByRole("button", { name: "Oat drink, €1.29" });
  await expect(row).toBeVisible();

  await row.click();
  const edit = page.getByRole("dialog", { name: "Edit product" });
  await edit.getByLabel("Price per unit").fill("1.49");
  await edit.getByRole("button", { name: "Save" }).click();
  await expect(edit).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Oat drink, €1.49" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Oat drink, €1.49" }).click();
  await page.getByRole("button", { name: "Remove product" }).click();
  await expect(
    page.getByText("Oat drink was removed from the catalog.").first(),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /^Oat drink/ })).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(
    page.getByRole("button", { name: "Oat drink, €1.49" }),
  ).toBeVisible();
});

test("PRD-1.2: closing Edit product gives the focus back to the row, with a ring only when it was opened from the keyboard", async ({
  page,
}) => {
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Add product" }).click();
  const add = page.getByRole("dialog", { name: "Add product" });
  await add.getByLabel("Name").fill("Oat drink");
  await add.getByRole("button", { name: "Save" }).click();

  const row = page.getByRole("button", { name: "Oat drink" });
  const dialog = page.getByRole("dialog", { name: "Edit product" });

  await row.click();
  await dialog.getByLabel("Price per unit").fill("1.29");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  const saved = page.getByRole("button", { name: "Oat drink, €1.29" });
  await expect(saved).toBeFocused();
  expect(
    await saved.evaluate((el) => el.matches(":focus-visible")),
    "opened by a click, saved",
  ).toBe(false);

  await saved.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(saved).toBeFocused();
  expect(
    await saved.evaluate((el) => el.matches(":focus-visible")),
    "opened from the keyboard",
  ).toBe(true);
});

test.describe("on a desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("PRD-1.1: Add product in the header adds a product and shows its row", async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, "the header button is a desktop's");
    await page.goto("/catalog");
    // The header row is the heading's parent: the button stands beside it.
    await page
      .getByRole("heading", { level: 1, name: "Catalog" })
      .locator("..")
      .getByRole("button", { name: "Add product" })
      .click();
    const dialog = page.getByRole("dialog", { name: "Add product" });
    await dialog.getByLabel("Name").fill("Oat drink");
    await dialog.getByRole("button", { name: "Save" }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Oat drink" })).toBeVisible();
  });
});
