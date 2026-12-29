// What is tested: archiving and unarchiving lists, the Archive page and an
// archived list's screen, through the real routes with MSW answering.
//
// Cases:
// - the lists page:
//   - LST-2.1: leaves out archived lists and shows the counts and the template
//   - LST-2.1: the count is singular for one item and leaves out checked at
//     none
//   - LST-3.1: Archive in the selection sends the lists, says so with Undo,
//     and Undo unarchives them
//   - LST-3.1: Archive and its Undo move only the chosen list, before the
//     lists are loaded again
//   - LST-3.1: Undo closes its message before the answer
//   - APP-7.2: a failed Archive, and a failed Undo of it, say so
// - the Archive page:
//   - LST-2.2: orders lists by archive date, newest first, with the date
//   - LST-2.2: an empty archive says nothing is archived
//   - LST-3.2: Unarchive in the selection sends the lists, and Undo archives
//     them again at their earlier date
//   - LST-3.2: Undo of Unarchive brings the list back with its date before
//     the lists are loaded again
//   - APP-7.2: a failed Unarchive says so and keeps the list
//   - LST-2.2: a date of another year shows the year
//   - Archive, Unarchive and Delete are disabled offline
// - an archived list:
//   - LST-3.3: is read-only: no add bar, no checkboxes, no title field
//   - LST-3.3: its header names the saved order
//   - LST-3.2: its menu offers sharing, Duplicate, Save as template,
//     Unarchive and Delete only
//   - LST-3.2: Unarchive in its bar keeps it open, with no Undo, and the
//     focus goes to ⋮; ← leads to Archive before it and to Lists after it
//   - Unarchive is disabled offline, in the bar and in the menu
// - an active list:
//   - LST-3.1: Archive in its menu archives it, goes back to Lists, and Undo
//     restores it
//   - Archive in its menu is disabled offline

import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { List } from "@szop/shared";
import { renderApp } from "../test/render-app.tsx";
import { bananas } from "../test/items.ts";
import { server } from "../test/server.ts";

const make = (n: number, name: string, extra: Partial<List> = {}): List => ({
  id: `0198a000-0000-7000-8000-00000000000${String(n)}`,
  name,
  sortByCategory: true,
  createdAt: "2026-10-28T12:00:00.000Z",
  archivedAt: null,
  templateName: null,
  categoryOrderId: null,
  currency: "EUR",
  itemCount: 0,
  checkedCount: 0,
  role: "owner",
  members: [],
  openLinks: false,
  ...extra,
});
const party = make(3, "Party");
const weekend = make(2, "Weekend groceries");
const hardware = make(1, "Hardware store");
const archivedHardware = make(1, "Hardware store", {
  archivedAt: "2026-12-18T10:00:00.000Z",
  itemCount: 14,
  checkedCount: 3,
});
const archivedWeekend = make(2, "Weekend groceries", {
  archivedAt: "2026-12-19T10:00:00.000Z",
  itemCount: 2,
  templateName: "Weekly",
});

// The dates are compared with this year, so the clock is pinned.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-21T12:00:00Z"));
});
afterEach(() => {
  vi.useRealTimers();
  onlineManager.setOnline(true);
});

