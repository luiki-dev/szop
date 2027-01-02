// What is tested: what can still be pressed while the connection is lost. Each
// screen is opened with its data and its windows (test/screens.ts), goes
// offline, and the names of its enabled controls are compared with a written
// list (the sweep).
//
// Cases:
// - NET-1.2: the add field, offline: Enter and a suggestion's tap send nothing
//   and keep the text; back online Enter adds
// - NET-1.2: the quantity, offline: Enter and leaving send nothing and keep the
//   step and its number; Done saves it online
// - NET-1.2: the title is read only when the connection was lost before the
//   focus; lost while editing, Enter, leaving and Escape put the saved name
//   back and send nothing; a name typed after the connection came back stays
//   editable when it is lost again
// - NET-1.2: a press on New list offline does not leave the page
// - NET-1.2: a price typed in Edit item offline is still there online, and Save
//   sends it
// - NET-1.2: a toast's Undo is off offline and works online again; Open stays
//   on
// - NET-1.2: offline, only the listed controls are enabled (one case per
//   screen: the lists and the archive with a selection, the Delete window, New
//   list, a list and an archived list with its menu, with the haul's drawer and
//   with Edit item, a list with a note and
//   its windows, the add bar with suggestions, the duplicate question, the
//   offer and the quantity, the catalog browser, Templates and their Delete
//   window, a template with its menu and its catalog browser, the Catalog and its windows, Units,
//   Categories, Saved orders, Settings and its windows, Import, the
//   registration pages, the menu and the guest's panel)
// - NET-1.2: offline, Cancel moves the focus to the page when what opened the
//   window is off (the templates' Delete window, the product form, Change
//   password and Delete account)
// - NET-1.2: the currency is off offline
// - NET-1.2: a login form filled in offline keeps its text and is sent with
//   the same press online

import { onlineManager } from "@tanstack/react-query";
import { act, screen, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it } from "vitest";
import { storeAskQuantity } from "./shell/ask-quantity.ts";
import { bananas, listId } from "./test/items.ts";
import { renderApp } from "./test/render-app.tsx";
import {
  addField,
  openList,
  openLists,
  openPage,
  openSettings,
  press,
  screens,
  user,
} from "./test/screens.ts";
import { server } from "./test/server.ts";

afterEach(() => {
  onlineManager.setOnline(true);
});

const roles = [
  "button",
  "link",
  "checkbox",
  "switch",
  "menuitem",
  "menuitemcheckbox",
  "menuitemradio",
  "option",
] as const;

// The names of the controls a person can use now, as a screen reader sees the
// page: a window over it hides what is below.
function enabledControls(): string[] {
  const names: string[] = [];
  for (const role of roles) {
    screen.queryAllByRole(role, {
      name: (name, element) => {
        // A closed menu whose entries stay drawn; and a disabled select's
        // options, which don't match :disabled themselves.
        const off =
          element.closest("[hidden]") !== null ||
          element.closest("select:disabled") !== null ||
          element.matches(":disabled, [aria-disabled='true'], [data-disabled]");
        if (!off) names.push(`${role}: ${name}`);
        return true;
      },
    });
  }
  return names.sort();
}

// What stays on around every screen of one list, its menu and its windows
// (a window over the page does not hide it from jsdom).
const listPage = [
  "button: Bananas",
  "button: List actions",
  "button: Cart1 of 2 items",
  "link: Back to lists",
];
const nameForm = [...listPage, "link: Add from the catalog"];
// The list with a note (test/screens.ts): links open offline too, and neither
// the note's pencil nor Save stays.
const noteList = [
  "button: Bananashttps://a.example",
  "button: Cart0 of 2 items",
  "button: Milkhttps://a.example https://b.example",
  "button: Open link",
  "link: Add from the catalog",
  "link: Open link",
  "link: https://shop.example",
];
const selection = [
  "button: About guest mode",
  "button: Open menu",
  "button: Select all",
  "button: Stop selecting",
  "checkbox: Hardware store",
  "checkbox: Party",
  "checkbox: Weekend groceries",
];

