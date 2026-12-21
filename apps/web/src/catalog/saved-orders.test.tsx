// What is tested: the Saved orders sheet of the category mode, through the
// catalog page with the API's answers replaced.
//
// Cases:
// - CAT-4.1: the sheet lists each order with who uses it, and Save current
//   order as… sends a new name (and a taken name offers Save over it instead)
// - CAT-4.1: Save current order as… at 100 orders shows the limit instead of
//   the field
// - CAT-4.1: Save over asks with the counts, then sends overwrite
// - CAT-4.1: Rename sends the new name
// - CAT-4.4: Delete asks with the counts, then deletes
// - CAT-4.2: Load sends the order's positions and says so, and Undo sends the
//   old ones back; a stale Undo says so
// - CAT-4.2: offline, Load, the ⋮ items and the saves are disabled

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { onlineManager } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { afterEach, describe, expect, it } from "vitest";
import { createRoutes } from "../routes.tsx";
import { server } from "../test/server.ts";

const dairyId = "0198d000-0000-7000-8000-000000000001";
const bakeryId = "0198d000-0000-7000-8000-000000000002";
const lidl = "0192b1a0-0000-7000-8000-000000000001";
const biedronka = "0192b1a0-0000-7000-8000-000000000002";
const catalog = {
  units: [],
  products: [],
  timesListed: {},
  categories: [
    { id: dairyId, parentId: null, position: 0, name: "Dairy & eggs" },
    { id: bakeryId, parentId: null, position: 1, name: "Bakery" },
  ],
};
const orders = [
  { id: biedronka, name: "Biedronka", listCount: 2, templateCount: 1 },
  { id: lidl, name: "Lidl", listCount: 1, templateCount: 0 },
];

async function openSheet(list = orders) {
  server.use(
    http.get("/api/catalog", () => HttpResponse.json(catalog)),
    http.get("/api/catalog/orders", () => HttpResponse.json({ orders: list })),
    http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
  );
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: ["/catalog"],
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Edit categories" }),
  );
  await userEvent.click(
    await screen.findByRole("button", { name: "Saved orders" }),
  );
  return screen.findByRole("dialog", { name: "Saved orders" });
}

async function rowMenu(sheet: HTMLElement, name: string, item: string) {
  const row = within(sheet).getByText(name).closest("div[data-order]");
  if (!(row instanceof HTMLElement)) throw new Error("no row");
  await userEvent.click(within(row).getByRole("button", { name: /actions/ }));
  await userEvent.click(await screen.findByRole("menuitem", { name: item }));
}

afterEach(() => {
  onlineManager.setOnline(true);
});

