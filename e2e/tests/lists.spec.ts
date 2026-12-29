// What is tested: the shopping lists in a real browser: creating, renaming,
// selecting and deleting them.
//
// Cases:
// - ACC-1.1, LST-1.1, LST-1.2, LST-1.5, LST-2.1, LST-2.3: a guest creates,
//   renames and finds a list
// - NFR-4.10, ACC-1.3, ACC-1.8: another visitor sees nothing, and clearing the
//   cookies loses the lists
// - LST-1.3, APP-3.3: a guest deletes a list from its screen after a
//   confirmation
// - LST-1.6, LST-1.7, LST-1.8: a guest selects lists with Select and deletes
//   them at once
// - OP-131: selecting lists does not move them
// - LST-1.6, LST-1.7: on a phone a long press selects a list, and Back stops
//   selecting
// - APP-5.1, APP-5.2: an unknown path and an unusable list address show a
//   page that says so
// - ACC-1.6: two fresh tabs that create a list at the same moment share one
//   workspace
// - NET-1.8, OP-139: a rename on a held connection shows the new name at once,
//   cannot be left, then puts the old name back
// - #397: ✕ shows no background when Select starts
// - LST-7.1, LST-7.2, SYN-2.2: a list's note folds at two lines, a long link
//   breaks within 360 px, a note changed elsewhere is not overwritten, and the
//   two versions of a list's or an item's note give the focus back
// - SHR-1.2: a list with an open link is marked, and the filter stays after
//   opening a list and going back

import { randomUUID } from "node:crypto";
import { expectAccessible } from "../support/accessibility.ts";
import { addItem, guestList, listWith } from "../support/list.ts";
import { password, registerVerified } from "../support/registration.ts";
import { expect, inOtherBrowser, test } from "../support/test.ts";

const emptyState = (page: import("@playwright/test").Page) =>
  page.getByText("Create your first list");

test("ACC-1.1, LST-1.1, LST-1.2, LST-1.5, LST-2.1, LST-2.3: a guest creates, renames and finds a list", async ({
  page,
}) => {
  await page.goto("/");
  await expect(emptyState(page)).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("link", { name: "New list" }).click();
  const field = page.getByRole("textbox", { name: "Name" });
  await expect(field).toBeFocused();
  await expectAccessible(page);

  await field.fill("Weekly shop");
  await field.blur();
  // The name is still a bordered field and Create is still there.
  await expect(field).toHaveCSS("border-top-width", "2px");
  await field.focus();
  await field.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await expect(field).toHaveValue("Weekly shop");

  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  await expect(field).toBeFocused();
  await field.fill("Saturday shop");
  await field.press("Enter");
  // The h1 is screen-reader-only, so it is read through its accessible role.
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Saturday shop",
  );
  await expect(page).toHaveTitle("Saturday shop · Szop");
  await expectAccessible(page);

  await page.getByRole("link", { name: "Back to lists" }).click();
  await expect(page.getByText("Saturday shop")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Saturday shop")).toBeVisible();
});

test("NFR-4.10, ACC-1.3, ACC-1.8: another visitor sees nothing, and clearing the cookies loses the lists", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  // A read creates no session.
  await page.goto("/");
  await expect(emptyState(page)).toBeVisible();
  expect(await context.cookies()).toEqual([]);

  await page.getByRole("link", { name: "New list" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Weekly shop");
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  const id = page.url().split("/").pop();

  // Another browser is a new guest.
  await inOtherBrowser(browser, { baseURL }, async (other) => {
    await other.goto("/");
    await expect(emptyState(other)).toBeVisible();
    const response = await other.request.get(`/api/lists/${String(id)}`);
    expect(response.status()).toBe(404);
  });

  // The first guest still has the list until the cookies go.
  await page.goto("/");
  await expect(page.getByText("Weekly shop")).toBeVisible();
  await context.clearCookies();
  await page.goto("/");
  await expect(emptyState(page)).toBeVisible();
});

test("LST-1.3, APP-3.3: a guest deletes a list from its screen after a confirmation", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "New list" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Weekly shop");
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);

  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  const dialog = page.getByRole("alertdialog", {
    name: 'Delete list "Weekly shop"?',
  });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await expect(dialog).toHaveCSS("opacity", "1");
  await expectAccessible(page);

  await dialog.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL("/");
  await expect(emptyState(page)).toBeVisible();
  await expect(page.getByText("Weekly shop")).toHaveCount(0);
});

