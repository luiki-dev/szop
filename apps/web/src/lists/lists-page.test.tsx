// What is tested: the Lists page: its states, and selecting lists to archive
// or delete (the actions are in the selection bar).
//
// Cases:
// - ListsPage:
//   - LST-2.3, APP-4.2: invites to create the first list when there are none
//   - LST-2.1, APP-1.5: lists the server's lists in its order, each a link
//   - APP-4.1: shows skeleton cards while loading
//   - APP-4.3: says the lists could not be loaded and offers Try again
//   - LST-1.4, APP-1.8: on a phone the one New list link sits in the sticky bar
//   - LST-1.4, APP-1.8: on a phone the New list link stays when the lists fail
//     to load
//   - LST-1.4, APP-1.8: on a desktop the one New list link sits in the header
//     beside the h1
//   - LST-1.7: isSelecting is true only for the state { selecting: true }
//   - LST-1.7: Esc on the lists page, not selecting, goes nowhere
//   - the panel's first row shows the count and Select
//   - the panel's count says 1 list for one list
//   - without lists there is no panel
//   - selecting:
//     - in selection mode the row shows ✕, 1 of 3 selected, Select all and
//       Delete
//     - Select all becomes Deselect all when every list is selected
//   - selecting:
//     - LST-1.6: Select shows a bar with a count and a checkbox on every list
//     - OP-131: selecting keeps the page's heading and puts the controls where
//       Select was (phone and desktop)
//     - LST-1.6: Select is not shown with no lists
//     - LST-1.6: Space toggles the focused checkbox
//     - LST-1.7: Select all selects every list and becomes Deselect all
//     - LST-1.7: the count is announced politely
//     - LST-1.7: the cancel button, Esc and Back stop selecting and keep /
//     - LST-1.7: a repeated Esc and two quick taps on cancel go back only once
//     - LST-1.7: two Esc and taps in one go leave the page only once
//     - LST-1.7: after selecting stops, Esc does nothing
//     - LST-1.7: Esc in the delete dialog closes the dialog and keeps selecting
//     - LST-1.7: stopping leaves the history as it was before the mode started
//     - LST-1.8: Delete confirms for the selected lists, deletes them and stops
//       selecting
//     - NET-1.8: during a delete Back keeps the selection, and after it the
//       selection ends with the focus on the title (phone and desktop)
//     - APP-3.3: after a confirmed delete the focus is on the Lists heading
//       (phone and desktop)
//     - APP-3.3: the focus goes to the heading after a delete only, not when a
//       later selection ends
//     - NET-1.5: a failed delete and a failed refetch keep the page, the
//       selection and the dialog
//     - LST-1.8: a delete does not wait for the lists refetch, and the deleted
//       lists do not flash back
//     - LST-1.8: one selected list is named in the dialog
//     - LST-1.7: a selected list missing from a refetched query is not counted
//     - on a coarse pointer:
//       - LST-1.6: a long press selects the list, and the click after it
//         neither deselects nor opens it
//       - LST-1.6: while selecting, a 600 ms hold on a row then the click still
//         toggles it
//       - LST-1.6: while selecting, a hold on a row adds no history entry
//       - LST-1.6: a second list tapped after a long press keeps selecting
//       - LST-1.6: the long-press flag does not outlive the selecting it
//         started
//       - LST-1.6: a finger that moves during the press starts nothing
//       - LST-1.6: selecting started by Select stays at zero
//     - LST-1.6: on a pointer that is not coarse a long press does nothing

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { describe, expect, it, vi } from "vitest";
import { coarseQuery, desktopQuery } from "../shell/use-media-query.ts";
import { threeLists } from "../test/lists.ts";
import { stubMatchMedia } from "../test/match-media.ts";
import { server } from "../test/server.ts";
import { createRoutes } from "../routes.tsx";
import { isSelecting } from "./lists-page.tsx";

