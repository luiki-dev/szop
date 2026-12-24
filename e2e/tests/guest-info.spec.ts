// What is tested: the information for guests: the panel and its icon.
//
// Cases:
// - ACC-7.3: the panel is open for a new visitor, folds with the first list and
//   opens again from the icon
// - ACC-7.3: a control under the guest's panel scrolls clear of it when focused
// - ACC-7.3: in a low window the guest's panel stays in it and scrolls inside

import { guestPanel } from "../support/guest-panel.ts";
import { guestList } from "../support/list.ts";
import { expect, test } from "../support/test.ts";

test("ACC-7.3: the panel is open for a new visitor, folds with the first list and opens again from the icon", async ({
  page,
}) => {
  await page.goto("/");
  const panel = guestPanel(page);
  const icon = page.getByRole("button", { name: "About guest mode" });
  await expect(panel).toBeVisible();
  await expect(icon).toHaveAttribute("aria-expanded", "true");

  await guestList(page);
  await page.goto("/");
  await expect(page.getByText("Weekend groceries")).toBeVisible();
  await expect(icon).toHaveAttribute("aria-expanded", "false");
  await expect(panel).toBeHidden();

  await icon.click();
  await expect(panel).toBeVisible();
  await panel.getByRole("button", { name: "Close" }).click();
  await expect(panel).toBeHidden();
  await expect(icon).toBeFocused();
});

test("ACC-7.3: a control under the guest's panel scrolls clear of it when focused", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the panel floats over the page on a desktop only");
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto("/settings");
  const panel = guestPanel(page);
  const control = page
    .getByRole("main")
    .getByRole("link", { name: "Create account" });
  const overlap = async () => {
    const a = await control.boundingBox();
    const b = await panel.boundingBox();
    if (!a || !b) throw new Error("not drawn");
    return (
      a.x < b.x + b.width &&
      b.x < a.x + a.width &&
      a.y < b.y + b.height &&
      b.y < a.y + a.height
    );
  };
  // Under the panel before it has the focus, or the case proves nothing.
  await expect(panel).toBeVisible();
  await expect(control).toBeVisible();
  expect(await overlap()).toBe(true);

  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(control).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
  await expect.poll(overlap).toBe(false);
});

test("ACC-7.3: in a low window the guest's panel stays in it and scrolls inside", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "the panel floats over the page on a desktop only");
  await page.setViewportSize({ width: 1280, height: 300 });
  await page.goto("/");
  const panel = guestPanel(page);
  await expect(panel).toBeVisible();
  expect((await panel.boundingBox())?.y).toBeGreaterThanOrEqual(0);

  // The last of the panel, below its fold until the keyboard gets there.
  const create = panel.getByRole("link", { name: "Create account" });
  await expect(create).not.toBeInViewport();
  await expect(async () => {
    await page.keyboard.press("Tab");
    await expect(create).toBeFocused({ timeout: 100 });
  }).toPass({ intervals: [0] });
  await expect(create).toBeInViewport({ ratio: 1 });
});
