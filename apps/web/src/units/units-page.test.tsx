// What is tested: the Units page at /units, opened through the real routes
// with the API's answers replaced.
//
// Cases:
// - UnitsPage:
//   - UNT-1.8: lists the units alphabetically, each with its step and its
//     count of catalog products
//   - UNT-1.8: a unit added lands in its alphabetical place and is shaded
//   - UNT-1.2: a tap on a row opens Edit unit, and a new step is saved
//   - UNT-1.6: Delete unit in the form asks first, then removes the row
//   - UNT-1.6: a refused delete leaves the row, keeps the dialog open and
//     tells the user
//   - UNT-1.6: the row stays while the delete is on its way, and goes when it
//     is done
//   - shows the empty state with Add unit
//   - Add unit is in the title row on a desktop
//   - Add unit is disabled offline, and a row still opens
//   - shows a load error with Try again
//   - the menu lists Units after Catalog

import { onlineManager } from "@tanstack/react-query";
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { compareNames, type CatalogResponse } from "@szop/shared";
import * as toasts from "../shell/toasts.tsx";
import { stubMatchMedia } from "../test/match-media.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import { desktopQuery } from "../shell/use-media-query.ts";

const products = (unitId: string, count: number) =>
  Array.from({ length: count }, (_, n) => ({
    id: `${unitId}-${String(n)}`,
    name: `P ${unitId} ${String(n)}`,
    categoryId: null,
    unitId,
    price: null,
  }));
const catalog: CatalogResponse = {
  categories: [],
  timesListed: {},
  currency: "EUR",
  units: [
    { id: "u3", name: "kg", step: 500 },
    { id: "u2", name: "pack", step: 1000 },
    { id: "u1", name: "pcs", step: 1000 },
  ],
  products: [...products("u2", 61), ...products("u3", 1)],
};

// The fake server's catalog, which the writes below change as the real one does.
let served = catalog;
function serve(body: CatalogResponse = catalog) {
  served = body;
  server.use(http.get("/api/catalog", () => HttpResponse.json(served)));
}
// The page is its own chunk: it is there once its heading is.
async function open(loaded = true) {
  await renderApp("/units");
  if (loaded) await screen.findByRole("button", { name: "Add unit" });
}
// The rows behind an open dialog are hidden from the roles, so count the items.
const rowCount = () => document.querySelectorAll("li[data-unit-id]").length;
const rows = () =>
  screen.getAllByRole("button", { name: /step/ }).map((row) => row.textContent);

