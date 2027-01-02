// What is tested: the list page in a real browser: adding, editing, checking
// and sorting items, on a phone and a desktop.
//
// Cases:
// - APP-1.8: Tab never leaves the focused row under the add bar and the haul
// - APP-1.8: Tab never leaves the focused row under the pinned bar of the
//   catalog page and of the catalog browser, on a phone, and of the browser on
//   a desktop
// - ITM-2.3, ITM-2.4, APP-1.8: a guest adds items one after another with Enter,
//   and the add bar stays pinned
// - ITM-6.1, APP-3.1: a guest edits an item in the sheet, picks its category,
//   removes it and undoes
// - ITM-7.1, ORD-1.4, ORD-1.6, ORD-1.7, ORD-1.11: a guest checks items into the
//   haul and puts them back from a chip and from the drawer
// - APP-1.8: the list stays put when the keyboard opens for the add bar (#412)
// - ORD-1.8: the haul folds only while the keyboard is open for the add bar
//   (OP-138)
// - ORD-1.8: the first tap after typing opens the drawer from the folded line
// - ITM-2.6: with the keyboard open, a tap on the dimmed list only closes the
//   keyboard, and the list still scrolls
// - ORD-1.3: the collapsed haul keeps its height at the first check
// - ORD-5.1, ORD-5.2, ORD-5.3, APR-2.2, APR-2.3: a guest turns sorting off and
//   on, keeps it after a reload, and moves the checkboxes
// - ITM-2.3, ITM-6.1, ITM-7.1, ITM-5.1, ORD-5.1, ORD-1.6: the list items
//   journey on a phone and on a desktop
// - ORD-1.8: by touch, the first tap after typing opens the drawer from the
//   folded line
// - ITM-2.6: by touch, with the keyboard open, a tap on the dimmed list only
//   closes the keyboard
// - ORD-1.6: dragging the haul's drawer down closes it (#404)
// - ITM-6.1: at 360 px with 200% text the quantity's two buttons stay inside
//   the field and the input is at least 40 px wide
// - ITM-6.1: on a desktop, Tab after Enter opens Edit item stays in the dialog
//   (#405)
// - ITM-6.1: closing Edit item gives the focus back to the item, with a ring
//   only when it was opened from the keyboard (#415)
// - ITM-6.1: when a category change moves the item to another card, closing
//   Edit item still gives the focus back to the item (#415)
// - ITM-6.1: after Remove the focus goes to the page after a tap and to the add
//   bar after the keyboard, never to the body (#415)
// - ITM-6.1: Quantity is as tall as the other fields (#413)
// - ITM-6.1: at 360 px, Quantity and Unit start at the same height and
//   Quantity ends before Unit; at 280 px Unit stands under Quantity
// - ITM-6.1, LST-1.3: on a desktop, the dialogs are centered on the list's
//   column, not the screen (#406)
// - APP-3.1: the toast is centered on the haul, at 75 % of its width on a phone
//   and 60 % on a desktop (#414)
// - ITM-6.1: the category picker keeps its height while searching (#406)
// - ITM-6.1: the category picker over the editor dims the editor and the page
//   once more
// - ITM-6.1: in the category picker only the list of categories scrolls (#417)
// - ITM-8.1, ITM-8.3, LST-5.1, LST-5.2: the haul shows its amounts and the
//   items without a price; Put all back and Undo return only the items put
//   back; axe finds nothing on the open drawer
// - LST-7.2, ITM-1.4: an item's link opens in a new tab and checks nothing

import { expectAccessible } from "../support/accessibility.ts";
import {
  addItem,
  guestList,
  listWith,
  openKeyboard,
  tap,
  touchTap,
} from "../support/list.ts";
import { expect, test } from "../support/test.ts";

type Page = import("@playwright/test").Page;

test.use({ viewport: { width: 390, height: 700 } });

test("APP-1.8: Tab never leaves the focused row under the add bar and the haul", async ({
  page,
  isMobile,
}) => {
  // Firefox ignores scroll-padding when it scrolls a focused element into
  // view; the criterion is a phone's, and the phone project is Chromium.
  test.skip(!isMobile, "APP-1.8 is a phone's criterion");
  await listWith(page, 16);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  await page
    .getByRole("button", { name: /Item 1\b/ })
    .first()
    .focus();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press("Tab");
    const covered = await page.evaluate(() => {
      const focused = document.activeElement;
      const block = document.querySelector("[data-bottom-block]");
      if (!focused || !block || block.contains(focused)) return false;
      return (
        focused.getBoundingClientRect().bottom >
        block.getBoundingClientRect().top + 1
      );
    });
    expect(covered, `Tab ${String(i + 1)}`).toBe(false);
  }
});

// Tabs through the page and checks that no focused element ends under the
// pinned bar. Chromium only: Firefox ignores scroll-padding when it scrolls a
// focused element into view.
async function tabClearOfPinnedBar(page: Page) {
  await expect(page.locator("[data-pinned-bar]")).toBeVisible();
  await page.evaluate(() => {
    (document.activeElement as HTMLElement | null)?.blur();
    window.scrollTo(0, 0);
  });
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press("Tab");
    const covered = await page.evaluate(() => {
      const focused = document.activeElement;
      const bar = document.querySelector("[data-pinned-bar]");
      // After the last element Tab leaves the page: the focus is on body.
      if (!focused || !bar || bar.contains(focused)) return false;
      if (focused === document.body) return false;
      const f = focused.getBoundingClientRect();
      const b = bar.getBoundingClientRect();
      // The desktop's bar is only as wide as its column: the sidebar's
      // links beside it are not under it.
      return f.bottom > b.top + 1 && f.left < b.right && f.right > b.left;
    });
    expect(covered, `Tab ${String(i + 1)}`).toBe(false);
  }
}

