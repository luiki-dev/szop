// What is tested: the dialog that confirms deleting a unit, with the delete
// answered by the API's replacement. The catalog is passed in, as the page
// holds it.
//
// Cases:
// - DeleteUnitDialog:
//   - UNT-1.6: counts the catalog products that will have no unit and says
//     the items keep the unit's name as their label
//   - UNT-1.6: one product reads in the singular
//   - UNT-1.6: no product says "No catalog product uses it."
//   - Cancel has the focus and closes without a request
//   - UNT-1.2: Delete sends the request and closes the dialog
//   - a refused delete keeps the dialog open with Delete back
//   - Delete is disabled offline

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CatalogResponse, CatalogUnit } from "@szop/shared";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { DeleteUnitDialog } from "./delete-unit.tsx";

const pack: CatalogUnit = { id: "u9", name: "pack", step: 1000 };
const withProducts = (count: number): CatalogResponse => ({
  ...smallCatalog,
  units: [...smallCatalog.units, pack],
  products: Array.from({ length: count }, (_, n) => ({
    id: `p${String(n)}`,
    name: `Product ${String(n)}`,
    categoryId: null,
    unitId: "u9",
    price: null,
  })),
});

function setup(count: number, status = 204) {
  const catalog = withProducts(count);
  const client = new QueryClient();
  client.setQueryData(["catalog"], catalog);
  const deletes: string[] = [];
  const onOpenChange = vi.fn();
  server.use(
    http.delete("/api/catalog/units/:id", ({ params }) => {
      deletes.push(String(params["id"]));
      return status === 204
        ? new HttpResponse(null, { status })
        : HttpResponse.json(
            { error: { code: "server_error", message: "Nope." } },
            { status },
          );
    }),
  );
  render(
    <QueryClientProvider client={client}>
      <DeleteUnitDialog
        unit={pack}
        catalog={catalog}
        opener={null}
        onOpenChange={onOpenChange}
      />
    </QueryClientProvider>,
  );
  return { deletes, onOpenChange };
}

describe("DeleteUnitDialog", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("UNT-1.6: counts the catalog products that will have no unit and says the items keep the unit's name as their label", () => {
    setup(61);
    expect(screen.getByText('Delete unit "pack"?')).toBeInTheDocument();
    expect(
      screen.getByText(
        "61 catalog products will have no unit. Items on your lists keep “pack” as their label. This can't be undone.",
      ),
    ).toBeInTheDocument();
  });

  it("UNT-1.6: one product reads in the singular", () => {
    setup(1);
    expect(
      screen.getByText(/^1 catalog product will have no unit\. /),
    ).toBeInTheDocument();
  });

  it('UNT-1.6: no product says "No catalog product uses it."', () => {
    setup(0);
    expect(
      screen.getByText(
        "No catalog product uses it. Items on your lists keep “pack” as their label. This can't be undone.",
      ),
    ).toBeInTheDocument();
  });

  it("Cancel has the focus and closes without a request", async () => {
    const { deletes, onOpenChange } = setup(3);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    });
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
    expect(deletes).toEqual([]);
  });

  it("UNT-1.2: Delete sends the request and closes the dialog", async () => {
    const { deletes, onOpenChange } = setup(3);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(onOpenChange.mock.calls[0]?.[0]).toBe(false);
    });
    expect(deletes).toEqual(["u9"]);
  });

  it("a refused delete keeps the dialog open with Delete back", async () => {
    const { deletes, onOpenChange } = setup(3, 500);
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(deletes).toEqual(["u9"]);
    });
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Delete" })).toBeEnabled();
    });
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("Delete is disabled offline", () => {
    onlineManager.setOnline(false);
    setup(3);
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
  });
});