async function createList(page: import("@playwright/test").Page, name: string) {
  await page.getByRole("link", { name: "New list" }).click();
  const field = page.getByRole("textbox", { name: "Name" });
  // Typing before the field has the focus loses the Enter.
  await expect(field).toBeFocused();
  await field.fill(name);
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await page.getByRole("link", { name: "Back to lists" }).click();
  await expect(page.getByText(name)).toBeVisible();
}

test("LST-1.6, LST-1.7, LST-1.8: a guest selects lists with Select and deletes them at once", async ({
  page,
}) => {
  await page.goto("/");
  await createList(page, "Weekly shop");
  await createList(page, "Party");

  await page.getByRole("button", { name: "Select" }).click();
  await expect(page.getByText(/^0 of \d+ selected$/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete" })).toBeDisabled();
  await page.getByRole("checkbox", { name: "Party" }).check();
  await expect(page.getByText(/^1 of \d+ selected$/)).toBeVisible();
  await expectAccessible(page);

  // Esc stops selecting and keeps the page.
  await page.keyboard.press("Escape");
  await expect(page.getByRole("link", { name: "Party" })).toBeVisible();
  await expect(page).toHaveURL("/");

  await page.getByRole("button", { name: "Select" }).click();
  await page.getByRole("button", { name: "Select all" }).click();
  await expect(page.getByText(/^2 of \d+ selected$/)).toBeVisible();
  await page.getByRole("button", { name: "Delete" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete 2 lists?" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete" }).click();

  await expect(emptyState(page)).toBeVisible();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
});

test("OP-131: selecting lists does not move them", async ({ page }) => {
  await page.goto("/");
  await createList(page, "Weekly shop");
  await createList(page, "Party");

  const card = page.getByRole("listitem").filter({ hasText: "Party" });
  const before = (await card.boundingBox())?.y;
  expect(typeof before).toBe("number");
  await page.getByRole("button", { name: "Select" }).click();
  await expect(page.getByText(/^0 of \d+ selected$/)).toBeVisible();
  await expect(
    page.getByRole("heading", { level: 1, name: "Lists" }),
  ).toBeVisible();
  const after = (await card.boundingBox())?.y;
  expect(after).toBe(before);
});

test("LST-1.6, LST-1.7: on a phone a long press selects a list, and Back stops selecting", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "a long press needs a coarse pointer");
  await page.goto("/");
  await createList(page, "Weekly shop");

  // Playwright cannot hold a touch, so the pointer events are dispatched.
  // The row stays when its link turns into a checkbox.
  const link = page.getByRole("listitem").filter({ hasText: "Weekly shop" });
  const touch = { pointerType: "touch", clientX: 20, clientY: 200 };
  await link.dispatchEvent("pointerdown", touch);
  await page.waitForTimeout(600);
  await link.dispatchEvent("pointerup", touch);
  await expect(page.getByText(/^1 of \d+ selected$/)).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: "Weekly shop" }),
  ).toBeChecked();
  await expect(page).toHaveURL("/");

  await page.goBack();
  await expect(page.getByRole("link", { name: "Weekly shop" })).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page).toHaveURL("/");
});

test("APP-5.1, APP-5.2: an unknown path and an unusable list address show a page that says so", async ({
  page,
}) => {
  await page.goto("/no/such/page");
  await expect(
    page.getByRole("heading", { name: "Nothing here" }),
  ).toBeVisible();
  await expect(page.getByText("This page doesn't exist.")).toBeVisible();
  await expectAccessible(page);
  const back = page.getByRole("link", { name: "Back to lists" });
  const box = await back.boundingBox();
  expect(box?.height).toBeGreaterThanOrEqual(48);
  await back.click();
  await expect(page).toHaveURL("/");

  const requests: string[] = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto("/lists/..%2F..%2Fauth%2Fsign-out");
  await expect(
    page.getByRole("heading", {
      name: "You no longer have access to this list",
    }),
  ).toBeVisible();
  await expectAccessible(page);
  expect(requests.filter((url) => url.includes("/api/auth/sign-out"))).toEqual(
    [],
  );
  await page.getByRole("link", { name: "My lists" }).click();
  await expect(page).toHaveURL("/");
});

test("ACC-1.6: two fresh tabs that create a list at the same moment share one workspace", async ({
  context,
}) => {
  const names = ["Tab one", "Tab two"];
  const pages = await Promise.all([context.newPage(), context.newPage()]);
  for (const [index, page] of pages.entries()) {
    await page.goto("/lists/new");
    await page.getByRole("textbox", { name: "Name" }).fill(names[index] ?? "");
  }

  await Promise.all(
    pages.map((page) =>
      page.getByRole("textbox", { name: "Name" }).press("Enter"),
    ),
  );
  for (const page of pages)
    await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);

  for (const page of pages) {
    await page.goto("/");
    for (const name of names) await expect(page.getByText(name)).toBeVisible();
  }
});