test("APP-1.8: Tab never leaves the focused row under the catalog page's bar", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "APP-1.8 is a phone's criterion");
  await page.goto("/catalog");
  await page.getByRole("button", { name: "Expand all" }).click();
  await tabClearOfPinnedBar(page);
});

for (const size of [
  { name: "phone", width: 390, height: 700 },
  { name: "desktop", width: 1280, height: 600 },
]) {
  test(`APP-1.8: Tab never leaves the focused row under the browser's bar on a ${size.name}`, async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "Firefox ignores scroll-padding");
    await page.setViewportSize(size);
    await guestList(page);
    await page.getByRole("link", { name: "Add from the catalog" }).click();
    await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}\/add$/);
    const collapsed = page.locator("button[aria-expanded='false']");
    for (let i = 0; i < 12 && (await collapsed.count()) > 0; i++)
      await collapsed.first().click();
    await tabClearOfPinnedBar(page);
  });
}

test("ITM-2.3, ITM-2.4, APP-1.8: a guest adds items one after another with Enter, and the add bar stays pinned", async ({
  page,
}) => {
  await page.goto("/lists/new");
  const name = page.getByRole("textbox", { name: "Name" });
  await name.fill("Weekend groceries");
  await name.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await expect(page.getByText("Nothing on this list yet")).toBeVisible();

  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  const barBottom = () =>
    add.evaluate(
      (el) => el.closest("[data-bottom-block]")?.getBoundingClientRect().bottom,
    );
  // On an empty list the bar is already at the bottom of the screen; the bar and the haul under it move as one.
  expect(await barBottom()).toBeCloseTo(700, 0);
  await add.fill("Balloons");
  await add.press("Enter");
  await expect(add).toBeFocused();
  await add.pressSequentially("Streamers");
  await add.press("Enter");
  await add.pressSequentially("Confetti");
  await add.press("Enter");

  const card = page.locator("section", {
    has: page.getByRole("heading", { name: "No category" }),
  });
  await expect(card.getByRole("button")).toHaveText([
    /Balloons/,
    /Confetti/,
    /Streamers/,
  ]);
  await expect(card.getByText("3 left")).toBeVisible();
  await expect.poll(barBottom).toBeCloseTo(700, 0);
  await expectAccessible(page);

  for (let i = 1; i <= 20; i++) {
    await add.pressSequentially(`Item ${String(i)}`);
    await add.press("Enter");
  }
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  const bar = await add.evaluate((el) =>
    el.closest("[data-bottom-block]")?.getBoundingClientRect(),
  );
  expect(bar?.bottom).toBeCloseTo(700, 0);
  await page.mouse.wheel(0, 400);
  await expect
    .poll(
      async () =>
        (
          await add.evaluate((el) =>
            el.closest("[data-bottom-block]")?.getBoundingClientRect(),
          )
        )?.bottom,
    )
    .toBeCloseTo(700, 0);
});

test("ITM-6.1, APP-3.1: a guest edits an item in the sheet, picks its category, removes it and undoes", async ({
  page,
}) => {
  await page.goto("/lists/new");
  const name = page.getByRole("textbox", { name: "Name" });
  await name.fill("Weekend groceries");
  await name.press("Enter");
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  await add.fill("Balloons");
  await add.press("Enter");

  await page.getByRole("button", { name: /Balloons/ }).click();
  const sheet = page.getByRole("dialog", { name: "Edit item" });
  await sheet.getByRole("textbox", { name: "Quantity" }).fill("6");
  await sheet.getByLabel("Price per unit").fill("0,33");
  await sheet.getByLabel("Note").fill("ripe");
  await expectAccessible(page);
  await sheet.getByRole("button", { name: "Save" }).click();

  const row = page.getByRole("button", { name: /Balloons/ });
  await expect(row).toContainText("6");
  await expect(row).toContainText("€1.98");
  await expect(row).toContainText("ripe");

  await row.click();
  await page
    .getByRole("dialog", { name: "Edit item" })
    .getByRole("button", { name: "Remove item" })
    .click();
  await expect(page.getByText("Removed Balloons")).toBeVisible();
  await expect(page.getByRole("button", { name: /Balloons/ })).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("button", { name: /Balloons/ })).toContainText(
    "€1.98",
  );

  // The category picker by keyboard on both layouts, in this test to save a
  // guest's sign-in. The desktop pass proves its layout by ← Back.
  const picks = [
    {
      size: { width: 390, height: 700 },
      parent: "Fruit & vegetables",
      sub: "Fresh fruit",
      desktop: false,
    },
    {
      size: { width: 1280, height: 800 },
      parent: "Bakery",
      sub: "",
      desktop: true,
    },
  ];
  for (const { size, parent, sub: wanted, desktop } of picks) {
    await page.setViewportSize(size);
    await page.getByRole("button", { name: /Balloons/ }).press("Enter");
    const field = page.getByRole("button", { name: /^Category/ });
    await field.focus();
    await field.press("Enter");

    const picker = page.getByRole("radiogroup", { name: "Category" });
    const chevron = picker.getByRole("button", {
      name: `${parent}, subcategories`,
    });
    if ((await chevron.getAttribute("aria-expanded")) === "false") {
      await chevron.focus();
      await chevron.press("Enter");
    }
    // The first subcategory of the parent: the radio after its own.
    const radios = picker.getByRole("radio");
    const at = await radios.evaluateAll(
      (all, name) => all.findIndex((r) => r.textContent === name),
      parent,
    );
    const sub = radios.nth(at + 1);
    const subName = (await sub.textContent()) ?? "";
    expect(subName).toBeTruthy();
    if (wanted) expect(subName).toBe(wanted);
    if (desktop) {
      await expect(page.getByRole("button", { name: "Back" })).toBeVisible();
    } else {
      await expect(
        page.getByRole("button", { name: "Close" }).last(),
      ).toBeVisible();
    }
    await expectAccessible(page);
    await sub.focus();
    const saved = page.waitForResponse(
      (r) => r.request().method() === "PATCH" && r.url().includes("/items/"),
    );
    await sub.press("Enter");

    await expect(field).toBeFocused();
    await expect(field).toContainText(subName);
    await page.getByRole("button", { name: "Save" }).press("Enter");
    expect((await saved).status()).toBe(200);
    await expect(page.getByRole("dialog", { name: "Edit item" })).toBeHidden();
    await expect(page.getByText("wasn't saved")).toHaveCount(0);

    // Reopened, the field holds what was picked.
    await page.getByRole("button", { name: /Balloons/ }).press("Enter");
    await expect(page.getByRole("button", { name: /^Category/ })).toContainText(
      subName,
    );
    await page.keyboard.press("Escape");
  }
});