// The controls that stay on, by the screen (test/screens.ts).
// My shared list's mark is off with my "Share"; one shared with me keeps its.
const sharedLists = [
  "button: About guest mode",
  "button: Hardware store actions",
  "button: Open menu",
  "button: Party actions",
  "button: Select",
  "button: Show: All",
  "button: Weekend groceries actions",
  "button: Weekend groceries: shared with me",
  "link: Hardware store",
  "link: Party",
  "link: Weekend groceries",
];
const staysOn: Record<string, string[]> = {
  Lists: [
    "button: About guest mode",
    "button: Hardware store actions",
    "button: Open menu",
    "button: Party actions",
    "button: Select",
    "button: Weekend groceries actions",
    "link: Hardware store",
    "link: Party",
    "link: Weekend groceries",
  ],
  // Joining writes; the ways to log in and into the app are only pages.
  Join: ["button: Log in", "button: Open menu", "link: Create account"],
  "Join by a dead link": ["button: Open menu", "link: Go to Szop"],
  "Join of a full list": ["button: Open menu", "link: Go to Szop"],
  // The filter and the window of a list shared with me only read.
  "Lists with shared lists": sharedLists,
  "the filter of Lists": [
    ...sharedLists,
    "menuitemradio: All",
    "menuitemradio: Only mine",
    "menuitemradio: Shared by me",
    "menuitemradio: Shared with me",
  ],
  "Lists with a filter that shows nothing": [
    "button: About guest mode",
    "button: Open menu",
    "button: Show all",
    "button: Show: Shared with me",
  ],
  "the question before leaving a list, on Lists": [
    "button: About guest mode",
    "button: Cancel",
    "button: Open menu",
    "button: Show: Shared with me",
    "button: Weekend groceries actions",
    "button: Weekend groceries: shared with me",
    "link: Weekend groceries",
  ],
  "Lists with a selection": selection,
  "Archive with a selection": selection,
  // The icon buttons with no name are the dialog's focus guards.
  "the Delete window": [
    "button: ",
    "button: ",
    "button: About guest mode",
    "button: Cancel",
    "button: Open menu",
    "checkbox: Hardware store",
    "checkbox: Party",
    "checkbox: Weekend groceries",
  ],
  "an archived list with its menu": [
    "button: List actions",
    "link: Back to archive",
  ],
  "New list": ["link: Back to lists"],
  "a list with its menu": [...nameForm, "menuitemcheckbox: Ask for quantity"],
  "the list's Currency window": [
    ...nameForm,
    "button: Cancel",
    "button: Close",
  ],
  "a list with the haul's drawer": [
    ...nameForm,
    "button: Close",
    "button: Milk",
  ],
  "Edit item": [
    ...nameForm,
    "button: Cancel",
    "button: Category (optional) No category",
    "button: Close",
    "button: Increase quantity",
    "option: No unit",
    "option: kg",
    "option: l",
    "option: pcs",
  ],
  "the add bar with suggestions": nameForm,
  "the add bar with the duplicate question": [...nameForm, "button: Close"],
  "the add bar with the offer": [
    ...nameForm.filter((name) => !name.startsWith("button: Cart")),
    "button: Close",
    "button: Kumquat",
    "button: Cart1 of 3 items",
  ],
  "the add bar with the quantity": [
    ...listPage.filter((name) => !name.startsWith("button: Cart")),
    "button: Oat milk",
    "button: Cart1 of 3 items",
  ],
  "the catalog browser with a tick": [
    "button: Back",
    "button: Bakery, 3 products",
    "button: Collapse all",
    "button: Dairy & eggs, 7 products",
    "button: Deselect all",
    "button: Expand all",
    "checkbox: Bread",
    "checkbox: Croissant pcs",
    "checkbox: Wholegrain seeded rye bread with caraway pcs",
  ],
  "the catalog browser from a template, with a tick": [
    "button: Back",
    "button: Bakery, 3 products",
    "button: Collapse all",
    "button: Dairy & eggs, 7 products",
    "button: Deselect all",
    "button: Expand all",
    "checkbox: Bread",
    "checkbox: Croissant pcs",
    "checkbox: Wholegrain seeded rye bread with caraway pcs",
  ],
  Templates: [
    "button: About guest mode",
    "button: Open menu",
    "button: Select",
    "button: Weekly actions",
    "link: Weekly",
  ],
  "Templates with a selection": [
    "button: About guest mode",
    "button: Deselect all",
    "button: Open menu",
    "button: Stop selecting",
    "checkbox: Weekly",
  ],
  // The icon buttons with no name are the dialog's focus guards.
  "the templates' Delete window": [
    "button: ",
    "button: ",
    "button: About guest mode",
    "button: Cancel",
    "button: Open menu",
    "checkbox: Weekly",
  ],
  "a template with its menu": [
    "button: Bananas",
    "button: List actions",
    "link: Add from the catalog",
    "link: Back to templates",
  ],
  "the template's Currency window": [
    "button: Bananas",
    "button: Cancel",
    "button: Close",
    "button: List actions",
    "link: Add from the catalog",
    "link: Back to templates",
  ],
  "the sharing window, inviting": [
    "button: Bananas",
    "button: Cancel",
    "button: Cart1 of 2 items",
    "button: Close",
    "button: List actions",
    "link: Add from the catalog",
    "link: Back to lists",
  ],
  "the sharing window, inviting, an address to save": [
    "button: Bananas",
    "button: Cancel",
    "button: Cart1 of 2 items",
    "button: Close",
    "button: List actions",
    "checkbox: Save in contacts",
    "link: Add from the catalog",
    "link: Back to lists",
  ],
  Contacts: [
    "button: Janjan@example.com",
    "button: Olaola@example.com · 1 shared list",
    "button: Open menu",
  ],
  "Contacts, none yet": ["button: Open menu"],
  // The window reads; what it sends is off.
  "a new contact's window": [
    "button: Cancel",
    "button: Close",
    "button: Janjan@example.com",
    "button: Olaola@example.com · 1 shared list",
    "button: Open menu",
  ],
  "a contact's window, with a shared list": [
    "button: Cancel",
    "button: Close",
    "button: Janjan@example.com",
    "button: Olaola@example.com · 1 shared list",
    "button: Open menu",
    "link: PartyCan edit",
  ],
  "Contacts, for a guest": [
    "button: About guest mode",
    "button: Open menu",
    "link: Create account",
    "link: Log in",
  ],
  "the sharing window, the people": [
    "button: Bananas",
    "button: Cart0 of 1 item",
    "button: Close",
    "button: Close",
    "button: Link: can shopValid until 3 Jan 2099",
    "button: List actions",
    "button: MartaCan editmarta@example.com",
    "link: Add from the catalog",
    "link: Back to lists",
  ],
  "the question before removing access": [
    "button: Bananas",
    "button: Cancel",
    "button: Cart0 of 1 item",
    "button: Close",
    "button: Close",
    "button: Link: can shopValid until 3 Jan 2099",
    "button: List actions",
    "button: MartaCan editmarta@example.com",
    "link: Add from the catalog",
    "link: Back to lists",
  ],
  "a list as an editor, with its menu": [
    "button: Bananas",
    "button: Cart1 of 2 items",
    "button: List actions",
    "button: Party: shared with me",
    "link: Add from the catalog",
    "link: Back to lists",
    "menuitem: Who has access",
    "menuitemcheckbox: Ask for quantity",
  ],
  "the question before leaving, from the menu": [
    "button: Bananas",
    "button: Cancel",
    "button: Cart1 of 2 items",
    "button: List actions",
    "button: Party: shared with me",
    "link: Add from the catalog",
    "link: Back to lists",
  ],
  "a list as a shopper": [
    "button: Bananas",
    "button: Cart1 of 2 items",
    "button: List actions",
    "button: Party: shared with me",
    "link: Back to lists",
  ],
  "a shopper's cart with names": [
    "button: Bananas",
    "button: Cart1 of 2 items",
    "button: Close",
    "button: List actions",
    "button: MilkMarta",
    "button: Party: shared with me",
    "link: Back to lists",
  ],
  "a shopper's item window": [
    "button: Bananas",
    "button: Cancel",
    "button: Cart1 of 2 items",
    "button: Close",
    "button: List actions",
    "button: Party: shared with me",
    "link: Back to lists",
  ],
  "an editor's window of an item that is gone": [
    "button: Close",
    "button: Close",
    "button: List actions",
    "link: Add from the catalog",
    "link: Back to lists",
  ],
  "a shopper's window of an item that is gone": [
    "button: Bananas",
    "button: Cart1 of 2 items",
    "button: Close",
    "button: Close",
    "button: List actions",
    "button: Party: shared with me",
    "link: Back to lists",
  ],
  "a list with no access": ["link: Back to lists", "link: My lists"],
  "the sharing window of another's list": [
    "button: Bananas",
    "button: Cart0 of 1 item",
    "button: Close",
    "button: Close",
    "button: List actions",
    "button: Party: shared with me",
    "link: Add from the catalog",
    "link: Back to lists",
  ],
  "the question before leaving a list": [
    "button: Bananas",
    "button: Cancel",
    "button: Cart0 of 1 item",
    "button: Close",
    "button: Close",
    "button: List actions",
    "button: Party: shared with me",
    "link: Add from the catalog",
    "link: Back to lists",
  ],
  "the sharing window, for a guest": [
    "button: Bananas",
    "button: Cart1 of 2 items",
    "button: Close",
    "button: List actions",
    "link: Add from the catalog",
    "link: Back to lists",
    "link: Create account",
    "link: Log in",
  ],
  "a list with a note": [
    ...noteList,
    "button: List actions",
    "link: Back to lists",
  ],
  "the note window": [
    ...noteList,
    "button: Cancel",
    "button: Close",
    "button: List actions",
    "link: Back to lists",
  ],
  "the two versions of a note": [
    ...noteList,
    "button: Cancel",
    "button: Close",
    "button: Close",
    "button: Keep the one on the list",
    "button: List actions",
    "link: Back to lists",
  ],
  "the Catalog": [
    "button: About guest mode",
    "button: Bakery, 3 products",
    "button: Bread",
    "button: Collapse all",
    "button: Croissant, pcs",
    "button: Dairy & eggs, 7 products",
    "button: Expand all",
    "button: Open menu",
    "button: Wholegrain seeded rye bread with caraway, pcs",
  ],
  "the Catalog with a search that finds nothing": [
    "button: About guest mode",
    "button: Clear search",
    "button: Open menu",
  ],
  "the product form of a new product": [
    "button: About guest mode",
    "button: Bakery, 3 products",
    "button: Bread",
    "button: Cancel",
    "button: Category (optional) No category",
    "button: Close",
    "button: Collapse all",
    "button: Croissant, pcs",
    "button: Dairy & eggs, 7 products",
    "button: Expand all",
    "button: Open menu",
    "button: Wholegrain seeded rye bread with caraway, pcs",
    "option: No unit",
    "option: kg",
    "option: l",
    "option: pcs",
  ],
  "the product form of an existing product": [
    "button: About guest mode",
    "button: Bakery, 3 products",
    "button: Bread",
    "button: Cancel",
    "button: Category (optional) Bakery",
    "button: Close",
    "button: Collapse all",
    "button: Croissant, pcs",
    "button: Dairy & eggs, 7 products",
    "button: Expand all",
    "button: Open menu",
    "button: Wholegrain seeded rye bread with caraway, pcs",
    "option: No unit",
    "option: kg",
    "option: l",
    "option: pcs",
  ],
  Categories: [
    "button: Bakery actions",
    "button: Collapse all",
    "button: Dairy & eggs actions",
    "button: Dairy & eggs, 7 products",
    "button: Done",
    "button: Empty shelf actions",
    "button: Expand all",
    "button: Saved orders",
  ],
  "a category's form": [
    "button: Bakery actions",
    "button: Cancel",
    "button: Close",
    "button: Collapse all",
    "button: Dairy & eggs actions",
    "button: Dairy & eggs, 7 products",
    "button: Done",
    "button: Empty shelf actions",
    "button: Expand all",
    "button: Icon Default",
    "button: Parent Top level",
    "button: Saved orders",
  ],
  // Picking an icon changes nothing until Save, which is off.
  "a category's icons": [
    "button: Bakery actions",
    "button: Cancel",
    "button: Close",
    "button: Close",
    "button: Collapse all",
    "button: Dairy & eggs actions",
    "button: Dairy & eggs, 7 products",
    "button: Done",
    "button: Empty shelf actions",
    "button: Expand all",
    "button: Icon Default",
    "button: Parent Top level",
    "button: Saved orders",
  ],
  "Saved orders": [
    "button: Bakery actions",
    "button: Biedronka actions",
    "button: Close",
    "button: Collapse all",
    "button: Dairy & eggs actions",
    "button: Dairy & eggs, 7 products",
    "button: Done",
    "button: Empty shelf actions",
    "button: Expand all",
    "button: Saved orders",
  ],
  Units: [
    "button: About guest mode",
    "button: Open menu",
    "button: kgstep 0.5 · 3 products",
    "button: lstep 1 · 3 products",
    "button: pcsstep 1 · 3 products",
  ],
  "a unit's form": [
    "button: About guest mode",
    "button: Cancel",
    "button: Close",
    "button: Open menu",
    "button: kgstep 0.5 · 3 products",
    "button: lstep 1 · 3 products",
    "button: pcsstep 1 · 3 products",
  ],
  "Settings as a guest": [
    "button: About guest mode",
    "button: Open menu",
    "checkbox: Keyboard shortcuts",
  ],
  "Settings with starting names in another language": [
    "button: About guest mode",
    "button: Open menu",
    "checkbox: Keyboard shortcuts",
  ],
  "Settings as a guest, the Delete my data window": [
    "button: About guest mode",
    "button: Cancel",
    "button: Open menu",
    "checkbox: Keyboard shortcuts",
  ],
  "Settings as an account": [
    "button: Open menu",
    "checkbox: Keyboard shortcuts",
  ],
  "Settings, the Change password window": [
    "button: Cancel",
    "button: Close",
    "button: Open menu",
    "checkbox: Keyboard shortcuts",
    "button: Show current password",
    "button: Show new password",
    "button: Show repeat new password",
  ],
  "Settings, the Delete account window": [
    "button: Cancel",
    "button: Open menu",
    "checkbox: Keyboard shortcuts",
    "button: Show your password",
  ],
  Import: [
    "button: Deselect all",
    "button: Open menu",
    "checkbox: Weekly shop",
    "link: Decide later",
  ],
  "Import's Discard window": [
    "button: Cancel",
    "button: Deselect all",
    "button: Open menu",
    "checkbox: Weekly shop",
    "link: Decide later",
  ],
  "Log in": [
    "button: Cancel",
    "button: Open menu",
    "button: Show password",
    "link: Create account",
    "link: Forgot password?",
  ],
  "Log in, the address not confirmed": ["button: Cancel", "button: Open menu"],
  Register: [
    "button: Cancel",
    "button: Open menu",
    "button: Show password",
    "button: Show repeat password",
    "link: Log in",
  ],
  "Check your inbox": [
    "button: Open menu",
    "link: Back to my lists",
    "link: Wrong address? Start again",
  ],
  "Send a new link": ["button: Cancel", "button: Open menu"],
  "Verify after a failed call": ["button: Open menu"],
  "Forgot password": ["button: Cancel", "button: Open menu", "link: Log in"],
  "Forgot password, sent": ["button: Open menu", "link: Back to log in"],
  "Reset password": [
    "button: Cancel",
    "button: Open menu",
    "button: Show new password",
    "button: Show repeat new password",
  ],
  "the menu as a guest": [
    "button: About guest mode",
    "button: Close menu",
    "button: Open menu",
    "button: Server: down",
    "link: Archive",
    "link: Catalog",
    "link: Design system",
    "link: Lists",
    "link: Settings",
    "link: Szop, Lists",
    "link: Templates",
    "link: Units",
  ],
  "the menu as an account": [
    "button: Close menu",
    "button: Open menu",
    "button: Server: down",
    "link: Archive",
    "link: Catalog",
    "link: Contacts",
    "link: Design system",
    "link: Lists",
    "link: Settings",
    "link: Szop, Lists",
    "link: Templates",
    "link: Units",
  ],
  "the guest's panel": [
    "button: About guest mode",
    "button: Close",
    "button: Open menu",
    "link: Settings",
  ],
  "Not found": [
    "button: About guest mode",
    "button: Open menu",
    "link: Back to lists",
  ],
};

