// Purpose: test helper: opens the app's menu, which looks different on a phone
// and on a desktop.
// Logic: on a phone opens the drawer first; on a desktop the menu is always
// there.
// Exports: `openMenu`.

import type { Locator, Page } from "@playwright/test";

// The menu, opened first on a phone, where it is a drawer behind ☰; on a
// desktop it is the sidebar, always there.
export async function openMenu(
  page: Page,
  isMobile: boolean,
): Promise<Locator> {
  if (isMobile) {
    await page.getByRole("button", { name: "Open menu" }).click();
  }
  return page.getByRole("navigation", { name: "Menu" });
}