test("ITM-6.1: with large text the quantity stepper stays whole", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await guestList(page);
  await addItem(
    page.getByRole("combobox", { name: "Add an item to Weekend groceries" }),
    "bread",
  );
  await page.getByRole("button", { name: /^bread/ }).click();
  const sheet = page.getByRole("dialog", { name: "Edit item" });
  // Only now: at this size the pinned bar covers the short list's row.
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const input = sheet.getByRole("textbox", { name: "Quantity" });
  // The box around the input and the two buttons.
  const field = await input.locator("xpath=..").boundingBox();
  for (const name of ["Decrease quantity", "Increase quantity"]) {
    const button = await sheet.getByRole("button", { name }).boundingBox();
    expect(button?.x).toBeGreaterThanOrEqual(field?.x ?? Infinity);
    expect((button?.x ?? Infinity) + (button?.width ?? 0)).toBeLessThanOrEqual(
      (field?.x ?? 0) + (field?.width ?? 0),
    );
  }
  expect((await input.boundingBox())?.width).toBeGreaterThanOrEqual(40);
});

test("ITM-7.1, ORD-1.4, ORD-1.6, ORD-1.7, ORD-1.11: a guest checks items into the haul and puts them back from a chip and from the drawer", async ({
  page,
}) => {
  await page.goto("/lists/new");
  const name = page.getByRole("textbox", { name: "Name" });
  await name.fill("Weekend groceries");
  await name.press("Enter");
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  for (const item of ["Balloons", "Streamers", "Confetti"]) {
    await add.fill(item);
    await add.press("Enter");
  }
  // Each add keeps its own ID, so the rows are not doubled and a check right
  // after the adds reaches the right item (no "wasn't saved" toast).
  await expect(page.getByRole("listitem")).toHaveCount(3);
  await expect(page.getByText("3 left")).toBeVisible();
  await expect(page.getByText("0 of 3 items")).toBeVisible();

  await page.getByRole("checkbox", { name: "Balloons" }).click();
  await page.getByRole("checkbox", { name: "Streamers" }).click();
  await expect(page.getByText("2 of 3 items")).toBeVisible();
  await expect(page.getByText("wasn't saved")).toHaveCount(0);
  await expect(page.getByText("1 left")).toBeVisible();
  await expectAccessible(page);

  // The haul sits under the add bar, at the bottom of the screen.
  const tray = page.getByRole("region", { name: "Cart" });
  expect(
    await tray.evaluate((el) => el.getBoundingClientRect().bottom),
  ).toBeCloseTo(700, 0);

  // A toast sits above the add bar while the haul shows chips.
  await page.getByRole("button", { name: "Confetti" }).click();
  await page
    .getByRole("dialog", { name: "Edit item" })
    .getByRole("button", { name: "Remove item" })
    .click();
  const toast = page.getByText("Removed Confetti");
  await expect(toast).toBeVisible();
  const toastBottom = await toast.evaluate(
    (el) => el.parentElement?.getBoundingClientRect().bottom ?? 0,
  );
  const barTop = await add.evaluate(
    (el) => el.closest("form")?.getBoundingClientRect().top ?? 0,
  );
  expect(toastBottom).toBeLessThanOrEqual(barTop);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("checkbox", { name: "Confetti" })).toBeVisible();

  await page.getByRole("button", { name: "Put Streamers back" }).click();
  await expect(page.getByRole("checkbox", { name: "Streamers" })).toBeVisible();

  // Drag the handle up to open the drawer.
  const header = page.getByRole("button", { name: /^Cart/ });
  const box = (await header.boundingBox()) ?? { x: 0, y: 0, width: 0 };
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(x, box.y - 80, { steps: 5 });
  await page.mouse.up();
  const drawer = page.getByRole("dialog", { name: "Cart" });
  await expect(drawer).toBeVisible();
  await expectAccessible(page);
  await drawer.getByRole("button", { name: "Put Balloons back" }).click();
  await page.keyboard.press("Escape");
  await expect(drawer).toBeHidden();
  await expect(page.getByText("3 left")).toBeVisible();
  await expect(
    page.getByText("Check items off to drop them here"),
  ).toBeVisible();

  // On a desktop the haul and the drawer stay within the 720 px column.
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("checkbox", { name: "Confetti" }).click();
  const wide = await tray.evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { width: r.width, bottom: r.bottom };
  });
  expect(wide.width).toBeLessThanOrEqual(720);
  expect(wide.bottom).toBeCloseTo(800, 0);
  const block = await tray.boundingBox();
  await page.getByRole("button", { name: /^Cart/ }).click();
  const popup = await drawer.boundingBox();
  expect(popup?.width).toBeLessThanOrEqual(720);
  // The drawer sits within the column, not the viewport: the bottom block's x range.
  expect(popup?.x).toBeGreaterThanOrEqual((block?.x ?? 0) - 1);
  expect((popup?.x ?? 0) + (popup?.width ?? 0)).toBeLessThanOrEqual(
    (block?.x ?? 0) + (block?.width ?? 0) + 1,
  );
});

