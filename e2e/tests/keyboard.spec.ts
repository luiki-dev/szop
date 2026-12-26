// What is tested: the app by the keyboard alone, in real browsers. No test here
// uses Tab, a click or a tap, but where it says so.
// Cases:
// - KEY-1.9: a whole shopping round
// - KEY-1.9: the catalog: a category, a product's form and its picker
// - KEY-1.9: Settings and the units: the arrows reach every control
// - KEY-1.9: from the menu to a new account
// - KEY-2.6: the shortcuts on a Ukrainian layout
// - KEY-3.1, KEY-3.2: the window of ? and the labels of F, with axe
// - KEY-3.5: the switch and the menus' letters are only for a mouse or a
//   touchpad
// - KEY-4.1: F6 reaches the message, its action and its Close
// - KEY-4.1: F6 reaches the message over the open cart, and Esc closes only it

import { randomUUID } from "node:crypto";
import { expectAccessible } from "../support/accessibility.ts";
import { guestList, listWith } from "../support/list.ts";
import { password } from "../support/registration.ts";
import { expect, test } from "../support/test.ts";

type Page = import("@playwright/test").Page;

const press = async (page: Page, ...keys: string[]) => {
  for (const key of keys) await page.keyboard.press(key);
};

const focused = (page: Page) => page.locator("*:focus");

const openLists = async (page: Page) => {
  await page.goto("/");
  // The title and "New list" stand there before the app listens to the keys.
  await expect(page.getByText("Create your first list")).toBeVisible();
};

// The first Esc may only close what the field suggests.
const leaveField = async (page: Page) => {
  const field = page.locator("input:focus");
  while ((await field.count()) > 0) await press(page, "Escape");
};

// By the arrows. A quantity has ↑ and ↓ for itself, and → leaves it.
const walkTo = (page: Page, target: ReturnType<Page["locator"]>) =>
  expect(async () => {
    const there = () => expect(target).toBeFocused({ timeout: 100 });
    if (
      await there().then(
        () => true,
        () => false,
      )
    )
      return;
    const quantity = page.locator("input[inputmode=decimal]:focus");
    await press(
      page,
      (await quantity.count()) > 0 ? "ArrowRight" : "ArrowDown",
    );
    await there();
  }).toPass({ intervals: [0] });