describe("NET-1.2: offline, only the listed controls are enabled", () => {
  it.each(screens)("$name", async ({ name, open }) => {
    await open();
    await waitFor(() => {
      expect(screen.queryByText("Loading")).not.toBeInTheDocument();
    });
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(enabledControls()).toEqual([...(staysOn[name] ?? [])].sort());
  });

  it.each([
    "the templates' Delete window",
    "the product form of a new product",
    "Settings, the Change password window",
    "Settings, the Delete account window",
  ])("Cancel moves the focus to the page: %s", async (name) => {
    await screens.find((row) => row.name === name)?.open();
    act(() => {
      onlineManager.setOnline(false);
    });
    await press("button", "Cancel");
    // What opened the window is off now, and a disabled button takes no focus.
    await waitFor(() => {
      expect(screen.getByRole("main")).toHaveFocus();
    });
  });
});

const goOnline = (online: boolean) => {
  act(() => {
    onlineManager.setOnline(online);
  });
};

// Every request that would change something, as "METHOD path".
function watchSends() {
  const sends: string[] = [];
  server.events.on("request:start", ({ request }) => {
    if (request.method !== "GET") {
      sends.push(`${request.method} ${new URL(request.url).pathname}`);
    }
  });
  return sends;
}

afterEach(() => {
  server.events.removeAllListeners();
});