test("APP-1.8: the list stays put when the keyboard opens for the add bar (#412)", async ({
  page,
}) => {
  const add = await listWith(page, 16);
  await add.blur();
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await tap(page, add);
  await openKeyboard(page);
  await expect(add).toBeFocused();
  await expect(add).toBeInViewport();
  await expect(
    page.getByRole("checkbox", { name: "Item 1", exact: true }),
  ).toBeInViewport();
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("ORD-1.8: the haul folds only while the keyboard is open for the add bar (OP-138)", async ({
  page,
  hasTouch,
}) => {
  test.skip(!hasTouch, "the keyboard is a touch screen's");
  const add = await listWith(page, 2);
  const tray = page.getByRole("region", { name: "Cart" });
  const folded = page.getByRole("button", { name: /^Cart · 0 of 2/ });
  // Focused with the keyboard closed, as on a desktop: the haul stays open.
  await expect(add).toBeFocused();
  await expect(tray).toBeVisible();
  await openKeyboard(page);
  await expect(folded).toBeVisible();
  // The keyboard closes and the field keeps the focus: the haul opens again.
  await page.setViewportSize({ width: 390, height: 700 });
  await expect(tray).toBeVisible();
  await expect(folded).toHaveCount(0);
  await expect(add).toBeFocused();
});

test("ORD-1.8: the first tap after typing opens the drawer from the folded line", async ({
  page,
  hasTouch,
}) => {
  test.skip(!hasTouch, "the keyboard is a touch screen's");
  await listWith(page, 2);
  // The add bar still has the focus and the keyboard is open, so the haul is
  // folded to one line.
  await openKeyboard(page);
  await tap(page, page.getByRole("button", { name: /^Cart · 0 of 2/ }));
  await expect(page.getByRole("dialog", { name: "Cart" })).toBeVisible();
});

test("ITM-2.6: with the keyboard open, a tap on the dimmed list only closes the keyboard, and the list still scrolls", async ({
  page,
  hasTouch,
}) => {
  test.skip(!hasTouch, "the keyboard is a touch screen's");
  const add = await listWith(page, 16);
  await openKeyboard(page);
  await page.mouse.move(195, 150);
  await page.mouse.wheel(0, 2000);
  await expect
    .poll(() => page.evaluate(() => window.scrollY))
    .toBeGreaterThan(0);
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  const item = page.getByRole("checkbox", { name: "Item 16" });
  await tap(page, item);
  await expect(add).not.toBeFocused();
  await expect(page.getByRole("region", { name: "Cart" })).toBeVisible();
  await expect(page.getByText("0 of 16 items")).toBeVisible();
  // The dimming is gone: the next tap checks the item, once the taller haul no
  // longer covers it.
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  await tap(page, item);
  await expect(page.getByText("1 of 16 items")).toBeVisible();
});

test("ORD-1.3: the collapsed haul keeps its height at the first check", async ({
  page,
}) => {
  await listWith(page, 2);
  await page
    .getByRole("combobox", { name: "Add an item to Weekend groceries" })
    .blur();
  const tray = page.getByRole("region", { name: "Cart" });
  const height = async () => (await tray.boundingBox())?.height ?? 0;
  const before = await height();
  await page.getByRole("checkbox", { name: "Item 1" }).click();
  await expect(
    page.getByRole("button", { name: "Put Item 1 back" }),
  ).toBeVisible();
  expect(await height()).toBe(before);
});

test("ORD-5.1, ORD-5.2, ORD-5.3, APR-2.2, APR-2.3: a guest turns sorting off and on, keeps it after a reload, and moves the checkboxes", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/lists/new");
  const name = page.getByRole("textbox", { name: "Name" });
  await name.fill("Weekend groceries");
  await name.press("Enter");
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  await add.fill("Balloons");
  await add.press("Enter");
  await expect(
    page.getByRole("heading", { name: "No category" }),
  ).toBeVisible();

  const sortItem = async () => {
    await page.getByRole("button", { name: "List actions" }).click();
    return page.getByRole("menuitemcheckbox", { name: "Sort by category" });
  };
  // The screen changes before the server has the setting: reload only after.
  const saved = page.waitForResponse(
    (r) => r.request().method() === "PATCH" && r.url().includes("/api/lists/"),
  );
  await (await sortItem()).click();
  await expect(page.getByRole("menu")).toBeHidden();
  await expect(page.getByRole("heading", { name: "No category" })).toBeHidden();
  expect((await saved).status()).toBe(200);
  await page.reload();
  await expect(page.getByText("1 left")).toBeVisible();
  await expect(page.getByRole("heading", { name: "No category" })).toBeHidden();
  await expect(await sortItem()).not.toBeChecked();
  await page.keyboard.press("Escape");

  // Checked items go to the haul with sorting off too.
  await page.getByRole("checkbox", { name: "Balloons" }).click();
  await expect(page.getByText("Everything's in the cart")).toBeVisible();
  await page.getByRole("button", { name: "Put Balloons back" }).click();

  // A list's changes are sent one after another, so the last one's answer
  // says that all are saved, before the page is left for the settings.
  const allSaved = page.waitForResponse(
    (r) =>
      r.request().method() === "PATCH" &&
      r.request().postData() === '{"sortByCategory":true}',
  );
  await (await sortItem()).click();
  await expect(
    page.getByRole("heading", { name: "No category" }),
  ).toBeVisible();
  expect((await allSaved).status()).toBe(200);

  // The checkboxes' side: Right by default, Left after the choice, kept on reload.
  const box = async () =>
    (await page.getByRole("checkbox", { name: "Balloons" }).boundingBox())?.x ??
    0;
  const right = await box();
  const list = page.url();
  await page.goto("/settings");
  await page.getByRole("radio", { name: "Left" }).click();
  await page.goto(list);
  await expect.poll(box).toBeLessThan(right);
  await page.goto("/settings");
  await expect(page.getByRole("radio", { name: "Left" })).toBeChecked();
  await page.getByRole("radio", { name: "Right" }).click();
  await page.goto(list);
  await expect.poll(box).toBeCloseTo(right, 0);
});

for (const size of [
  { name: "phone", width: 390, height: 700 },
  { name: "desktop", width: 1280, height: 800 },
]) {
  test(`ITM-2.3, ITM-6.1, ITM-7.1, ITM-5.1, ORD-5.1, ORD-1.6: the list items journey on a ${size.name}`, async ({
    page,
  }) => {
    await page.setViewportSize(size);
    await page.goto("/lists/new");
    const listName = page.getByRole("textbox", { name: "Name" });
    await listName.fill("Weekend groceries");
    await listName.press("Enter");
    const add = page.getByRole("combobox", {
      name: "Add an item to Weekend groceries",
    });
    for (const item of ["Balloons", "Milk", "Bread"]) {
      await addItem(add, item);
    }
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(3);
    await expectAccessible(page);

    // Edit Balloons: quantity, price and category (the first subcategory of Bakery).
    await page.getByRole("button", { name: /Balloons/ }).click();
    const sheet = page.getByRole("dialog", { name: "Edit item" });
    await sheet.getByRole("textbox", { name: "Quantity" }).fill("6");
    await sheet.getByLabel("Price per unit").fill("0,33");
    await expectAccessible(page);
    await page.getByRole("button", { name: /^Category/ }).click();
    const picker = page.getByRole("radiogroup", { name: "Category" });
    await picker
      .getByRole("button", { name: "Fruit & vegetables, subcategories" })
      .click();
    await expectAccessible(page);
    await picker.getByRole("radio", { name: "Fresh fruit" }).click();
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(sheet).toBeHidden();
    const balloons = page.getByRole("button", { name: /Balloons/ });
    await expect(balloons).toContainText("6");
    await expect(balloons).toContainText("€1.98");
    await expect(
      page.getByRole("heading", { name: /Fresh fruit/ }),
    ).toBeVisible();

    // Check two; put one back from its chip and one from the drawer.
    await page.getByRole("checkbox", { name: "Balloons" }).click();
    await page.getByRole("checkbox", { name: "Milk" }).click();
    await expect(page.getByText("2 of 3 items")).toBeVisible();
    await page.getByRole("button", { name: "Put Milk back" }).click();
    await expect(page.getByRole("checkbox", { name: "Milk" })).toBeVisible();
    await page.getByRole("button", { name: /^Cart/ }).click();
    const drawer = page.getByRole("dialog", { name: "Cart" });
    await expect(drawer).toBeVisible();
    await expectAccessible(page);
    await drawer.getByRole("button", { name: "Put Balloons back" }).click();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(page.getByText("0 of 3 items")).toBeVisible();

    // Remove Milk and undo.
    await page.getByRole("button", { name: /Milk/ }).click();
    await sheet.getByRole("button", { name: "Remove item" }).click();
    await expect(page.getByText("Removed Milk")).toBeVisible();
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(2);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(3);

    // Bread in the haul, sorting off and on.
    await page.getByRole("checkbox", { name: "Bread" }).click();
    await expect(page.getByText("1 of 3 items")).toBeVisible();
    const sortItem = async () => {
      await page.getByRole("button", { name: "List actions" }).click();
      return page.getByRole("menuitemcheckbox", { name: "Sort by category" });
    };
    await (await sortItem()).click();
    await expect(
      page.getByRole("heading", { name: /Fresh fruit/ }),
    ).toBeHidden();
    // A list's changes are sent one after another, so the last one's answer
    // says that all are saved.
    const saved = page.waitForResponse(
      (r) =>
        r.request().method() === "PATCH" &&
        /\/api\/lists\/[^/]+$/.test(r.url()) &&
        r.request().postData() === '{"sortByCategory":true}',
    );
    await (await sortItem()).click();
    await expect(
      page.getByRole("heading", { name: /Fresh fruit/ }),
    ).toBeVisible();
    await saved;

    // Everything is kept after a reload.
    await page.reload();
    await expect(page.getByText("1 of 3 items")).toBeVisible();
    await expect(page.getByText("1 left")).toHaveCount(2);
    await expect(
      page.getByRole("button", { name: "Put Bread back" }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Balloons/ })).toContainText(
      "€1.98",
    );
    await expect(
      page.getByRole("heading", { name: /Fresh fruit/ }),
    ).toBeVisible();
    await expect(page.getByText("wasn't saved")).toHaveCount(0);
  });
}

