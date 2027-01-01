// What is tested: the screen of one list, opened through the real routes with
// the API's answers replaced.
//
// Cases:
// - ListPage:
//   - Delete is red
//   - APP-1.6: has a back link to the lists page instead of the menu, and the
//     name in the tab
//   - LST-1.2: renames by editing the title and shows the server's name
//   - LST-1.2: Rename in the list's menu focuses the title with its text
//     selected
//   - LST-1.2: leaving the field with a changed name saves once
//   - LST-1.2: Esc restores the old name and the blur after it sends nothing
//   - LST-1.2: Enter then blur sends one request
//   - LST-1.2: an empty name is not saved and the old one returns
//   - APP-4.2: says the list is empty and hides the raccoon from the
//     accessibility tree
//   - ORD-1.9: says everything is in the haul when every item is checked, and
//     the add bar stays
//   - ITM-1.1: shows the items in cards, and an added item at once
//   - APP-5.2: says on a 404 that my access has ended, with links to the
//     lists page
//   - APP-5.2: an address that is not a list ID shows the same page and sends
//     no request
//   - APP-1.6: a list that loads but whose catalog does not shows the error
//     card with the catalog's message
//   - NET-1.4: a catalog refetch that fails keeps the list on the screen
//   - NFR-3.4: while the list loads the screen is a bare header, titled Szop,
//     with no add bar
//   - LST-1.2: a rename typed while a refetch of a cached list is in flight is
//     saved
//   - LST-1.2: without a cached list the title field is not there until the
//     list is
//   - ORD-1.9: the haul line is not shown while an item is unchecked
//   - APP-1.6: a list that fails to load still has a way back
//   - keeps the tab's title Szop until the list is loaded
//   - LST-1.2: closing the list's menu without Rename returns focus to the menu
//     button, also after a Rename
//   - APR-2.1: the list's menu has no Handedness group, and a stored Left
//     still moves the rows
//   - LST-1.2: Esc in the title leaves the field
//   - LST-1.2: a name of spaces is not saved and the old one returns
//   - LIM-2.2: the list name takes no character past 100
//   - LIM-2.2: a pasted name over 100 is refused on leaving, with its reason,
//     and Esc takes it away
//   - LST-1.2: editing again after Esc saves on leaving the field
//   - LST-1.2: a refused rename puts the old name back and says it wasn't saved
//   - asks again when Try again is pressed after a failed load
//   - LST-1.3: Delete in the list's menu, confirmed, sends the request and
//     lands on the lists page
//   - LST-1.3: a deleted list is not shown again from the cache
//   - LIM-3.1: the box of a refused add and its name do not follow to the next
//     list
//   - APP-3.3: closing the dialog with Escape or Cancel returns the focus to
//     the list's menu button
//   - LST-1.3: deleting a list evicts only its own cache entry
//   - LST-1.3: leaving a list that was not deleted keeps its cache entry
//   - APP-3.3: after a cancelled delete, closing the menu returns the focus to
//     its button
//   - a rename that is not saved:
//     - NET-1.3: a rename started offline is sent at once and nothing is sent
//       later
//     - NET-1.5: a failed rename marks the lists stale and no other query
//     - NET-1.4: a rename with no answer shows the new name at once and puts
//       the old one back at the limit
//     - NET-1.4: a rename that fails while the person types again leaves what
//       they type
//     - NET-1.4: a rename and its refetch with no answer: the toast comes at
//       the limit, not after the refetch
//     - NET-1.4: a rename and its refetch that both fail at once keep the
//       screen and the old name
//     - NET-1.4: a list read with no answer shows its error card
//     - NET-1.5: a rename whose answer was lost shows the saved name
//     - NET-1.7: after a failed rename the old name is back and nothing is sent
//       again
//   - a rename in flight:
//     - NET-1.8: while a rename is saved, the screen cannot be left
//     - NET-1.8: the back link does not navigate while a rename is saved,
//       without the shell's blocker
//     - NET-1.8: "Add from the catalog" looks disabled and does not navigate
//       while a change is saved, without the shell's blocker
//     - NET-1.8: Enter twice, or Enter and then leaving the field, while a
//       rename is saved sends one request
//   - the sort setting:
//     - ORD-5.1: Sort by category is the menu's first item, a check item,
//       checked by default
//     - ORD-5.2, ORD-5.4: switching it re-orders the list at once, closes the
//       menu and sends the setting
//     - ORD-5.3: a checked item goes to the haul with sorting off
//   - leaving the screen with a change on its way:
//     - NET-1.8: a sort on its way holds no screen, and its failure shows on
//       the next one
//     - NET-1.8: a tick on its way still holds the screen
//   - ITM-6.3: tapping an item opens its edit sheet
//   - ITM-6.3: Esc closes the edit sheet and leaves the list as it was
//   - ITM-7.3: removing an item from its edit sheet offers Undo, a second
//     removal replaces the toast, and the same item removed again offers it
//     again
//   - ITM-6.6, ITM-7.3: removing an item from the haul's drawer:
//     - the drawer stays open, Undo shows, and a press on it brings the item
//       back checked
//     - removing the list's only item keeps the drawer open, with the focus
//       inside it, and Undo still works
//   - while the phone's keyboard is open for the add bar:
//     - ITM-2.6: the screen is dimmed and the haul folds only with both the add
//       bar focused and the keyboard open
//   - the toast region's place:
//     - APP-3.4: follows the bottom block's size, and is cleared on leaving
// - the add field's focus after Create (LST-1.10):
//   - LST-1.10: a list opened after its create focuses the add field once it
//     is drawn, and forgets the mark
//   - LST-1.10: a list opened without the mark does not move the focus
//   - LST-1.10: Back to the list and a reload do not move the focus again
//   - LST-1.10: a list left before its add field was drawn does not take the
//     focus on a later visit
//   - ITM-2.8: the menu's Ask for quantity is not ticked at first, and a tap
//     ticks it, also after reopening the menu
// - the category icons:
//   - ORD-2.6: a category's heading on a list, and on an archived list, is a
//     band
//   - CAT-5.6: a list shared with me shows its owner's icons, not those of my
//     category with the same name
// - the list's currency:
//   - ITM-1.3, ACC-5.2: the row, the item's window and the haul's bar show the
//     list's currency while the settings have another
//   - LST-8.2: the menu's Currency opens a window with the list's name, and
//     Save sends the choice and shows it at once; a refused one puts the old
//     currency back and says so; an archived list has no such entry

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { act } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { timeoutMessage } from "../api/client.ts";
import type { ListItem } from "@szop/shared";
import { formatPrice } from "../i18n/format.ts";
import { bananas, milk } from "../test/items.ts";
import { stubMatchMedia } from "../test/match-media.ts";
import { coarseQuery } from "../shell/use-media-query.ts";
import { createRoutes } from "../routes.tsx";
import { ListPage } from "./list-page.tsx";
import { server } from "../test/server.ts";
import { smallCatalog } from "../test/catalog.ts";
import { storeHandedness } from "../shell/handedness.ts";
import { icons } from "../test/icons.ts";
import { askQuantityKey, storeAskQuantity } from "../shell/ask-quantity.ts";
import { forgetCreated, isCreated, markCreated } from "./created-list.ts";
import { Toasts } from "../shell/toasts.tsx";

const id = "0198a000-0000-7000-8000-0000000000aa";
const list = {
  id,
  name: "Weekly shop",
  sortByCategory: true,
  createdAt: "2026-10-30T12:00:00.000Z",
  archivedAt: null,
  templateName: null,
  categoryOrderId: null,
  currency: "EUR",
  itemCount: 0,
  checkedCount: 0,
  role: "owner",
  members: [],
  openLinks: false,
  items: [],
  categoryOrder: null,
  people: [],
  catalog: null,
  note: null,
};