describe("NET-1.2: the add field offline", () => {
  it("NET-1.2: Enter and a suggestion's tap send nothing and keep the text", async () => {
    await openList();
    const sends = watchSends();
    await user().type(addField(), "mil");
    await screen.findByRole("listbox");
    goOnline(false);
    await user().click(screen.getByRole("option", { name: /^Oat/ }));
    await user().type(addField(), "{Enter}");
    expect(addField()).toHaveValue("mil");
    expect(sends).toEqual([]);
    goOnline(true);
    await user().type(addField(), "{Enter}");
    await waitFor(() => {
      expect(sends).toEqual([`POST /api/lists/${listId}/items`]);
    });
  });
});

describe("NET-1.2: the quantity offline", () => {
  it("NET-1.2: Enter and leaving send nothing and keep the step; Done saves it online", async () => {
    server.use(
      http.patch(`/api/lists/${listId}/items/:id`, () =>
        HttpResponse.json(bananas),
      ),
    );
    storeAskQuantity(true);
    await openList();
    await user().type(addField(), "Oat");
    await user().click(await screen.findByRole("option", { name: /^Oat/ }));
    const quantity = await screen.findByRole("textbox", { name: /^Quantity/ });
    await screen.findByRole("checkbox", { name: "Oat milk" });
    const sends = watchSends();
    await user().type(quantity, "2");
    goOnline(false);
    await user().type(quantity, "{Enter}");
    // Leaving, by a tap elsewhere; the step ends only after the tap.
    await user().click(document.body);
    await act(() => new Promise((resolve) => setTimeout(resolve, 400)));
    expect(quantity).toBeInTheDocument();
    expect(quantity).toHaveValue("2");
    expect(sends).toEqual([]);
    goOnline(true);
    await user().click(screen.getByRole("button", { name: "Done" }));
    await waitFor(() => {
      expect(sends).toHaveLength(1);
    });
    expect(sends[0]).toMatch(/^PATCH /);
  });
});