// The real route table; a phone unless a test says otherwise (setup.ts).
async function renderApp(path = "/", before: string[] = [], held = false) {
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: [...before, path],
    initialIndex: before.length,
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  // The frame draws at once; the page, once the loaders are done (a test that
  // holds a request says `held`, and the frame is what it gets).
  if (!held) {
    await waitFor(() => {
      expect(router.state.initialized).toBe(true);
    });
    // The router draws the page in a transition, one tick after it is ready.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
  return { router, client };
}

function serveLists(lists = threeLists) {
  server.use(http.get("/api/lists", () => HttpResponse.json({ lists })));
}

describe("ListsPage", () => {
  it("LST-2.3, APP-4.2: invites to create the first list when there are none", async () => {
    serveLists([]);
    await renderApp();

    expect(await screen.findByText("Create your first list")).toBeVisible();
    // The raccoon is decorative: alt="" gives it the role "presentation".
    expect(screen.getByRole("presentation")).toHaveAttribute("alt", "");
    expect(screen.getByRole("link", { name: "New list" })).toHaveAttribute(
      "href",
      "/lists/new",
    );
  });

  it("LST-2.1, APP-1.5: lists the server's lists in its order, each a link", async () => {
    serveLists();
    await renderApp();

    const main = screen.getByRole("main");
    await within(main).findByRole("link", { name: "Party" });
    const links = within(main)
      .getAllByRole("link")
      .filter((link) => link.getAttribute("href") !== "/lists/new");
    expect(
      links.map(
        (link) => link.firstElementChild?.firstElementChild?.textContent,
      ),
    ).toEqual(threeLists.map((list) => list.name));
    expect(links.map((link) => link.getAttribute("href"))).toEqual(
      threeLists.map((list) => `/lists/${list.id}`),
    );
    expect(
      screen.getByRole("heading", { level: 1, name: "Lists" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Lists · Szop");
  });

  it("APP-4.1: shows skeleton cards while loading", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/lists", async () => {
        await gate;
        return HttpResponse.json({ lists: threeLists });
      }),
    );
    await renderApp("/", [], true);

    expect(
      (await screen.findAllByTestId("skeleton-card")).length,
    ).toBeGreaterThan(0);

    release();
    expect(await screen.findByRole("link", { name: "Party" })).toBeVisible();
    expect(screen.queryByTestId("skeleton-card")).not.toBeInTheDocument();
  });

  it("APP-4.3: says the lists could not be loaded and offers Try again", async () => {
    // The route's loader and the page each ask once, so the failure lasts
    // until Try again, not for the first request only.
    let failing = true;
    server.use(
      http.get("/api/lists", () => {
        return failing
          ? HttpResponse.json(
              { error: { code: "internal_error", message: "Boom" } },
              { status: 500 },
            )
          : HttpResponse.json({ lists: threeLists });
      }),
    );
    await renderApp();

    expect(
      await screen.findByText("The lists could not be loaded."),
    ).toBeVisible();
    failing = false;
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    expect(await screen.findByRole("link", { name: "Party" })).toBeVisible();
    expect(
      screen.queryByText("The lists could not be loaded."),
    ).not.toBeInTheDocument();
  });

  it("LST-1.4, APP-1.8: on a phone the one New list link sits in the sticky bar", async () => {
    serveLists();
    await renderApp();

    const link = await screen.findByRole("link", { name: "New list" });
    expect(screen.getAllByRole("link", { name: "New list" })).toHaveLength(1);
    expect(link.parentElement).toHaveClass("fixed", "bottom-0");
  });

  it("LST-1.4, APP-1.8: on a phone the New list link stays when the lists fail to load", async () => {
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json(
          { error: { code: "internal_error", message: "Boom" } },
          { status: 500 },
        ),
      ),
    );
    await renderApp();

    await screen.findByText("The lists could not be loaded.");
    const link = screen.getByRole("link", { name: "New list" });
    expect(link.parentElement).toHaveClass("fixed", "bottom-0");
  });

  it("LST-1.4, APP-1.8: on a desktop the one New list link sits in the header beside the h1", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    serveLists();
    await renderApp();

    await screen.findByRole("link", { name: "Party" });
    const links = screen.getAllByRole("link", { name: "New list" });
    expect(links).toHaveLength(1);
    const heading = screen.getByRole("heading", { level: 1, name: "Lists" });
    expect(heading.parentElement).toContainElement(links[0] ?? null);
  });

  it.each([
    [undefined, false],
    [null, false],
    ["selecting", false],
    [1, false],
    [{}, false],
    [{ selecting: false }, false],
    [{ selecting: "yes" }, false],
    [{ selecting: true }, true],
  ])("LST-1.7: isSelecting(%j) is %s", (state, expected) => {
    expect(isSelecting(state)).toBe(expected);
  });

  it("LST-1.7: Esc on the lists page, not selecting, goes nowhere", async () => {
    serveLists();
    const { router } = await renderApp("/", ["/other"]);
    await screen.findByRole("link", { name: "Party" });

    fireEvent.keyDown(document, { key: "Escape" });

    expect(router.state.location.pathname).toBe("/");
  });

  it("the panel's first row shows the count and Select", async () => {
    serveLists();
    await renderApp();

    const panel = (await screen.findByText("3 lists")).parentElement
      ?.parentElement as HTMLElement;
    expect(within(panel).getByRole("button", { name: "Select" })).toBeVisible();
    expect(within(panel).getAllByRole("link")).toHaveLength(3);
  });

  it("the panel's count says 1 list for one list", async () => {
    serveLists([threeLists[0] as (typeof threeLists)[number]]);
    await renderApp();

    expect(await screen.findByText("1 list")).toBeVisible();
  });

  it("without lists there is no panel", async () => {
    serveLists([]);
    await renderApp();

    await screen.findByText("Create your first list");
    expect(screen.queryByRole("button", { name: "Select" })).toBeNull();
    expect(screen.queryByText(/^\d+ lists?$/)).toBeNull();
  });

  describe("selecting", () => {
    it("in selection mode the row shows ✕, 1 of 3 selected, Select all and Delete", async () => {
      serveLists();
      await renderApp();
      fireEvent.click(await screen.findByRole("button", { name: "Select" }));
      fireEvent.click(screen.getByRole("checkbox", { name: "Party" }));

      expect(
        screen.getByRole("button", { name: "Stop selecting" }),
      ).toBeVisible();
      expect(screen.getByText("1 of 3 selected")).toBeVisible();
      expect(screen.getByText("1/3")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Select all" })).toBeVisible();
      expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
    });

    it("Select all becomes Deselect all when every list is selected", async () => {
      serveLists();
      await renderApp();
      fireEvent.click(await screen.findByRole("button", { name: "Select" }));
      fireEvent.click(screen.getByRole("button", { name: "Select all" }));

      expect(screen.getByText("3 of 3 selected")).toBeVisible();
      fireEvent.click(screen.getByRole("button", { name: "Deselect all" }));
      expect(screen.getByText("0 of 3 selected")).toBeVisible();
    });
  });

  describe("selecting", () => {
    const [party, groceries, hardware] = threeLists;
    const row = (name: string) => screen.getByRole("checkbox", { name });
    const select = async () => {
      fireEvent.click(await screen.findByRole("button", { name: "Select" }));
    };

    it("LST-1.6: Select shows a bar with a count and a checkbox on every list", async () => {
      serveLists();
      await renderApp();
      await select();

      expect(screen.getAllByRole("checkbox")).toHaveLength(3);
      // The name follows its checkbox (g2-g10-v2): the row is not spread.
      expect(
        screen.getByRole("checkbox", { name: "Party" }).closest("label"),
      ).not.toHaveClass("justify-between");
      expect(screen.getByText("0 of 3 selected")).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Stop selecting" }),
      ).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
      expect(
        screen.queryByRole("link", { name: "New list" }),
      ).not.toBeInTheDocument();
      expect(screen.queryByRole("link", { name: "Party" })).toBeNull();

      fireEvent.click(row("Party"));
      fireEvent.click(row("Hardware store"));
      expect(screen.getByText("2 of 3 selected")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
    });

    it.each([false, true])(
      "OP-131: selecting keeps the page's heading and puts the controls where Select was (desktop %s)",
      async (desktop) => {
        stubMatchMedia({ [desktopQuery]: desktop });
        serveLists();
        await renderApp();
        const selectButton = await screen.findByRole("button", {
          name: "Select",
        });
        const rowOfSelect = selectButton.parentElement;
        fireEvent.click(selectButton);

        const heading = screen.getByRole("heading", {
          level: 1,
          name: "Lists",
        });
        expect(heading).not.toHaveClass("sr-only");
        if (desktop) {
          expect(
            within(heading.parentElement as HTMLElement).getByRole("link", {
              name: "New list",
            }),
          ).toBeVisible();
        } else {
          expect(
            screen.getByRole("button", { name: "Open menu" }),
          ).toBeVisible();
        }
        const bar = screen.getByRole("button", {
          name: "Stop selecting",
        }).parentElement;
        expect(bar).toBe(rowOfSelect);
        expect(
          within(bar as HTMLElement).getByRole("button", {
            name: "Select all",
          }),
        ).toBeVisible();
        // The actions are in the bar pinned at the bottom.
        expect(
          within(
            screen.getByRole("group", { name: "Selection actions" }),
          ).getByRole("button", { name: "Delete" }),
        ).toBeVisible();
        expect(
          within(bar as HTMLElement).getByText("0 of 3 selected"),
        ).toBeVisible();
      },
    );

    it("LST-1.6: Select is not shown with no lists", async () => {
      serveLists([]);
      await renderApp();
      await screen.findByText("Create your first list");
      expect(screen.queryByRole("button", { name: "Select" })).toBeNull();
    });

    it("LST-1.6: Space toggles the focused checkbox", async () => {
      const user = userEvent.setup();
      serveLists();
      await renderApp();
      await select();

      row("Party").focus();
      await user.keyboard(" ");
      expect(row("Party")).toBeChecked();
    });

    it("LST-1.7: Select all selects every list and becomes Deselect all", async () => {
      serveLists();
      await renderApp();
      await select();

      fireEvent.click(screen.getByRole("button", { name: "Select all" }));
      expect(screen.getByText("3 of 3 selected")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Deselect all" }));
      expect(screen.getByText("0 of 3 selected")).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Select all" })).toBeVisible();
    });

    it("LST-1.7: the count is announced politely", async () => {
      serveLists();
      await renderApp();
      await select();
      expect(screen.getByText("0 of 3 selected").parentElement).toHaveAttribute(
        "aria-live",
        "polite",
      );
    });

    it("LST-1.7: the cancel button, Esc and Back stop selecting and keep /", async () => {
      serveLists();
      const { router } = await renderApp();
      await select();
      fireEvent.click(row("Party"));

      fireEvent.click(screen.getByRole("button", { name: "Stop selecting" }));
      await screen.findByRole("link", { name: "Party" });
      expect(router.state.location.pathname).toBe("/");

      await select();
      fireEvent.click(row("Party"));
      fireEvent.keyDown(document, { key: "Escape" });
      await screen.findByRole("link", { name: "Party" });

      await select();
      fireEvent.click(row("Party"));
      await act(() => router.navigate(-1));
      await screen.findByRole("link", { name: "Party" });
      expect(router.state.location.pathname).toBe("/");

      await select();
      expect(screen.getByText("0 of 3 selected")).toBeInTheDocument();
    });

    it("LST-1.7: a repeated Esc and two quick taps on cancel go back only once", async () => {
      serveLists();
      const { router } = await renderApp();
      await screen.findByRole("link", { name: "Party" });
      const before = window.history.length;
      await select();
      const cancel = screen.getByRole("button", { name: "Stop selecting" });
      fireEvent.click(cancel);
      fireEvent.click(cancel);
      fireEvent.keyDown(document, { key: "Escape" });
      await screen.findByRole("link", { name: "Party" });
      expect(router.state.location.pathname).toBe("/");
      expect(window.history.length).toBe(before);
      expect(router.state.location.state).toBeNull();
    });

    it("LST-1.7: two Esc and taps in one go leave the page only once", async () => {
      serveLists();
      const { router } = await renderApp("/", ["/other"]);
      await select();
      const cancel = screen.getByRole("button", { name: "Stop selecting" });

      act(() => {
        fireEvent.click(cancel);
        fireEvent.click(cancel);
        fireEvent.keyDown(document, { key: "Escape" });
      });

      await screen.findByRole("link", { name: "Party" });
      expect(router.state.location.pathname).toBe("/");
    });

    it("LST-1.7: after selecting stops, Esc does nothing", async () => {
      serveLists();
      const { router } = await renderApp("/", ["/other"]);
      await select();
      fireEvent.click(screen.getByRole("button", { name: "Stop selecting" }));
      await screen.findByRole("link", { name: "Party" });

      fireEvent.keyDown(document, { key: "Escape" });

      expect(router.state.location.pathname).toBe("/");
    });

    it("LST-1.7: Esc in the delete dialog closes the dialog and keeps selecting", async () => {
      serveLists();
      const { router } = await renderApp("/", ["/other"]);
      await select();
      fireEvent.click(row("Party"));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      await screen.findByRole("alertdialog");

      fireEvent.keyDown(document.activeElement ?? document, { key: "Escape" });

      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
      });
      expect(screen.getByText("1 of 3 selected")).toBeInTheDocument();
      expect(router.state.location.pathname).toBe("/");
    });

    it("LST-1.7: stopping leaves the history as it was before the mode started", async () => {
      serveLists();
      const { router } = await renderApp();
      await screen.findByRole("link", { name: "Party" });
      const before = window.history.length;
      await select();
      // Starting adds no "?index" to the address.
      expect(router.state.location.search).toBe("");
      fireEvent.click(screen.getByRole("button", { name: "Stop selecting" }));
      await screen.findByRole("link", { name: "Party" });
      expect(router.state.historyAction).toBe("POP");
      expect(window.history.length).toBe(before);
    });

    it("LST-1.8: Delete confirms for the selected lists, deletes them and stops selecting", async () => {
      const deleted: string[] = [];
      let remaining = [...threeLists];
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: remaining })),
        http.get("/api/auth/get-session", () =>
          HttpResponse.json({ ok: true }),
        ),
        http.post("/api/lists/delete", async ({ request }) => {
          const body = (await request.json()) as { ids: string[] };
          deleted.push(...body.ids);
          remaining = remaining.filter((l) => !body.ids.includes(l.id));
          return new HttpResponse(null, { status: 204 });
        }),
      );
      const { router } = await renderApp();
      await select();
      fireEvent.click(row("Party"));
      fireEvent.click(row("Hardware store"));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));

      const dialog = await screen.findByRole("alertdialog", {
        name: "Delete 2 lists?",
      });
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

      await screen.findByRole("link", { name: "Weekend groceries" });
      expect(deleted.sort()).toEqual([party?.id, hardware?.id].sort());
      expect(screen.queryByRole("link", { name: "Party" })).toBeNull();
      expect(screen.queryByRole("checkbox")).toBeNull();
      expect(router.state.location.pathname).toBe("/");
    });

    it.each([false, true])(
      "NET-1.8: during a delete Back keeps the selection, and after it the selection ends with the focus on the title (desktop %s)",
      async (desktop) => {
        stubMatchMedia({ [desktopQuery]: desktop });
        let release = () => {};
        const gate = new Promise<void>((resolve) => {
          release = resolve;
        });
        server.use(
          http.get("/api/lists", () =>
            HttpResponse.json({ lists: threeLists }),
          ),
          http.get("/api/auth/get-session", () =>
            HttpResponse.json({ ok: true }),
          ),
          http.post("/api/lists/delete", async () => {
            await gate;
            return new HttpResponse(null, { status: 204 });
          }),
        );
        const { router } = await renderApp();
        await select();
        fireEvent.click(row("Party"));
        fireEvent.click(row("Hardware store"));
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));
        const dialog = await screen.findByRole("alertdialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
        await waitFor(() => {
          expect(
            within(dialog).getByRole("button", { name: "Delete" }),
          ).toHaveAttribute("aria-busy", "true");
        });

        await act(() => router.navigate(-1));
        expect(screen.getByText("2 of 3 selected")).toBeInTheDocument();

        release();
        await waitFor(() => {
          expect(screen.getByRole("heading", { name: "Lists" })).toHaveFocus();
        });
        expect(screen.queryByRole("checkbox")).toBeNull();
      },
    );

    it.each([false, true])(
      "APP-3.3: after a confirmed delete the focus is on the Lists heading (desktop %s)",
      async (desktop) => {
        stubMatchMedia({ [desktopQuery]: desktop });
        server.use(
          http.get("/api/lists", () =>
            HttpResponse.json({ lists: threeLists }),
          ),
          http.get("/api/auth/get-session", () =>
            HttpResponse.json({ ok: true }),
          ),
          http.post(
            "/api/lists/delete",
            () => new HttpResponse(null, { status: 204 }),
          ),
        );
        await renderApp();
        await select();
        fireEvent.click(row("Party"));
        fireEvent.click(row("Hardware store"));
        fireEvent.click(screen.getByRole("button", { name: "Delete" }));
        const dialog = await screen.findByRole("alertdialog");
        fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

        await waitFor(() => {
          expect(screen.getByRole("heading", { name: "Lists" })).toHaveFocus();
        });
      },
    );

    it("APP-3.3: the focus goes to the heading after a delete only, not when a later selection ends", async () => {
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
        http.get("/api/auth/get-session", () =>
          HttpResponse.json({ ok: true }),
        ),
        http.post(
          "/api/lists/delete",
          () => new HttpResponse(null, { status: 204 }),
        ),
      );
      const { router } = await renderApp();
      await select();
      fireEvent.click(row("Party"));
      fireEvent.click(row("Hardware store"));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      const dialog = await screen.findByRole("alertdialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
      const heading = () => screen.getByRole("heading", { name: "Lists" });
      await waitFor(() => {
        expect(heading()).toHaveFocus();
      });

      await select();
      (document.activeElement as HTMLElement).blur();
      await act(() => router.navigate(-1));

      await waitFor(() => {
        expect(screen.queryByRole("checkbox")).toBeNull();
      });
      expect(heading()).not.toHaveFocus();
    });

    it("NET-1.5: a failed delete and a failed refetch keep the page, the selection and the dialog", async () => {
      const posts: string[][] = [];
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
        http.get("/api/auth/get-session", () =>
          HttpResponse.json({ ok: true }),
        ),
        http.post("/api/lists/delete", async ({ request }) => {
          posts.push(((await request.json()) as { ids: string[] }).ids);
          return HttpResponse.error();
        }),
      );
      await renderApp();
      await select();
      fireEvent.click(row("Party"));
      fireEvent.click(row("Hardware store"));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      const dialog = await screen.findByRole("alertdialog");
      // From now on the lists answer fails too.
      let reads = 0;
      server.use(
        http.get("/api/lists", () => {
          reads += 1;
          return HttpResponse.error();
        }),
      );
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

      expect(
        await within(dialog).findByText(
          "Couldn't delete the lists. Check your connection and try again.",
        ),
      ).toBeVisible();
      await waitFor(() => {
        expect(reads).toBe(1);
      });
      await new Promise((resolve) => setTimeout(resolve, 50));

      expect(
        screen.queryByText("The lists could not be loaded."),
      ).not.toBeInTheDocument();
      expect(screen.getByRole("alertdialog")).toBeVisible();
      expect(screen.getByText("2 of 3 selected")).toBeInTheDocument();
      expect(screen.getAllByRole("checkbox", { hidden: true })).toHaveLength(3);
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));
      await waitFor(() => {
        expect(posts).toHaveLength(2);
      });
    });

    it("LST-1.8: a delete does not wait for the lists refetch, and the deleted lists do not flash back", async () => {
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      let reads = 0;
      let holding = false;
      server.use(
        http.get("/api/lists", async () => {
          reads += 1;
          if (holding) await gate;
          return HttpResponse.json({ lists: threeLists });
        }),
        http.get("/api/auth/get-session", () =>
          HttpResponse.json({ ok: true }),
        ),
        http.post(
          "/api/lists/delete",
          () => new HttpResponse(null, { status: 204 }),
        ),
      );
      await renderApp();
      await select();
      fireEvent.click(row("Party"));
      fireEvent.click(row("Hardware store"));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      const dialog = await screen.findByRole("alertdialog");
      // The route's loader and the page may both have read the lists by now.
      const before = reads;
      holding = true;
      fireEvent.click(within(dialog).getByRole("button", { name: "Delete" }));

      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).toBeNull();
        expect(reads).toBe(before + 1);
        // Leaving Select goes through the history, which settles a tick later.
        expect(screen.queryByRole("checkbox")).toBeNull();
      });
      expect(screen.queryByRole("link", { name: "Party" })).toBeNull();
      expect(screen.queryByRole("link", { name: "Hardware store" })).toBeNull();
      expect(
        screen.getByRole("link", { name: "Weekend groceries" }),
      ).toBeVisible();
      release();
    });

    it("LST-1.8: one selected list is named in the dialog", async () => {
      serveLists();
      await renderApp();
      await select();
      fireEvent.click(row("Party"));
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      expect(
        await screen.findByRole("alertdialog", {
          name: 'Delete list "Party"?',
        }),
      ).toBeVisible();
    });

    it("LST-1.7: a selected list missing from a refetched query is not counted", async () => {
      serveLists();
      const { client } = await renderApp();
      await select();
      fireEvent.click(row("Party"));
      fireEvent.click(row("Weekend groceries"));
      expect(screen.getByText("2 of 3 selected")).toBeInTheDocument();

      server.use(
        http.get("/api/lists", () =>
          HttpResponse.json({ lists: [groceries, hardware] }),
        ),
      );
      await act(() => client.refetchQueries({ queryKey: ["lists"] }));

      await waitFor(() => {
        expect(screen.getByText("1 of 2 selected")).toBeInTheDocument();
      });
      fireEvent.click(screen.getByRole("button", { name: "Delete" }));
      expect(
        await screen.findByRole("alertdialog", {
          name: 'Delete list "Weekend groceries"?',
        }),
      ).toBeVisible();
    });

    describe("on a coarse pointer", () => {
      // Fake timers hang findBy*, so the link is found before they start.
      async function longPress(name: string) {
        const link = screen.getByRole("link", { name });
        fireEvent.pointerDown(link, { clientX: 5, clientY: 5 });
        await act(() => {
          vi.advanceTimersByTime(500);
          return Promise.resolve();
        });
        return link;
      }

      it("LST-1.6: a long press selects the list, and the click after it neither deselects nor opens it", async () => {
        stubMatchMedia({ [coarseQuery]: true });
        serveLists();
        const { router } = await renderApp();
        await screen.findByRole("link", { name: "Party" });
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
          await longPress("Party");
          vi.useRealTimers();
          const checkbox = await screen.findByRole("checkbox", {
            name: "Party",
          });
          expect(checkbox).toBeChecked();
          expect(screen.getByText("1 of 3 selected")).toBeInTheDocument();
          expect(
            screen.queryByRole("link", { name: "New list" }),
          ).not.toBeInTheDocument();

          fireEvent.pointerUp(checkbox);
          fireEvent.click(checkbox);
          expect(row("Party")).toBeChecked();
          expect(router.state.location.pathname).toBe("/");

          // The last deselect after a long-press start stops selecting.
          fireEvent.click(row("Party"));
          expect(screen.queryByRole("checkbox")).toBeNull();
        } finally {
          vi.useRealTimers();
        }
      });

      it("LST-1.6: while selecting, a 600 ms hold on a row then the click still toggles it", async () => {
        stubMatchMedia({ [coarseQuery]: true });
        serveLists();
        await renderApp();
        await select();
        const checkbox = row("Party");
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
          fireEvent.pointerDown(checkbox, { clientX: 5, clientY: 5 });
          await act(() => {
            vi.advanceTimersByTime(600);
            return Promise.resolve();
          });
          fireEvent.pointerUp(checkbox);
          fireEvent.click(checkbox);
        } finally {
          vi.useRealTimers();
        }
        expect(row("Party")).toBeChecked();
      });

      it("LST-1.6: while selecting, a hold on a row adds no history entry", async () => {
        stubMatchMedia({ [coarseQuery]: true });
        serveLists();
        await renderApp();
        await select();
        const checkbox = row("Party");
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
          fireEvent.pointerDown(checkbox, { clientX: 5, clientY: 5 });
          await act(() => {
            vi.advanceTimersByTime(600);
            return Promise.resolve();
          });
          fireEvent.pointerUp(checkbox);
        } finally {
          vi.useRealTimers();
        }

        fireEvent.click(screen.getByRole("button", { name: "Stop selecting" }));
        expect(
          await screen.findByRole("link", { name: "Party" }),
        ).toBeVisible();
        expect(screen.queryByRole("checkbox")).toBeNull();
      });

      it("LST-1.6: a second list tapped after a long press keeps selecting", async () => {
        stubMatchMedia({ [coarseQuery]: true });
        serveLists();
        await renderApp();
        await screen.findByRole("link", { name: "Party" });
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
          await longPress("Party");
        } finally {
          vi.useRealTimers();
        }
        const checkbox = await screen.findByRole("checkbox", { name: "Party" });
        fireEvent.pointerUp(checkbox);
        fireEvent.click(checkbox);

        fireEvent.click(row("Hardware store"));

        expect(screen.getByText("2 of 3 selected")).toBeInTheDocument();
      });

      it("LST-1.6: the long-press flag does not outlive the selecting it started", async () => {
        stubMatchMedia({ [coarseQuery]: true });
        serveLists();
        await renderApp();
        await screen.findByRole("link", { name: "Party" });
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
          await longPress("Party");
        } finally {
          vi.useRealTimers();
        }
        const held = await screen.findByRole("checkbox", { name: "Party" });
        fireEvent.pointerUp(held);
        fireEvent.click(held);
        fireEvent.click(screen.getByRole("button", { name: "Stop selecting" }));
        await screen.findByRole("link", { name: "Party" });

        await select();
        fireEvent.click(row("Party"));
        fireEvent.click(row("Party"));

        expect(screen.getByText("0 of 3 selected")).toBeInTheDocument();
      });

      it("LST-1.6: a finger that moves during the press starts nothing", async () => {
        stubMatchMedia({ [coarseQuery]: true });
        serveLists();
        await renderApp();
        const link = await screen.findByRole("link", { name: "Party" });
        vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
        try {
          fireEvent.pointerDown(link, { clientX: 5, clientY: 5 });
          fireEvent.pointerMove(link, { clientX: 5, clientY: 40 });
          act(() => {
            vi.advanceTimersByTime(600);
          });
          expect(screen.queryByRole("checkbox")).toBeNull();
        } finally {
          vi.useRealTimers();
        }
      });

      it("LST-1.6: selecting started by Select stays at zero", async () => {
        stubMatchMedia({ [coarseQuery]: true });
        serveLists();
        await renderApp();
        await select();
        fireEvent.click(row("Party"));
        fireEvent.click(row("Party"));
        expect(screen.getByText("0 of 3 selected")).toBeInTheDocument();
      });
    });

    it("LST-1.6: on a pointer that is not coarse a long press does nothing", async () => {
      serveLists();
      await renderApp();
      const link = await screen.findByRole("link", { name: "Party" });
      vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
      try {
        fireEvent.pointerDown(link, { clientX: 5, clientY: 5 });
        act(() => {
          vi.advanceTimersByTime(600);
        });
        expect(screen.queryByRole("checkbox")).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
