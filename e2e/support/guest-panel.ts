// Purpose: test helper: the information panel for guests.
// Logic: finds the panel by its title and folds it with its own ✕.
// Exports: `guestPanel` and `foldGuestPanel`, used by the guest-info, settings
// and screenshots specs.

import type { Page } from "@playwright/test";
import { expect } from "./test.ts";

export const guestPanel = (page: Page) =>
  page.getByRole("region", { name: "You're using Szop as a guest" });

// Open for a browser with no data: a test about something else folds it. The
// icon takes the focus back, and gives it up here so no ring shows.
export async function foldGuestPanel(page: Page) {
  const panel = guestPanel(page);
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();
  await page.getByRole("button", { name: "About guest mode" }).blur();
}