test("ORD-1.8: by touch, the first tap after typing opens the drawer from the folded line", async ({
  page,
  hasTouch,
}) => {
  test.skip(!hasTouch, "needs a touch screen");
  await listWith(page, 2);
  await openKeyboard(page);
  await touchTap(page, page.getByRole("button", { name: /^Cart · 0 of 2/ }));
  await expect(page.getByRole("dialog", { name: "Cart" })).toBeVisible();
});

test("ITM-2.6: by touch, with the keyboard open, a tap on the dimmed list only closes the keyboard", async ({
  page,
  hasTouch,
}) => {
  test.skip(!hasTouch, "needs a touch screen");
  const add = await listWith(page, 16);
  await openKeyboard(page);
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  const item = page.getByRole("checkbox", { name: "Item 16" });
  await touchTap(page, item);
  await expect(add).not.toBeFocused();
  await expect(page.getByRole("region", { name: "Cart" })).toBeVisible();
  await expect(page.getByText("0 of 16 items")).toBeVisible();
  await page.evaluate(() => {
    window.scrollTo(0, document.body.scrollHeight);
  });
  await touchTap(page, item);
  await expect(page.getByText("1 of 16 items")).toBeVisible();
});

test("ORD-1.6: dragging the haul's drawer down closes it (#404)", async ({
  page,
}) => {
  await listWith(page, 2);
  await page.getByRole("checkbox", { name: "Item 1" }).click();
  await page.getByRole("button", { name: /^Cart/ }).click();
  const drawer = page.getByRole("dialog", { name: "Cart" });
  await expect(drawer).toBeVisible();
  // Measured once it has slid in, not on the way.
  await drawer.evaluate((el) =>
    Promise.all(el.getAnimations().map((a) => a.finished)),
  );
  const box = (await drawer.boundingBox()) ?? {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };
  const x = box.x + box.width / 2;
  await page.mouse.move(x, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(x, box.y + 110, { steps: 10 });
  // The drawer follows the pointer one to one: without the swipe it stays
  // put, and a release over the dimmed list would close it on its own; at
  // twice the pointer's distance it jumps back up on the release.
  await expect
    .poll(async () => ((await drawer.boundingBox())?.y ?? 0) - box.y)
    .toBeGreaterThan(50);
  expect(((await drawer.boundingBox())?.y ?? 0) - box.y).toBeLessThanOrEqual(
    101,
  );
  // Past half its height, so it closes by the distance, whatever the speed.
  await page.mouse.move(x, box.y + 10 + box.height * 0.6, { steps: 10 });
  await page.mouse.up();
  await expect(drawer).toBeHidden();
});

test("ITM-6.1: on a desktop, Tab after Enter opens Edit item stays in the dialog (#405)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await listWith(page, 3);
  await page.getByRole("button", { name: /Item 1/ }).press("Enter");
  const dialog = page.getByRole("dialog", { name: "Edit item" });
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Tab");
    const inside = await dialog.evaluate((el) =>
      el.contains(document.activeElement),
    );
    expect(inside, `Tab ${String(i + 1)}`).toBe(true);
  }
});

