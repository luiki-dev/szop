// What is tested: the languages in the built application, in real browsers.
// Cases:
// - LNG-1.2, LNG-1.5: a Polish browser gets Polish texts, and the page says so
// - LNG-1.1, LNG-1.3, LNG-1.6, LNG-1.7: a language chosen in Settings is there
//   after a reload, and in another browser after a login
// - LNG-4.2, LNG-4.4: Settings changes the starting catalog to the language,
//   on lists too

import { randomUUID } from "node:crypto";
import { addItem, listWith } from "../support/list.ts";
import { logIn, password, registerVerified } from "../support/registration.ts";
import { expect, inOtherBrowser, test } from "../support/test.ts";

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

test("LNG-1.1, LNG-1.3, LNG-1.6, LNG-1.7: a chosen language follows the account to another browser", async ({
  page,
  browser,
}, testInfo) => {
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  await registerVerified(page, email, secret);
  await page.goto("/settings");
  const saved = page.waitForResponse("**/api/language");
  await page
    .getByRole("combobox", { name: "Interface language" })
    .selectOption("Polski");
  await expect(
    page.getByRole("heading", { level: 1, name: "Ustawienia" }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Język interfejsu" }),
  ).toBeFocused();
  expect((await saved).status()).toBe(204);
  await page.reload();
  await expect(
    page.getByRole("heading", { level: 1, name: "Ustawienia" }),
  ).toBeVisible();

  await inOtherBrowser(browser, testInfo.project.use, async (other) => {
    await logIn(other, email, secret);
    await expect(
      other.getByRole("heading", { level: 1, name: "Listy" }),
    ).toBeVisible();
    await expect(other.locator("html")).toHaveAttribute("lang", "pl");
  });
});

test("LNG-4.2, LNG-4.4: Settings changes the starting catalog to the language", async ({
  page,
}) => {
  const add = await listWith(page, 0);
  await addItem(add, "Milk");
  const list = page.url();
  await page.goto("/settings");
  await page
    .getByRole("combobox", { name: "Interface language" })
    .selectOption("Polski");
  const change = page.getByRole("button", { name: "Zmień na polski" });
  await change.click();
  await expect(change).toHaveCount(0);

  await page.goto(list);
  await expect(page.getByRole("button", { name: /^Mleko/ })).toBeVisible();
  await page.goto("/catalog");
  await page.getByRole("searchbox").fill("mleko owsiane");
  await expect(page.getByText("Mleko owsiane")).toBeVisible();
});
