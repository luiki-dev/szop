// What is tested: the app's screens in Polish and Ukrainian, in real browsers.
// Every screen is checked for English texts of the catalog, for texts cut or
// sticking out, and with axe: on a phone 390 px wide and on a desktop.
// Cases, for each language:
// - LNG-2.1: a list, its item and its menus
// - LNG-2.1, LNG-4.1: the catalog, its categories and the units
// - LNG-2.1: templates, the archive, Settings and the menu
// - LNG-2.1: the account screens and a missing page
// - LNG-2.1: the page of a sharing link, and the window of people
// - LNG-2.1: Contacts, a contact, and sharing a list with one
// Then:
// - LNG-2.6: only a page with Cyrillic letters downloads the font for them

import { randomUUID } from "node:crypto";
import { expectAccessible } from "../support/accessibility.ts";
import { catalogOf } from "../support/language.ts";
import { listWith } from "../support/list.ts";
import { password, registerVerified } from "../support/registration.ts";
import { expect, inOtherBrowser, test } from "../support/test.ts";

type Page = import("@playwright/test").Page;

for (const { language, locale, category } of [
  { language: "pl", locale: "pl-PL", category: "Owoce i warzywa" },
  { language: "uk", locale: "uk-UA", category: "Фрукти та овочі" },
] as const) {
  test.describe(`in ${locale}`, () => {
    test.use({ locale });
    // The texts are the same in every browser, and so is the font.
    test.skip(({ browserName }) => browserName === "firefox");
    test.beforeEach(async ({ page, isMobile }) => {
      test.slow();
      if (isMobile) await page.setViewportSize({ width: 390, height: 844 });
    });

    const { say, expectTranslated } = catalogOf(language);

    const check = async (page: Page, screen: string) => {
      await expectTranslated(page, screen);
      await expectAccessible(page);
    };
    const button = (page: Page, id: string, values = {}, context = "") =>
      page.getByRole("button", { name: say(id, values, context), exact: true });
    const item = (page: Page, id: string, values = {}, context = "") =>
      page.getByRole("menuitem", {
        name: say(id, values, context),
        exact: true,
      });

    const newList = async (page: Page, name: string) => {
      await page.goto("/lists/new");
      await page.getByRole("textbox", { name: say("Name") }).fill(name);
      await button(page, "Create list").click();
      await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
    };

    test("LNG-2.1: a list, its item and its menus", async ({ page }) => {
      await page.goto("/lists/new");
      await expect(button(page, "Create list")).toBeVisible();
      await check(page, "New list");
      await newList(page, "Biedronka");
      await expect(
        page.getByText(say("Nothing on this list yet")),
      ).toBeVisible();
      await check(page, "an empty list");

      const add = page.getByRole("combobox", {
        name: say("Add an item to {listName}", { listName: "Biedronka" }),
      });
      await add.fill("Xyz");
      await expectTranslated(page, "the suggestions");
      await add.press("Enter");
      await add.press("Escape");
      const row = page.getByRole("button", { name: /^Xyz/ });
      await expect(row).toBeVisible();
      await check(page, "a list with an item");

      await row.click();
      await expect(button(page, "Remove item")).toBeVisible();
      await check(page, "Edit item");
      await button(page, "Cancel").click();

      await button(page, "List actions").click();
      await expect(item(page, "Duplicate")).toBeVisible();
      await check(page, "the list's menu");
      await item(page, "Delete").click();
      await expect(page.getByRole("alertdialog")).toBeVisible();
      await check(page, "the question before deleting a list");
      await button(page, "Cancel").click();

      await page.getByRole("checkbox", { name: "Xyz" }).click();
      await expect(
        page.getByText(say("Everything's in the cart")),
      ).toBeVisible();
      await check(page, "a list with everything in the cart");

      await page.goto(`${page.url()}/add`);
      await expect(
        page.getByRole("searchbox", { name: say("Search the catalog") }),
      ).toBeVisible();
      await check(page, "Add from the catalog");

      await page.goto("/");
      await button(page, "Select").click();
      await check(page, "Lists, selecting");
    });

    test("LNG-2.1, LNG-4.1: the catalog, its categories and the units", async ({
      page,
    }) => {
      await page.goto("/catalog");
      await expect(page.getByText(category)).toBeVisible();
      await button(page, "Expand all").click();
      await expectTranslated(page, "the catalog");
      await button(page, "Collapse all").click();
      await check(page, "the catalog, collapsed");

      await button(page, "Add product").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check(page, "Add product");
      await button(page, "Cancel").click();

      await button(page, "Edit categories").click();
      await expect(button(page, "Done")).toBeVisible();
      await check(page, "Editing categories");
      await button(page, "Saved orders").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check(page, "Saved orders");
      await page.keyboard.press("Escape");
      await button(page, "Add category").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check(page, "Add category");

      await page.goto("/units");
      await button(page, "Add unit").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await check(page, "Units and Add unit");
      await button(page, "Cancel").click();
      await expect(page.getByRole("dialog")).toBeHidden();
      await check(page, "Units");
    });

    test("LNG-2.1: templates, the archive, Settings and the menu", async ({
      page,
      isMobile,
    }) => {
      await newList(page, "Biedronka");
      await button(page, "List actions").click();
      await item(page, "Save as template").click();
      const name = page.getByRole("dialog").getByRole("textbox");
      await expect(name).toBeFocused();
      await name.press("Enter");
      const saved = page.getByText(
        say("Template «{name}» saved", { name: "Biedronka" }),
      );
      await expect(saved).toBeVisible();
      await check(page, "a toast");
      await button(page, "List actions").click();
      await item(page, "Archive", {}, "the action").click();
      // The app goes to Lists once the server has the change: leaving the page
      // earlier would cancel the request.
      await expect(page).toHaveURL("/");

      await page.goto("/archive");
      await expect(page.getByText("Biedronka")).toBeVisible();
      await check(page, "the archive");
      await page.goto("/templates");
      await expect(page.getByText("Biedronka").first()).toBeVisible();
      await check(page, "Templates");
      await page.getByRole("link", { name: /^Biedronka/ }).click();
      await expect(page).toHaveURL(/\/templates\/[0-9a-f-]{36}$/);
      await check(page, "a template");
      await page.goto("/settings");
      await expect(
        page.getByRole("heading", { level: 1, name: say("Settings") }),
      ).toBeVisible();
      await check(page, "Settings");
      await page.keyboard.press("?");
      await expect(
        page.getByRole("dialog", { name: say("Keyboard shortcuts") }),
      ).toBeVisible();
      await check(page, "the keyboard shortcuts");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toBeHidden();
      if (isMobile) {
        await button(page, "Open menu").click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await check(page, "the menu");
      }
    });

    test("LNG-2.1: the account screens and a missing page", async ({
      page,
    }) => {
      for (const path of [
        "/login",
        "/register",
        "/register/resend",
        "/forgot-password",
        "/reset-password",
        "/verify",
        "/import",
        "/nowhere",
      ]) {
        await page.goto(path);
        await expect(page.getByRole("heading").first()).toBeAttached();
        await check(page, path);
      }
      await page.goto("/register");
      await button(page, "Create account").click();
      await expect(page.getByText(say("Enter your name."))).toBeVisible();
      await check(page, "the form's errors");
    });

    test("LNG-2.1: the page of a sharing link, and the window of people", async ({
      page,
      browser,
      baseURL,
    }) => {
      // The helpers read English, so the owner's browser speaks it.
      let link = "";
      await inOtherBrowser(
        browser,
        { baseURL, locale: "en-US" },
        async (ada) => {
          await registerVerified(
            ada,
            `${randomUUID()}@example.com`,
            password(),
          );
          await listWith(ada, 1);
          link = await ada.evaluate(async () => {
            const list = location.pathname.split("/").at(-1) ?? "";
            const answer = await fetch(`/api/lists/${list}/links/editor`, {
              method: "PUT",
            });
            return ((await answer.json()) as { url: string }).url;
          });
        },
      );

      const { pathname, search } = new URL(link);
      await page.goto(`${pathname}${search}`);
      await expect(button(page, "Join as a guest")).toBeVisible();
      await check(page, "the page of a link");
      await button(page, "Join as a guest").click();
      await expect(
        page.getByRole("checkbox", { name: "Item 1" }),
      ).toBeVisible();

      await button(page, "List actions").click();
      await item(page, "Who has access").click();
      const people = page.getByRole("dialog", { name: say("Who has access") });
      await expect(people.getByText("Ada", { exact: true })).toBeVisible();
      await check(page, "the window of people");
    });

    test("LNG-2.1: Contacts, a contact, and sharing a list with one", async ({
      page,
      browser,
      baseURL,
    }) => {
      // Registered in English, as the helpers read it, then moved here.
      await inOtherBrowser(
        browser,
        { baseURL, locale: "en-US" },
        async (ada) => {
          await registerVerified(
            ada,
            `${randomUUID()}@example.com`,
            password(),
          );
          await ada.evaluate(async (language) => {
            await fetch("/api/language", {
              method: "PUT",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ language }),
            });
          }, language);
          await page.context().addCookies(await ada.context().cookies());
        },
      );

      await page.goto("/contacts");
      await expect(
        page.getByText(say("You have no contacts yet")),
      ).toBeVisible();
      await check(page, "no contacts yet");
      await button(page, "New contact").click();
      const window = page.getByRole("dialog");
      await window.getByRole("textbox").first().fill("Marta");
      await window
        .getByRole("textbox", { name: say("Email") })
        .fill("marta@example.com");
      await check(page, "New contact");
      await button(page, "Save").click();
      await expect(window).toBeHidden();
      await page.getByRole("button", { name: /^Marta/ }).click();
      await expect(button(page, "Delete contact")).toBeVisible();
      await check(page, "a contact");
      await button(page, "Cancel").click();
      await expect(window).toBeHidden();
      await check(page, "Contacts");

      await newList(page, "Biedronka");
      await button(page, "List actions").click();
      await item(page, "Share").click();
      const email = page.getByRole("combobox", { name: say("Email") });
      await email.focus();
      await expect(page.getByRole("option", { name: /^Marta/ })).toBeVisible();
      await check(page, "the suggested contacts");
      await email.fill("jan@example.com");
      await window
        .getByRole("checkbox", { name: say("Save in contacts") })
        .check();
      await check(page, "an invitation saved in contacts");
    });
  });
}

for (const { locale, fonts } of [
  { locale: "en-US", fonts: 0 },
  { locale: "pl-PL", fonts: 0 },
  { locale: "uk-UA", fonts: 1 },
]) {
  test.describe(`the fonts in ${locale}`, () => {
    test.use({ locale });

    test("LNG-2.6: only a page with Cyrillic letters downloads the font for them", async ({
      page,
    }) => {
      const requested: string[] = [];
      page.on("request", (request) => {
        if (/onest.*\.woff2/.test(request.url())) requested.push(request.url());
      });
      await page.goto("/lists/new");
      await expect(page.getByRole("textbox")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      expect(requested).toHaveLength(fonts);
    });
  });
}
