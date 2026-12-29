// What is tested: sharing on Lists and in the Archive: the mark and its line,
// the filter, the rows' menus and what "Select" leaves out.
//
// Cases:
// - sharing on Lists:
//   - SHR-1.2: a shared list has a mark and a line; one only I see has neither
//   - SHR-1.2: with nothing shared there is no filter, and ?show= counts as All
//   - SHR-1.2: the mark, and S on the row, open the window of people
//   - SHR-1.2: the filter narrows the lists, counts them and stays in the
//     address
//   - SHR-1.2: a filter with nothing under it offers to show all
//   - SHR-1.2: going back from a list keeps the filter
//   - SHR-1.2: "Select" keeps the filter and leaves the lists of others out
//   - SHR-1.2: with only lists of others on show there is no "Select"
//   - SHR-1.2: the menu of my list has Share or Who has access second
//   - SHR-1.2: the menu of a list shared with me, also in the Archive
//   - SHR-3.4: leaving from the menu takes the row and moves the focus on
//   - SHR-3.4: leaving from the window of a list shared with me does the same
//   - SHR-3.4: the window says when the people cannot be read, and still
//     leaves
//   - SHR-3.5: deleting from the menu says who loses access
//   - SHR-3.4: with no row after it, leaving moves the focus to the row
//     before, else to "New list"
//   - SHR-1.2: "Show all" leaves the focus on the filter
//   - SHR-3.3: after the window takes the sharing away, the focus goes to the
//     list's row, the row beside it, or the filter
// - a list that is gone while Lists is open (SYN-1.5):
//   - its row had the focus: the next row takes it
//   - its window of people closes, and the next row that is still there has the
//     focus; the window's name of a list follows the list
//   - the questions of leaving and of deleting it close the same way
//   - the last one in the Archive leaves the focus to the page's title

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { List } from "@szop/shared";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { changedByOther } from "../test/event-source.ts";
import { threeLists } from "../test/lists.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";

const [party, weekend, hardware] = threeLists as List[] as [List, List, List];
const marta = "01890000-0000-7000-8000-000000000002";
const kuba = "01890000-0000-7000-8000-000000000004";

// Mine with two people, mine with only an open link, one of another, one that
// only I see.
const four: List[] = [
  { ...party, members: [marta, kuba] },
  { ...weekend, openLinks: true },
  { ...hardware, role: "editor" },
  { ...hardware, id: "0198a000-0000-7000-8000-000000000004", name: "Garden" },
];

