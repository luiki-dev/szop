// What is tested: the languages in the built application, in real browsers.
// Cases:
// - LNG-1.2, LNG-1.5: a Polish browser gets Polish texts, and the page says so

import { expect, test } from "../support/test.ts";

test.describe("in a Polish browser", () => {
  test.use({ locale: "pl-PL" });

  test("LNG-1.2, LNG-1.5: the texts are Polish, and the page says so", async ({
    page,
  }) => {
    await page.route("**/assets/archive-page-*.js", (route) => route.abort());
    await page.goto("/archive");

    await expect(
      page.getByRole("button", { name: "Wczytaj ponownie" }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "pl");
  });
});
