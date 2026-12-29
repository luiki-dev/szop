// What is tested: the categories order on a list, a template and the lists
// page, through the real routes with the API's answers replaced.
//
// Cases:
// - CAT-4.3: a list sorts its cards by its saved order, and its ⋮ shows the
//   pick and opens the dialog
// - CAT-4.3: Apply sends the pick and the list is read again
// - CAT-4.3: the lists page's selection has Order…, sends one batch, and says
//   so in a toast
// - CAT-4.3: a list row says "order: …" on Lists and Archive
// - CAT-4.3: a template's ⋮ has Categories order, which sets it through the
//   template's own route

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { describe, expect, it } from "vitest";
import { createRoutes } from "../routes.tsx";
import { bananas, listWith } from "../test/items.ts";
import { threeLists } from "../test/lists.ts";
import { server } from "../test/server.ts";
import { Toasts } from "../shell/toasts.tsx";

const lidl = "0192b1a0-0000-7000-8000-000000000001";
const orders = [{ id: lidl, name: "Lidl", listCount: 1, templateCount: 0 }];
const dairyId = "0198d000-0000-7000-8000-000000000001";
const bakeryId = "0198d000-0000-7000-8000-000000000002";
const catalog = {
  units: [],
  products: [],
  timesListed: {},
  currency: "EUR",
  categories: [
    { id: dairyId, parentId: null, position: 0, name: "Dairy & eggs" },
    { id: bakeryId, parentId: null, position: 1, name: "Bakery" },
  ],
};
const eggs = {
  ...bananas,
  id: "0198b000-0000-7000-8000-0000000000e1",
  name: "Eggs",
  categoryId: dairyId,
};
const bread = {
  ...bananas,
  id: "0198b000-0000-7000-8000-0000000000e2",
  name: "Bread",
  categoryId: bakeryId,
};
const [party, weekend] = threeLists;
const partyId = party?.id ?? "";

function open(path: string) {
  server.use(http.get("/api/catalog", () => HttpResponse.json(catalog)));
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toasts />
    </QueryClientProvider>,
  );
}

const before = (a: HTMLElement, b: HTMLElement) =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