test("ITM-6.1: closing Edit item gives the focus back to the item, with a ring only when it was opened from the keyboard (#415)", async ({
  page,
}) => {
  await listWith(page, 1);
  const row = page.getByRole("button", { name: /Item 1/ });
  const ring = () => row.evaluate((el) => el.matches(":focus-visible"));
  const dialog = page.getByRole("dialog", { name: "Edit item" });

  await row.click();
  await dialog.getByRole("textbox", { name: "Name" }).click();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(row).toBeFocused();
  expect(await ring(), "opened by a click").toBe(false);

  await row.click();
  await dialog.getByRole("textbox", { name: "Name" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(row).toBeFocused();
  expect(await ring(), "saved with Enter, the phone's Go").toBe(false);

  await row.press("Enter");
  await expect(dialog).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(row).toBeFocused();
  expect(await ring(), "opened from the keyboard").toBe(true);
});

test("ITM-6.1: when a category change moves the item to another card, closing Edit item still gives the focus back to the item (#415)", async ({
  page,
}) => {
  await listWith(page, 2);
  await page.getByRole("button", { name: /Item 1/ }).click();
  const dialog = page.getByRole("dialog", { name: "Edit item" });
  await dialog.getByRole("button", { name: /^Category/ }).click();
  await page
    .getByRole("searchbox", { name: "Search categories" })
    .fill("bread");
  await page.getByRole("radio").first().click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Item 1/ })).toBeFocused();
});

test("ITM-6.1: after Remove the focus goes to the page after a tap and to the add bar after the keyboard, never to the body (#415)", async ({
  page,
}) => {
  const add = await listWith(page, 2);
  const dialog = page.getByRole("dialog", { name: "Edit item" });
  const focusedTag = () => page.evaluate(() => document.activeElement?.tagName);

  await page.getByRole("button", { name: /Item 1/ }).click();
  await dialog.getByRole("button", { name: "Remove item" }).click();
  await expect(dialog).toHaveCount(0);
  await expect.poll(focusedTag, "after a tap").toBe("MAIN");

  await page.getByRole("button", { name: /Item 2/ }).press("Enter");
  await dialog.getByRole("button", { name: "Remove item" }).press("Enter");
  await expect(dialog).toHaveCount(0);
  await expect(add, "after the keyboard").toBeFocused();
});

test("ITM-6.1: Quantity is as tall as the other fields (#413)", async ({
  page,
}) => {
  await listWith(page, 1);
  await page.getByRole("button", { name: /Item 1/ }).click();
  const dialog = page.getByRole("dialog", { name: "Edit item" });
  // The bordered box around the stepper and the field.
  const quantity = dialog
    .getByRole("textbox", { name: "Quantity" })
    .locator("..");
  const height = async (locator: typeof quantity) =>
    (await locator.boundingBox())?.height;
  expect(await height(quantity)).toBe(
    await height(dialog.getByRole("combobox", { name: "Unit" })),
  );
  // NFR-2.3: the steppers are buttons too.
  for (const name of ["Decrease quantity", "Increase quantity"]) {
    expect(
      await height(dialog.getByRole("button", { name })),
      name,
    ).toBeGreaterThanOrEqual(48);
  }
});

