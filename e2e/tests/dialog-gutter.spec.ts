// What is tested: that open dialogs and the menu dim the whole window, and stop
// when closed.
//
// Cases:
// - #424: a dialog's backdrop dims the whole window, the scrollbar's gutter too
// - #476: closing the menu takes the tint off the window at once
// - #476: the open menu dims a short page evenly, below its content too

import { listWith } from "../support/list.ts";
import { redLevel } from "../support/pixel.ts";
import { expect, test } from "../support/test.ts";

// Headless Chromium hides scrollbars by default, which hides #424 too: the
// gutter is 0 px wide. The flag is dropped to get a desktop's classic scrollbar.
test.use({ launchOptions: { ignoreDefaultArgs: ["--hide-scrollbars"] } });

test("#424: a dialog's backdrop dims the whole window, the scrollbar's gutter too", async ({
  page,
  isMobile,
}) => {
  // A phone has overlay scrollbars, and the dialog covers the column.
  test.skip(isMobile, "no gutter on a phone");
  await listWith(page, 30);
  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();

  // The window's last pixel column, where a classic scrollbar was, is dimmed
  // like the one 40 px in. Polled: the backdrop fades in. A tint rounds off by
  // a level or two; the bug is about 20.
  const width = await page.evaluate(() => window.innerWidth);
  await expect(async () => {
    const gutter = await redLevel(page, width - 1, 100);
    const dimmed = await redLevel(page, width - 40, 100);
    expect(Math.abs(gutter - dimmed)).toBeLessThanOrEqual(2);
  }).toPass();
});

test("#476: closing the menu takes the tint off the window at once", async ({
  page,
}) => {
  // The menu is a sheet below lg; a short page leaves the window's background
  // showing under it, where a tint left behind is a dark band.
  // With motion, or there is no fade to look at.
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto("/");
  const untinted = await page.evaluate(
    () => getComputedStyle(document.documentElement).backgroundColor,
  );
  await page.getByRole("button", { name: "Open menu" }).click();
  const backdrop = page.locator('[data-slot="sheet-overlay"]');
  await expect(backdrop).toBeVisible();

  await page.getByRole("button", { name: "Close menu" }).click();

  // Read in one go: is the backdrop still there, and is the window tinted?
  const state = () =>
    page.evaluate((untinted) => {
      const tint =
        getComputedStyle(document.documentElement).backgroundColor === untinted
          ? "clear"
          : "tinted";
      const fading = document.querySelector('[data-slot="sheet-overlay"]');
      return `${fading ? "fading" : "gone"}, ${tint}`;
    }, untinted);
  // While the backdrop fades out, the window shows the page's own background,
  // and keeps it once the backdrop is gone: Firefox kept the tint for good.
  let seen = "";
  await expect
    .poll(async () => (seen = await state()), { intervals: [10] })
    .not.toBe("fading, tinted");
  expect(seen).toBe("fading, clear");
  await expect(backdrop).toHaveCount(0);
  expect(await state()).toBe("gone, clear");
});

test("#476: the open menu dims a short page evenly, below its content too", async ({
  page,
}) => {
  await page.setViewportSize({ width: 412, height: 915 });
  await page.goto("/");
  await expect(page.getByText("Create your first list")).toBeVisible();
  // The colors below are the page's own: no guest panel over it.
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.locator('[data-slot="sheet-overlay"]')).toBeVisible();

  // Right of the menu: 100 px down, beside the title, and 800 px down, below
  // the empty state. Polled: the backdrop fades in. The bug is about 40 levels.
  await expect(async () => {
    const high = await redLevel(page, 380, 100);
    const low = await redLevel(page, 380, 800);
    expect(Math.abs(high - low)).toBeLessThanOrEqual(2);
  }).toPass();
});
