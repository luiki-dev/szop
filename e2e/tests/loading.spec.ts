import { expect, test } from "../support/test.ts";

test("NFR-3.4: a move from Lists to a list keeps Lists on screen", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "New list" }).click();
  const field = page.getByRole("textbox", { name: "List name" });
  await field.fill("Slow shop");
  await field.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await page.getByRole("link", { name: "Back to lists" }).click();
  // A reload empties the cache: the list is not there to open at once.
  await page.reload();
  const row = page.getByRole("link", { name: "Slow shop" });
  await expect(row).toBeVisible();

  // Hold the list's own request for one second (the lists' request is
  // /api/lists, which the pattern does not match).
  await page.route("**/api/lists/*", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    await new Promise((resolve) => setTimeout(resolve, 1000));
    return route.continue();
  });
  await row.click();

  await expect(row).toHaveAttribute("aria-busy", "true");
  await expect(page.locator("[data-slot=navigation-bar]")).toBeVisible();
  await expect(page.getByTestId("skeleton-card")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "New list" })).toBeVisible();

  await expect(field).toHaveValue("Slow shop");
  await expect(page.locator("[data-slot=navigation-bar]")).toHaveCount(0);
});