// `read` answers the list's GET; the route's loader sends it as the router
// starts, so a test that changes the answer passes it here.
function setup(items: ListItem[] = [], read?: Parameters<typeof http.get>[1]) {
  const patches: { name: string }[] = [];
  // The server keeps a rename, so a refetch after it answers the new name.
  let name = list.name;
  server.use(
    http.get(
      `/api/lists/${id}`,
      read ?? (() => HttpResponse.json({ ...list, name, items })),
    ),
    http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
    http.patch(`/api/lists/${id}`, async ({ request }) => {
      const body = (await request.json()) as { name: string };
      patches.push(body);
      name = body.name.toUpperCase();
      return HttpResponse.json({ ...list, name });
    }),
  );
  const queryClient = new QueryClient();
  const router = createMemoryRouter(createRoutes(queryClient), {
    initialEntries: [`/lists/${id}`],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      <Toasts />
    </QueryClientProvider>,
  );
  return { router, patches, queryClient };
}

afterEach(() => {
  storeHandedness("right");
  storeAskQuantity(false);
});

const field = () => screen.findByRole("textbox", { name: "List name" });

describe("ListPage", () => {
  it("Delete is red", async () => {
    const user = userEvent.setup();
    setup();
    await field();

    await user.click(screen.getByRole("button", { name: "List actions" }));

    expect(await screen.findByRole("menuitem", { name: "Delete" })).toHaveClass(
      "text-destructive",
    );
  });

  it("APP-1.6: has a back link to the lists page instead of the menu, and the name in the tab", async () => {
    setup();

    expect(await field()).toHaveValue("Weekly shop");
    expect(screen.getByRole("link", { name: "Back to lists" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(
      screen.queryByRole("button", { name: "Open menu" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { level: 1, name: "Weekly shop" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Weekly shop · Szop");
  });

  it("LST-1.2: renames by editing the title and shows the server's name", async () => {
    const user = userEvent.setup();
    const { patches } = setup();

    await user.clear(await field());
    await user.type(await field(), "Party{Enter}");

    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "PARTY",
      );
    });
    expect(patches).toEqual([{ name: "Party" }]);
    expect(document.title).toBe("PARTY · Szop");
    // Enter leaves the field (#416).
    expect(
      screen.getByRole("textbox", { name: "List name" }),
    ).not.toHaveFocus();
  });

  it("LST-1.2: Rename in the list's menu focuses the title with its text selected", async () => {
    const user = userEvent.setup();
    setup();
    const input = (await field()) as HTMLInputElement;

    await user.click(screen.getByRole("button", { name: "List actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Rename" }));

    await waitFor(() => {
      expect(input).toHaveFocus();
    });
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe("Weekly shop".length);
  });

  it("LST-1.2: leaving the field with a changed name saves once", async () => {
    const user = userEvent.setup();
    const { patches } = setup();

    await user.type(await field(), " 2");
    await user.click(document.body);

    await waitFor(() => {
      expect(patches).toEqual([{ name: "Weekly shop 2" }]);
    });
  });

  it("LST-1.2: Esc restores the old name and the blur after it sends nothing", async () => {
    const user = userEvent.setup();
    const { patches } = setup();

    await user.type(await field(), " 2{Escape}");
    await user.click(document.body);

    expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
      "Weekly shop",
    );
    expect(patches).toHaveLength(0);
  });

  it("LST-1.2: Enter then blur sends one request", async () => {
    const user = userEvent.setup();
    const { patches } = setup();

    await user.type(await field(), " 2{Enter}");
    await user.click(document.body);

    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "WEEKLY SHOP 2",
      );
    });
    expect(patches).toHaveLength(1);
  });

  it("LST-1.2: an empty name is not saved and the old one returns", async () => {
    const user = userEvent.setup();
    const { patches } = setup();

    await user.clear(await field());
    await user.click(document.body);

    expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
      "Weekly shop",
    );
    expect(patches).toHaveLength(0);
  });

  it("APP-4.2: says the list is empty and hides the raccoon from the accessibility tree", async () => {
    setup();

    expect(await screen.findByText("Nothing on this list yet")).toBeVisible();
    expect(document.querySelector('img[src*="raccoon"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
  });

  it("ORD-1.9: says everything is in the haul when every item is checked, and the add bar stays", async () => {
    setup([{ ...bananas, checkedAt: "2026-11-06T10:00:00.000Z" }]);

    expect(await screen.findByText("Everything's in the cart")).toBeVisible();
    expect(
      screen.queryByText("Nothing on this list yet"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Add an item to Weekly shop" }),
    ).toBeVisible();
  });

  it("ITM-1.1: shows the items in cards, and an added item at once", async () => {
    const user = userEvent.setup();
    server.use(http.post(`/api/lists/${id}/items`, () => delay("infinite")));
    setup([milk]);

    expect(await screen.findByText("Milk")).toBeVisible();
    expect(
      screen.queryByText("Nothing on this list yet"),
    ).not.toBeInTheDocument();
    await user.type(
      screen.getByRole("combobox", { name: "Add an item to Weekly shop" }),
      "Bread{Enter}",
    );
    expect(await screen.findByText("Bread")).toBeVisible();
  });

  it("APP-5.2: says on a 404 that my access has ended, with links to the lists page", async () => {
    server.use(
      http.get(`/api/lists/${id}`, () =>
        HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        ),
      ),
    );
    const client = new QueryClient();
    const router = createMemoryRouter(createRoutes(client), {
      initialEntries: [`/lists/${id}`],
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", {
        name: "You no longer have access to this list",
      }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "My lists" })).toHaveAttribute(
      "href",
      "/",
    );
    expect(screen.getByRole("link", { name: "Back to lists" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("APP-5.2: an address that is not a list ID shows the same page and sends no request", async () => {
    // No handler for /api/lists/not-a-uuid: MSW fails a request nobody handles.
    const client = new QueryClient();
    const router = createMemoryRouter(createRoutes(client), {
      initialEntries: ["/lists/not-a-uuid"],
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", {
        name: "You no longer have access to this list",
      }),
    ).toBeVisible();
    expect(
      screen.getByRole("heading", { level: 1, name: "List" }),
    ).toBeInTheDocument();
  });

  it("APP-1.6: a list that loads but whose catalog does not shows the error card with the catalog's message", async () => {
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "Catalog boom" } },
          { status: 500 },
        ),
      ),
    );
    setup([milk]);

    expect(
      await screen.findByText("The list could not be loaded."),
    ).toBeVisible();
    expect(screen.getByText("Catalog boom")).toBeVisible();
    expect(screen.queryByRole("textbox", { name: "List name" })).toBeNull();
  });

  it("NET-1.4: a catalog refetch that fails keeps the list on the screen", async () => {
    const { queryClient } = setup([milk]);
    await screen.findByText("Milk");
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "Boom" } },
          { status: 500 },
        ),
      ),
    );

    await act(async () => {
      await queryClient.refetchQueries({ queryKey: ["catalog"] });
    });

    expect(screen.getByText("Milk")).toBeVisible();
    expect(
      screen.queryByText("The list could not be loaded."),
    ).not.toBeInTheDocument();
  });

  it("NFR-3.4: while the list loads the screen is a bare header, titled Szop, with no add bar", async () => {
    document.title = "";
    // Only the page, with no loader: its own request is the one that waits.
    const router = createMemoryRouter(
      [{ path: "/lists/:id", element: <ListPage /> }],
      { initialEntries: [`/lists/${id}`] },
    );
    server.use(http.get(`/api/lists/${id}`, () => delay("infinite")));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByRole("heading", { level: 1, name: "List" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Szop");
    expect(
      screen.queryByRole("combobox", { name: /Add an item/ }),
    ).not.toBeInTheDocument();
  });

  it("LST-1.2: a rename typed while a refetch of a cached list is in flight is saved", async () => {
    const user = userEvent.setup();
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const patches: { name: string }[] = [];
    server.use(
      http.get(`/api/lists/${id}`, async () => {
        await gate;
        return HttpResponse.json(list);
      }),
      http.patch(`/api/lists/${id}`, async ({ request }) => {
        const body = (await request.json()) as { name: string };
        patches.push(body);
        return HttpResponse.json({ ...list, name: body.name });
      }),
    );
    // Only the page, with no loader: its own request is the one that waits.
    const router = createMemoryRouter(
      [{ path: "/lists/:id", element: <ListPage /> }],
      { initialEntries: [`/lists/${id}`] },
    );
    const queryClient = new QueryClient();
    // A cached list from the lists page: the page mounts with a refetch
    // in flight and a title field at once.
    queryClient.setQueryData(["lists", id], list);
    render(
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await user.clear(await field());
    await user.type(await field(), "Party{Enter}");

    await waitFor(() => {
      expect(patches).toEqual([{ name: "Party" }]);
    });
    release();
  });

  it("LST-1.2: without a cached list the title field is not there until the list is", async () => {
    server.use(http.get(`/api/lists/${id}`, () => delay("infinite")));
    const router = createMemoryRouter(
      [{ path: "/lists/:id", element: <ListPage /> }],
      { initialEntries: [`/lists/${id}`] },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await screen.findByRole("heading", { level: 1, name: "List" });
    expect(
      screen.queryByRole("textbox", { name: "List name" }),
    ).not.toBeInTheDocument();
  });

  it("ORD-1.9: the haul line is not shown while an item is unchecked", async () => {
    setup([milk]);

    expect(await screen.findByText("Milk")).toBeVisible();
    expect(screen.queryByText("Everything's in the cart")).toBeNull();
  });

  it("APP-1.6: a list that fails to load still has a way back", async () => {
    server.use(
      http.get(`/api/lists/${id}`, () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "Boom" } },
          { status: 500 },
        ),
      ),
    );
    const client = new QueryClient();
    const router = createMemoryRouter(createRoutes(client), {
      initialEntries: [`/lists/${id}`],
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    expect(
      await screen.findByText("The list could not be loaded."),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Back to lists" })).toHaveAttribute(
      "href",
      "/",
    );
  });

  it("keeps the tab's title Szop until the list is loaded", async () => {
    setup();

    expect(document.title).toBe("Szop");
    await field();
  });

  it("LST-1.2: closing the list's menu without Rename returns focus to the menu button, also after a Rename", async () => {
    const user = userEvent.setup();
    setup();
    const input = (await field()) as HTMLInputElement;
    const trigger = screen.getByRole("button", { name: "List actions" });

    await user.click(trigger);
    await screen.findByRole("menuitem", { name: "Rename" });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });

    await user.click(trigger);
    await user.click(await screen.findByRole("menuitem", { name: "Rename" }));
    await waitFor(() => {
      expect(input).toHaveFocus();
    });
    expect(input.selectionEnd).toBe("Weekly shop".length);

    await user.click(trigger);
    await screen.findByRole("menuitem", { name: "Rename" });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });

  it("APR-2.1: the list's menu has no Handedness group, and a stored Left still moves the rows", async () => {
    const user = userEvent.setup();
    storeHandedness("left");
    setup([bananas]);
    await field();
    const box = await screen.findByRole("checkbox", { name: "Bananas" });
    expect(
      box.compareDocumentPosition(screen.getByText("Bananas")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    await user.click(screen.getByRole("button", { name: "List actions" }));
    await screen.findByRole("menuitemcheckbox", { name: "Sort by category" });
    expect(screen.queryByRole("group", { name: "Checkboxes" })).toBeNull();
    expect(screen.queryByRole("group", { name: "Handedness" })).toBeNull();
    expect(screen.queryByRole("menuitemradio")).toBeNull();
  });

  it("LST-1.2: Esc in the title leaves the field", async () => {
    const user = userEvent.setup();
    setup();

    await user.type(await field(), " 2{Escape}");

    expect(
      screen.getByRole("textbox", { name: "List name" }),
    ).not.toHaveFocus();
  });

  it("LST-1.2: a name of spaces is not saved and the old one returns", async () => {
    const user = userEvent.setup();
    const { patches } = setup();

    await user.clear(await field());
    await user.type(screen.getByRole("textbox", { name: "List name" }), "   ");
    await user.click(document.body);

    expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
      "Weekly shop",
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(patches).toHaveLength(0);
  });

  it("LIM-2.2: the list name takes no character past 100", async () => {
    const user = userEvent.setup();
    const { patches } = setup();

    await user.clear(await field());
    await user.type(
      screen.getByRole("textbox", { name: "List name" }),
      "a".repeat(101),
    );

    expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
      "a".repeat(100),
    );
    await user.click(document.body);
    await waitFor(() => {
      expect(patches).toEqual([{ name: "a".repeat(100) }]);
    });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("LIM-2.2: a pasted name over 100 is refused on leaving, with its reason, and Esc takes it away", async () => {
    const user = userEvent.setup();
    const { patches } = setup();
    const input = await field();

    await user.click(input);
    fireEvent.change(input, { target: { value: "a".repeat(101) } });
    await user.click(document.body);

    expect(
      await screen.findByText("Name is too long (at most 100 characters)"),
    ).toBeVisible();
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(patches).toHaveLength(0);

    // Esc takes a reason away, and restores the name.
    await user.click(input);
    await user.keyboard("{Escape}");
    expect(screen.queryByText(/is too long/)).toBeNull();
    expect(input).toHaveValue("Weekly shop");

    // A valid name saved afterwards clears a reason too.
    await user.click(input);
    fireEvent.change(input, { target: { value: "a".repeat(101) } });
    await user.click(document.body);
    expect(await screen.findByText(/is too long/)).toBeVisible();
    await user.click(input);
    fireEvent.change(input, { target: { value: "Weekly shop 2" } });
    await user.click(document.body);
    await waitFor(() => {
      expect(patches).toEqual([{ name: "Weekly shop 2" }]);
    });
    expect(screen.queryByText(/is too long/)).toBeNull();
    expect(input).not.toHaveAttribute("aria-invalid");
  });

  it("LST-1.2: editing again after Esc saves on leaving the field", async () => {
    const user = userEvent.setup();
    const { patches } = setup();

    await user.type(await field(), " 2{Escape}");
    await user.click(screen.getByRole("textbox", { name: "List name" }));
    await user.type(screen.getByRole("textbox", { name: "List name" }), " 3");
    await user.click(document.body);

    await waitFor(() => {
      expect(patches).toEqual([{ name: "Weekly shop 3" }]);
    });
  });

  it("LST-1.2: a refused rename puts the old name back and says it wasn't saved", async () => {
    const user = userEvent.setup();
    setup();
    server.use(
      http.patch(`/api/lists/${id}`, () =>
        HttpResponse.json(
          { error: { code: "invalid", message: "Not a good name" } },
          { status: 400 },
        ),
      ),
    );

    await user.type(await field(), " 2{Enter}");

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Weekly shop 2 wasn't saved. Check your connection and try again.",
    );
    expect(await field()).toHaveValue("Weekly shop");
  });

  it("asks again when Try again is pressed after a failed load", async () => {
    const user = userEvent.setup();
    // The route's loader and the page each ask once, so the failure lasts
    // until Try again, not for the first request only.
    let failing = true;
    server.use(
      http.get(`/api/lists/${id}`, () => {
        return failing
          ? HttpResponse.json(
              { error: { code: "internal_error", message: "Boom" } },
              { status: 500 },
            )
          : HttpResponse.json(list);
      }),
    );
    const client = new QueryClient();
    const router = createMemoryRouter(createRoutes(client), {
      initialEntries: [`/lists/${id}`],
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    const retry = await screen.findByRole("button", { name: "Try again" });
    failing = false;
    await user.click(retry);

    expect(await field()).toHaveValue("Weekly shop");
  });

  it("LST-1.3: Delete in the list's menu, confirmed, sends the request and lands on the lists page", async () => {
    const user = userEvent.setup();
    let deleted = 0;
    const seen: string[] = [];
    const { router } = setup();
    server.use(
      http.get(`/api/lists/${id}`, () => {
        seen.push("GET");
        return HttpResponse.json(list);
      }),
      http.delete(`/api/lists/${id}`, () => {
        deleted += 1;
        seen.push("DELETE");
        return new HttpResponse(null, { status: 204 });
      }),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
    );
    await field();

    await user.click(screen.getByRole("button", { name: "List actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    expect(
      await screen.findByRole("alertdialog", {
        name: 'Delete list "Weekly shop"?',
      }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(deleted).toBe(1);
    // The list's page was replaced, so Back does not return to it.
    expect(router.state.historyAction).toBe("REPLACE");
    // No refetch of the deleted list after the DELETE (the GETs before it are
    // the route's loader and the page's own).
    expect(seen.slice(seen.indexOf("DELETE"))).toEqual(["DELETE"]);
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Lists" })).toHaveFocus();
    });
  });

  it("LST-1.3: a deleted list is not shown again from the cache", async () => {
    const user = userEvent.setup();
    const { router } = setup();
    server.use(
      http.delete(
        `/api/lists/${id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
    );
    await field();
    await user.click(screen.getByRole("button", { name: "List actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    // The lists page is on screen, so the list's screen has unmounted (and
    // dropped its cache entry): the router's state changes before that.
    await screen.findByText("Create your first list");
    expect(router.state.location.pathname).toBe("/");

    // The next visit's request is held: nothing may show the name meanwhile.
    server.use(
      http.get(`/api/lists/${id}`, () => new Promise(() => undefined)),
    );
    void router.navigate(`/lists/${id}`);

    // The move waits for the list: Lists stays on screen meanwhile (NFR-3.4),
    // and nothing shows the old name.
    expect(await screen.findByText("Create your first list")).toBeVisible();
    expect(router.state.navigation.state).not.toBe("idle");
    expect(screen.queryByDisplayValue("Weekly shop")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("heading", { name: "Weekly shop" }),
    ).not.toBeInTheDocument();
  });

  it("LIM-3.1: the box of a refused add and its name do not follow to the next list", async () => {
    // A change in flight blocks leaving the screen, so only a settled refusal can be left behind.
    const user = userEvent.setup();
    const other = "0198a000-0000-7000-8000-0000000000bb";
    const { router } = setup();
    server.use(
      http.get(`/api/lists/${other}`, () =>
        HttpResponse.json({ ...list, id: other, name: "Party" }),
      ),
      http.post(`/api/lists/${id}/items`, () =>
        HttpResponse.json(
          {
            error: {
              code: "quota_exceeded",
              message: "You've reached the limit of 500 items on this list.",
            },
          },
          { status: 409 },
        ),
      ),
    );
    await user.type(
      await screen.findByRole("combobox", {
        name: "Add an item to Weekly shop",
      }),
      "Bananas{Enter}",
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You've reached the limit",
    );

    await act(() => router.navigate(`/lists/${other}`));

    const bar = await screen.findByRole("combobox", {
      name: "Add an item to Party",
    });
    expect(bar).toHaveValue("");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it.each(["Escape", "Cancel"])(
    "APP-3.3: closing the dialog with %s returns the focus to the list's menu button",
    async (how) => {
      const user = userEvent.setup();
      setup();
      await field();
      const trigger = screen.getByRole("button", { name: "List actions" });

      await user.click(trigger);
      await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
      await screen.findByRole("alertdialog");
      if (how === "Escape") await user.keyboard("{Escape}");
      else await user.click(screen.getByRole("button", { name: "Cancel" }));

      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(trigger).toHaveFocus();
      });
    },
  );

  it("LST-1.3: deleting a list evicts only its own cache entry", async () => {
    const user = userEvent.setup();
    const { router, queryClient } = setup();
    const other = { ...list, id: "0198a000-0000-7000-8000-0000000000bb" };
    server.use(
      http.delete(
        `/api/lists/${id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
    );
    await field();
    queryClient.setQueryData(["lists", other.id], other);

    await user.click(screen.getByRole("button", { name: "List actions" }));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    await screen.findByText("Create your first list");

    expect(router.state.location.pathname).toBe("/");
    expect(queryClient.getQueryData(["lists", id])).toBeUndefined();
    expect(queryClient.getQueryData(["lists", other.id])).toEqual(other);
  });

  it("LST-1.3: leaving a list that was not deleted keeps its cache entry", async () => {
    const user = userEvent.setup();
    const { queryClient } = setup();
    server.use(http.get("/api/lists", () => HttpResponse.json({ lists: [] })));
    await field();

    await user.click(screen.getByRole("link", { name: "Back to lists" }));
    await screen.findByText("Create your first list");

    expect(queryClient.getQueryData(["lists", id])).toEqual(list);
  });

  it("APP-3.3: after a cancelled delete, closing the menu returns the focus to its button", async () => {
    const user = userEvent.setup();
    setup();
    await field();
    const trigger = screen.getByRole("button", { name: "List actions" });

    await user.click(trigger);
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    await screen.findByRole("alertdialog");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });

    await user.click(trigger);
    await screen.findByRole("menuitem", { name: "Rename" });
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menuitem")).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();
  });

  describe("a rename that is not saved", () => {
    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    const failing = () => {
      const requests: string[] = [];
      server.use(
        http.patch(`/api/lists/${id}`, async ({ request }) => {
          requests.push(((await request.json()) as { name: string }).name);
          return HttpResponse.error();
        }),
      );
      return requests;
    };

    it("NET-1.3: a rename started offline is sent at once and nothing is sent later", async () => {
      vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
      const user = userEvent.setup();
      setup();
      const requests = failing();

      await user.type(await field(), " 2{Enter}");

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Weekly shop 2 wasn't saved. Check your connection and try again.",
      );
      expect(requests).toHaveLength(1);
      window.dispatchEvent(new Event("online"));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(requests).toHaveLength(1);
    });

    it("NET-1.5: a failed rename marks the lists stale and no other query", async () => {
      const user = userEvent.setup();
      const { queryClient } = setup();
      failing();
      // The page asks for the catalog once the list says who I am.
      await screen.findByRole("combobox", {
        name: "Add an item to Weekly shop",
      });
      queryClient.setQueryData(["lists"], []);
      queryClient.setQueryData(["lists", "other"], list);
      const stale = (key: string[]) =>
        queryClient.getQueryState(key)?.isInvalidated;

      await user.type(await field(), " 2{Enter}");
      await screen.findByRole("alert");

      expect(stale(["lists"])).toBe(true);
      expect(stale(["lists", "other"])).toBe(false);
      expect(stale(["catalog"])).toBe(false);
    });

    it("NET-1.4: a rename with no answer shows the new name at once and puts the old one back at the limit", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      setup();
      server.use(http.patch(`/api/lists/${id}`, () => delay("infinite")));

      await user.type(await field(), " 2{Enter}");
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "Weekly shop 2",
      );
      expect(screen.queryByText("Saving…")).not.toBeInTheDocument();
      await vi.advanceTimersByTimeAsync(10_000);

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Weekly shop 2 wasn't saved. Check your connection and try again.",
      );
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "Weekly shop",
      );
    });

    it("NET-1.4: a rename that fails while the person types again leaves what they type", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      setup();
      server.use(http.patch(`/api/lists/${id}`, () => delay("infinite")));

      await user.type(await field(), " 2{Enter}");
      await user.type(await field(), " and more");
      await vi.advanceTimersByTimeAsync(10_000);

      expect(await screen.findByRole("alert")).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "Weekly shop 2 and more",
      );
    });

    it("NET-1.4: a rename and its refetch with no answer: the toast comes at the limit, not after the refetch", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      setup();
      await field();
      server.use(
        http.patch(`/api/lists/${id}`, () => delay("infinite")),
        http.get(`/api/lists/${id}`, () => delay("infinite")),
      );

      await user.type(await field(), " 2{Enter}");
      await vi.advanceTimersByTimeAsync(10_000);

      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Weekly shop 2 wasn't saved. Check your connection and try again.",
      );
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "Weekly shop",
      );
      expect(
        screen.getByRole("link", { name: "Back to lists" }),
      ).not.toHaveAttribute("aria-disabled");
    });

    it("NET-1.4: a rename and its refetch that both fail at once keep the screen and the old name", async () => {
      const user = userEvent.setup();
      setup();
      await field();
      server.use(
        http.patch(`/api/lists/${id}`, () => HttpResponse.error()),
        http.get(`/api/lists/${id}`, () => HttpResponse.error()),
      );

      await user.type(await field(), " 2{Enter}");
      expect(await screen.findByRole("alert")).toHaveTextContent(
        "Weekly shop 2 wasn't saved. Check your connection and try again.",
      );
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "Weekly shop",
      );
      expect(
        screen.queryByText("The list could not be loaded."),
      ).not.toBeInTheDocument();
    });

    it("NET-1.4: a list read with no answer shows its error card", async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      setup([], () => delay("infinite"));

      // The loader's request times out first; the page asks once more, but
      // only once it has mounted, which on a loaded machine can come after
      // the first advance. So advance again until its own request times out.
      await vi.advanceTimersByTimeAsync(10_000);
      const card = () => screen.queryByText("The list could not be loaded.");
      for (let i = 0; i < 20 && !card(); i++) {
        await vi.advanceTimersByTimeAsync(10_000);
      }

      expect(card()).toBeVisible();
      expect(screen.getByText(timeoutMessage())).toBeVisible();
    });

    it("NET-1.5: a rename whose answer was lost shows the saved name", async () => {
      const user = userEvent.setup();
      setup();
      const requests = failing();
      // From the first PATCH on, the server holds the new name.
      server.use(
        http.get(`/api/lists/${id}`, () =>
          HttpResponse.json(
            requests.length > 0 ? { ...list, name: "Weekly shop 2" } : list,
          ),
        ),
      );

      await user.type(await field(), " 2{Enter}");

      await waitFor(() => {
        expect(requests).toHaveLength(1);
      });
      // Only the refetch changes the heading, which follows the saved name.
      expect(
        await screen.findByRole("heading", { name: "Weekly shop 2" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "Weekly shop 2",
      );
    });

    it("NET-1.7: after a failed rename the old name is back and nothing is sent again", async () => {
      const user = userEvent.setup();
      setup();
      const requests = failing();

      await user.type(await field(), " 2{Enter}");
      await screen.findByRole("alert");
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "Weekly shop",
      );
      await user.click(screen.getByRole("textbox", { name: "List name" }));
      await user.click(document.body);
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(requests).toHaveLength(1);
    });
  });

  describe("a rename in flight", () => {
    function held() {
      let answer: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        answer = resolve;
      });
      const requests: string[] = [];
      server.use(
        http.patch(`/api/lists/${id}`, async ({ request }) => {
          requests.push(((await request.json()) as { name: string }).name);
          await gate;
          return HttpResponse.json({ ...list, name: "Weekly shop 2" });
        }),
      );
      return { answer, requests };
    }

    it("NET-1.8: while a rename is saved, the screen cannot be left", async () => {
      const user = userEvent.setup();
      const client = new QueryClient();
      const router = createMemoryRouter(createRoutes(client), {
        initialEntries: ["/", `/lists/${id}`],
        initialIndex: 1,
      });
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
        http.get(`/api/lists/${id}`, () => HttpResponse.json(list)),
        http.get("/api/auth/get-session", () =>
          HttpResponse.json({ ok: true }),
        ),
      );
      const { answer } = held();
      render(
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );

      await user.type(await field(), " 2{Enter}");
      const back = screen.getByRole("link", { name: "Back to lists" });
      await waitFor(() => {
        expect(back).toHaveAttribute("aria-disabled", "true");
      });
      await user.click(back);
      await user.keyboard("{Escape}");
      await router.navigate(-1);

      expect(router.state.location.pathname).toBe(`/lists/${id}`);
      // A blocked navigation is dropped, not kept waiting for the change to end.
      await waitFor(() => {
        expect([...router.state.blockers.values()].map((b) => b.state)).toEqual(
          ["unblocked"],
        );
      });
      expect(screen.getByRole("textbox", { name: "List name" })).toHaveValue(
        "Weekly shop 2",
      );

      answer();
      await waitFor(() => {
        expect(back).not.toHaveAttribute("aria-disabled");
      });
      await user.click(back);
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/");
      });
    });

    it("NET-1.8: the back link does not navigate while a rename is saved, without the shell's blocker", async () => {
      const user = userEvent.setup();
      // Only the page: nothing but the link itself can hold the screen.
      const router = createMemoryRouter(
        [
          { path: "/", element: <p>Lists</p> },
          { path: "/lists/:id", element: <ListPage /> },
        ],
        { initialEntries: [`/lists/${id}`] },
      );
      server.use(
        http.get(`/api/lists/${id}`, () => HttpResponse.json(list)),
        http.get("/api/auth/get-session", () =>
          HttpResponse.json({ ok: true }),
        ),
      );
      const { answer } = held();
      render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );

      await user.type(await field(), " 2{Enter}");
      const back = screen.getByRole("link", { name: "Back to lists" });
      await waitFor(() => {
        expect(back).toHaveAttribute("aria-disabled", "true");
      });
      await user.click(back);

      expect(router.state.location.pathname).toBe(`/lists/${id}`);
      answer();
      await waitFor(() => {
        expect(back).not.toHaveAttribute("aria-disabled");
      });
    });

    it('NET-1.8: "Add from the catalog" looks disabled and does not navigate while a change is saved, without the shell\'s blocker', async () => {
      const user = userEvent.setup();
      // Only the page: nothing but the link itself can hold the screen.
      const router = createMemoryRouter(
        [
          { path: "/lists/:id", element: <ListPage /> },
          { path: "/lists/:id/add", element: <p>Browser</p> },
        ],
        { initialEntries: [`/lists/${id}`] },
      );
      server.use(
        http.get(`/api/lists/${id}`, () => HttpResponse.json(list)),
        http.get("/api/auth/get-session", () =>
          HttpResponse.json({ ok: true }),
        ),
      );
      const { answer } = held();
      render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );

      await user.type(await field(), " 2{Enter}");
      const link = screen.getByRole("link", { name: "Add from the catalog" });
      await waitFor(() => {
        expect(link).toHaveAttribute("aria-disabled", "true");
      });
      await user.click(link);
      expect(router.state.location.pathname).toBe(`/lists/${id}`);

      answer();
      await waitFor(() => {
        expect(link).not.toHaveAttribute("aria-disabled");
      });
      await user.click(link);
      expect(await screen.findByText("Browser")).toBeInTheDocument();
    });

    it("NET-1.8: Enter twice, or Enter and then leaving the field, while a rename is saved sends one request", async () => {
      const user = userEvent.setup();
      setup();
      const { answer, requests } = held();

      await user.type(await field(), " 2{Enter}{Enter}");
      const back = screen.getByRole("link", { name: "Back to lists" });
      await waitFor(() => {
        expect(back).toHaveAttribute("aria-disabled", "true");
      });
      await user.keyboard("{Enter}");
      await user.click(document.body);
      answer();

      await waitFor(() => {
        expect(back).not.toHaveAttribute("aria-disabled");
      });
      expect(requests).toEqual(["Weekly shop 2"]);
    });
  });

  describe("the sort setting", () => {
    function sortSetup(initial: ListItem[]) {
      let items = initial;
      const bodies: unknown[] = [];
      let sortByCategory = true;
      setup(items);
      server.use(
        http.get(`/api/lists/${id}`, () =>
          HttpResponse.json({ ...list, sortByCategory, items }),
        ),
        http.patch(`/api/lists/${id}`, async ({ request }) => {
          const body = (await request.json()) as { sortByCategory: boolean };
          bodies.push(body);
          sortByCategory = body.sortByCategory;
          return HttpResponse.json({ ...list, ...body });
        }),
      );
      return { bodies, setItems: (next: ListItem[]) => (items = next) };
    }
    const sortItem = () =>
      screen.getByRole("menuitemcheckbox", { name: "Sort by category" });
    const open = async (user: ReturnType<typeof userEvent.setup>) => {
      await field();
      await user.click(screen.getByRole("button", { name: "List actions" }));
    };

    it("ORD-5.1: Sort by category is the menu's first item, a check item, checked by default", async () => {
      const user = userEvent.setup();
      sortSetup([bananas]);
      await open(user);

      const items = await screen.findAllByRole("menuitemcheckbox");
      expect(items.map((item) => item.textContent)).toEqual([
        "Sort by category",
        "Ask for quantity",
      ]);
      expect(sortItem()).toBeChecked();
      expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(
        [
          // Some end with the letter that chooses them.
          "ShareS",
          "List noteShift+N",
          "Categories orderCurrent orderO",
          "CurrencyEUR",
          "Duplicate",
          "Save as template",
          "RenameR",
          "ArchiveV",
          "DeleteD",
        ],
      );
    });

    it("ORD-5.2, ORD-5.4: switching it re-orders the list at once, closes the menu and sends the setting", async () => {
      const user = userEvent.setup();
      const { bodies } = sortSetup([bananas]);
      await screen.findByRole("heading", { name: "No category" });
      await open(user);

      await user.click(
        await screen.findByRole("menuitemcheckbox", {
          name: "Sort by category",
        }),
      );

      expect(
        screen.queryByRole("heading", { name: "No category" }),
      ).not.toBeInTheDocument();
      expect(screen.getByText("1 left")).toBeInTheDocument();
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
      await waitFor(() => {
        expect(bodies).toEqual([{ sortByCategory: false }]);
      });
    });

    it("ORD-5.3: a checked item goes to the haul with sorting off", async () => {
      const user = userEvent.setup();
      const { setItems } = sortSetup([bananas]);
      server.use(
        http.patch(`/api/lists/${id}/items/${bananas.id}`, () => {
          const checked = { ...bananas, checkedAt: "2026-11-06T12:00:00.000Z" };
          setItems([checked]);
          return HttpResponse.json(checked);
        }),
      );
      await open(user);
      await user.click(
        await screen.findByRole("menuitemcheckbox", {
          name: "Sort by category",
        }),
      );

      await user.click(screen.getByRole("checkbox", { name: "Bananas" }));

      expect(await screen.findByText("Everything's in the cart")).toBeVisible();
    });
  });

  describe("leaving the screen with a change on its way", () => {
    async function started() {
      let answer: () => void = () => undefined;
      const gate = new Promise<void>((resolve) => {
        answer = resolve;
      });
      const fail = async () => {
        await gate;
        return HttpResponse.json({ error: { message: "x" } }, { status: 500 });
      };
      const { router } = setup([bananas]);
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
        http.patch(`/api/lists/${id}`, fail),
        http.patch(`/api/lists/${id}/items/${bananas.id}`, fail),
      );
      await field();
      return { router, answer };
    }
    const back = () => screen.getByRole("link", { name: "Back to lists" });
    const catalogLink = () =>
      screen.getByRole("link", { name: "Add from the catalog" });

    it("NET-1.8: a sort on its way holds no screen, and its failure shows on the next one", async () => {
      const user = userEvent.setup();
      const { router, answer } = await started();
      await user.click(screen.getByRole("button", { name: "List actions" }));
      await user.click(
        await screen.findByRole("menuitemcheckbox", {
          name: "Sort by category",
        }),
      );

      expect(back()).not.toHaveAttribute("aria-disabled");
      expect(catalogLink()).not.toHaveAttribute("aria-disabled");
      await user.click(back());
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/");
      });
      answer();

      // Twice: the toast and its announcement.
      expect(
        await screen.findAllByText(/Sorting wasn't saved\./),
      ).not.toHaveLength(0);
    });

    it("NET-1.8: a tick on its way still holds the screen", async () => {
      const user = userEvent.setup();
      const { router, answer } = await started();
      await user.click(screen.getByRole("checkbox", { name: "Bananas" }));

      await waitFor(() => {
        expect(back()).toHaveAttribute("aria-disabled", "true");
      });
      expect(catalogLink()).toHaveAttribute("aria-disabled", "true");
      await router.navigate("/");
      expect(router.state.location.pathname).toBe(`/lists/${id}`);
      answer();
    });
  });

  it("ITM-6.3: tapping an item opens its edit sheet", async () => {
    const user = userEvent.setup();
    setup([milk]);

    await user.click(await screen.findByRole("button", { name: /Milk/ }));

    expect(
      await screen.findByRole("dialog", { name: "Edit item" }),
    ).toBeInTheDocument();
  });

  it("ITM-6.3: Esc closes the edit sheet and leaves the list as it was", async () => {
    const user = userEvent.setup();
    setup([milk]);
    await user.click(await screen.findByRole("button", { name: /Milk/ }));
    expect(
      await screen.findByRole("dialog", { name: "Edit item" }),
    ).toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", { name: "Edit item" }),
      ).not.toBeInTheDocument();
    });
    expect(screen.getByText("Milk")).toBeVisible();
  });

  it("ITM-7.3: removing an item from its edit sheet offers Undo, a second removal replaces the toast, and the same item removed again offers it again", async () => {
    const user = userEvent.setup();
    setup([milk, bananas]);
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    // The server keeps the removals, so a refetch after one does not bring
    // the item back.
    let kept: ListItem[] = [milk, bananas];
    let bananaDeletes = 0;
    server.use(
      http.get(`/api/lists/${id}`, () =>
        HttpResponse.json({ ...list, items: kept }),
      ),
      http.delete(`/api/lists/${id}/items/:itemId`, ({ params }) => {
        kept = kept.filter((item) => item.id !== params["itemId"]);
        if (params["itemId"] === bananas.id) bananaDeletes += 1;
        return new HttpResponse(null, { status: 204 });
      }),
      // The restore is answered late, so the item in the cache is still the
      // one that was removed when it goes a second time.
      http.post(`/api/lists/${id}/items`, async ({ request }) => {
        await gate;
        return HttpResponse.json(await request.json(), { status: 201 });
      }),
    );
    const remove = async (name: RegExp) => {
      await user.click(await screen.findByRole("button", { name }));
      await user.click(
        await screen.findByRole("button", { name: "Remove item" }),
      );
    };

    await remove(/Milk/);
    expect(await screen.findByText("Removed Milk")).toBeVisible();

    await remove(/Bananas/);
    expect(await screen.findByText("Removed Bananas")).toBeVisible();
    expect(screen.queryByText("Removed Milk")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(screen.queryByText("Removed Bananas")).not.toBeInTheDocument();
    });
    await screen.findByRole("button", { name: /Bananas/ });
    await remove(/Bananas/);
    expect(await screen.findByText("Removed Bananas")).toBeVisible();
    // Let the restore and the second removal reach the server before the test ends.
    release();
    await waitFor(() => {
      expect(bananaDeletes).toBe(2);
    });
  });

  describe("ITM-6.6, ITM-7.3: removing an item from the haul's drawer", () => {
    const checked = { ...bananas, checkedAt: "2026-10-30T12:00:00.000Z" };
    // Removes Bananas from the open drawer; the server keeps the removal.
    async function removeFromDrawer(others: ListItem[]) {
      const user = userEvent.setup();
      let kept: ListItem[] = [checked, ...others];
      setup(kept);
      server.use(
        http.get(`/api/lists/${id}`, () =>
          HttpResponse.json({ ...list, items: kept }),
        ),
        http.delete(`/api/lists/${id}/items/:itemId`, ({ params }) => {
          kept = kept.filter((item) => item.id !== params["itemId"]);
          return new HttpResponse(null, { status: 204 });
        }),
        http.post(`/api/lists/${id}/items`, async ({ request }) => {
          const body = (await request.json()) as ListItem;
          kept = [...kept, body];
          return HttpResponse.json(body, { status: 201 });
        }),
      );
      await user.click(await screen.findByRole("button", { name: /^Cart/ }));
      const drawer = await screen.findByRole("dialog", { name: "Cart" });
      await user.click(
        within(drawer).getByRole("button", { name: /^Bananas/ }),
      );
      await user.click(
        await screen.findByRole("button", { name: "Remove item" }),
      );
      await waitFor(() => {
        expect(
          screen.queryByRole("dialog", { name: "Edit item" }),
        ).not.toBeInTheDocument();
      });
      return { user, drawer };
    }

    it("the drawer stays open, Undo shows, and a press on it brings the item back checked", async () => {
      const { user, drawer } = await removeFromDrawer([milk]);

      expect(await screen.findByText("Removed Bananas")).toBeVisible();
      expect(drawer).toBeVisible();
      expect(
        within(drawer).queryByRole("button", { name: /^Bananas/ }),
      ).not.toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: "Undo" }));

      expect(
        await within(drawer).findByRole("button", { name: /^Bananas/ }),
      ).toBeVisible();
      expect(drawer).toBeVisible();
      expect(screen.queryByText("Removed Bananas")).not.toBeInTheDocument();
    });

    it("removing the list's only item keeps the drawer open, with the focus inside it, and Undo still works", async () => {
      const { user, drawer } = await removeFromDrawer([]);

      expect(await screen.findByText("Removed Bananas")).toBeVisible();
      expect(drawer).toBeVisible();
      await waitFor(() => {
        expect(drawer.contains(document.activeElement)).toBe(true);
      });

      await user.click(screen.getByRole("button", { name: "Undo" }));

      expect(
        await within(drawer).findByRole("button", { name: /^Bananas/ }),
      ).toBeVisible();
    });
  });

  describe("while the phone's keyboard is open for the add bar", () => {
    const checked = { ...bananas, checkedAt: "2026-10-30T12:00:00.000Z" };
    const addBar = () =>
      screen.findByRole("combobox", { name: "Add an item to Weekly shop" });
    const haul = () => screen.queryByRole("region", { name: "Cart" });
    const dimmer = () =>
      document.querySelector<HTMLElement>("div[aria-hidden='true'].fixed");

    // visualViewport as use-keyboard-open.test.ts stubs it.
    function phone() {
      stubMatchMedia({ [coarseQuery]: true });
      const viewport = Object.assign(new EventTarget(), {
        width: 390,
        height: 700,
      });
      vi.stubGlobal("visualViewport", viewport);
      return (height: number) => {
        act(() => {
          viewport.height = height;
          viewport.dispatchEvent(new Event("resize"));
        });
      };
    }

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it("ITM-2.6: the screen is dimmed and the haul folds only with both the add bar focused and the keyboard open", async () => {
      const user = userEvent.setup();
      const resize = phone();
      setup([checked]);
      const bar = await addBar();
      await screen.findByRole("region", { name: "Cart" });
      expect(dimmer()).toHaveClass("pointer-events-none", "opacity-0");

      // The keyboard alone, from another field: nothing changes.
      resize(500);
      expect(haul()).toBeInTheDocument();
      expect(dimmer()).toHaveClass("opacity-0");
      resize(700);

      // The focus alone, with no keyboard (a desktop or a hardware one).
      await user.click(bar);
      expect(haul()).toBeInTheDocument();
      expect(dimmer()).toHaveClass("opacity-0");

      resize(500);
      expect(haul()).not.toBeInTheDocument();
      expect(dimmer()).not.toHaveClass("opacity-0");
      expect(dimmer()).not.toHaveClass("pointer-events-none");
    });
  });

  describe("the toast region's place", () => {
    const observers: { callback: () => void; targets: Element[] }[] = [];
    const disconnect = vi.fn();

    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      observers.length = 0;
      disconnect.mockClear();
      document.documentElement.removeAttribute("style");
    });

    it("APP-3.4: follows the bottom block's size, and is cleared on leaving", async () => {
      vi.stubGlobal(
        "ResizeObserver",
        class {
          private readonly entry: { callback: () => void; targets: Element[] };
          constructor(callback: () => void) {
            this.entry = { callback, targets: [] };
            observers.push(this.entry);
          }
          observe(target: Element) {
            this.entry.targets.push(target);
          }
          disconnect = disconnect;
        },
      );
      vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(
        84,
      );
      setup();
      await field();

      const block = document.querySelector("[data-bottom-block]");
      const ours = observers.find((o) => o.targets.includes(block as Element));
      expect(ours?.targets).toEqual([block]);
      act(() => {
        ours?.callback();
      });
      const style = document.documentElement.style;
      expect(style.getPropertyValue("--toast-offset")).toBe("84px");

      cleanup();

      expect(disconnect).toHaveBeenCalled();
      expect(style.getPropertyValue("--toast-offset")).toBe("");
    });
  });
});

