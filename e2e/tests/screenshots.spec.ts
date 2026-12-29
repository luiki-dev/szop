// What is tested: how the screens look: each test compares one screen with its
// saved picture.
//
// Cases:
// - screenshots:
//   - lists-empty
//   - lists, in light and dark
//   - list, in light and dark
//   - login, in light and dark
//   - lists-selection
//   - list-item-editor
//   - list-category-picker
//   - list-haul-drawer
//   - list-confirmation-dialog
//   - list-toast
//   - list-suggestions
//   - list-duplicate-question
//   - list-save-offer
//   - list-catalog-browser
//   - catalog-product-form
//   - catalog-categories, in light and dark
//   - units, in light and dark
//   - list-haul-drawer-dark
//   - list-load-error
//   - lists-load-error
//   - not-found
//   - menu-drawer
//   - register
//   - register-sent
//   - verify-refused
//   - verify-failed
//   - import
//   - import-failed
//   - guest-panel
//   - settings-guest
//   - settings-account
//   - forgot-password
//   - forgot-sent
//   - reset-password
//   - reset-invalid
//   - share-invite, share-people, join, no-access, note-versions and
//     lists-shared, each in light and dark, on a phone at 360 px

import { randomInt, randomUUID } from "node:crypto";
import { foldGuestPanel, guestPanel } from "../support/guest-panel.ts";
import { addItem } from "../support/list.ts";
import {
  logIn,
  password,
  register,
  registerVerified,
} from "../support/registration.ts";
import { shot, stablePage } from "../support/screenshot.ts";
import { expect, inOtherBrowser, test } from "../support/test.ts";

type Page = import("@playwright/test").Page;
type Browser = import("@playwright/test").Browser;