describe("NET-1.2: the title offline", () => {
  const title = () => screen.getByRole("textbox", { name: "List name" });

  it("NET-1.2: it is read only when the connection was lost before the focus", async () => {
    await openList();
    goOnline(false);
    expect(title()).toHaveAttribute("readonly");
    await user().click(title());
    expect(title()).toHaveAttribute("readonly");
    goOnline(true);
    expect(title()).not.toHaveAttribute("readonly");
  });

  it("NET-1.2: a name typed after the connection came back stays editable when it is lost again", async () => {
    await openList();
    goOnline(false);
    await user().click(title());
    goOnline(true);
    await user().type(title(), " two");
    goOnline(false);
    expect(title()).not.toHaveAttribute("readonly");
  });

  it.each([
    ["Enter", () => user().keyboard("{Enter}")],
    ["leaving", () => user().tab()],
    ["Escape", () => user().keyboard("{Escape}")],
  ])(
    "NET-1.2: lost while editing, %s puts the saved name back and sends nothing",
    async (_, finish) => {
      await openList();
      const sends = watchSends();
      await user().clear(title());
      await user().type(title(), "Picnic");
      goOnline(false);
      expect(title()).not.toHaveAttribute("readonly");
      await finish();
      expect(title()).toHaveValue("Party");
      expect(sends).toEqual([]);
    },
  );
});

