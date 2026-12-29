// What is tested: archiving, unarchiving and duplicating lists in a real
// browser, on a phone and a desktop size.
//
// Cases:
// - LST-3.1, LST-3.2, LST-3.3, LST-4.1, LST-2.1, LST-2.2: a guest archives two
//   lists and undoes it, archives one again, opens it from Archive read-only,
//   duplicates it into an active unchecked list, and unarchives it
// - NFR-2.1: Archive, an archived list and New list from a copy pass axe

import { expectAccessible } from "../support/accessibility.ts";
import { addItem } from "../support/list.ts";
import { openMenu } from "../support/menu.ts";
import { expect, test } from "../support/test.ts";
type Page = import("@playwright/test").Page;

async function newList(page: Page, name: string, items: string[]) {
  await page.goto("/lists/new");
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  const add = page.getByRole("combobox", { name: `Add an item to ${name}` });
  for (const item of items) await addItem(add, item);
}

test("LST-3.1, LST-3.2, LST-3.3, LST-4.1, LST-2.1, LST-2.2: a guest archives, opens, duplicates and unarchives lists", async ({
  page,
  isMobile,
}) => {
  // A long walk with axe runs: slow on Firefox when the machine is busy.
  test.slow();
  await newList(page, "Weekly shop", ["Item 1", "Item 2"]);
  await newList(page, "Party", ["Balloons", "Streamers"]);
  // Leaving the page before the answer would cancel the request.
  const ticked = page.waitForResponse(
    (response) => response.request().method() === "PATCH",
  );
  await page.getByRole("checkbox", { name: "Balloons" }).click();
  await ticked;

  // Two lists archived from Select, and Undo brings them back.
  await page.goto("/");
  const rows = page.getByRole("main").getByRole("listitem");
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("link", { name: /Party/ })).toContainText(
    "2 items · 1 checked",
  );
  await page.getByRole("button", { name: "Select" }).click();
  await page.getByRole("button", { name: "Select all" }).click();
  await page.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText("2 lists archived")).toBeVisible();
  await expect(rows).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(2);

  // One again, from the list's own menu.
  await page.getByRole("link", { name: /Party/ }).click();
  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect(page.getByText("List archived")).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Lists" }),
  ).toBeVisible();
  await expect(rows).toHaveCount(1);

  // It is in Archive, with its date, and opens read-only.
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Archive" }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Archive" }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: /Party/ })).toContainText(
    /Archived \d{1,2} \w{3}/,
  );
  await expectAccessible(page);
  await page.getByRole("link", { name: /Party/ }).click();
  await expect(page.getByText(/Archived .* · read-only/)).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expectAccessible(page);

  // Duplicate: a copy that is active and unchecked.
  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: "Duplicate" }).click();
  await expect(page).toHaveURL(/\/lists\/new\?from=/);
  await expect(
    page.getByText(
      "Copy of «Party»: 2 items, all unchecked, with its settings.",
    ),
  ).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("textbox", { name: "Name" }).fill("Party again");
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("textbox", { name: "List name" })).toHaveValue(
    "Party again",
  );
  await expect(
    page.getByRole("checkbox", { name: "Balloons" }),
  ).not.toBeChecked();
  await page.goto("/");
  await expect(page.getByRole("link", { name: /Party again/ })).toContainText(
    "2 items",
  );
  await expect(
    page.getByRole("link", { name: /Party again/ }),
  ).not.toContainText("checked");

  // Unarchive from the archived list's bar keeps it open and editable.
  const archive = await openMenu(page, isMobile);
  await archive.getByRole("link", { name: "Archive" }).click();
  // Lists has a /Party/ too, so the row is looked for once Archive is shown.
  await expect(
    page.getByRole("heading", { level: 1, name: "Archive" }),
  ).toBeVisible();
  await page.getByRole("link", { name: /Party/ }).click();
  await page.getByRole("button", { name: "Unarchive" }).click();
  await expect(page.getByText("List unarchived")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "List name" })).toHaveValue(
    "Party",
  );
});