describe("the add field's focus after Create (LST-1.10)", () => {
  // The mark is in memory: a test that leaves it set must not reach the next.
  afterEach(() => {
    forgetCreated(id);
  });
  const addField = () =>
    screen.findByRole("combobox", { name: "Add an item to Weekly shop" });

  it("LST-1.10: a list opened after its create focuses the add field once it is drawn, and forgets the mark", async () => {
    markCreated(id);
    setup();

    const field = await addField();
    await waitFor(() => {
      expect(field).toHaveFocus();
    });
    expect(isCreated(id)).toBe(false);
    expect(await addField()).toBe(field);
  });

  it("LST-1.10: a list opened without the mark does not move the focus", async () => {
    setup();

    expect(await addField()).not.toHaveFocus();
  });

  it("LST-1.10: Back to the list and a reload do not move the focus again", async () => {
    markCreated(id);
    const { router } = setup();
    await waitFor(() => {
      expect(
        screen.getByRole("combobox", { name: "Add an item to Weekly shop" }),
      ).toHaveFocus();
    });
    await router.navigate("/");
    await waitFor(() => {
      expect(document.querySelector("[data-add-bar]")).toBeNull();
    });
    await router.navigate(-1);
    expect(await addField()).not.toHaveFocus();

    cleanup();
    setup();
    expect(await addField()).not.toHaveFocus();
  });

  it("LST-1.10: a list left before its add field was drawn does not take the focus on a later visit", async () => {
    markCreated(id);
    // No route loader here: a loader would hold the page until the list came.
    // The list answers only after the person has left the page.
    const router = createMemoryRouter(
      [
        { path: "/", element: <p>Lists</p> },
        { path: "/lists/:id", element: <ListPage /> },
      ],
      { initialEntries: [`/lists/${id}`] },
    );
    server.use(
      http.get(`/api/lists/${id}`, async () => {
        await delay(100);
        return HttpResponse.json({ ...list, items: [] });
      }),
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(document.querySelector("[data-add-bar]")).toBeNull();

    await router.navigate("/");
    // The router settles before React draws the lists screen, which is when
    // the list page is gone.
    await screen.findByText("Lists");
    await router.navigate(`/lists/${id}`);

    expect(await addField()).not.toHaveFocus();
    expect(isCreated(id)).toBe(false);
  });

  it("ITM-2.8: the menu's Ask for quantity is not ticked at first, and a tap ticks it", async () => {
    const user = userEvent.setup();
    setup();
    await addField();

    await user.click(screen.getByRole("button", { name: "List actions" }));
    const ask = await screen.findByRole("menuitemcheckbox", {
      name: "Ask for quantity",
    });
    expect(ask).toHaveAttribute("aria-checked", "false");
    await user.click(ask);
    expect(localStorage.getItem(askQuantityKey)).toBe("on");

    await user.click(screen.getByRole("button", { name: "List actions" }));
    expect(
      await screen.findByRole("menuitemcheckbox", { name: "Ask for quantity" }),
    ).toHaveAttribute("aria-checked", "true");
  });
});

describe("the category icons", () => {
  const bakeryId = "0198a000-0000-7000-8000-0000000000c5";
  const bakery = { id: bakeryId, parentId: null, position: 0, name: "Bakery" };
  const shared = {
    ...list,
    role: "editor",
    catalog: {
      units: [],
      categories: [{ ...bakery, startingIcon: "bread" }],
    },
  };
  const items = [{ ...bananas, categoryId: bakeryId }];
  const header = async (name: string) =>
    (await screen.findByRole("heading", { name })).closest("header");

  const serveMine = (category: object) => {
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json({ ...smallCatalog, categories: [category] }),
      ),
    );
  };

  it("ORD-2.6: a category's heading on a list is a band", async () => {
    serveMine(bakery);
    setup(items);

    expect(await header("Bakery")).toHaveClass("bg-band");
    expect(icons(await header("Bakery"))).toEqual(["label"]);
  });

  it("CAT-5.6: a list shared with me shows its owner's icons, not those of my category with the same name", async () => {
    serveMine({ ...bakery, id: "mine", icon: "croissant" });
    setup(items, () => HttpResponse.json({ ...shared, items }));

    expect(icons(await header("Bakery"))).toEqual(["bread"]);
  });

  it("ORD-2.6: an archived list has the band too", async () => {
    serveMine(bakery);
    setup(items, () =>
      HttpResponse.json({
        ...list,
        items,
        archivedAt: "2026-11-01T12:00:00.000Z",
      }),
    );

    const heading = await screen.findByRole("heading", { name: "Bakery" });
    expect(heading).toHaveClass("bg-band");
    expect(icons(heading)).toEqual(["label"]);
  });
});