describe("NET-1.2: a link offline", () => {
  it("NET-1.2: a press on New list does not leave the page", async () => {
    await renderApp("/");
    const link = await screen.findByRole("link", { name: "New list" });
    goOnline(false);
    await user().click(link);
    expect(screen.getByRole("link", { name: "New list" })).toBeInTheDocument();
    goOnline(true);
    await user().click(screen.getByRole("link", { name: "New list" }));
    expect(
      await screen.findByRole("button", { name: "Create list" }),
    ).toBeInTheDocument();
  });
});

describe("NET-1.2: Edit item offline", () => {
  it("NET-1.2: a price typed offline is still there online, and Save sends it", async () => {
    server.use(
      http.patch(`/api/lists/${listId}/items/:id`, () =>
        HttpResponse.json(bananas),
      ),
    );
    await openList();
    await user().click(screen.getByRole("button", { name: /^Bananas/ }));
    const price = await screen.findByLabelText("Price per unit (optional)");
    const sends = watchSends();
    goOnline(false);
    await user().type(price, "1.50{Enter}");
    expect(sends).toEqual([]);
    goOnline(true);
    expect(price).toHaveValue("1.50");
    await user().click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(sends).toEqual([`PATCH /api/lists/${listId}/items/${bananas.id}`]);
    });
  });
});

