// What is tested: the template editor at /templates/:id, through the real
// routes with MSW answering.
//
// Cases:
// - TPL-2.1: shows the items with no checkboxes, no haul and no catalog link,
//   and "order: …" under the name; the back arrow goes to Templates
// - ORD-2.6: a category's heading is a band with its icon
// - TPL-2.1: an item added in the add bar is sent to the template's items
// - TPL-2.1: Increase on an item already there sends its new quantity to the
//   template's item (a template has no increase route)
// - TPL-2.1: back to Templates shows the rows as the server now has them
// - TPL-2.1: an item's edit sheet sends the change to the template's item
// - TPL-1.4: Rename in ⋮ sends the new name, Sort by category sends the
//   setting; the menu has no Duplicate, Archive or Ask for quantity
// - ITM-1.3, LST-8.2: prices show in the template's currency, and ⋮ Currency
//   sends another one
// - TPL-1.3: Delete in ⋮ asks first, deletes the template and goes to Templates
// - a template that is not there shows the missing card

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import type { TemplateWithItems } from "@szop/shared";
import { formatPrice } from "../i18n/format.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import { smallCatalog } from "../test/catalog.ts";
import { icons } from "../test/icons.ts";

const id = "0198c000-0000-7000-8000-000000000001";
const orderId = "0198c000-0000-7000-8000-0000000000a1";
const item = (n: number, name: string) => ({
  id: `0198b000-0000-7000-8000-00000000000${String(n)}`,
  name,
  quantity: null,
  unitId: null,
  unitLabel: null,
  price: null,
  categoryId: null,
  note: null,
});
const bread = item(1, "Bread");
const template: TemplateWithItems = {
  id,
  name: "Weekly",
  sortByCategory: true,
  categoryOrderId: orderId,
  currency: "EUR",
  itemCount: 1,
  createdAt: "2026-12-18T12:00:00.000Z",
  items: [bread],
  categoryOrder: { id: orderId, name: "Biedronka", positions: {} },
};

function serve(body: TemplateWithItems = template) {
  const sent: { method: string; path: string; body?: unknown }[] = [];
  server.use(
    http.get(`/api/templates/${id}`, () => HttpResponse.json(body)),
    http.post(`/api/templates/${id}/items`, async ({ request }) => {
      const sentBody = (await request.json()) as { id: string; name: string };
      sent.push({ method: "POST", path: "items", body: sentBody });
      return HttpResponse.json(
        { ...item(2, sentBody.name), id: sentBody.id },
        { status: 201 },
      );
    }),
    http.patch(
      `/api/templates/${id}/items/${bread.id}`,
      async ({ request }) => {
        const sentBody = (await request.json()) as { name?: string };
        sent.push({ method: "PATCH", path: "item", body: sentBody });
        return HttpResponse.json({ ...bread, ...sentBody });
      },
    ),
    http.patch(`/api/templates/${id}`, async ({ request }) => {
      const sentBody = (await request.json()) as object;
      sent.push({ method: "PATCH", path: "template", body: sentBody });
      return HttpResponse.json({ ...body, ...sentBody });
    }),
    http.post(`/api/templates/delete`, () => {
      sent.push({ method: "DELETE", path: "template" });
      return new HttpResponse(null, { status: 204 });
    }),
  );
  return sent;
}

const openMenu = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(await screen.findByRole("button", { name: "List actions" }));
};

