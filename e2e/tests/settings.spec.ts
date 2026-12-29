// What is tested: the settings page: the password, the currency and the
// deletions, and the accessibility of the pages and dialogs that came with it.
//
// Cases:
// - ACC-3.6: a password changed in settings logs out the other browser
// - LIM-4.12: ten wrong passwords across the login and the settings block the
//   next one
// - ACC-5.2 ITM-1.3: the chosen currency, taken over by the list through the
//   settings' offer, is on the list, in the haul and in the price field
// - ACC-5.2: the longest prices cause no sideways scroll at 360 px
// - ACC-6.1: a deleted account leaves empty Lists with the panel, and its login
//   no longer works
// - ACC-7.3: a guest's deleted data leaves empty Lists with the panel
// - NFR-2.1: the new pages and dialogs pass axe

import { randomUUID } from "node:crypto";
import { expectAccessible } from "../support/accessibility.ts";
import { foldGuestPanel, guestPanel } from "../support/guest-panel.ts";
import { addItem, guestList } from "../support/list.ts";
import { latestEmail } from "../support/mailpit.ts";
import { logIn, password, registerVerified } from "../support/registration.ts";
import { expect, inOtherBrowser, test } from "../support/test.ts";

type Page = import("@playwright/test").Page;

const newEmail = () => `${randomUUID()}@example.com`;

async function openChangePassword(page: Page) {
  await page.getByRole("button", { name: "Change password" }).click();
  return page.getByRole("dialog", { name: "Change password" });
}

async function fillChange(
  dialog: import("@playwright/test").Locator,
  current: string,
  next: string,
) {
  await dialog.getByLabel("Current password", { exact: true }).fill(current);
  await dialog.getByLabel("New password", { exact: true }).fill(next);
  await dialog.getByLabel("Repeat new password", { exact: true }).fill(next);
  await dialog.getByRole("button", { name: "Change password" }).click();
}

// The currency is saved when the request has answered, not when it shows. The
// one list of the workspace keeps its own until the offer to change it is taken.
async function chooseCurrency(page: Page, code: string) {
  await page.goto("/settings");
  const saved = page.waitForResponse(
    (response) => response.request().method() === "PATCH",
  );
  await page.getByRole("combobox", { name: "Currency" }).selectOption(code);
  expect((await saved).ok()).toBe(true);
  await page.getByRole("button", { name: "Change in 1 list" }).click();
  await expect(page.getByText("Changed the currency in 1 list.")).toBeVisible();
}

test("ACC-3.6: a password changed in settings logs out the other browser", async ({
  page,
  browser,
}, testInfo) => {
  const email = newEmail();
  const secret = password();
  const next = password();
  await registerVerified(page, email, secret);

  await inOtherBrowser(browser, testInfo.project.use, async (other) => {
    await logIn(other, email, secret);
    await expect(other).toHaveURL("/");

    await page.goto("/settings");
    const dialog = await openChangePassword(page);
    await fillChange(dialog, secret, next);
    await expect(
      page.getByText("Password changed. Your other devices are logged out."),
    ).toBeVisible();

    await other.reload();
    await expect(other).toHaveURL(/\/login\?ended$/);
    await logIn(other, email, next);
    await expect(other).toHaveURL("/");
  });

  // This browser stays logged in.
  await page.reload();
  await expect(page.getByRole("main").getByText(email)).toBeVisible();
});

test("LIM-4.12: ten wrong passwords across the login and the settings block the next one", async ({
  page,
  browser,
}, testInfo) => {
  const email = newEmail();
  const secret = password();
  await registerVerified(page, email, secret);
  const refusal = "Too many tries. Try again in 15 minutes.";

  await inOtherBrowser(browser, testInfo.project.use, async (other) => {
    const tryLogIn = async (value: string) => {
      await other.getByLabel("Password", { exact: true }).fill(value);
      const answer = other.waitForResponse("**/api/auth/sign-in/email");
      await other.getByRole("button", { name: "Log in" }).click();
      return (await answer).status();
    };
    await other.goto("/login");
    await other.getByRole("textbox", { name: "Email" }).fill(email);
    for (let i = 0; i < 5; i++) {
      expect(await tryLogIn(password())).toBe(401);
    }

    await page.goto("/settings");
    const dialog = await openChangePassword(page);
    const tryChange = async (current: string) => {
      const answer = page.waitForResponse(
        (response) => response.request().method() === "POST",
      );
      await fillChange(dialog, current, password());
      return (await answer).status();
    };
    for (let i = 0; i < 5; i++) {
      expect(await tryChange(password())).not.toBe(429);
    }

    // The eleventh, a right one too.
    expect(await tryChange(secret)).toBe(429);
    await expect(dialog.getByText(refusal)).toBeVisible();
    expect(await tryLogIn(secret)).toBe(429);
    await expect(other.getByText(refusal)).toBeVisible();
  });
});