function serve(lists: List[] = four) {
  const state = { lists, calls: [] as string[] };
  server.use(
    http.get("/api/auth/get-session", () =>
      HttpResponse.json({
        user: { name: "Ada", email: "ada@example.com", isAnonymous: false },
      }),
    ),
    http.get("/api/lists", () => HttpResponse.json({ lists: state.lists })),
    http.get("/api/lists/:id", ({ params }) =>
      HttpResponse.json({
        ...state.lists.find((list) => list.id === params["id"]),
        items: [],
        categoryOrder: null,
        note: null,
        people: [],
        catalog: null,
      }),
    ),
    http.get("/api/lists/:id/sharing", () =>
      HttpResponse.json({ people: [], invitations: [], links: [] }),
    ),
    http.get("/api/contacts", () => HttpResponse.json({ contacts: [] })),
    http.delete("/api/lists/:id/people/me", ({ params }) => {
      state.calls.push(`leave ${String(params["id"])}`);
      state.lists = state.lists.filter((list) => list.id !== params["id"]);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return state;
}

const rows = () =>
  [...document.querySelectorAll("[data-rows] li [data-row-main]")].map(
    (row) =>
      row.closest("li")?.querySelector(".truncate")?.textContent ?? "no name",
  );
const link = (name: string) => screen.findByRole("link", { name });
const filter = () => screen.getByRole("button", { name: /^Show: / });
const pick = async (name: string) => {
  await userEvent.click(filter());
  await userEvent.click(await screen.findByRole("menuitemradio", { name }));
};
const menuOf = async (name: string) => {
  await userEvent.click(
    await screen.findByRole("button", { name: `${name} actions` }),
  );
  const menu = await screen.findByRole("menu");
  return within(menu)
    .getAllByRole("menuitem")
    .map((item) =>
      [...item.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent)
        .join(""),
    );
};

describe("sharing on Lists", () => {
  it("SHR-1.2: a shared list has a mark and a line; one only I see has neither", async () => {
    serve();
    await renderApp("/");

    expect(
      await screen.findByRole("button", {
        name: "Party: shared by me with 2 people",
      }),
    ).toHaveTextContent("2");
    expect(
      screen.getByRole("button", { name: "Weekend groceries: shared by me" }),
    ).toHaveTextContent(/^$/);
    expect(
      screen.getByRole("button", { name: "Hardware store: shared with me" }),
    ).toHaveTextContent(/^$/);
    expect(
      screen.queryByRole("button", { name: /^Garden: shared/ }),
    ).not.toBeInTheDocument();
    expect(await link("Party")).toHaveAccessibleDescription(
      "0 items Shared by me",
    );
    expect(await link("Hardware store")).toHaveAccessibleDescription(
      "0 items Shared with me",
    );
    expect(await link("Garden")).toHaveAccessibleDescription("0 items");
  });

  it("SHR-1.2: with nothing shared there is no filter, and ?show= counts as All", async () => {
    serve([...threeLists]);
    await renderApp("/?show=with-me");

    await link("Party");
    expect(rows()).toHaveLength(3);
    expect(screen.getByText("3 lists")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /^Show: |: shared/ }),
    ).not.toBeInTheDocument();
  });

  it("SHR-1.2: the mark, and S on the row, open the window of people", async () => {
    serve();
    await renderApp("/");

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Party: shared by me with 2 people",
      }),
    );
    expect(
      await screen.findByRole("dialog", { name: "Who has access" }),
    ).toHaveTextContent("Party");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });

    (await link("Garden")).focus();
    await userEvent.keyboard("s");
    expect(
      await screen.findByRole("dialog", { name: "Share list" }),
    ).toHaveTextContent("Garden");
  });

  it("SHR-1.2: the filter narrows the lists, counts them and stays in the address", async () => {
    serve();
    const router = await renderApp("/", ["/settings"]);
    await link("Party");

    await pick("Shared by me");
    expect(router.state.location.search).toBe("?show=by-me");
    expect(router.state.historyAction).toBe("REPLACE");
    expect(rows()).toEqual(["Party", "Weekend groceries"]);
    expect(screen.getByText("2 of 4")).toBeInTheDocument();

    await pick("Shared with me");
    expect(rows()).toEqual(["Hardware store"]);
    await pick("Only mine");
    expect(rows()).toEqual(["Party", "Weekend groceries", "Garden"]);
    await pick("All");
    expect(router.state.location.search).toBe("");
    expect(screen.getByText("4 lists")).toBeInTheDocument();
  });

  it("SHR-1.2: a filter with nothing under it offers to show all", async () => {
    serve([{ ...party, members: [marta] }]);
    const router = await renderApp("/?show=with-me");

    expect(await screen.findByText("Nothing here")).toBeVisible();
    expect(screen.getByText("0 of 1")).toBeInTheDocument();
    expect(filter()).toHaveAccessibleName("Show: Shared with me");
    expect(
      screen.queryByText("Create your first list"),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Show all" }));
    expect(router.state.location.search).toBe("");
    expect(rows()).toEqual(["Party"]);
  });

  it("SHR-1.2: going back from a list keeps the filter", async () => {
    serve();
    const router = await renderApp("/?show=with-me");

    await userEvent.click(await link("Hardware store"));
    await screen.findByRole("heading", { name: "Hardware store" });
    await userEvent.click(screen.getByRole("link", { name: "Back to lists" }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(router.state.location.search).toBe("?show=with-me");
  });

  it('SHR-1.2: "Select" keeps the filter and leaves the lists of others out', async () => {
    serve();
    const router = await renderApp("/");
    await link("Party");

    await userEvent.click(screen.getByRole("button", { name: "Select" }));
    expect(screen.getByText("0 of 3 selected")).toBeInTheDocument();
    const theirs = screen.getByRole("checkbox", { name: "Hardware store" });
    expect(theirs).toBeDisabled();
    await userEvent.click(theirs);
    await userEvent.click(screen.getByRole("button", { name: "Select all" }));
    expect(screen.getByText("3 of 3 selected")).toBeInTheDocument();
    expect(theirs).not.toBeChecked();
    expect(
      screen.queryByRole("button", { name: /: shared/ }),
    ).not.toBeInTheDocument();

    await userEvent.keyboard("{Escape}");
    await pick("Shared by me");
    await userEvent.click(screen.getByRole("button", { name: "Select" }));
    expect(router.state.location.search).toBe("?show=by-me");
    expect(screen.getByText("0 of 2 selected")).toBeInTheDocument();
  });

  it('SHR-1.2: with only lists of others on show there is no "Select"', async () => {
    serve();
    await renderApp("/?show=with-me");

    await link("Hardware store");
    expect(
      screen.queryByRole("button", { name: "Select" }),
    ).not.toBeInTheDocument();
  });

  it("SHR-1.2: the menu of my list has Share or Who has access second", async () => {
    serve();
    await renderApp("/");

    expect(await menuOf("Garden")).toEqual([
      "Select",
      "Share",
      "Rename",
      "Categories order",
      "Archive",
      "Delete",
    ]);
    await userEvent.keyboard("{Escape}");
    expect((await menuOf("Party"))[1]).toBe("Who has access");
  });

  it.each([
    ["/", null],
    ["/archive", "2026-11-01T12:00:00.000Z"],
  ])(
    "SHR-1.2: the menu of a list shared with me, also in the Archive (%s)",
    async (path, archivedAt) => {
      serve([{ ...hardware, role: "shopper", archivedAt }]);
      await renderApp(path);

      expect(await menuOf("Hardware store")).toEqual([
        "Who has access",
        "Leave list",
      ]);
    },
  );

  it("SHR-3.4: leaving from the menu takes the row and moves the focus on", async () => {
    const state = serve();
    await renderApp("/");

    await userEvent.click(
      await screen.findByRole("button", { name: "Hardware store actions" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Leave list" }),
    );
    const question = await screen.findByRole("alertdialog", {
      name: "Leave the list?",
    });
    await userEvent.click(
      within(question).getByRole("button", { name: "Leave list" }),
    );
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Garden" })).toHaveFocus();
    });
    expect(rows()).not.toContain("Hardware store");
    expect(state.calls).toEqual([`leave ${hardware.id}`]);
  });

  const leaveFromWindow = async () => {
    const window = await screen.findByRole("dialog", {
      name: "Who has access",
    });
    await userEvent.click(
      within(window).getByRole("button", { name: "Leave list" }),
    );
    await userEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Leave list",
      }),
    );
    await waitFor(() => {
      expect(screen.getByRole("link", { name: "Garden" })).toHaveFocus();
    });
  };

  it("SHR-3.4: leaving from the window of a list shared with me does the same", async () => {
    const state = serve();
    await renderApp("/");

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Hardware store: shared with me",
      }),
    );
    await leaveFromWindow();
    expect(state.calls).toEqual([`leave ${hardware.id}`]);
  });

  it("SHR-3.4: the window says when the people cannot be read, and still leaves", async () => {
    const state = serve();
    server.use(
      http.get("/api/lists/:id", () => new HttpResponse(null, { status: 500 })),
    );
    await renderApp("/");

    await userEvent.click(
      await screen.findByRole("button", {
        name: "Hardware store: shared with me",
      }),
    );
    expect(
      await screen.findByText(/The people couldn't be loaded\./),
    ).toBeInTheDocument();
    await leaveFromWindow();
    expect(state.calls).toEqual([`leave ${hardware.id}`]);
  });

  it("SHR-3.5: deleting from the menu says who loses access", async () => {
    serve();
    await renderApp("/");

    await userEvent.click(
      await screen.findByRole("button", { name: "Party actions" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /^Delete/ }),
    );
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(
      "2 people will lose access to it.",
    );
  });

  const garden = four[3] as List;
  const theirs = four[2] as List;

  it.each([
    ["the row before", [garden, theirs], "Garden"],
    ['"New list"', [theirs], "New list"],
  ])(
    'SHR-3.4: with no row after it, leaving moves the focus to the row before, else to "New list" (%s)',
    async (_, lists, next) => {
      serve(lists);
      await renderApp("/");

      await userEvent.click(
        await screen.findByRole("button", { name: "Hardware store actions" }),
      );
      await userEvent.click(
        await screen.findByRole("menuitem", { name: "Leave list" }),
      );
      await userEvent.click(
        within(await screen.findByRole("alertdialog")).getByRole("button", {
          name: "Leave list",
        }),
      );
      await waitFor(() => {
        expect(screen.getByRole("link", { name: next })).toHaveFocus();
      });
    },
  );

  it('SHR-1.2: "Show all" leaves the focus on the filter', async () => {
    serve([{ ...party, members: [marta] }]);
    await renderApp("/?show=with-me");

    await userEvent.click(
      await screen.findByRole("button", { name: "Show all" }),
    );
    expect(filter()).toHaveFocus();
  });

  // Weekend groceries has only a link: turning it off makes it unshared.
  const turnOffTheLink = async (lists: List[], path: string) => {
    const state = serve(lists);
    let on = true;
    server.use(
      http.get("/api/lists/:id/sharing", () =>
        HttpResponse.json({
          people: [],
          invitations: [],
          links: on
            ? [
                {
                  url: "https://szop.example/join/x",
                  role: "shopper",
                  expiresAt: "2027-01-01T12:00:00.000Z",
                },
              ]
            : [],
        }),
      ),
      http.delete("/api/lists/:id/links/:role", () => {
        on = false;
        state.lists = state.lists.map((list) => ({
          ...list,
          openLinks: false,
        }));
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await renderApp(path);
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Weekend groceries: shared by me",
      }),
    );
    const window = await screen.findByRole("dialog", {
      name: "Who has access",
    });
    await userEvent.click(
      await within(window).findByRole("button", { name: /^Link: can shop/ }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Turn off" }),
    );
    await within(window).findByText("Nobody else has access.");
    await waitFor(() => {
      expect(
        document.querySelector(
          '[aria-label="Weekend groceries: shared by me"]',
        ),
      ).toBeNull();
    });
    await userEvent.keyboard("{Escape}");
  };
  const linked = four[1] as List;

  it.each([
    ["its own row", four, "/", "Weekend groceries"],
    ["the row before", four, "/?show=by-me", "Party"],
    ["the filter", [linked, theirs], "/?show=by-me", "Show: Shared by me"],
  ])(
    "SHR-3.3: after the window takes the sharing away, the focus goes to the list's row, the row beside it, or the filter (%s)",
    async (_, lists, path, target) => {
      await turnOffTheLink(lists, path);

      await waitFor(() => {
        expect(document.activeElement).toHaveAccessibleName(target);
      });
    },
  );
});