test("ITM-6.1: Quantity and Unit stand side by side at 360 px, and under each other at 280 px", async ({
  page,
}) => {
  await listWith(page, 1);
  await page.getByRole("button", { name: /Item 1/ }).click();
  const dialog = page.getByRole("dialog", { name: "Edit item" });
  // The bordered box around the stepper and the field.
  const quantity = dialog
    .getByRole("textbox", { name: "Quantity (optional)" })
    .locator("..");
  const unit = dialog.getByRole("combobox", { name: "Unit (optional)" });
  const boxes = async (width: number) => {
    await page.setViewportSize({ width, height: 700 });
    return {
      q: (await quantity.boundingBox()) ?? { x: 0, y: 0, width: 0, height: 0 },
      u: (await unit.boundingBox()) ?? { x: 0, y: -1 },
    };
  };
  const wide = await boxes(360);
  expect(wide.q.y).toBe(wide.u.y);
  // A stepper wider than its column hides + under Unit.
  expect(wide.q.x + wide.q.width).toBeLessThanOrEqual(wide.u.x);
  // The row adds no height of its own: the same space under it as over it.
  const [over, under] = await quantity.locator("../..").evaluate((row) => {
    const box = (element: Element | null) =>
      element?.getBoundingClientRect() ?? new DOMRect();
    const fields = [...row.children].map((field) =>
      [...field.children].map((part) => box(part)),
    );
    return [
      Math.min(...fields.flat().map((part) => part.top)) -
        box(row.previousElementSibling).bottom,
      box(row.nextElementSibling).top -
        Math.max(...fields.flat().map((part) => part.bottom)),
    ].map(Math.round);
  });
  expect(under).toBe(over);
  // Too narrow for two fields. (320 px is on the edge: a scrollbar decides.)
  const narrow = await boxes(280);
  expect(narrow.u.y).toBeGreaterThan(narrow.q.y + narrow.q.height);
  // 12 px between the fields, as between the others of the form.
  const label = await dialog
    .getByText("Unit (optional)", { exact: true })
    .boundingBox();
  expect(Math.round((label?.y ?? 0) - (narrow.q.y + narrow.q.height))).toBe(12);
});

test("ITM-6.1, LST-1.3: on a desktop, the dialogs are centered on the list's column, not the screen (#406)", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await listWith(page, 1);
  const center = async (locator: import("@playwright/test").Locator) => {
    await locator.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    const box = (await locator.boundingBox()) ?? { x: 0, width: 0 };
    return box.x + box.width / 2;
  };
  const column = await center(page.getByRole("main"));

  await page.getByRole("button", { name: /Item 1/ }).click();
  const edit = page.getByRole("dialog", { name: "Edit item" });
  expect(await center(edit), "Edit item").toBeCloseTo(column, 0);
  await page.getByRole("button", { name: /^Category/ }).click();
  await expect(
    page.getByRole("searchbox", { name: "Search categories" }),
  ).toBeVisible();
  expect(await center(edit), "the picker").toBeCloseTo(column, 0);
  await page.keyboard.press("Escape");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const confirm = page.getByRole("alertdialog");
  expect(await center(confirm), "Delete list").toBeCloseTo(column, 0);
});

test("APP-3.1: the toast is centered on the haul, at 75 % of its width on a phone and 60 % on a desktop (#414)", async ({
  page,
}) => {
  for (const [size, share] of [
    [{ width: 390, height: 700 }, 0.75],
    [{ width: 1280, height: 800 }, 0.6],
  ] as const) {
    await page.setViewportSize(size);
    await listWith(page, 1);
    await page.getByRole("button", { name: /Item 1/ }).click();
    await page
      .getByRole("dialog", { name: "Edit item" })
      .getByRole("button", { name: "Remove item" })
      .click();
    // The toast's root holds its description.
    const toast = page.getByText("Removed Item 1").locator("..");
    await expect(toast).toBeVisible();
    const box = (await toast.boundingBox()) ?? { x: 0, width: 0 };
    const haul = (await page.locator("[data-bottom-block]").boundingBox()) ?? {
      x: 0,
      width: 0,
    };
    expect(box.x + box.width / 2, "centered").toBeCloseTo(
      haul.x + haul.width / 2,
      0,
    );
    expect(box.width / haul.width, "width").toBeCloseTo(share, 2);
  }
});

