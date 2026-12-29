// What is tested: sharing a list between two people in two browsers, against
// the real server.
//
// Each new screen on the way passes axe; the phone is 360 px wide.
//
// Cases:
// - UC-10: an invitation by email, and each sees what the other does within 5 s
// - UC-11, UC-12: a guest joins by a copied link, their name stands in Ada's
//   cart, and after Ada removes them the list and the link are closed to them
// - SHR-4, SYN-2: two change the note and the second sees two versions
// - SHR-3.3, SHR-5.3, SHR-5.4: an editor's own catalog on somebody's list, the
//   mark, the window of people and leaving from the row's menu on Lists
// - SHR-3.3: a guest without a catalog saves to one of their own, and leaves
//   from the window of people
// - SHR-2.2: a guest opens a shopper's link and joins, with the token in no
//   address but the preview's own
// - SHR-2.3: "Log in" from the menu comes back to the list, and Back then shows
//   Lists

import { randomUUID } from "node:crypto";
import { expectAccessible } from "../support/accessibility.ts";
import { addItem, listWith } from "../support/list.ts";
import { latestEmail } from "../support/mailpit.ts";
import { password, registerVerified } from "../support/registration.ts";
import { expect, inOtherBrowser, test } from "../support/test.ts";

type Page = import("@playwright/test").Page;

const within = { timeout: 5_000 };
const narrow = { width: 360, height: 740 };
type Use = Parameters<typeof inOtherBrowser>[1];
type Role = "shopper" | "editor";

// The project's own browser, the phone at its narrowest.
const sized = (use: Use, isMobile: boolean) =>
  isMobile ? { ...use, viewport: narrow } : use;

test.beforeEach(async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize(narrow);
});

const account = (page: Page, name = "Ada") =>
  registerVerified(page, `${randomUUID()}@example.com`, password(), name);

// As Ada: a new account with a list of that many items.
async function ownList(page: Page, items = 1) {
  await account(page);
  await listWith(page, items);
  return new URL(page.url()).pathname.split("/").at(-1) ?? "";
}

async function sharedList(page: Page, role: Role = "shopper") {
  const listId = await ownList(page);
  const link = await page.evaluate(async (path) => {
    const answer = await fetch(path, { method: "PUT" });
    return (await answer.json()) as { url: string };
  }, `/api/lists/${listId}/links/${role}`);
  return { listId, url: new URL(link.url) };
}

async function joinAsGuest(guest: Page, url: URL, name: string) {
  await guest.goto(`${url.pathname}${url.search}`);
  const field = guest.getByRole("textbox", { name: "Your name" });
  await expect(field).toBeVisible();
  await expectAccessible(guest);
  await field.fill(name);
  await guest.getByRole("button", { name: "Join as a guest" }).click();
  await expect(guest.getByRole("checkbox", { name: "Item 1" })).toBeVisible();
}

async function openPeople(page: Page) {
  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: /^(Share|Who has access)/ }).click();
}

const check = (page: Page, item: string) =>
  page.getByRole("checkbox", { name: item }).click();
const inCart = (page: Page, item: string) =>
  page
    .getByRole("region", { name: "Cart" })
    .getByRole("button", { name: `Put ${item} back` });
const addField = (page: Page) =>
  page.getByRole("combobox", { name: "Add an item to Weekend groceries" });

// A mark that a reload would lose: what comes after it came by itself.
const mark = (page: Page) =>
  page.evaluate(() => {
    document.body.dataset["sameDocument"] = "";
  });
const expectNoReload = async (page: Page) => {
  expect(
    await page.evaluate(() => "sameDocument" in document.body.dataset),
  ).toBe(true);
};