describe("a list that is gone while Lists is open (SYN-1.5)", () => {
  // Others take lists away, or change them.
  const others = (state: ReturnType<typeof serve>, lists: List[]) => {
    state.lists = lists;
    changedByOther(null);
  };
  const [mine, linked, theirs, garden] = four as [List, List, List, List];
  const noWindow = () =>
    waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
  const focusOn = (name: string) =>
    waitFor(() => {
      expect(document.activeElement).toHaveAccessibleName(name);
    });

  it("its row had the focus: the next row takes it", async () => {
    const state = serve();
    await renderApp("/");
    (await link("Hardware store")).focus();
    others(state, [mine, linked, garden]);
    await focusOn("Garden");
  });

  it("its window of people closes, and the next row that is still there has the focus", async () => {
    const state = serve();
    await renderApp("/");
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Party: shared by me with 2 people",
      }),
    );
    const window = await screen.findByRole("dialog", {
      name: "Who has access",
    });
    others(state, [{ ...mine, name: "Fiesta" }, theirs, garden]);
    expect(await within(window).findByText("Fiesta")).toBeVisible();

    others(state, [garden]);
    await noWindow();
    await focusOn("Garden");
  });

  it.each([
    ["leaving", "Hardware store", "Leave list"],
    ["deleting", "Garden", "Delete"],
  ])(
    "the question of %s it closes the same way",
    async (_name, list, action) => {
      const state = serve();
      await renderApp("/");
      await menuOf(list);
      await userEvent.click(screen.getByRole("menuitem", { name: action }));
      await screen.findByRole("alertdialog");
      others(state, [mine]);
      await noWindow();
      await focusOn("Party");
      expect(state.calls).toEqual([]);
    },
  );

  it("the last one in the Archive leaves the focus to the page's title", async () => {
    const state = serve([{ ...mine, archivedAt: "2026-12-01T12:00:00.000Z" }]);
    await renderApp("/archive");
    await userEvent.click(
      await screen.findByRole("button", {
        name: "Party: shared by me with 2 people",
      }),
    );
    await screen.findByRole("dialog", { name: "Who has access" });
    others(state, []);
    await noWindow();
    await waitFor(() => {
      expect(
        screen.getByRole("heading", { level: 1, name: "Archive" }),
      ).toHaveFocus();
    });
  });
});