describe("NET-1.2: a toast's action offline", () => {
  it("NET-1.2: Undo is off offline and works online again", async () => {
    server.use(
      http.post(
        "/api/lists/archive",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    await openLists("/");
    await user().click(screen.getByRole("button", { name: "Archive" }));
    const undo = await screen.findByRole("button", { name: "Undo" });
    goOnline(false);
    expect(undo).toBeDisabled();
    goOnline(true);
    expect(undo).toBeEnabled();
  });

  it("NET-1.2: Open after Save as template stays on", async () => {
    server.use(
      http.post("/api/templates", () =>
        HttpResponse.json(
          {
            id: "0198c000-0000-7000-8000-000000000001",
            name: "Party",
            sortByCategory: false,
            categoryOrderId: null,
            currency: "EUR",
            itemCount: 2,
            createdAt: "2026-10-30T12:00:00.000Z",
          },
          { status: 201 },
        ),
      ),
    );
    await openList();
    await user().click(screen.getByRole("button", { name: "List actions" }));
    await user().click(
      await screen.findByRole("menuitem", { name: "Save as template" }),
    );
    await user().click(await screen.findByRole("button", { name: "Save" }));
    const open = await screen.findByRole("button", { name: "Open" });
    goOnline(false);
    expect(open).toBeEnabled();
  });
});

describe("NET-1.2: the currency offline", () => {
  it("NET-1.2: it can't be changed", async () => {
    await openSettings(true);
    const currency = screen.getByRole("combobox", { name: "Currency" });
    goOnline(false);
    expect(currency).toBeDisabled();
    goOnline(true);
    expect(currency).toBeEnabled();
  });
});

describe("NET-1.2: the login form offline", () => {
  it("NET-1.2: it keeps its text and is sent with the same press online", async () => {
    server.use(
      http.post("/api/auth/sign-in/email", () => HttpResponse.json({})),
    );
    await openPage("/login", "Log in");
    const sends = watchSends();
    goOnline(false);
    const email = screen.getByLabelText("Email");
    const password = screen.getByLabelText("Password", { selector: "input" });
    await user().type(email, "ala@example.com");
    await user().type(password, "a long enough phrase{Enter}");
    await user().click(screen.getByRole("button", { name: "Log in" }));
    expect(sends).toEqual([]);
    goOnline(true);
    expect(email).toHaveValue("ala@example.com");
    expect(password).toHaveValue("a long enough phrase");
    await user().click(screen.getByRole("button", { name: "Log in" }));
    await waitFor(() => {
      expect(sends).toEqual(["POST /api/auth/sign-in/email"]);
    });
  });
});