test("UC-10: Ada invites by email, and each sees what the other does within 5 s without a reload", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  const listId = await ownList(page, 2);
  const email = `${randomUUID()}@example.com`;
  const use = sized(testInfo.project.use, isMobile);

  await inOtherBrowser(browser, use, async (ben) => {
    await registerVerified(ben, email, password(), "Ben");

    await openPeople(page);
    const invite = page.getByRole("dialog", { name: "Share list" });
    await invite.getByRole("combobox", { name: "Email" }).fill(email);
    await expectAccessible(page);
    await invite.getByRole("button", { name: "Send invitation" }).click();
    const people = page.getByRole("dialog", { name: "Who has access" });
    await expect(people.getByText(`Invitation sent to ${email}`)).toBeVisible();
    await expectAccessible(page);

    const letter = await latestEmail(email, {
      subject: "An invitation to a list on Szop",
      page: "join",
    });
    await ben.goto(letter.link);
    await expect(ben).toHaveURL(`/lists/${listId}`);
    await expect(ben.getByRole("checkbox", { name: "Item 1" })).toBeVisible();
    // Ada's open window follows the joining.
    await expect(people.getByRole("button", { name: /Ben/ })).toBeVisible(
      within,
    );
    await page.keyboard.press("Escape");
    await mark(page);
    await mark(ben);

    await check(page, "Item 1");
    await expect(inCart(ben, "Item 1")).toBeVisible(within);
    await check(ben, "Item 2");
    await expect(inCart(page, "Item 2")).toBeVisible(within);
    await addItem(addField(ben), "Birthday candles");
    await expect(
      page.getByRole("checkbox", { name: "Birthday candles" }),
    ).toBeVisible(within);

    await expectNoReload(page);
    await expectNoReload(ben);
  });
});

test("UC-11, UC-12: a guest joins by a copied link with a name, and Ada removes them", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  const listId = await ownList(page);
  await openPeople(page);
  const invite = page.getByRole("dialog", { name: "Share list" });
  await invite.getByRole("radio", { name: "Can shop" }).check();
  const answer = page.waitForResponse(
    (response) =>
      response.url().endsWith(`/api/lists/${listId}/links/shopper`) &&
      response.request().method() === "PUT",
  );
  await invite.getByRole("button", { name: "Copy link" }).click();
  const url = new URL(((await (await answer).json()) as { url: string }).url);
  // A refused clipboard leaves the window open with the link to copy by hand.
  await page.keyboard.press("Escape");
  await expect(invite).toHaveCount(0);

  const use = sized(testInfo.project.use, isMobile);
  await inOtherBrowser(browser, use, async (guest) => {
    await joinAsGuest(guest, url, "Marta");
    await mark(page);
    await mark(guest);

    await check(guest, "Item 1");
    await expect(inCart(page, "Item 1")).toBeVisible(within);
    await page.getByRole("button", { name: /^Cart/ }).click();
    const cart = page.getByRole("dialog", { name: "Cart" });
    await expect(cart.getByText("Marta")).toBeVisible(within);
    await page.keyboard.press("Escape");
    await expect(cart).toHaveCount(0);

    await openPeople(page);
    const people = page.getByRole("dialog", { name: "Who has access" });
    await people.getByRole("button", { name: /Marta/ }).click();
    await page.getByRole("menuitem", { name: "Remove access" }).click();
    await page
      .getByRole("alertdialog", { name: "Remove access?" })
      .getByRole("button", { name: "Remove access" })
      .click();

    await expect(
      guest.getByRole("heading", {
        name: "You no longer have access to this list",
      }),
    ).toBeVisible(within);
    await expectNoReload(guest);
    await expectNoReload(page);
    await expectAccessible(guest);

    await guest.goto(`${url.pathname}${url.search}`);
    await expect(
      guest.getByRole("heading", { name: "This link no longer works" }),
    ).toBeVisible();
    await expectAccessible(guest);
  });
});

test("SHR-4, SYN-2: both change the note, and the second to save sees two versions", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  const { url } = await sharedList(page);
  const use = sized(testInfo.project.use, isMobile);
  await inOtherBrowser(browser, use, async (guest) => {
    await joinAsGuest(guest, url, "Marta");
    await mark(guest);
    const write = async (who: Page, text: string) => {
      await who.getByRole("button", { name: "List actions" }).click();
      await who.getByRole("menuitem", { name: "List note" }).click();
      const dialog = who.getByRole("dialog", { name: "List note" });
      await dialog.getByRole("textbox", { name: "Note" }).fill(text);
      return dialog.getByRole("button", { name: "Save" });
    };
    const adasSave = await write(page, "Oat milk, not soy.");
    await (await write(guest, "The bakery closes at six.")).click();
    // The window closes once the server has the note; until then its textarea
    // holds the same words.
    await expect(guest.getByRole("dialog", { name: "List note" })).toHaveCount(
      0,
    );
    await expect(guest.getByText("The bakery closes at six.")).toBeVisible();

    await adasSave.click();
    const versions = page.getByRole("dialog", {
      name: "The note has two versions",
    });
    await expect(versions.getByText("The bakery closes at six.")).toBeVisible();
    await expect(versions.getByText("Oat milk, not soy.")).toBeVisible();
    await expectAccessible(page);
    await versions.getByRole("button", { name: "Save my version" }).click();
    await expect(guest.getByText("Oat milk, not soy.")).toBeVisible(within);
    await expectNoReload(guest);
  });
});