test("NET-1.8, OP-139: a rename on a held connection shows the new name at once, cannot be left, then puts the old name back", async ({
  page,
}) => {
  // Back must lead to a page of the app, so the journey starts on the lists.
  await page.goto("/");
  await page.getByRole("link", { name: "New list" }).click();
  const field = page.getByRole("textbox", { name: "Name" });
  await field.fill("Weekly shop");
  // The list's own fetch settles first: a rename sent while it is in flight
  // waits for it.
  const read = page.waitForResponse(
    (response) =>
      response.request().method() === "GET" &&
      /\/api\/lists\/[0-9a-f-]{36}$/.test(response.url()),
  );
  await field.press("Enter");
  await expect(page).toHaveURL(/\/lists\/[0-9a-f-]{36}$/);
  await (await read).finished();
  const url = page.url();

  // A route that neither answers nor continues holds the request for good.
  await page.route("**/api/lists/*", (route) => {
    if (route.request().method() !== "PATCH") return route.fallback();
  });
  await field.fill("Saturday shop");
  await field.press("Enter");
  await expect(field).not.toBeFocused();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Saturday shop",
  );
  await expect(page.getByText("Saving…")).toHaveCount(0);

  await page.goBack();
  await expect(page).toHaveURL(url);

  // After the limit (10 s) the change is given up.
  await expect(page.getByRole("alert")).toHaveText(
    "Saturday shop wasn't saved. Check your connection and try again.",
    { timeout: 15_000 },
  );
  await expect(field).toHaveValue("Weekly shop");

  await page.unroute("**/api/lists/*");
  await field.fill("Saturday shop");
  const saved = page.waitForResponse(
    (response) => response.request().method() === "PATCH",
  );
  await field.press("Enter");
  await saved;
  // The server's word: the name survives a reload.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Saturday shop",
  );
});

test("#397: ✕ shows no background when Select starts", async ({ page }) => {
  await page.goto("/");
  await createList(page, "Weekly shop");

  // Sample ✕'s paint every frame from the moment it exists.
  await page.evaluate(() => {
    const w = window as unknown as { samples: string[] };
    w.samples = [];
    const sample = () => {
      const cancel = document.querySelector('[aria-label="Stop selecting"]');
      if (cancel) {
        const style = getComputedStyle(cancel);
        w.samples.push(
          `${style.backgroundColor}|${style.borderTopColor}|${style.boxShadow}`,
        );
      }
      if (w.samples.length < 30) requestAnimationFrame(sample);
    };
    requestAnimationFrame(sample);
  });
  await page.getByRole("button", { name: "Select" }).click();
  await expect(page.getByText(/^0 of \d+ selected$/)).toBeVisible();
  await page.waitForTimeout(800);
  const samples = await page.evaluate(
    () => (window as unknown as { samples: string[] }).samples,
  );
  expect(samples.length).toBeGreaterThan(0);
  for (const sample of samples) {
    expect(sample.split("|")[0]).toBe("rgba(0, 0, 0, 0)");
  }
});