describe("UnitsPage", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("UNT-1.8: lists the units alphabetically, each with its step and its count of catalog products", async () => {
    serve();
    await open();
    expect(rows()).toEqual([
      "kgstep 0.5 · 1 product",
      "packstep 1 · 61 products",
      "pcsstep 1 · 0 products",
    ]);
  });

  it("UNT-1.8: a unit added lands in its alphabetical place and is shaded", async () => {
    serve();
    server.use(
      http.post("/api/catalog/units", async ({ request }) => {
        const unit = (await request.json()) as CatalogResponse["units"][number];
        // The real server answers its units alphabetically.
        served = {
          ...served,
          units: [...served.units, unit].toSorted((a, b) =>
            compareNames(a.name, b.name),
          ),
        };
        return HttpResponse.json(unit, { status: 201 });
      }),
    );
    await open();
    await userEvent.click(screen.getByRole("button", { name: "Add unit" }));
    await userEvent.type(screen.getByLabelText(/^Name/), "box");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(rows()[0]).toMatch(/^box/);
    });
    expect(
      screen.getAllByRole("button", { name: /step/ })[0]?.parentElement,
    ).toHaveClass("bg-accent");
  });

  it("UNT-1.2: a tap on a row opens Edit unit, and a new step is saved", async () => {
    serve();
    const sent: unknown[] = [];
    server.use(
      http.patch("/api/catalog/units/:id", async ({ request }) => {
        const body = (await request.json()) as object;
        sent.push(body);
        const unit = {
          ...catalog.units[0],
          ...body,
        } as CatalogResponse["units"][number];
        served = {
          ...served,
          units: served.units.map((one) => (one.id === unit.id ? unit : one)),
        };
        return HttpResponse.json(unit);
      }),
    );
    await open();
    await userEvent.click(screen.getByRole("button", { name: /^kg/ }));
    const dialog = await screen.findByRole("dialog", { name: "Edit unit" });
    const step = within(dialog).getByLabelText(/^Step/);
    await userEvent.clear(step);
    await userEvent.type(step, "0.25");
    await userEvent.click(within(dialog).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(rows()[0]).toBe("kgstep 0.25 · 1 product");
    });
    expect(sent).toEqual([{ step: 250 }]);
  });

  it("UNT-1.6: Delete unit in the form asks first, then removes the row", async () => {
    serve();
    const deleted: string[] = [];
    server.use(
      http.delete("/api/catalog/units/:id", ({ params }) => {
        deleted.push(String(params["id"]));
        served = {
          ...served,
          units: served.units.filter((one) => one.id !== params["id"]),
        };
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await open();
    await userEvent.click(screen.getByRole("button", { name: /^pack/ }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete unit" }),
    );
    expect(
      await screen.findByText(/^61 catalog products will have no unit\./),
    ).toBeInTheDocument();
    expect(deleted).toEqual([]);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: /^pack/ }),
      ).not.toBeInTheDocument();
    });
    expect(deleted).toEqual(["u2"]);
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("UNT-1.6: a refused delete leaves the row, keeps the dialog open and tells the user", async () => {
    serve();
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.delete(
        "/api/catalog/units/:id",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    await open();
    await userEvent.click(screen.getByRole("button", { name: /^pack/ }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete unit" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete" }),
    );
    await waitFor(() => {
      expect(shown).toHaveBeenCalledOnce();
    });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(rowCount()).toBe(3);
    await waitFor(() => {
      expect(screen.getByRole("alertdialog")).toContainElement(
        document.activeElement as HTMLElement,
      );
    });
    shown.mockRestore();
  });

  it("UNT-1.6: the row stays while the delete is on its way, and goes when it is done", async () => {
    serve();
    let answer = () => {};
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.delete("/api/catalog/units/:id", async ({ params }) => {
        await answered;
        served = {
          ...served,
          units: served.units.filter((one) => one.id !== params["id"]),
        };
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await open();
    await userEvent.click(screen.getByRole("button", { name: /^pack/ }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete unit" }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Delete" }),
    );
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
    expect(rowCount()).toBe(3);
    answer();
    await waitFor(() => {
      expect(rowCount()).toBe(2);
    });
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
  });

  it("shows the empty state with Add unit", async () => {
    serve({ ...catalog, units: [], products: [] });
    await open();
    expect(
      screen.getByText(
        "No units yet. Add the units you buy in, such as kg or pack.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add unit" })).toBeEnabled();
  });

  it("Add unit is in the title row on a desktop", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    serve();
    await open();
    const add = screen.getByRole("button", { name: "Add unit" });
    const title = screen.getByRole("heading", { level: 1, name: "Units" });
    expect(add.parentElement?.parentElement).toBe(title.parentElement);
  });

  it("Add unit is disabled offline, and a row still opens", async () => {
    serve();
    await open();
    onlineManager.setOnline(false);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Add unit" })).toBeDisabled();
    });
    await userEvent.click(screen.getByRole("button", { name: /^kg/ }));
    expect(
      await screen.findByRole("dialog", { name: "Edit unit" }),
    ).toBeInTheDocument();
  });

  it("shows a load error with Try again", async () => {
    server.use(
      http.get("/api/catalog", () => new HttpResponse(null, { status: 500 })),
    );
    await open(false);
    expect(
      await screen.findByText("The units could not be loaded."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });

  it("the menu lists Units after Catalog", async () => {
    serve();
    stubMatchMedia({ [desktopQuery]: true });
    await open();
    const menu = screen.getByRole("navigation", { name: "Menu" });
    const links = within(menu)
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(links.indexOf("Units")).toBe(links.indexOf("Catalog") + 1);
    expect(within(menu).getByRole("link", { name: "Units" })).toHaveAttribute(
      "href",
      "/units",
    );
  });
});
