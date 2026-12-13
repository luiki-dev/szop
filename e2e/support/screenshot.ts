// Purpose: test helper: takes screenshots that come out the same every time.
// Logic: stops the clock, hides what changes between runs and compares the page
// with the saved picture.
// Exports: `stablePage`, `masks` and `shot`, used by the screenshots spec.

import type { Locator, Page } from "@playwright/test";
import { expect } from "./test.ts";

// A fixed day, so nothing the app prints from the clock changes between runs.
const today = new Date("2026-01-15T10:00:00Z");

// Call before the first goto: the clock stays fixed while timers still run.
export async function stablePage(page: Page) {
  await page.clock.setFixedTime(today);
}

// Whatever shows a date, an address the test did not pick, or the menu's API
// status (its version and schema change with every release and migration):
// boxes in both the baseline and the run.
export function masks(page: Page): Locator[] {
  return [
    page.locator("time"),
    page.getByText(/@example\.com/),
    // CSS, not getByRole: an open overlay hides the page behind it from the
    // accessibility tree, and role locators then miss the sidebar.
    page.locator('[role="status"]'),
  ];
}

// One comparison: the fonts are loaded, the screen's own marker is visible
// (the data and the overlay are in place), then toHaveScreenshot retries until
// two pictures in a row agree. extraMasks hides what one screen prints at
// random, such as the list's ID in a load error's message.
export async function shot(
  page: Page,
  name: string,
  ready: Locator,
  extraMasks: Locator[] = [],
) {
  await expect(ready).toBeVisible();
  // The menu's status shows one line while it loads and four after, which
  // moves the controls below it.
  await expect(page.getByText("Checking the API…")).toHaveCount(0);
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot(`${name}.png`, {
    mask: [...masks(page), ...extraMasks],
  });
}