describe("the list's currency", () => {
  const priced = { ...bananas, price: 250 };
  const inHaul = {
    ...milk,
    price: 100,
    checkedAt: "2026-10-30T12:00:00.000Z",
  };
  const answer = (changes: object = {}) =>
    HttpResponse.json({
      ...list,
      currency: "PLN",
      items: [priced, inHaul],
      ...changes,
    });
  // The queries collapse the page's spaces, a non-breaking one too.
  const price = (cents: number, currency: "PLN" | "USD" = "PLN") =>
    formatPrice(cents, currency).replace(/\s/g, " ");

  it("ITM-1.3, ACC-5.2: shows the list's currency, not the settings', in the row, the window and the haul", async () => {
    const user = userEvent.setup();
    setup([], () => answer());

    expect(await screen.findByText(price(250))).toBeInTheDocument();
    expect(document.querySelector("[data-bottom-block]")).toHaveTextContent(
      price(100),
    );
    await user.click(screen.getByRole("button", { name: /^Bananas/ }));
    expect(await screen.findByRole("dialog")).toHaveTextContent("zł");
    expect(document.body).not.toHaveTextContent("€");
  });

  it("LST-8.2: the menu's Currency sends the chosen one and shows it at once", async () => {
    const user = userEvent.setup();
    let currency = "PLN";
    const sent: unknown[] = [];
    setup([], () => answer({ currency }));
    server.use(
      http.patch(`/api/lists/${id}`, async ({ request }) => {
        const body = (await request.json()) as { currency: string };
        sent.push(body);
        currency = body.currency;
        return answer({ currency });
      }),
    );
    await screen.findByText(price(250));

    await user.click(screen.getByRole("button", { name: "List actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: /^Currency/ }),
    );
    const window = await screen.findByRole("dialog", { name: "List currency" });
    expect(window).toHaveTextContent("Weekly shop");
    const select = within(window).getByRole("combobox", { name: "Currency" });
    expect(select).toHaveValue("PLN");
    await user.selectOptions(select, "USD");
    await user.click(within(window).getByRole("button", { name: "Save" }));

    expect(await screen.findByText(price(250, "USD"))).toBeInTheDocument();
    expect(sent).toEqual([{ currency: "USD" }]);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("LST-8.2: a refused currency puts the old one back and says so", async () => {
    const user = userEvent.setup();
    setup([], () => answer());
    let refuse: () => void = () => undefined;
    const held = new Promise<void>((resolve) => {
      refuse = resolve;
    });
    server.use(
      http.patch(`/api/lists/${id}`, async () => {
        await held;
        return new HttpResponse(null, { status: 500 });
      }),
    );
    await screen.findByText(price(250));

    await user.click(screen.getByRole("button", { name: "List actions" }));
    await user.click(
      await screen.findByRole("menuitem", { name: /^Currency/ }),
    );
    const window = await screen.findByRole("dialog", { name: "List currency" });
    await user.selectOptions(
      within(window).getByRole("combobox", { name: "Currency" }),
      "USD",
    );
    await user.click(within(window).getByRole("button", { name: "Save" }));
    await screen.findByText(price(250, "USD"));
    refuse();

    // Twice: the toast and its announcement.
    expect(
      await screen.findAllByText(/The currency wasn't saved\./),
    ).not.toHaveLength(0);
    expect(screen.getByText(price(250))).toBeInTheDocument();
  });

  it("LST-8.2: an archived list's menu has no Currency", async () => {
    const user = userEvent.setup();
    setup([], () => answer({ archivedAt: "2026-10-30T12:00:00.000Z" }));
    await screen.findByRole("button", { name: "Unarchive" });

    await user.click(screen.getByRole("button", { name: "List actions" }));
    await screen.findByRole("menuitem", { name: "Duplicate" });

    expect(
      screen.queryByRole("menuitem", { name: /^Currency/ }),
    ).not.toBeInTheDocument();
  });
});