type Product = {
  id: string;
  name: string;
  categoryId: string;
  unitId: string;
  price: unknown;
};
const catalog = async (page: Page) =>
  (await (await page.request.get("/api/catalog")).json()) as {
    products: Product[];
  };
const product = async (page: Page, name: string) =>
  (await catalog(page)).products.find((one) => one.name === name);

async function saveToCatalog(page: Page, name: string) {
  await addItem(addField(page), name);
  await expect(page.getByRole("alert")).toHaveText(
    `${name} isn't in your catalog.`,
  );
  await page.getByRole("button", { name: "Save to catalog" }).click();
  const dialog = page.getByRole("dialog", { name: "Add product" });
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog).toHaveCount(0);
}

test("SHR-3.3, SHR-5.3, SHR-5.4: an editor uses their own catalog on Ada's list, and leaves it", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  const { listId, url } = await sharedList(page, "editor");
  const use = sized(testInfo.project.use, isMobile);
  await inOtherBrowser(browser, use, async (ben) => {
    await account(ben, "Ben");
    const milk = await product(ben, "Milk");
    const made = await ben.evaluate(
      async (body) => {
        const answer = await fetch("/api/catalog/products", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
        });
        return answer.status;
      },
      JSON.stringify({
        id: randomUUID(),
        name: "Oat drink",
        categoryId: milk?.categoryId,
        unitId: milk?.unitId,
      }),
    );
    expect(made).toBe(201);
    await ben.goto(`${url.pathname}${url.search}`);
    await expect(ben).toHaveURL(`/lists/${listId}`);

    // Ben's own product lands in Ada's category of the same name.
    await addItem(addField(ben), "Oat drink");
    await expect(page.getByRole("checkbox", { name: "Oat drink" })).toBeVisible(
      within,
    );
    const { items } = (await (
      await page.request.get(`/api/lists/${listId}`)
    ).json()) as { items: { name: string; categoryId: string }[] };
    expect(items.find((one) => one.name === "Oat drink")?.categoryId).toBe(
      (await product(page, "Milk"))?.categoryId,
    );

    await saveToCatalog(ben, "Birthday candles");
    expect(await product(ben, "Birthday candles")).toBeDefined();
    expect(await product(page, "Birthday candles")).toBeUndefined();

    await addItem(addField(ben), "Milk");
    await ben.getByRole("button", { name: /^Milk/ }).click();
    const edit = ben.getByRole("dialog", { name: "Edit item" });
    await edit.getByRole("textbox", { name: "Price per unit" }).fill("1.49");
    await edit.getByRole("checkbox", { name: "Update catalog price" }).check();
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(edit).toHaveCount(0);
    await expect
      .poll(async () => (await product(ben, "Milk"))?.price)
      .not.toBe(milk?.price);
    expect((await product(page, "Milk"))?.price).toEqual(milk?.price);

    await ben.goto("/");
    await expect(
      ben.getByLabel("Weekend groceries: shared with me"),
    ).toBeVisible();
    await expectAccessible(ben);
    await ben.getByRole("link", { name: "Weekend groceries" }).click();
    await openPeople(ben);
    const people = ben.getByRole("dialog", { name: "Who has access" });
    await expect(people.getByText("Shares this list")).toBeVisible();
    await expectAccessible(ben);
    await ben.keyboard.press("Escape");
    await expect(people).toHaveCount(0);

    // Leaving from the row's menu on Lists.
    await ben.goto("/");
    const row = ben.getByRole("link", { name: "Weekend groceries" });
    await ben
      .getByRole("button", { name: "Weekend groceries actions" })
      .click();
    await ben.getByRole("menuitem", { name: "Leave list" }).click();
    const question = ben.getByRole("alertdialog", { name: "Leave the list?" });
    await question.getByRole("button", { name: "Leave list" }).click();
    // It stays while the server is asked, and hides the page's roles.
    await expect(question).toHaveCount(0);
    await expect(ben.getByText("Create your first list")).toBeVisible();
    await expect(row).toHaveCount(0);
    await expect(ben).toHaveURL("/");
    await ben.reload();
    await expect(ben.getByText("Create your first list")).toBeVisible();
    await expect(row).toHaveCount(0);
  });
});