describe("categories order", () => {
  it("CAT-4.3: a list sorts its cards by its saved order, and its ⋮ shows the pick and opens the dialog", async () => {
    server.use(
      http.get("/api/catalog/orders", () => HttpResponse.json({ orders })),
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get(`/api/lists/${partyId}`, () =>
        HttpResponse.json({
          ...listWith(eggs, bread),
          categoryOrderId: lidl,
          currency: "EUR",
          // Bakery before Dairy & eggs: the reverse of the current order.
          categoryOrder: {
            id: lidl,
            name: "Lidl",
            positions: { [bakeryId]: 0, [dairyId]: 1 },
          },
        }),
      ),
    );
    open(`/lists/${partyId}`);

    const bakery = await screen.findByText("Bakery");
    expect(before(bakery, await screen.findByText("Dairy & eggs"))).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "List actions" }));
    const item = await screen.findByRole("menuitem", {
      name: /Categories order/,
    });
    expect(within(item).getByText("Lidl")).toBeInTheDocument();
    await userEvent.click(item);

    expect(
      await screen.findByRole("dialog", { name: "Categories order" }),
    ).toBeInTheDocument();
    expect(await screen.findByRole("radio", { name: "Lidl" })).toBeChecked();
  });

  it("CAT-4.3: Apply sends the pick and the list is read again", async () => {
    const sent: unknown[] = [];
    let reads = 0;
    server.use(
      http.get("/api/catalog/orders", () => HttpResponse.json({ orders })),
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get(`/api/lists/${partyId}`, () => {
        reads += 1;
        return HttpResponse.json(listWith(eggs, bread));
      }),
      http.patch(`/api/lists/${partyId}`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json({ ...party, categoryOrderId: lidl });
      }),
    );
    open(`/lists/${partyId}`);
    await screen.findByText("Bakery");
    await userEvent.click(screen.getByRole("button", { name: "List actions" }));
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /Categories order/ }),
    );
    await userEvent.click(await screen.findByRole("radio", { name: "Lidl" }));
    const readsBefore = reads;
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(sent).toEqual([{ categoryOrderId: lidl }]);
    });
    await waitFor(() => {
      expect(reads).toBeGreaterThan(readsBefore);
    });
  });

  it("CAT-4.3: the lists page's selection has Order…, sends one batch, and says so in a toast", async () => {
    const sent: unknown[] = [];
    server.use(
      http.get("/api/catalog/orders", () => HttpResponse.json({ orders })),
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      // The two lists differ: Party has none, Weekend has Lidl.
      http.get("/api/lists", () =>
        HttpResponse.json({
          lists: [party, { ...weekend, categoryOrderId: lidl }],
        }),
      ),
      http.post("/api/lists/category-order", async ({ request }) => {
        sent.push(await request.json());
        return new HttpResponse(null, { status: 204 });
      }),
    );
    open("/");
    await userEvent.click(
      await screen.findByRole("button", { name: "Select" }),
    );
    await userEvent.click(
      await screen.findByRole("checkbox", { name: /Party/ }),
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: /Weekend groceries/ }),
    );
    await userEvent.click(screen.getByRole("button", { name: /Order/ }));

    expect(
      await screen.findByRole("dialog", {
        name: "Categories order for 2 lists",
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
    await userEvent.click(await screen.findByRole("radio", { name: "Lidl" }));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    expect(
      await screen.findByText("Categories order set for 2 lists"),
    ).toBeInTheDocument();
    expect(sent).toEqual([
      { ids: [partyId, weekend?.id], categoryOrderId: lidl },
    ]);
  });

  it('CAT-4.3: a list row says "order: …" on Lists and Archive', async () => {
    const lists = [
      { ...party, categoryOrderId: lidl, itemCount: 2 },
      {
        ...weekend,
        categoryOrderId: lidl,
        currency: "EUR",
        archivedAt: "2026-12-01T12:00:00.000Z",
      },
    ];
    server.use(
      http.get("/api/catalog/orders", () => HttpResponse.json({ orders })),
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get("/api/lists", () => HttpResponse.json({ lists })),
    );
    open("/");
    expect(await screen.findByText(/2 items.*order: Lidl/)).toBeInTheDocument();
  });

  it('CAT-4.3: an archived row says "order: …" in the Archive', async () => {
    server.use(
      http.get("/api/catalog/orders", () => HttpResponse.json({ orders })),
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get("/api/lists", () =>
        HttpResponse.json({
          lists: [
            {
              ...weekend,
              categoryOrderId: lidl,
              currency: "EUR",
              archivedAt: "2026-12-01T12:00:00.000Z",
            },
          ],
        }),
      ),
    );
    open("/archive");
    expect(
      await screen.findByText(/Archived.*order: Lidl/),
    ).toBeInTheDocument();
  });

  it("CAT-4.3: a template's ⋮ has Categories order, which sets it through the template's own route", async () => {
    const sent: unknown[] = [];
    const template = {
      id: "0198c000-0000-7000-8000-000000000001",
      name: "Weekly",
      sortByCategory: true,
      createdAt: "2026-10-30T12:00:00.000Z",
      categoryOrderId: null,
      currency: "EUR",
      itemCount: 0,
      items: [],
      categoryOrder: null,
    };
    server.use(
      http.get("/api/catalog/orders", () => HttpResponse.json({ orders })),
      http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
      http.get(`/api/templates/${template.id}`, () =>
        HttpResponse.json(template),
      ),
      http.patch(`/api/templates/${template.id}`, async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(template);
      }),
    );
    open(`/templates/${template.id}`);
    await userEvent.click(
      await screen.findByRole("button", { name: "List actions" }),
    );
    await userEvent.click(
      await screen.findByRole("menuitem", { name: /Categories order/ }),
    );
    await userEvent.click(await screen.findByRole("radio", { name: "Lidl" }));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(sent).toEqual([{ categoryOrderId: lidl }]);
    });
  });
});
