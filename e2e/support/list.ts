// Purpose: test helper: the steps on a shopping list that many specs repeat.
// Logic: taps by finger or mouse, creates a list as a guest, with or without
// items, and imitates the phone's keyboard.
// Exports: `tap`, `touchTap`, `addItem`, `listWith`, `guestList`,
// `openKeyboard`.

import type { Locator, Page } from "@playwright/test";
import { expect } from "./test.ts";

// A tap by the mouse at an element's center, positioned after the focus moved.
export async function tap(page: Page, target: Locator) {
  const box = (await target.boundingBox()) ?? {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.up();
}

// A tap by touch: pointerdown and pointerup come first, then the compatibility
// mouse events (where the focus changes), then the click.
export async function touchTap(page: Page, target: Locator) {
  const box = (await target.boundingBox()) ?? {
    x: 0,
    y: 0,
    width: 0,
    height: 0,
  };
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
}

// Adds an item from the keyboard. A name from the catalog opens the quantity
// step, which the second Enter leaves empty; for any other name the second
// Enter meets an empty field and does nothing.
export async function addItem(add: Locator, name: string) {
  await add.fill(name);
  await add.press("Enter");
  await add.page().keyboard.press("Enter");
  await expect(add).toBeFocused();
}

export async function listWith(page: Page, count: number) {
  await page.goto("/lists/new");
  const name = page.getByRole("textbox", { name: "List name" });
  await name.fill("Weekend groceries");
  await name.press("Enter");
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  for (let i = 1; i <= count; i++) {
    await add.fill(`Item ${String(i)}`);
    await add.press("Enter");
  }
  await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(count);
  return add;
}

// The phone's keyboard as the browser shows it with interactive-widget=
// resizes-content: the viewport loses its bottom part at the same width, and
// the browser then scrolls the focused field into view.
export async function openKeyboard(page: Page) {
  const size = page.viewportSize() ?? { width: 390, height: 700 };
  await page.setViewportSize({ width: size.width, height: size.height - 300 });
  await page.evaluate(() => {
    document.activeElement?.scrollIntoView({ block: "nearest" });
  });
}

// A guest's list, named "Weekend groceries", opened on its page.
export async function guestList(page: Page) {
  await page.goto("/lists/new");
  const name = page.getByRole("textbox", { name: "List name" });
  await name.fill("Weekend groceries");
  await name.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
}