// The key screens against their baselines (ADR 0086, decision 3). The data is
// built through the screens with fixed names. Chromium only: Firefox renders
// differently, and the baselines come from CI (the e2e-baselines workflow).
test.describe("screenshots", { tag: "@screenshot" }, () => {
  test.beforeEach(async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "baselines are Chromium's");
    await stablePage(page);
  });

  async function newList(page: Page, name: string, items: string[]) {
    await page.goto("/lists/new");
    const field = page.getByRole("textbox", { name: "Name" });
    await field.fill(name);
    await field.press("Enter");
    await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
    const add = page.getByRole("combobox", { name: `Add an item to ${name}` });
    for (const item of items) {
      await addItem(add, item);
    }
    await expect(page.getByRole("main").getByRole("listitem")).toHaveCount(
      items.length,
    );
    // The app holds every navigation while a change is being saved.
    await expect(
      page.getByRole("link", { name: "Back to lists" }),
    ).not.toHaveAttribute("aria-disabled");
  }

  // Three lists, the first the one with items; opened on Lists.
  async function withLists(page: Page) {
    await newList(page, "Hardware store", ["Screws"]);
    await newList(page, "Party", []);
    await newList(page, "Weekend groceries", ["Bananas", "Milk", "Bread"]);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Party" })).toBeVisible();
  }

  // A browser with no data shows the guest's panel; these pictures are about
  // the screen under it.
  async function openFolded(page: Page, path: string) {
    await page.goto(path);
    await foldGuestPanel(page);
  }

  // Random but always as wide: b, d, p and q share one width in the font, so
  // the address's mask is the same box every run.
  const sameWidthEmail = () =>
    `${Array.from({ length: 16 }, () => "bdpq"[randomInt(4)]).join("")}@example.com`;

  const schemes = ["light", "dark"] as const;

  test("lists-empty", async ({ page }) => {
    await openFolded(page, "/");
    await shot(page, "lists-empty", page.getByText("Create your first list"));
  });

  for (const scheme of schemes) {
    test(`lists-${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await withLists(page);
      await shot(page, `lists-${scheme}`, page.getByText("Hardware store"));
    });

    test(`list-${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await newList(page, "Weekend groceries", ["Bananas", "Milk", "Bread"]);
      await page.getByRole("textbox", { name: "Name" }).blur();
      await shot(page, `list-${scheme}`, page.getByText("Bananas"));
    });

    test(`login-${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.goto("/login");
      await shot(
        page,
        `login-${scheme}`,
        page.getByRole("button", { name: "Log in" }),
      );
    });
  }

  test("lists-selection", async ({ page }) => {
    await withLists(page);
    await page.getByRole("button", { name: "Select" }).click();
    await page.getByRole("checkbox", { name: "Party" }).check();
    await shot(page, "lists-selection", page.getByText(/^1 of 3 selected$/));
  });

  test("list-item-editor", async ({ page }) => {
    await newList(page, "Weekend groceries", ["Bananas", "Milk", "Bread"]);
    await page.getByRole("button", { name: /Bananas/ }).click();
    const sheet = page.getByRole("dialog", { name: "Edit item" });
    await sheet.getByRole("textbox", { name: "Quantity" }).fill("6");
    await shot(page, "list-item-editor", sheet);
  });

  test("list-category-picker", async ({ page }) => {
    await newList(page, "Weekend groceries", ["Bananas", "Milk", "Bread"]);
    await page.getByRole("button", { name: /Bananas/ }).click();
    await page.getByRole("button", { name: /^Category/ }).click();
    await shot(
      page,
      "list-category-picker",
      page.getByRole("radiogroup", { name: "Category" }),
    );
  });

  // Two items in the haul, one with a price, so its amounts and the line of
  // the items without a price show.
  async function openHaul(page: Page, name: string) {
    await newList(page, "Weekend groceries", ["Bananas", "Milk", "Bread"]);
    await page.getByRole("button", { name: /Bananas/ }).click();
    const sheet = page.getByRole("dialog", { name: "Edit item" });
    await sheet.getByLabel("Price per unit").fill("1.20");
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(sheet).toBeHidden();
    await page.getByRole("checkbox", { name: "Bananas" }).click();
    await page.getByRole("checkbox", { name: "Milk" }).click();
    await expect(page.getByText("2 of 3 items")).toBeVisible();
    await page.getByRole("button", { name: /^Cart/ }).click();
    const drawer = page.getByRole("dialog", { name: "Cart" });
    await expect(drawer).toContainText("€1.20");
    await shot(page, name, drawer);
  }

  test("list-haul-drawer", async ({ page }) => {
    await openHaul(page, "list-haul-drawer");
  });

  test("list-confirmation-dialog", async ({ page }) => {
    await newList(page, "Weekend groceries", ["Bananas", "Milk", "Bread"]);
    await page.getByRole("button", { name: "List actions" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await shot(page, "list-confirmation-dialog", page.getByRole("alertdialog"));
  });

  test("list-toast", async ({ page }) => {
    await newList(page, "Weekend groceries", ["Bananas", "Milk", "Bread"]);
    await page.getByRole("button", { name: /Bananas/ }).click();
    await page
      .getByRole("dialog", { name: "Edit item" })
      .getByRole("button", { name: "Remove item" })
      .click();
    await shot(page, "list-toast", page.getByText("Removed Bananas"));
  });

  const addField = (page: Page) =>
    page.getByRole("combobox", { name: "Add an item to Weekend groceries" });

  test("list-suggestions", async ({ page }) => {
    await newList(page, "Weekend groceries", ["Bananas"]);
    await addField(page).fill("milk");
    await shot(
      page,
      "list-suggestions",
      page.getByRole("listbox", { name: "Suggestions" }),
    );
  });

  test("list-duplicate-question", async ({ page }) => {
    await newList(page, "Weekend groceries", ["Bananas", "Milk"]);
    await addField(page).fill("milk");
    await addField(page).press("Enter");
    await shot(
      page,
      "list-duplicate-question",
      page.getByText(/is already on the list/).first(),
    );
  });

  test("list-save-offer", async ({ page }) => {
    await newList(page, "Weekend groceries", ["Bananas", "Birthday candles"]);
    await shot(
      page,
      "list-save-offer",
      page.getByRole("button", { name: "Save to catalog" }),
    );
  });

  test("list-catalog-browser", async ({ page }) => {
    await newList(page, "Weekend groceries", ["Apples"]);
    await page.getByRole("link", { name: "Add from the catalog" }).click();
    for (const name of [/^Fruit & vegetables/, /^Fresh fruit/]) {
      await page.getByRole("button", { name }).click();
    }
    await page.getByRole("checkbox", { name: /^Bananas/ }).check();
    await page.getByRole("checkbox", { name: /^Pears/ }).check();
    // The clicks above may have scrolled the page: the picture starts at the top.
    await page.evaluate(() => {
      window.scrollTo(0, 0);
    });
    await shot(
      page,
      "list-catalog-browser",
      page.getByRole("button", { name: "Add 2 items" }),
    );
  });

  test("catalog-product-form", async ({ page }) => {
    await openFolded(page, "/catalog");
    await page.getByRole("button", { name: "Add product" }).click();
    const form = page.getByRole("dialog", { name: "Add product" });
    await form.getByLabel("Name").fill("Oat drink");
    await form.getByLabel("Price per unit").fill("1.29");
    await shot(page, "catalog-product-form", form);
  });

  for (const scheme of schemes) {
    // The category mode with Dairy & eggs open on its subcategories.
    test(`catalog-categories-${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openFolded(page, "/catalog");
      await page.getByRole("button", { name: "Edit categories" }).click();
      await page.getByRole("button", { name: /^Dairy & eggs, / }).click();
      await shot(
        page,
        `catalog-categories-${scheme}`,
        page.getByRole("button", { name: "Move Cheese", exact: true }),
      );
    });

    test(`units-${scheme}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme });
      await openFolded(page, "/units");
      await shot(
        page,
        `units-${scheme}`,
        page.getByRole("button", { name: /^pack/ }),
      );
    });
  }

  test("list-haul-drawer-dark", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await openHaul(page, "list-haul-drawer-dark");
  });

  test("list-load-error", async ({ page }) => {
    await newList(page, "Weekend groceries", ["Bananas"]);
    const url = page.url();
    await page.route("**/api/lists/*", (route) =>
      route.fulfill({ status: 500, json: {} }),
    );
    await page.goto(url);
    const heading = page.getByRole("heading", {
      name: "The list could not be loaded.",
    });
    await shot(page, "list-load-error", heading, [
      heading.locator("xpath=following-sibling::p"),
    ]);
  });

  test("lists-load-error", async ({ page }) => {
    await page.route("**/api/lists", (route) =>
      route.fulfill({ status: 500, json: {} }),
    );
    await page.goto("/");
    await shot(
      page,
      "lists-load-error",
      page.getByRole("heading", { name: "The lists could not be loaded." }),
    );
  });

  test("not-found", async ({ page }) => {
    await openFolded(page, "/no-such-page");
    await shot(
      page,
      "not-found",
      page.getByRole("heading", { name: "Nothing here" }),
    );
  });

  test("menu-drawer", async ({ page, isMobile }) => {
    test.skip(!isMobile, "a desktop shows the menu as the sidebar");
    await withLists(page);
    await page.getByRole("button", { name: "Open menu" }).click();
    await shot(
      page,
      "menu-drawer",
      page.getByRole("navigation", { name: "Menu" }),
    );
  });

  test("register", async ({ page }) => {
    await page.goto("/register");
    await shot(
      page,
      "register",
      page.getByRole("button", { name: "Create account" }),
    );
  });

  test("register-sent", async ({ page }) => {
    await register(page, sameWidthEmail());
    await shot(page, "register-sent", page.getByRole("main"));
  });

  test("verify-refused", async ({ page }) => {
    await page.goto("/verify");
    await shot(
      page,
      "verify-refused",
      page.getByRole("heading", { name: "Link not valid" }),
    );
  });

  test("verify-failed", async ({ page }) => {
    await page.route("**/api/auth/verify-email*", (route) =>
      route.fulfill({ status: 500, json: {} }),
    );
    await page.goto("/verify?token=broken");
    await shot(
      page,
      "verify-failed",
      page.getByText("Your address isn't confirmed yet."),
    );
  });

  // A guest with two lists who logs in to an account: the app asks at /import.
  async function atImport(
    page: Page,
    browser: Browser,
    use: Parameters<typeof inOtherBrowser>[1],
  ) {
    const email = `${randomUUID()}@example.com`;
    const secret = password();
    // Its own client address, or the sign-up rate limit counts it with this test's.
    await inOtherBrowser(browser, use, (other) =>
      registerVerified(other, email, secret),
    );
    await newList(page, "Weekend groceries", ["Bananas", "Milk"]);
    await newList(page, "Hardware store", ["Screws"]);
    await logIn(page, email, secret);
    await expect(page).toHaveURL(/\/import$/);
  }

  test("import", async ({ page, browser }, testInfo) => {
    await atImport(page, browser, testInfo.project.use);
    await shot(page, "import", page.getByText("2 of 2 ticked"));
  });

  test("import-failed", async ({ page, browser }, testInfo) => {
    await atImport(page, browser, testInfo.project.use);
    await page.route("**/api/import", (route) => {
      if (route.request().method() === "POST") return route.abort();
      return route.fallback();
    });
    await page.getByRole("button", { name: "Import 2 lists" }).click();
    await shot(page, "import-failed", page.getByText(/The import failed/));
  });

  test("guest-panel", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("Create your first list")).toBeVisible();
    await shot(page, "guest-panel", guestPanel(page));
  });

  test("settings-guest", async ({ page }) => {
    await openFolded(page, "/settings");
    await shot(
      page,
      "settings-guest",
      page.getByRole("combobox", { name: "Currency" }),
    );
  });

  test("settings-account", async ({ page }) => {
    await registerVerified(page, sameWidthEmail(), password());
    // A fresh load, without the toast of the confirmation.
    await page.goto("/settings");
    await shot(
      page,
      "settings-account",
      page.getByRole("combobox", { name: "Currency" }),
    );
  });

  test("forgot-password", async ({ page }) => {
    await page.goto("/forgot-password");
    await shot(
      page,
      "forgot-password",
      page.getByRole("button", { name: "Send the link" }),
    );
  });

  test("forgot-sent", async ({ page }) => {
    await page.goto("/forgot-password");
    await page.getByRole("textbox", { name: "Email" }).fill(sameWidthEmail());
    await page.getByRole("button", { name: "Send the link" }).click();
    await expect(page).toHaveURL(/\/forgot-password\/sent$/);
    await shot(page, "forgot-sent", page.getByRole("main"));
  });

  test("reset-password", async ({ page }) => {
    // The server knows no such link: the page is told that it works.
    await page.route("**/api/password/reset/check", (route) =>
      route.fulfill({ status: 204 }),
    );
    await page.goto("/reset-password?token=picture");
    await shot(
      page,
      "reset-password",
      page.getByRole("button", { name: "Set the password" }),
    );
  });

  test("reset-invalid", async ({ page }) => {
    await page.goto("/reset-password");
    await shot(
      page,
      "reset-invalid",
      page.getByRole("heading", { name: "Link not valid" }),
    );
  });

  // The screens of sharing, the phone at its narrowest.
  async function shareLink(page: Page) {
    return page.evaluate(async () => {
      const list = location.pathname.split("/").at(-1) ?? "";
      const answer = await fetch(`/api/lists/${list}/links/shopper`, {
        method: "PUT",
      });
      const { url } = (await answer.json()) as { url: string };
      return url.slice(new URL(url).origin.length);
    });
  }

  // Ada's list with a link, made in a browser of her own.
  async function adasList(
    browser: Browser,
    use: Parameters<typeof inOtherBrowser>[1],
    run: (link: string, ada: Page) => Promise<void>,
  ) {
    await inOtherBrowser(browser, use, async (ada) => {
      await registerVerified(ada, sameWidthEmail(), password());
      await newList(ada, "Weekend groceries", ["Bananas", "Milk"]);
      await run(await shareLink(ada), ada);
    });
  }

  // The server's clock is real, so the dates it names change every day.
  const until = (page: Page) => page.getByText(/(Valid|invitation) until/);

  async function openSharing(page: Page) {
    await page.getByRole("button", { name: "List actions" }).click();
    await page
      .getByRole("menuitem", { name: /^(Share|Who has access)/ })
      .click();
  }

  for (const scheme of schemes) {
    test.describe(`sharing, ${scheme}`, () => {
      test.beforeEach(async ({ page, isMobile }) => {
        await page.emulateMedia({ colorScheme: scheme });
        if (isMobile) {
          await page.setViewportSize({ width: 360, height: 740 });
        }
      });

      test(`share-invite-${scheme}`, async ({ page }) => {
        await registerVerified(page, sameWidthEmail(), password());
        await newList(page, "Weekend groceries", ["Bananas", "Milk"]);
        await openSharing(page);
        await shot(
          page,
          `share-invite-${scheme}`,
          page.getByRole("dialog", { name: "Share list" }),
        );
      });

      test(`share-people-${scheme}`, async ({ page }) => {
        await registerVerified(page, sameWidthEmail(), password());
        await newList(page, "Weekend groceries", ["Bananas", "Milk"]);
        await shareLink(page);
        await page.reload();
        await openSharing(page);
        const people = page.getByRole("dialog", { name: "Who has access" });
        await shot(
          page,
          `share-people-${scheme}`,
          people.getByText("Link: can shop"),
          [until(page)],
        );
      });

      test(`join-${scheme}`, async ({ page, browser }, testInfo) => {
        await adasList(browser, testInfo.project.use, async (link) => {
          await page.goto(link);
          await shot(
            page,
            `join-${scheme}`,
            page.getByRole("button", { name: "Join as a guest" }),
          );
        });
      });

      test(`no-access-${scheme}`, async ({
        page,
        browser,
        isMobile,
      }, testInfo) => {
        await adasList(browser, testInfo.project.use, async (link, ada) => {
          await page.goto(link);
          await page.getByRole("button", { name: "Join as a guest" }).click();
          await expect(
            page.getByRole("checkbox", { name: "Bananas" }),
          ).toBeVisible();
          await ada.reload();
          await openSharing(ada);
          await ada.getByRole("button", { name: /from a link/ }).click();
          await ada.getByRole("menuitem", { name: "Remove access" }).click();
          await ada
            .getByRole("alertdialog")
            .getByRole("button", { name: "Remove access" })
            .click();
          const closed = page.getByRole("heading", {
            name: "You no longer have access to this list",
          });
          await expect(closed).toBeVisible();
          // The notice of the joining is not part of this screen.
          await page.reload();
          await expect(closed).toBeVisible();
          // On a desktop the guest's panel opens over the card.
          if (!isMobile) {
            await foldGuestPanel(page);
          }
          await shot(page, `no-access-${scheme}`, closed);
        });
      });

      test(`note-versions-${scheme}`, async ({ page }) => {
        await newList(page, "Weekend groceries", ["Bananas", "Milk"]);
        await page.getByRole("button", { name: "List actions" }).click();
        await page.getByRole("menuitem", { name: "List note" }).click();
        await page
          .getByRole("textbox", { name: "Note" })
          .fill("Oat milk, not soy.");
        // Somebody else saves first.
        await page.evaluate(async () => {
          const list = location.pathname.split("/").at(-1) ?? "";
          await fetch(`/api/lists/${list}/note`, {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              note: "The bakery closes at six.",
              base: null,
            }),
          });
        });
        await page.getByRole("button", { name: "Save" }).click();
        await shot(
          page,
          `note-versions-${scheme}`,
          page.getByRole("dialog", { name: "The note has two versions" }),
        );
      });

      test(`lists-shared-${scheme}`, async ({ page, browser }, testInfo) => {
        await adasList(browser, testInfo.project.use, async (link) => {
          await registerVerified(page, sameWidthEmail(), password());
          await newList(page, "Hardware store", ["Screws"]);
          await shareLink(page);
          await page.goto(link);
          await expect(
            page.getByRole("checkbox", { name: "Bananas" }),
          ).toBeVisible();
          // A fresh load, without the notice of the joining.
          await page.goto("/");
          await shot(
            page,
            `lists-shared-${scheme}`,
            page.getByLabel("Weekend groceries: shared with me"),
          );
        });
      });
    });
  }
});