test("SHR-3.3: a guest without a catalog saves to one of their own, and leaves the list", async ({
  page,
  browser,
  isMobile,
}, testInfo) => {
  const { url } = await sharedList(page, "editor");
  const use = sized(testInfo.project.use, isMobile);
  await inOtherBrowser(browser, use, async (guest) => {
    await joinAsGuest(guest, url, "Marta");
    await saveToCatalog(guest, "Birthday candles");
    expect(await product(guest, "Birthday candles")).toBeDefined();
    expect(await product(page, "Birthday candles")).toBeUndefined();

    // Leaving from the window of people, on the list's page.
    await openPeople(guest);
    await guest
      .getByRole("dialog", { name: "Who has access" })
      .getByRole("button", { name: "Leave list" })
      .click();
    await guest
      .getByRole("alertdialog", { name: "Leave the list?" })
      .getByRole("button", { name: "Leave list" })
      .click();
    await expect(guest).toHaveURL("/");
    await expect(guest.getByText("Create your first list")).toBeVisible();
    await expect(guest.getByText("Weekend groceries")).toHaveCount(0);
  });
});

test("SHR-2.2: a guest opens a shopper's link and joins, with the token in no address but the preview's own", async ({
  page,
  browser,
  baseURL,
}) => {
  const { listId, url } = await sharedList(page);
  const { pathname, search, searchParams } = url;
  const token = searchParams.get("token") ?? "";
  expect(token).not.toBe("");

  await inOtherBrowser(browser, { baseURL }, async (guest) => {
    const carried: string[] = [];
    guest.on("request", (request) => {
      const referer = request.headers()["referer"] ?? "";
      for (const address of [request.url(), referer]) {
        if (address.includes(token)) carried.push(new URL(address).pathname);
      }
    });
    await guest.goto(`${pathname}${search}`);
    await expect(
      guest.getByRole("heading", {
        name: "Ada shares the list “Weekend groceries” with you",
      }),
    ).toBeVisible();
    await expect(guest).toHaveURL("/join");

    await guest.getByRole("textbox", { name: "Your name" }).fill("Marta");
    await guest.getByRole("button", { name: "Join as a guest" }).click();

    await expect(guest).toHaveURL(`/lists/${listId}`);
    await expect(
      guest.getByText("The list is now among your lists."),
    ).toBeVisible();
    await expect(guest.getByRole("checkbox", { name: "Item 1" })).toBeVisible();
    // The document itself, and the preview's request.
    expect(carried).toEqual(["/join", "/api/join"]);
    await guest.goBack();
    expect(guest.url()).not.toContain(token);
  });
});

test("SHR-2.3: Log in from the menu comes back to the list, and Back then shows Lists", async ({
  page,
  browser,
  baseURL,
  isMobile,
}) => {
  const { listId, url } = await sharedList(page);
  const email = `${randomUUID()}@example.com`;
  const secret = password();
  await inOtherBrowser(browser, { baseURL }, async (friend) => {
    await registerVerified(friend, email, secret);
  });

  await inOtherBrowser(browser, { baseURL }, async (visitor) => {
    await visitor.goto(`${url.pathname}${url.search}`);
    await expect(
      visitor.getByRole("button", { name: "Join as a guest" }),
    ).toBeVisible();
    if (isMobile) {
      await visitor.getByRole("button", { name: "Open menu" }).click();
    }
    // The menu's entry, a link; the page's own is a button.
    await visitor.getByRole("link", { name: "Log in" }).click();
    await expect(visitor).toHaveURL("/login");
    await visitor.getByRole("textbox", { name: "Email" }).fill(email);
    await visitor.getByLabel("Password", { exact: true }).fill(secret);
    await visitor.getByRole("button", { name: "Log in" }).click();

    await expect(visitor).toHaveURL(`/lists/${listId}`);
    await expect(
      visitor.getByText("The list is now among your lists."),
    ).toBeVisible();
    await visitor.goBack();
    await expect(visitor).toHaveURL("/");
    await expect(
      visitor.getByRole("heading", { name: "Lists", level: 1 }),
    ).toBeVisible();
    await expect(visitor.getByText("This link no longer works")).toBeHidden();
  });
});