// A server that keeps what the archive routes change.
function serve(initial: List[]) {
  let lists = initial;
  const posts: { path: string; body: unknown }[] = [];
  server.use(
    http.get("/api/lists", () => HttpResponse.json({ lists })),
    http.post("/api/lists/archive", async ({ request }) => {
      const body = (await request.json()) as {
        lists: { id: string; archivedAt?: string }[];
      };
      posts.push({ path: "archive", body });
      lists = lists.map((l) => {
        const hit = body.lists.find((one) => one.id === l.id);
        return hit
          ? { ...l, archivedAt: hit.archivedAt ?? "2026-12-20T10:00:00.000Z" }
          : l;
      });
      return new HttpResponse(null, { status: 204 });
    }),
    http.post("/api/lists/unarchive", async ({ request }) => {
      const body = (await request.json()) as { ids: string[] };
      posts.push({ path: "unarchive", body });
      lists = lists.map((l) =>
        body.ids.includes(l.id) ? { ...l, archivedAt: null } : l,
      );
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return posts;
}

// From now on the lists are asked for but never answered.
function holdLists() {
  const reads = vi.fn(() => delay("infinite"));
  server.use(http.get("/api/lists", reads));
  return reads;
}

const refuse = (route: "archive" | "unarchive") => {
  server.use(
    http.post(`/api/lists/${route}`, () =>
      HttpResponse.json({ error: { message: "x" } }, { status: 500 }),
    ),
  );
};

async function selectAnd(action: string, ...names: string[]) {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Select" }));
  for (const name of names)
    await user.click(screen.getByRole("checkbox", { name }));
  await user.click(screen.getByRole("button", { name: action }));
  return user;
}

describe("the lists page", () => {
  it("LST-2.1: a list's count is singular for one item and leaves out checked at none", async () => {
    serve([{ ...party, itemCount: 1 }]);
    await renderApp("/");

    expect(screen.getByRole("link", { name: /Party/ })).toHaveTextContent(
      /^Party1 item$/,
    );
  });

  it("LST-2.1: leaves out archived lists and shows the counts and the template", async () => {
    serve([
      { ...party, itemCount: 14, checkedCount: 3, templateName: "Weekly" },
      archivedWeekend,
    ]);
    await renderApp("/");

    const row = screen.getByRole("link", { name: /Party/ });
    expect(row).toHaveTextContent("14 items · 3 checked · from: Weekly");
    expect(screen.queryByText("Weekend groceries")).not.toBeInTheDocument();
  });

  it("LST-3.1: Archive sends the lists, says so with Undo, and Undo unarchives them", async () => {
    const user = userEvent.setup();
    const posts = serve([party, weekend]);
    await renderApp("/");

    await user.click(screen.getByRole("button", { name: "Select" }));
    await user.click(screen.getByRole("button", { name: "Select all" }));
    await user.click(screen.getByRole("button", { name: "Archive" }));

    expect(await screen.findByText("2 lists archived")).toBeInTheDocument();
    expect(posts[0]).toEqual({
      path: "archive",
      body: { lists: [{ id: party.id }, { id: weekend.id }] },
    });
    await waitFor(() => {
      expect(screen.queryByText("Party")).not.toBeInTheDocument();
    });
    await waitFor(() => {
      expect(screen.getByRole("heading", { name: "Lists" })).toHaveFocus();
    });

    await user.click(screen.getByRole("button", { name: "Undo" }));

    await waitFor(() => {
      expect(posts[1]).toEqual({
        path: "unarchive",
        body: { ids: [party.id, weekend.id] },
      });
    });
    expect(await screen.findByText("Party")).toBeInTheDocument();
  });

  it("LST-3.1: Archive and its Undo move only the chosen list, before the lists are loaded again", async () => {
    serve([party, weekend]);
    await renderApp("/");
    const reads = holdLists();

    const user = await selectAnd("Archive", "Party");

    await screen.findByText("List archived");
    await waitFor(() => {
      expect(screen.queryByText("Party")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Weekend groceries")).toBeInTheDocument();
    expect(reads).toHaveBeenCalledOnce();

    await user.click(screen.getByRole("button", { name: "Undo" }));

    expect(await screen.findByText("Party")).toBeInTheDocument();
    expect(screen.getByText("Weekend groceries")).toBeInTheDocument();
  });

  it("LST-3.1: Undo closes its message before the answer", async () => {
    serve([party]);
    await renderApp("/");
    const user = await selectAnd("Archive", "Party");
    await screen.findByText("List archived");
    server.use(http.post("/api/lists/unarchive", () => delay("infinite")));

    await user.click(screen.getByRole("button", { name: "Undo" }));

    await waitFor(() => {
      expect(screen.queryByText("List archived")).not.toBeInTheDocument();
    });
  });

  it("APP-7.2: a failed Archive, and a failed Undo of it, say so", async () => {
    serve([party]);
    await renderApp("/");
    refuse("archive");
    const user = await selectAnd("Archive", "Party");

    expect(
      (await screen.findAllByText(/^Archive wasn't saved\./)).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("Party")).toBeInTheDocument();

    serve([party]);
    refuse("unarchive");
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await user.click(await screen.findByRole("button", { name: "Undo" }));

    expect(
      (await screen.findAllByText(/^Undo wasn't saved\./)).length,
    ).toBeGreaterThan(0);
    expect(screen.queryByText("Party")).not.toBeInTheDocument();
  });
});

describe("the Archive page", () => {
  it("LST-2.2: orders lists by archive date, newest first, with the date", async () => {
    serve([party, archivedHardware, archivedWeekend]);
    await renderApp("/archive");

    const rows = screen.getAllByRole("link");
    const texts = rows.map((row) => row.textContent);
    const weekendAt = texts.findIndex((t) => t.includes("Weekend groceries"));
    const hardwareAt = texts.findIndex((t) => t.includes("Hardware store"));
    expect(weekendAt).toBeGreaterThanOrEqual(0);
    expect(weekendAt).toBeLessThan(hardwareAt);
    expect(rows[hardwareAt]).toHaveTextContent(
      "Archived 18 Dec · 14 items · 3 checked",
    );
    expect(screen.queryByText("Party")).not.toBeInTheDocument();
  });

  it("LST-2.2: a date of another year shows the year", async () => {
    serve([{ ...archivedHardware, archivedAt: "2025-12-18T10:00:00.000Z" }]);
    await renderApp("/archive");

    expect(screen.getByRole("link")).toHaveTextContent(
      "Archived 18 Dec 2025 ·",
    );
  });

  it("LST-2.2: an empty archive says nothing is archived", async () => {
    serve([party]);
    await renderApp("/archive");

    expect(screen.getByText("Nothing archived yet")).toBeInTheDocument();
    expect(
      screen.getByText("Archive a list from its menu or from Select."),
    ).toBeInTheDocument();
  });

  it("LST-3.2: Unarchive sends the lists, and Undo archives them again at their earlier date", async () => {
    const user = userEvent.setup();
    const posts = serve([archivedHardware]);
    await renderApp("/archive");

    await user.click(screen.getByRole("button", { name: "Select" }));
    await user.click(screen.getByRole("button", { name: "Select all" }));
    await user.click(screen.getByRole("button", { name: "Unarchive" }));

    expect(await screen.findByText("List unarchived")).toBeInTheDocument();
    expect(posts[0]).toEqual({
      path: "unarchive",
      body: { ids: [hardware.id] },
    });

    await user.click(screen.getByRole("button", { name: "Undo" }));

    await waitFor(() => {
      expect(posts[1]).toEqual({
        path: "archive",
        body: {
          lists: [{ id: hardware.id, archivedAt: archivedHardware.archivedAt }],
        },
      });
    });
  });

  it("LST-3.2: Undo of Unarchive brings the list back with its date before the lists are loaded again", async () => {
    const posts = serve([archivedWeekend, archivedHardware]);
    await renderApp("/archive");
    holdLists();

    const user = await selectAnd("Unarchive", "Hardware store");

    await screen.findByText("List unarchived");
    await waitFor(() => {
      expect(screen.queryByText("Hardware store")).not.toBeInTheDocument();
    });
    expect(screen.getByText("Weekend groceries")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));

    expect(
      await screen.findByRole("link", { name: /Hardware store/ }),
    ).toHaveTextContent("18 Dec");
    expect(posts[1]?.body).toEqual({
      lists: [{ id: hardware.id, archivedAt: archivedHardware.archivedAt }],
    });
  });

  it("APP-7.2: a failed Unarchive says so and keeps the list", async () => {
    serve([archivedHardware]);
    await renderApp("/archive");
    refuse("unarchive");

    await selectAnd("Unarchive", "Hardware store");

    expect(
      (await screen.findAllByText(/^Unarchive wasn't saved\./)).length,
    ).toBeGreaterThan(0);
    expect(screen.getByText("Hardware store")).toBeInTheDocument();
  });
});

describe("an archived list", () => {
  function open(
    categoryOrder: {
      id: string;
      name: string;
      positions: Record<string, number>;
    } | null = null,
  ) {
    const posts = serve([archivedHardware]);
    server.use(
      http.get(`/api/lists/${hardware.id}`, () =>
        HttpResponse.json({
          ...archivedHardware,
          items: [
            { ...bananas, checkedAt: "2026-12-17T10:00:00.000Z" },
            {
              ...bananas,
              id: "0198b000-0000-7000-8000-000000000009",
              name: "Milk",
            },
          ],
          categoryOrder,
          people: [],
          catalog: null,
          note: null,
        }),
      ),
    );
    return posts;
  }

  it("LST-3.3: is read-only: no add bar, no checkboxes, no title field", async () => {
    open();
    await renderApp(`/lists/${hardware.id}`);

    expect(
      await screen.findByText("Archived 18 Dec · read-only"),
    ).toBeVisible();
    expect(screen.getByText("Bananas")).toBeInTheDocument();
    expect(screen.getByText("Milk")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Hardware store" }),
    ).toBeInTheDocument();
  });

  it("LST-3.3: its header names the saved order, beside the read-only line", async () => {
    open({
      id: "0198b000-0000-7000-8000-0000000000aa",
      name: "Lidl",
      positions: {},
    });
    await renderApp(`/lists/${hardware.id}`);

    expect(await screen.findByText("order: Lidl")).toBeVisible();
  });

  it("LST-3.2: Unarchive in its bar keeps it open and editable, with no Undo", async () => {
    const user = userEvent.setup();
    const posts = open();
    await renderApp(`/lists/${hardware.id}`);

    await screen.findByText("Archived 18 Dec · read-only");
    expect(
      screen.getByRole("link", { name: "Back to archive" }),
    ).toHaveAttribute("href", "/archive");
    await user.click(screen.getByRole("button", { name: "Unarchive" }));

    expect(await screen.findByText("List unarchived")).toBeInTheDocument();
    // Spec 1.4 point 3: the list stays open, so there is nothing to undo.
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    expect(posts[0]).toEqual({
      path: "unarchive",
      body: { ids: [hardware.id] },
    });
    expect(
      await screen.findByRole("textbox", { name: "List name" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to lists" })).toHaveAttribute(
      "href",
      "/",
    );
    await waitFor(() => {
      expect(
        screen.getByRole("button", { name: "List actions" }),
      ).toHaveFocus();
    });
  });

  it("LST-3.2: its menu offers sharing, Duplicate, Save as template, Unarchive and Delete only", async () => {
    const user = userEvent.setup();
    open();
    await renderApp(`/lists/${hardware.id}`);

    await user.click(
      await screen.findByRole("button", { name: "List actions" }),
    );

    await screen.findByRole("menuitem", { name: "Unarchive" });
    expect(
      screen.getAllByRole("menuitem").map((item) => item.textContent),
    ).toEqual([
      // Some end with the letter that chooses them.
      "Who has accessS",
      "Duplicate",
      "Save as template",
      "UnarchiveV",
      "DeleteD",
    ]);
    expect(screen.queryByRole("menuitemcheckbox")).not.toBeInTheDocument();
  });
});

describe("Archive and Unarchive offline", () => {
  it("disables the selection bar's Archive, Unarchive and Delete", async () => {
    const user = userEvent.setup();
    serve([party]);
    await renderApp("/");
    await user.click(screen.getByRole("button", { name: "Select" }));
    await user.click(screen.getByRole("button", { name: "Select all" }));
    expect(screen.getByRole("button", { name: "Archive" })).toBeEnabled();

    act(() => {
      onlineManager.setOnline(false);
    });

    expect(screen.getByRole("button", { name: "Archive" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  });

  it("disables Unarchive on the Archive page and on an archived list", async () => {
    const user = userEvent.setup();
    serve([archivedHardware]);
    server.use(
      http.get(`/api/lists/${hardware.id}`, () =>
        HttpResponse.json({
          ...archivedHardware,
          items: [],
          categoryOrder: null,
          people: [],
          catalog: null,
          note: null,
        }),
      ),
    );
    const router = await renderApp("/archive");
    await user.click(screen.getByRole("button", { name: "Select" }));
    await user.click(screen.getByRole("button", { name: "Select all" }));
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(screen.getByRole("button", { name: "Unarchive" })).toBeDisabled();

    act(() => {
      onlineManager.setOnline(true);
    });
    await act(() => router.navigate(`/lists/${hardware.id}`));
    await screen.findByText("Archived 18 Dec · read-only");
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(screen.getByRole("button", { name: "Unarchive" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "List actions" }));
    expect(
      await screen.findByRole("menuitem", { name: "Unarchive" }),
    ).toHaveAttribute("aria-disabled", "true");
  });
});

describe("an active list", () => {
  it("LST-3.1: Archive in its menu archives it, goes back to Lists, and Undo restores it", async () => {
    const user = userEvent.setup();
    const posts = serve([hardware]);
    server.use(
      http.get(`/api/lists/${hardware.id}`, () =>
        HttpResponse.json({
          ...hardware,
          items: [],
          categoryOrder: null,
          people: [],
          catalog: null,
          note: null,
        }),
      ),
    );
    await renderApp(`/lists/${hardware.id}`);

    await user.click(
      await screen.findByRole("button", { name: "List actions" }),
    );
    await user.click(await screen.findByRole("menuitem", { name: "Archive" }));

    expect(await screen.findByText("List archived")).toBeInTheDocument();
    expect(posts[0]).toEqual({
      path: "archive",
      body: { lists: [{ id: hardware.id }] },
    });
    expect(
      await screen.findByRole("heading", { name: "Lists" }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(posts[1]).toEqual({
        path: "unarchive",
        body: { ids: [hardware.id] },
      });
    });
  });

  it("disables Archive in its menu offline", async () => {
    const user = userEvent.setup();
    serve([hardware]);
    server.use(
      http.get(`/api/lists/${hardware.id}`, () =>
        HttpResponse.json({
          ...hardware,
          items: [],
          categoryOrder: null,
          people: [],
          catalog: null,
          note: null,
        }),
      ),
    );
    await renderApp(`/lists/${hardware.id}`);
    act(() => {
      onlineManager.setOnline(false);
    });

    await user.click(
      await screen.findByRole("button", { name: "List actions" }),
    );

    expect(
      await screen.findByRole("menuitem", { name: "Archive" }),
    ).toHaveAttribute("aria-disabled", "true");
  });
});