describe("the template editor", () => {
  it("TPL-2.1: shows items without checkboxes or haul, and the order", async () => {
    serve();
    await renderApp(`/templates/${id}`);

    expect(await screen.findByText("Bread")).toBeInTheDocument();
    expect(screen.getByText("order: Biedronka")).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByText(/in the cart/i)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Add from the catalog" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Template name" })).toHaveValue(
      "Weekly",
    );
  });

  it("ORD-2.6: a category's heading on a template is a band with its icon", async () => {
    const bakeryId = "0198a000-0000-7000-8000-0000000000c5";
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json({
          ...smallCatalog,
          categories: [
            { id: bakeryId, parentId: null, position: 0, name: "Bakery" },
          ],
        }),
      ),
    );
    serve({ ...template, items: [{ ...bread, categoryId: bakeryId }] });
    await renderApp(`/templates/${id}`);

    const header = (
      await screen.findByRole("heading", { name: "Bakery" })
    ).closest("header");
    expect(header).toHaveClass("bg-band");
    expect(icons(header)).toEqual(["label"]);
  });

  it("TPL-2.1: no order line when the template follows the current order", async () => {
    serve({ ...template, categoryOrderId: null, categoryOrder: null });
    await renderApp(`/templates/${id}`);

    await screen.findByText("Bread");
    expect(screen.queryByText(/^order:/)).not.toBeInTheDocument();
  });

  it("TPL-2.1: the back arrow goes to Templates", async () => {
    const user = userEvent.setup();
    serve();
    const router = await renderApp(`/templates/${id}`);

    await user.click(
      await screen.findByRole("link", { name: "Back to templates" }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/templates");
    });
  });

  it("TPL-2.1: an added item goes to the template's items", async () => {
    const user = userEvent.setup();
    const sent = serve();
    await renderApp(`/templates/${id}`);

    await user.type(
      await screen.findByRole("combobox", { name: "Add an item to Weekly" }),
      "Rolls{Enter}",
    );

    await waitFor(() => {
      expect(sent[0]).toMatchObject({
        method: "POST",
        path: "items",
        body: { name: "Rolls" },
      });
    });
  });

  it("TPL-2.1: Increase sends the new quantity to the template's item", async () => {
    const user = userEvent.setup();
    const sent = serve();
    await renderApp(`/templates/${id}`);

    await user.type(
      await screen.findByRole("combobox", { name: "Add an item to Weekly" }),
      "Bread{Enter}",
    );
    await user.click(await screen.findByRole("button", { name: /^Increase/ }));

    await waitFor(() => {
      expect(sent).toContainEqual({
        method: "PATCH",
        path: "item",
        body: { quantity: 2000 },
      });
    });
  });

  it("TPL-2.1: back to Templates shows the template as the server now has it", async () => {
    const user = userEvent.setup();
    serve();
    let reads = 0;
    server.use(
      http.get("/api/templates", () => {
        reads += 1;
        const name = reads === 1 ? "Weekly" : "Weekly shop";
        return HttpResponse.json({ templates: [{ ...template, name }] });
      }),
    );
    await renderApp("/templates");
    await user.click(await screen.findByRole("link", { name: /^Weekly/ }));
    await user.click(
      await screen.findByRole("link", { name: "Back to templates" }),
    );

    // The page asks again on mounting, so the cached name does not stay.
    expect(
      await screen.findByRole("link", { name: /^Weekly shop/ }),
    ).toBeVisible();
  });

  it("TPL-2.1: editing an item sends the change to the template's item", async () => {
    const user = userEvent.setup();
    const sent = serve();
    await renderApp(`/templates/${id}`);

    await user.click(await screen.findByRole("button", { name: /Bread/ }));
    const name = await screen.findByRole("textbox", { name: "Name" });
    await user.clear(name);
    await user.type(name, "Rye bread");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(sent).toContainEqual(
        expect.objectContaining({
          method: "PATCH",
          path: "item",
          body: expect.objectContaining({ name: "Rye bread" }) as unknown,
        }),
      );
    });
  });

  it("TPL-1.4: ⋮ has Sort by category, Categories order, Currency, Rename and Delete only", async () => {
    const user = userEvent.setup();
    serve();
    await renderApp(`/templates/${id}`);

    await openMenu(user);

    await screen.findByRole("menuitem", { name: "Rename" });
    expect(
      screen.getAllByRole("menuitem").map((entry) => entry.textContent),
    ).toEqual([
      // Some end with the letter that chooses them.
      "Categories orderBiedronkaO",
      "CurrencyEUR",
      "RenameR",
      "DeleteD",
    ]);
    expect(
      screen.getByRole("menuitemcheckbox", { name: "Sort by category" }),
    ).toBeChecked();
  });

  it("TPL-1.4: Rename and Sort by category send the change", async () => {
    const user = userEvent.setup();
    const sent = serve();
    await renderApp(`/templates/${id}`);

    await openMenu(user);
    await user.click(
      await screen.findByRole("menuitemcheckbox", { name: "Sort by category" }),
    );
    await waitFor(() => {
      expect(sent).toContainEqual({
        method: "PATCH",
        path: "template",
        body: { sortByCategory: false },
      });
    });

    await openMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: "Rename" }));
    const field = screen.getByRole("textbox", { name: "Template name" });
    await waitFor(() => {
      expect(field).toHaveFocus();
    });
    await user.clear(field);
    await user.type(field, "Weekly shop{Enter}");

    await waitFor(() => {
      expect(sent).toContainEqual({
        method: "PATCH",
        path: "template",
        body: { name: "Weekly shop" },
      });
    });
  });

  it("TPL-1.3: Delete asks first, then deletes and goes to Templates", async () => {
    const user = userEvent.setup();
    const sent = serve();
    const router = await renderApp(`/templates/${id}`);

    await openMenu(user);
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    expect(
      await screen.findByText('Delete template "Weekly"?'),
    ).toBeInTheDocument();
    expect(sent).toEqual([]);
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Delete",
      }),
    );

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/templates");
    });
    expect(sent).toEqual([{ method: "DELETE", path: "template" }]);
  });

  it("shows the missing card for a template that is not there", async () => {
    server.use(
      http.get(`/api/templates/${id}`, () =>
        HttpResponse.json({ error: "not_found" }, { status: 404 }),
      ),
    );
    await renderApp(`/templates/${id}`);

    expect(
      await screen.findByText("This template doesn't exist or was deleted."),
    ).toBeInTheDocument();
  });

  it("ITM-1.3, LST-8.2: shows the template's currency and sends another from the menu", async () => {
    const user = userEvent.setup();
    const sent = serve({
      ...template,
      currency: "PLN",
      items: [{ ...bread, price: 250 }],
    });
    await renderApp(`/templates/${id}`);
    expect(
      await screen.findByText(formatPrice(250, "PLN").replace(/\s/g, " ")),
    ).toBeInTheDocument();

    await openMenu(user);
    await user.click(
      await screen.findByRole("menuitem", { name: /^Currency/ }),
    );
    const window = await screen.findByRole("dialog", {
      name: "Template currency",
    });
    await user.selectOptions(
      within(window).getByRole("combobox", { name: "Currency" }),
      "USD",
    );
    await user.click(within(window).getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(sent).toContainEqual({
        method: "PATCH",
        path: "template",
        body: { currency: "USD" },
      });
    });
  });
});
