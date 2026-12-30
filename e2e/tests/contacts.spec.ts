// What is tested: the contacts page and the suggestions of the sharing window,
// against the real server.
//
// Each new screen on the way passes axe; the phone is 360 px wide.
//
// Cases:
// - CON-1.1, CON-1.3, CON-1.4: Ada saves a contact, changes its name, deletes
//   it and brings it back
// - CON-1.2: an address saved with an invitation is a contact, and is suggested
//   when the next list is shared

import { randomUUID } from "node:crypto";
import { expectAccessible } from "../support/accessibility.ts";
import { listWith } from "../support/list.ts";
import { openMenu } from "../support/menu.ts";
import { password, registerVerified } from "../support/registration.ts";
import { expect, test } from "../support/test.ts";
import { written } from "../support/written.ts";

type Page = import("@playwright/test").Page;

test.beforeEach(async ({ page, isMobile }) => {
  if (isMobile) await page.setViewportSize({ width: 360, height: 740 });
  await registerVerified(page, `${randomUUID()}@example.com`, password());
});

const row = (page: Page, name: string) =>
  page.getByRole("button", { name: new RegExp(`^${name}`) });

test("CON-1.1, CON-1.3, CON-1.4: a contact is saved, changed, deleted and brought back", async ({
  page,
  isMobile,
}) => {
  const email = `${randomUUID()}@example.com`;
  const menu = await openMenu(page, isMobile);
  await menu.getByRole("link", { name: "Contacts" }).click();
  await expect(
    page.getByRole("heading", { name: "You have no contacts yet" }),
  ).toBeVisible();
  await expectAccessible(page);

  await page.getByRole("button", { name: "New contact" }).click();
  const added = page.getByRole("dialog", { name: "New contact" });
  await added.getByRole("textbox", { name: /^Name/ }).fill("Marta");
  await added.getByRole("textbox", { name: "Email" }).fill(email);
  await expectAccessible(page);
  await added.getByRole("button", { name: "Save" }).click();
  await expect(added).toHaveCount(0);
  await expectAccessible(page);

  await row(page, "Marta").click();
  const changed = page.getByRole("dialog", { name: "Marta" });
  await changed.getByRole("textbox", { name: /^Name/ }).fill("Marta K.");
  await changed.getByRole("button", { name: "Save" }).click();
  await expect(changed).toHaveCount(0);

  await row(page, "Marta K.").click();
  await page.getByRole("button", { name: "Delete contact" }).click();
  await expect(
    page.getByText("Contact “Marta K.” deleted.", { exact: true }),
  ).toBeVisible();
  await expect(row(page, "Marta K.")).toHaveCount(0);
  const restored = written(page, "POST", /\/api\/contacts$/);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row(page, "Marta K.")).toBeVisible();
  await restored;
  await page.reload();
  await expect(row(page, "Marta K.")).toBeVisible();
});

test("CON-1.2: an address saved with an invitation is suggested at the next list", async ({
  page,
}) => {
  const email = `${randomUUID()}@example.com`;
  const share = async () => {
    await page.getByRole("button", { name: "List actions" }).click();
    await page.getByRole("menuitem", { name: /^Share/ }).click();
    return page.getByRole("dialog", { name: "Share list" });
  };

  await listWith(page, 1);
  const first = await share();
  await first.getByRole("combobox", { name: "Email" }).fill(email);
  await first.getByRole("checkbox", { name: "Save in contacts" }).check();
  await first.getByRole("textbox", { name: /^Name/ }).fill("Nowa");
  await expectAccessible(page);
  await first.getByRole("button", { name: "Send invitation" }).click();
  await expect(
    page.getByRole("dialog", { name: "Who has access" }),
  ).toBeVisible();

  await page.goto("/");
  await listWith(page, 1);
  const second = await share();
  const field = second.getByRole("combobox", { name: "Email" });
  await field.focus();
  const option = page.getByRole("option", { name: /Nowa/ });
  await expect(option).toBeVisible();
  await expectAccessible(page);
  await option.click();
  await expect(field).toHaveValue(email);
  await expect(field).toBeFocused();

  await page.goto("/contacts");
  await expect(row(page, "Nowa")).toBeVisible();
});