test("ACC-5.2 ITM-1.3: the chosen currency is on the list, in the haul and in the price field", async ({
  page,
}) => {
  await guestList(page);
  const url = page.url();
  const add = page.getByRole("combobox", {
    name: "Add an item to Weekend groceries",
  });
  await addItem(add, "Bananas");
  await addItem(add, "Milk");
  await chooseCurrency(page, "PLN");

  await page.goto(url);
  await page.getByRole("button", { name: /Bananas/ }).click();
  const sheet = page.getByRole("dialog", { name: "Edit item" });
  await expect(sheet.getByText("zł", { exact: true })).toBeVisible();
  await sheet.getByLabel("Price per unit").fill("1.20");
  await sheet.getByRole("button", { name: "Save" }).click();
  await expect(sheet).toBeHidden();
  await expect(
    page.getByRole("main").getByText("1.20 zł").first(),
  ).toBeVisible();

  await page.getByRole("checkbox", { name: "Bananas" }).click();
  await page.getByRole("button", { name: /^Cart/ }).click();
  await expect(page.getByRole("dialog", { name: "Cart" })).toContainText(
    "1.20 zł",
  );
});

// Spec 3.1 point 4: the longest amounts, on the narrowest phone. One unit costs
// 99999.99 at most, so a row and the haul reach the amount as 11 × 90909.09.
for (const [code, amount] of [
  ["CHF", "CHF 999,999.99"],
  ["PLN", "999,999.99 zł"],
] as const) {
  test(`ACC-5.2: ${amount} causes no sideways scroll at 360 px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await guestList(page);
    const url = page.url();
    const add = page.getByRole("combobox", {
      name: "Add an item to Weekend groceries",
    });
    await addItem(add, "Bananas");
    await addItem(add, "Milk");
    await chooseCurrency(page, code);
    await page.goto(url);

    // Nothing of the page or the open dialog is wider than it or past it.
    const fits = () =>
      page.evaluate(() => {
        const root = document.documentElement;
        const boxes = [root, ...document.querySelectorAll("[role=dialog]")];
        return boxes.every(
          (box) =>
            box.scrollWidth <= box.clientWidth &&
            box.getBoundingClientRect().right <= root.clientWidth,
        );
      });

    await page.getByRole("button", { name: /Bananas/ }).click();
    const sheet = page.getByRole("dialog", { name: "Edit item" });
    const price = sheet.getByLabel("Price per unit");
    // Refused, but typed: the field with its currency and error border.
    await price.fill("999999.99");
    await price.blur();
    await expect(sheet.getByRole("alert")).toBeVisible();
    expect(await fits()).toBe(true);
    await price.fill("90909.09");
    await sheet.getByRole("textbox", { name: "Quantity" }).fill("11");
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(sheet).toBeHidden();

    const row = page.getByRole("main").getByText(amount).first();
    await expect(row).toBeInViewport({ ratio: 1 });
    expect(await fits()).toBe(true);

    await page.getByRole("checkbox", { name: "Bananas" }).click();
    const haul = page.getByRole("button", { name: /^Cart/ });
    await expect(haul).toContainText(amount);
    expect(await fits()).toBe(true);
    await haul.click();
    await expect(page.getByRole("dialog", { name: "Cart" })).toContainText(
      amount,
    );
    expect(await fits()).toBe(true);
  });
}

async function expectNewVisitor(page: Page) {
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Create your first list")).toBeVisible();
  await expect(guestPanel(page)).toBeVisible();
}

test("ACC-6.1: a deleted account leaves empty Lists with the panel, and its login no longer works", async ({
  page,
}) => {
  const email = newEmail();
  const secret = password();
  await guestList(page);
  await registerVerified(page, email, secret);
  await expect(page.getByText("Weekend groceries")).toBeVisible();

  await page.goto("/settings");
  await page.getByRole("button", { name: "Delete my account" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: "Delete your account?",
  });
  await dialog.getByLabel("Your password", { exact: true }).fill(secret);
  await dialog.getByRole("button", { name: "Delete account" }).click();
  await expect(page.getByText("Your account was deleted.")).toBeVisible();
  await expectNewVisitor(page);
  await expect(page.getByRole("main")).toBeFocused();

  await logIn(page, email, secret);
  await expect(page.getByText("Wrong email or password.")).toBeVisible();
});

test("ACC-7.3: a guest's deleted data leaves empty Lists with the panel", async ({
  page,
}) => {
  await guestList(page);
  await page.goto("/settings");
  await page.getByRole("button", { name: "Delete my data" }).click();
  await page
    .getByRole("alertdialog", { name: "Delete your data?" })
    .getByRole("button", { name: "Delete my data" })
    .click();
  await expect(page.getByText("Your data was deleted.")).toBeVisible();
  await expectNewVisitor(page);
  await expect(page.getByRole("main")).toBeFocused();
});

test("NFR-2.1: the new pages and dialogs pass axe", async ({ page }) => {
  // Each state is scanned twice, in light and in dark.
  test.slow();
  const email = newEmail();
  const secret = password();
  const heading = (name: string) => page.getByRole("heading", { name });
  let resetLink = "";

  const states: [string, () => Promise<unknown>][] = [
    [
      "the guest's panel",
      async () => {
        await page.goto("/");
        await expect(guestPanel(page)).toBeVisible();
      },
    ],
    [
      "a guest's settings",
      async () => {
        await page.goto("/settings");
        await foldGuestPanel(page);
        await expect(heading("Prices")).toBeVisible();
      },
    ],
    [
      "Delete my data",
      async () => {
        await page.getByRole("button", { name: "Delete my data" }).click();
        await expect(page.getByRole("alertdialog")).toBeVisible();
      },
    ],
    [
      "an account's settings",
      async () => {
        await registerVerified(page, email, secret);
        await page.goto("/settings");
        await expect(heading("Delete account")).toBeVisible();
        await expect(heading("Prices")).toBeVisible();
      },
    ],
    [
      "Change password",
      async () => {
        await expect(await openChangePassword(page)).toBeVisible();
      },
    ],
    [
      "Delete my account",
      async () => {
        await page.goto("/settings");
        await page.getByRole("button", { name: "Delete my account" }).click();
        await expect(page.getByRole("alertdialog")).toBeVisible();
      },
    ],
    [
      "Forgot password",
      async () => {
        await page.context().clearCookies();
        await page.evaluate(() => {
          localStorage.clear();
        });
        await page.goto("/forgot-password");
        await expect(
          page.getByRole("button", { name: "Send the link" }),
        ).toBeVisible();
      },
    ],
    [
      "Check your inbox",
      async () => {
        await page.getByRole("textbox", { name: "Email" }).fill(email);
        await page.getByRole("button", { name: "Send the link" }).click();
        await expect(page).toHaveURL(/\/forgot-password\/sent$/);
        resetLink = (
          await latestEmail(email, {
            subject: "Reset your Szop password",
            page: "reset-password",
          })
        ).link;
      },
    ],
    [
      "the new password",
      async () => {
        await page.goto(resetLink);
        await expect(
          page.getByRole("button", { name: "Set the password" }),
        ).toBeVisible();
      },
    ],
    [
      "a link not valid",
      async () => {
        await page.goto("/reset-password");
        await expect(heading("Link not valid")).toBeVisible();
      },
    ],
    [
      "the login after a reset",
      async () => {
        await page.goto("/login?reset");
        await expect(page.getByRole("status")).toBeVisible();
      },
    ],
    [
      "the login after a session ended",
      async () => {
        await page.goto("/login?ended");
        await expect(page.getByRole("status")).toBeVisible();
      },
    ],
  ];
  for (const [name, open] of states) {
    await test.step(name, async () => {
      await open();
      await expectAccessible(page);
    });
  }
});