test("LST-7.1, LST-7.2, SYN-2.2: a note folds at two lines, a long link breaks on a phone, and a note changed elsewhere is not overwritten", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 700 });
  await guestList(page);
  const listId = new URL(page.url()).pathname.split("/").at(-1) ?? "";

  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: /^List note/ }).click();
  const window = page.getByRole("dialog", { name: "List note" });
  const field = window.getByRole("textbox", { name: "Note" });
  await field.fill("Cash only.");
  await window.getByRole("button", { name: "Save" }).click();
  await expect(window).toBeHidden();
  // Short enough: nothing to unfold.
  await expect(page.getByText("Cash only.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Show all" })).toHaveCount(0);

  const link = `https://shop.example/${"a".repeat(280)}`;
  await page.getByRole("button", { name: "Edit note" }).click();
  await field.fill(`Cash only.\nThe stall by the gate.\n${link}`);
  await window.getByRole("button", { name: "Save" }).click();
  await expect(window).toBeHidden();

  const overflow = () =>
    page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(page.getByRole("link", { name: link })).toBeVisible();
  // A negative number is the gutter of a desktop scrollbar.
  expect(await overflow()).toBeLessThanOrEqual(0);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Show less" }).click();
  await expect(page.getByRole("button", { name: "Show all" })).toHaveAttribute(
    "aria-expanded",
    "false",
  );

  // Another writer saves while the window is open.
  await page.getByRole("button", { name: "Show all" }).click();
  await page.getByRole("button", { name: "Edit note" }).click();
  await field.fill("Mine");
  const other = await page.request.put(`/api/lists/${listId}/note`, {
    headers: { origin: new URL(page.url()).origin },
    data: {
      note: "Theirs",
      base: `Cash only.\nThe stall by the gate.\n${link}`,
    },
  });
  expect(other.status()).toBe(204);
  await window.getByRole("button", { name: "Save" }).click();
  const versions = page.getByRole("dialog", {
    name: "The note has two versions",
  });
  await expect(versions.getByText("Theirs", { exact: true })).toBeVisible();
  await expectAccessible(page);
  await versions.getByRole("button", { name: "Save my version" }).click();
  await expect(versions).toBeHidden();
  await expect(window).toBeHidden();
  await expect(page.getByText("Mine", { exact: true })).toBeVisible();
  // Unfolded before, and now short: nothing to fold.
  await expect(page.getByRole("button", { name: /^Show/ })).toHaveCount(0);
  // The focus is back on what opened the window, never on the page.
  await expect(page.getByRole("button", { name: "Edit note" })).toBeFocused();

  const origin = { origin: new URL(page.url()).origin };
  const keep = page.getByRole("button", { name: "Keep the one on the list" });
  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: /^List note/ }).click();
  await field.fill("Mine again");
  await page.request.put(`/api/lists/${listId}/note`, {
    headers: origin,
    data: { note: "Theirs again", base: "Mine" },
  });
  await window.getByRole("button", { name: "Save" }).click();
  await keep.click();
  await expect(window).toBeHidden();
  await expect(
    page.getByRole("button", { name: "List actions" }),
  ).toBeFocused();

  // An item's note: its row takes the focus, whichever version stays.
  await addItem(
    page.getByRole("combobox", { name: "Add an item to Weekend groceries" }),
    "Glue",
  );
  const row = page.getByRole("button", { name: /^Glue/ });
  const editor = page.getByRole("dialog", { name: "Edit item" });
  const answer = await page.request.get(`/api/lists/${listId}`);
  const { items } = (await answer.json()) as { items: { id: string }[] };
  const item = `/api/lists/${listId}/items/${items[0]?.id ?? ""}`;
  let base: string | null = null;
  for (const choice of ["Keep the one on the list", "Save my version"]) {
    await row.click();
    await editor.getByRole("textbox", { name: /^Note/ }).fill(`My ${choice}`);
    const theirs = `Their ${choice}`;
    const written = await page.request.patch(item, {
      headers: origin,
      data: { note: theirs, noteBase: base },
    });
    expect(written.status()).toBe(200);
    await editor.getByRole("button", { name: "Save" }).click();
    await page.getByRole("button", { name: choice }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(row).toBeFocused();
    base = choice === "Save my version" ? `My ${choice}` : theirs;
  }
});

test("SHR-1.2: a list with an open link is marked, and the filter stays after opening a list and going back", async ({
  page,
}) => {
  await registerVerified(page, `${randomUUID()}@example.com`, password());
  await listWith(page, 1);
  await page.getByRole("button", { name: "List actions" }).click();
  await page.getByRole("menuitem", { name: /^Share/ }).click();
  await page.getByRole("button", { name: "Copy link" }).click();
  await expect(page.getByRole("button", { name: "Copy link" })).toBeEnabled();
  await page.goto("/");

  await expect(
    page.getByRole("button", { name: "Weekend groceries: shared by me" }),
  ).toBeVisible();
  // A phone: the counts beside the mark wrap, never cut.
  const desktop = page.viewportSize();
  await page.setViewportSize({ width: 360, height: 740 });
  const counts = page.getByText(/^1 item/);
  await expect(counts).toHaveCSS("white-space", "normal");
  expect(
    await counts.evaluate((line) => line.scrollWidth <= line.clientWidth),
  ).toBe(true);
  if (desktop) await page.setViewportSize(desktop);
  await page.getByRole("button", { name: "Show: All" }).click();
  await page.getByRole("menuitemradio", { name: "Shared with me" }).click();
  await expect(page.getByText("Nothing here")).toBeVisible();
  await expectAccessible(page);
  await page.getByRole("button", { name: "Show all" }).click();

  await page.getByRole("button", { name: "Show: All" }).click();
  await page.getByRole("menuitemradio", { name: "Shared by me" }).click();
  await page.getByRole("link", { name: /^Weekend groceries/ }).click();
  await page.getByRole("link", { name: "Back to lists" }).click();
  await expect(page).toHaveURL("/?show=by-me");
});