describe("saved orders", () => {
  it("CAT-4.1: lists each order with its users, and saves under a new name", async () => {
    const sent: unknown[] = [];
    server.use(
      http.post("/api/catalog/orders", async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 201 });
      }),
    );
    const sheet = await openSheet();
    expect(
      await within(sheet).findByText("Used by 2 lists, 1 template"),
    ).toBeInTheDocument();
    expect(within(sheet).getByText("Used by 1 list")).toBeInTheDocument();

    await userEvent.click(
      within(sheet).getByRole("button", { name: "Save current order as…" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Save current order as",
    });
    expect(screen.queryByRole("dialog", { name: "Saved orders" })).toBeNull();
    await userEvent.type(within(dialog).getByLabelText("Name"), "Aldi");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(sent).toMatchObject([{ name: "Aldi" }]);
    });
  });

  it("CAT-4.1: a taken name offers Save over it instead", async () => {
    server.use(
      http.post("/api/catalog/orders", () =>
        HttpResponse.json(
          {
            error: {
              code: "name_taken",
              message: "A saved order named Lidl already exists.",
            },
          },
          { status: 409 },
        ),
      ),
    );
    const sheet = await openSheet();
    await userEvent.click(
      within(sheet).getByRole("button", { name: "Save current order as…" }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Save current order as",
    });
    await userEvent.type(within(dialog).getByLabelText("Name"), "lidl");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    expect(
      await within(dialog).findByText(
        /A saved order named Lidl already exists/,
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      within(dialog).getByRole("button", { name: "Save over it instead" }),
    );
    expect(
      await screen.findByRole("alertdialog", { name: "Save over «Lidl»?" }),
    ).toBeInTheDocument();
  });

  it("CAT-4.1: at 100 saved orders the limit replaces the field", async () => {
    const many = Array.from({ length: 100 }, (_, n) => ({
      id: `0192b1a0-0000-7000-8000-${String(n).padStart(12, "0")}`,
      name: `Order ${String(n)}`,
      listCount: 0,
      templateCount: 0,
    }));
    const sheet = await openSheet(many);
    await userEvent.click(
      await within(sheet).findByRole("button", {
        name: "Save current order as…",
      }),
    );
    const dialog = await screen.findByRole("dialog", {
      name: "Save current order as",
    });
    expect(
      within(dialog).getByText(
        "You've reached the limit of 100 saved orders. Delete some to make room.",
      ),
    ).toBeInTheDocument();
    expect(within(dialog).queryByLabelText("Name")).toBeNull();
  });

  it("CAT-4.1: Save over asks with the counts, then sends overwrite", async () => {
    const sent: unknown[] = [];
    server.use(
      http.patch(`/api/catalog/orders/${biedronka}`, async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const sheet = await openSheet();
    await rowMenu(sheet, "Biedronka", "Save current order over it");
    const ask = await screen.findByRole("alertdialog", {
      name: "Save over «Biedronka»?",
    });
    expect(
      within(ask).getByText(
        "2 lists and 1 template use it and will change order now.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(
      within(ask).getByRole("button", { name: "Save over" }),
    );

    await waitFor(() => {
      expect(sent).toEqual([{ overwrite: true }]);
    });
  });

  it("CAT-4.1: Rename sends the new name", async () => {
    const sent: unknown[] = [];
    server.use(
      http.patch(`/api/catalog/orders/${lidl}`, async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const sheet = await openSheet();
    await rowMenu(sheet, "Lidl", "Rename");
    const dialog = await screen.findByRole("dialog", { name: "Rename" });
    const field = within(dialog).getByLabelText("Name");
    await userEvent.clear(field);
    await userEvent.type(field, "Lidl Mokotów");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(sent).toEqual([{ name: "Lidl Mokotów" }]);
    });
  });

  it("CAT-4.4: Delete asks with the counts, then deletes", async () => {
    let deleted = false;
    server.use(
      http.delete(`/api/catalog/orders/${biedronka}`, () => {
        deleted = true;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const sheet = await openSheet();
    await rowMenu(sheet, "Biedronka", "Delete");
    const ask = await screen.findByRole("alertdialog", {
      name: "Delete «Biedronka»?",
    });
    expect(
      within(ask).getByText(
        "2 lists and 1 template use it and will go back to the current order.",
      ),
    ).toBeInTheDocument();
    await userEvent.click(within(ask).getByRole("button", { name: "Delete" }));

    await waitFor(() => {
      expect(deleted).toBe(true);
    });
  });

  it("CAT-4.2: Load sends the order's positions, and Undo sends the old ones", async () => {
    const puts: { positions: { id: string; position: number }[] }[] = [];
    server.use(
      http.get(`/api/catalog/orders/${lidl}`, () =>
        HttpResponse.json({
          id: lidl,
          name: "Lidl",
          positions: [
            { id: bakeryId, position: 0 },
            { id: dairyId, position: 1 },
          ],
        }),
      ),
      http.put("/api/catalog/categories/positions", async ({ request }) => {
        puts.push((await request.json()) as (typeof puts)[number]);
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const sheet = await openSheet();
    const row = within(sheet).getByText("Lidl").closest("div[data-order]");
    if (!(row instanceof HTMLElement)) throw new Error("no row");
    await userEvent.click(within(row).getByRole("button", { name: /^Load / }));

    expect(await screen.findByText("Loaded «Lidl»")).toBeInTheDocument();
    expect(puts[0]?.positions).toEqual(
      expect.arrayContaining([
        { id: bakeryId, position: 0 },
        { id: dairyId, position: 1 },
      ]),
    );
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    await waitFor(() => {
      expect(puts).toHaveLength(2);
    });
    expect(puts[1]?.positions).toEqual(
      expect.arrayContaining([
        { id: dairyId, position: 0 },
        { id: bakeryId, position: 1 },
      ]),
    );
  });

  it("CAT-4.2: a stale Undo says so", async () => {
    let calls = 0;
    server.use(
      http.get(`/api/catalog/orders/${lidl}`, () =>
        HttpResponse.json({
          id: lidl,
          name: "Lidl",
          positions: [
            { id: bakeryId, position: 0 },
            { id: dairyId, position: 1 },
          ],
        }),
      ),
      http.put("/api/catalog/categories/positions", () => {
        calls += 1;
        return calls === 1
          ? new HttpResponse(null, { status: 204 })
          : HttpResponse.json(
              { error: { code: "order_stale", message: "stale" } },
              { status: 409 },
            );
      }),
    );
    const sheet = await openSheet();
    const row = within(sheet).getByText("Lidl").closest("div[data-order]");
    if (!(row instanceof HTMLElement)) throw new Error("no row");
    await userEvent.click(within(row).getByRole("button", { name: /^Load / }));
    await userEvent.click(await screen.findByRole("button", { name: "Undo" }));

    expect(
      await screen.findByText(
        "The categories changed, so this can't be undone.",
      ),
    ).toBeInTheDocument();
  });

  it("CAT-4.2: offline, Load and Save current order as… are disabled", async () => {
    const sheet = await openSheet();
    await within(sheet).findByText("Lidl");
    onlineManager.setOnline(false);

    await waitFor(() => {
      expect(
        within(sheet).getAllByRole("button", { name: /^Load / })[0],
      ).toBeDisabled();
    });
    expect(
      within(sheet).getByRole("button", { name: "Save current order as…" }),
    ).toBeDisabled();
  });
});