test("ITM-6.1: the category picker keeps its height while searching (#406)", async ({
  page,
}) => {
  for (const size of [
    { width: 390, height: 700 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    if (size.width === 390) await listWith(page, 1);
    await page.getByRole("button", { name: /Item 1/ }).click();
    await page.getByRole("button", { name: /^Category/ }).click();
    const search = page.getByRole("searchbox", { name: "Search categories" });
    const panel = page.getByRole("dialog").filter({ has: search }).last();
    const before = (await panel.boundingBox())?.height ?? 0;
    await search.fill("bread");
    await expect(page.getByRole("radio")).not.toHaveCount(0);
    const after = (await panel.boundingBox())?.height ?? 0;
    expect(after, size.width === 390 ? "phone" : "desktop").toBeCloseTo(
      before,
      0,
    );
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("ITM-6.1: the category picker over the editor dims the editor and the page once more", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  await listWith(page, 1);
  await page.getByRole("button", { name: /Item 1/ }).click();
  const editor = page.getByRole("dialog", { name: "Edit item" });
  await expect(editor).toBeVisible();
  await page.getByRole("button", { name: /^Category/ }).click();
  await expect(page.getByRole("dialog", { name: "Category" })).toBeVisible();

  // Each sheet keeps its backdrop (g3), so the page under two sheets is
  // dimmed twice; polled while they fade in.
  const visible = () =>
    page
      .locator('[data-slot="sheet-overlay"]')
      .evaluateAll(
        (all) =>
          all.filter((el) => Number(getComputedStyle(el).opacity) > 0.99)
            .length,
      );
  await expect.poll(visible).toBe(2);
  // The picker's backdrop is the top layer above the page and the editor.
  const top = await page.evaluate(() => {
    const overlays = document.querySelectorAll('[data-slot="sheet-overlay"]');
    return document.elementFromPoint(195, 10) === overlays[overlays.length - 1];
  });
  expect(top).toBe(true);
  await expect(page.locator('[data-slot="sheet-content"]')).toHaveCount(2);
});

test("ITM-6.1: in the category picker only the list of categories scrolls (#417)", async ({
  page,
}) => {
  for (const size of [
    { width: 390, height: 700 },
    { width: 1280, height: 800 },
  ]) {
    await page.setViewportSize(size);
    if (size.width === 390) await listWith(page, 1);
    await page.getByRole("button", { name: /Item 1/ }).click();
    await page.getByRole("button", { name: /^Category/ }).click();
    const search = page.getByRole("searchbox", { name: "Search categories" });
    const panel = page.getByRole("dialog").filter({ has: search }).last();
    const list = page
      .getByRole("radiogroup", { name: "Category" })
      .locator("ul")
      .first();
    const label = size.width === 390 ? "phone" : "desktop";
    const fits = (box: HTMLElement) => box.scrollHeight <= box.clientHeight;
    expect(await panel.evaluate(fits), label).toBe(true);
    expect(await list.evaluate(fits), label).toBe(false);

    await list.evaluate((box) => {
      box.scrollBy(0, 400);
    });
    await expect(search, label).toBeInViewport();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
});

test("ITM-8.1, ITM-8.3, LST-5.1, LST-5.2: the haul shows its amounts and the items without a price; Put all back and Undo return only the items put back", async ({
  page,
}) => {
  await guestList(page);
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  for (const name of ["Apples", "Pears", "Plums", "Figs"]) {
    await addItem(add, name);
  }
  const sheet = page.getByRole("dialog", { name: "Edit item" });
  const prices: [string, string][] = [
    ["Apples", "1.50"],
    ["Pears", "2.00"],
  ];
  for (const [name, price] of prices) {
    await page.getByRole("button", { name: new RegExp(name) }).click();
    await sheet.getByLabel("Price per unit").fill(price);
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(sheet).toBeHidden();
  }
  for (const name of ["Apples", "Pears", "Plums"]) {
    await page.getByRole("checkbox", { name }).click();
  }
  await expect(page.getByText("3 of 4 items")).toBeVisible();
  await expect(page.getByText("€0.00 to go")).toBeVisible();

  await page.getByRole("button", { name: /^Cart/ }).click();
  const drawer = page.getByRole("dialog", { name: "Cart" });
  await expect(drawer).toContainText("€3.50");
  await expect(drawer).toContainText("2 items have no price");
  await expectAccessible(page);

  // The times the server holds for each item, by name.
  const listId = page.url().split("/").pop() ?? "";
  const times = async () => {
    const answer = await page.request.get(`/api/lists/${listId}`);
    const body = (await answer.json()) as {
      items: { name: string; checkedAt: string | null }[];
    };
    return Object.fromEntries(body.items.map((i) => [i.name, i.checkedAt]));
  };
  const before = await times();
  expect(before.Apples).not.toBeNull();
  expect(before.Figs).toBeNull();

  // Put all back, then a fourth item is checked before the Undo.
  await drawer.getByRole("button", { name: "Put all back" }).click();
  await expect(drawer).toBeHidden();
  await expect(page.getByText("3 items put back")).toBeVisible();
  await expect(page.getByText("0 of 4 items")).toBeVisible();
  await page.getByRole("checkbox", { name: "Figs" }).click();
  const undone = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/lists/${listId}/items`) &&
      response.request().method() === "PATCH",
  );
  await page.getByRole("button", { name: "Undo" }).click();
  await undone;
  await expect(page.getByText("4 of 4 items")).toBeVisible();

  // The three have their old times; Figs, checked meanwhile, stays checked.
  const after = await times();
  expect(after.Apples).toBe(before.Apples);
  expect(after.Pears).toBe(before.Pears);
  expect(after.Plums).toBe(before.Plums);
  expect(after.Figs).not.toBeNull();

  // The drawer lists exactly the four.
  await page.getByRole("button", { name: /^Cart/ }).click();
  const drawer2 = page.getByRole("dialog", { name: "Cart" });
  const rows = drawer2.getByRole("button", {
    name: /^Put (?!all back).* back$/,
  });
  await expect(rows).toHaveCount(4);
  for (const name of ["Apples", "Pears", "Plums", "Figs"]) {
    await expect(
      drawer2.getByRole("button", { name: `Put ${name} back` }),
    ).toBeVisible();
  }
});

test("LST-7.2, ITM-1.4: an item's link opens in a new tab and checks nothing", async ({
  page,
  context,
}) => {
  await guestList(page);
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  await addItem(add, "Glue");
  await page.getByRole("button", { name: /^Glue/ }).click();
  const editor = page.getByRole("dialog");
  await editor.getByRole("textbox", { name: "Note" }).fill(`${page.url()}?a`);
  await editor.getByRole("button", { name: "Save" }).click();
  await expect(editor).toBeHidden();

  const opened = context.waitForEvent("page");
  await page.getByRole("link", { name: "Open link" }).click();
  const tab = await opened;
  await expect(tab).toHaveURL(/\?a$/);
  expect(await tab.evaluate(() => window.opener === null)).toBe(true);
  await tab.close();
  await expect(page.getByRole("checkbox", { name: /Glue/ })).not.toBeChecked();
});