test.describe("on a desktop", () => {
  test.skip(({ isMobile }) => isMobile, "a phone has no keyboard");

  test("KEY-1.9: a whole shopping round", async ({ page }) => {
    await openLists(page);
    await press(page, "n");
    await expect(page.getByRole("textbox", { name: "Name" })).toBeFocused();
    await page.keyboard.type("Weekend");
    await press(page, "Enter");
    await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);

    const add = page.getByRole("combobox", { name: "Add an item to Weekend" });
    await expect(add).toBeVisible();
    await leaveField(page);
    await press(page, "a");
    await expect(add).toBeFocused();
    const main = page.getByRole("main");
    for (const name of ["Aaa", "Bbb", "Ccc"]) {
      await page.keyboard.type(name);
      await press(page, "Enter");
      await expect(
        main.getByRole("button", { name: new RegExp(`^${name}`) }),
      ).toBeVisible();
    }

    // The row's form, and the category picker inside it.
    await leaveField(page);
    await press(page, "Home");
    await expect(focused(page)).toHaveAccessibleName(/^Aaa/);
    await press(page, "Enter");
    const edit = page.getByRole("dialog", { name: "Edit item" });
    await expect(edit).toBeVisible();
    const category = edit.getByRole("button", { name: /^Category/ });
    await walkTo(page, category);
    await press(page, "Enter");
    const search = page.getByRole("searchbox", { name: "Search categories" });
    await expect(search).toBeVisible();
    await press(page, "Escape");
    await expect(search).toBeHidden();
    await expect(edit).toBeVisible();
    await press(page, "Escape");
    await expect(edit).toBeHidden();
    // While it fades out, Esc is still the window's.
    await expect(page.locator("[role=dialog][data-closed]")).toHaveCount(0);
    await expect(focused(page)).toHaveAccessibleName(/^Aaa/);

    // Into the cart: the focus goes to the next one.
    await press(page, "Space");
    await expect(focused(page)).toHaveAccessibleName(/^Bbb/);
    await press(page, "Space");
    await expect(focused(page)).toHaveAccessibleName(/^Ccc/);
    await press(page, "d");
    await expect(page.getByText("Removed Ccc")).toBeVisible();
    await press(page, "z");
    await expect(main.getByRole("button", { name: /^Ccc/ })).toBeVisible();

    // To the lists, once the change is saved (NET-1.8), and back to this one.
    await expect(
      page.getByRole("link", { name: "Back to lists" }),
    ).not.toHaveAttribute("aria-disabled");
    await press(page, "Escape");
    await expect(page).toHaveURL("/");
    await press(page, "Home");
    await expect(focused(page)).toHaveAccessibleName(/^Weekend/);
    await press(page, "Enter");
    await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  });

  test("KEY-1.9: the catalog: a category, a product's form and its picker", async ({
    page,
  }) => {
    await openLists(page);
    await press(page, "g", "c");
    await expect(page).toHaveURL(/\/catalog$/);
    const fruit = page.getByRole("button", { name: /^Fruit & vegetables/ });
    await expect(fruit).toBeVisible();
    await press(page, "Home");
    await expect(fruit).toBeFocused();
    await press(page, "ArrowRight");
    await expect(fruit).toHaveAttribute("aria-expanded", "true");
    await press(page, "ArrowLeft");
    await expect(fruit).toHaveAttribute("aria-expanded", "false");

    await press(page, "n");
    const form = page.getByRole("dialog");
    await expect(form.getByRole("textbox", { name: "Name" })).toBeVisible();
    await walkTo(page, form.getByRole("textbox", { name: "Name" }));
    await page.keyboard.type("Dragon tea");
    await press(page, "Enter");
    await expect(form).toBeHidden();

    await press(page, "/");
    await expect(page.getByRole("searchbox")).toBeFocused();
    await page.keyboard.type("dragon tea");
    await expect(
      page.getByRole("main").getByRole("button", { name: /^Dragon tea/ }),
    ).toBeVisible();
  });

  test("KEY-1.9: Settings and the units: the arrows reach every control", async ({
    page,
  }) => {
    for (const [letter, path] of [
      ["s", "/settings"],
      ["u", "/units"],
    ] as const) {
      await openLists(page);
      await press(page, "g", letter);
      await expect(page).toHaveURL(path);
      await expect(page.getByRole("main").locator("button")).not.toHaveCount(0);

      // Each control is marked until the focus has been on it.
      const wanted = await page.getByRole("main").evaluate((main) => {
        const controls = [
          ...main.querySelectorAll<HTMLElement>(
            "a[href], button, input, select",
          ),
        ].filter(
          (one) =>
            one.checkVisibility({ visibilityProperty: true }) &&
            !one.matches(":disabled, [aria-hidden=true], [data-shortcut]"),
        );
        for (const one of controls) one.dataset["wanted"] = "";
        return controls.length;
      });
      expect(wanted).toBeGreaterThan(3);
      const left = page.locator("[data-wanted]");
      for (let i = 0; i < 100 && (await left.count()) > 0; i++) {
        await press(page, "ArrowDown");
        await focused(page).evaluate((one) => {
          one.removeAttribute("data-wanted");
        });
      }
      await expect(left).toHaveCount(0);
    }
  });

  test("KEY-1.9: from the menu to a new account", async ({ page }) => {
    await openLists(page);
    await press(page, "g", "i");
    await expect(page).toHaveURL(/\/login$/);
    const create = page.getByRole("link", { name: "Create account" }).last();
    await expect(create).toBeVisible();
    await press(page, "Escape");
    await walkTo(page, create);
    await press(page, "Enter");
    await expect(page).toHaveURL(/\/register$/);

    const secret = password();
    const values = [
      ["Your name", "Ada"],
      ["Email", `${randomUUID()}@example.com`],
      ["Password", secret],
      ["Repeat password", secret],
    ] as const;
    for (const [label, value] of values) {
      const field = page.getByLabel(label, { exact: true });
      await walkTo(page, field);
      await page.keyboard.type(value);
    }
    await press(page, "Enter");
    await expect(page).toHaveURL(/\/register\/sent$/);
  });

  test("KEY-2.6: the shortcuts on a Ukrainian layout", async ({ page }) => {
    // What the browser sends for the key in the place of `code`.
    const type = (key: string, code: string, shiftKey = false) =>
      page.evaluate(
        (event) => {
          for (const kind of ["keydown", "keyup"])
            (document.activeElement ?? document.body).dispatchEvent(
              new KeyboardEvent(kind, {
                ...event,
                bubbles: true,
                cancelable: true,
              }),
            );
        },
        { key, code, shiftKey },
      );
    await openLists(page);
    await type(",", "Slash", true);
    const help = page.getByRole("dialog");
    await expect(help).toBeVisible();
    await press(page, "Escape");
    await expect(help).toBeHidden();
    await type("п", "KeyG");
    await type("с", "KeyC");
    await expect(page).toHaveURL(/\/catalog$/);
    await expect(
      page.getByRole("button", { name: /^Fruit & vegetables/ }),
    ).toBeVisible();
    await type("т", "KeyN");
    await expect(page.getByRole("dialog")).toBeVisible();
  });

  test("KEY-3.1, KEY-3.2: the window of ? and the labels of F, with axe", async ({
    page,
  }, testInfo) => {
    await listWith(page, 3);
    const attach = async (name: string) => {
      for (const colorScheme of ["light", "dark"] as const) {
        await page.emulateMedia({ colorScheme });
        await testInfo.attach(`${name}-${colorScheme}`, {
          body: await page.screenshot(),
          contentType: "image/png",
        });
      }
    };
    const labels = page.getByTestId("shortcut-labels");
    await leaveField(page);
    await press(page, "Home", "Space", "f");
    await expect(labels.getByText("Space")).toBeVisible();
    await expectAccessible(page);
    // They follow the list as the checked item leaves it.
    await expect(labels.getByText("Esc")).toBeVisible();
    await attach("labels");

    // The next key takes them away and does its own work.
    await press(page, "?");
    await expect(labels).toBeHidden();
    const help = page.getByRole("dialog");
    await expect(help).toBeVisible();
    await expectAccessible(page);
    await attach("help");
    await press(page, "Escape");
    await expect(help).toBeHidden();

    await press(page, "g");
    await expect(
      page.getByRole("status").filter({ hasText: "Catalog" }),
    ).toBeVisible();
    await expectAccessible(page);
    await attach("screens");
  });

  test("KEY-4.1: F6 reaches the message, its action and its Close", async ({
    page,
  }) => {
    await listWith(page, 2);
    await leaveField(page);
    await press(page, "Home", "d");
    const removed = page.getByText("Removed Item 1");
    await expect(removed).toBeVisible();
    await press(page, "F6", "ArrowDown");
    await expect(page.getByRole("button", { name: "Undo" })).toBeFocused();
    await press(page, "ArrowDown");
    await expect(page.getByRole("button", { name: "Close" })).toBeFocused();
    await press(page, "ArrowUp", "Enter");
    await expect(removed).toBeHidden();
    await expect(
      page.getByRole("main").getByRole("button", { name: /^Item 1/ }),
    ).toBeVisible();
  });

  test("KEY-4.1: F6 reaches the message over the open cart, and Esc closes only it", async ({
    page,
  }) => {
    // Narrow enough for the cart to be a drawer and not a panel beside.
    await page.setViewportSize({ width: 600, height: 700 });
    await listWith(page, 3);
    await leaveField(page);
    await press(page, "Home", "Space");
    await expect(focused(page)).toHaveAccessibleName(/^Item 2/);
    await press(page, "d");
    const removed = page.getByText("Removed Item 2");
    await expect(removed).toBeVisible();
    await press(page, "h");
    const cart = page.getByRole("dialog", { name: "Cart" });
    await expect(cart).toBeVisible();
    await press(page, "F6", "ArrowDown");
    await expect(page.locator("button:focus")).toHaveText("Undo");
    await press(page, "Escape");
    await expect(removed).toBeHidden();
    await expect(cart).toBeVisible();
    await press(page, "Escape");
    await expect(cart).toBeHidden();
  });
});

test("KEY-3.5: the switch and the menus' letters are only for a mouse or a touchpad", async ({
  page,
  isMobile,
}) => {
  await guestList(page);
  await page.getByRole("button", { name: "List actions" }).click();
  const entry = page.getByRole("menuitem", { name: /^Rename/ });
  await expect(entry).toBeVisible();
  await expect(entry.locator("kbd")).toBeVisible({ visible: !isMobile });
  await page.goto("/settings");
  await expect(
    page.getByRole("heading", { name: "This device" }),
  ).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Keyboard shortcuts" }),
  ).toBeVisible({ visible: !isMobile });
});
