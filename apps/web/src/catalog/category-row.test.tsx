// What is tested: a category's row in the category mode, drawn alone with the
// level's order given by the test, so a move can leave the row in its place.
//
// Cases:
// - CategoryRow:
//   - CAT-2.3: a move keeps the focus on ⋮ once the menu has closed
//   - CAT-2.3: a move that leaves the row in its place does not take the
//     focus at a later change of place

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { CategoryRow } from "./category-row.tsx";
import { buildCatalogTree, type CatalogNode } from "./tree.ts";

const top = buildCatalogTree(smallCatalog).filter(
  (node) => node.category.id !== "none",
);
function named(name: string): CatalogNode {
  const found = top.find((node) => node.category.name === name);
  if (!found) throw new Error(`the fixture lacks ${name}`);
  return found;
}
const dairy = named("Dairy & eggs");
const bakery = named("Bakery");

// One set of mocks for every render of the row.
const actions = {
  onEdit: vi.fn(),
  onAddSubcategory: vi.fn(),
  onDelete: vi.fn(),
};
const onToggle = vi.fn();

function Row({ order }: { order: CatalogNode[] }) {
  return (
    <CategoryRow
      node={dairy}
      isOpen={false}
      panelId="panel"
      indent={undefined}
      onToggle={onToggle}
      siblings={order}
      actions={actions}
    />
  );
}

function setup(order: CatalogNode[]) {
  server.use(
    http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
    http.put(
      "/api/catalog/categories/order",
      () => new HttpResponse(null, { status: 204 }),
    ),
  );
  const client = new QueryClient();
  const view = render(
    <QueryClientProvider client={client}>
      <button>Other</button>
      <Row order={order} />
    </QueryClientProvider>,
  );
  return {
    ...view,
    rerender: (next: CatalogNode[]) => {
      view.rerender(
        <QueryClientProvider client={client}>
          <button>Other</button>
          <Row order={next} />
        </QueryClientProvider>,
      );
    },
  };
}

describe("CategoryRow", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("CAT-2.3: a move keeps the focus on ⋮ once the menu has closed", async () => {
    setup([dairy, bakery]);
    const trigger = screen.getByRole("button", {
      name: "Dairy & eggs actions",
    });
    await userEvent.click(trigger);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Move down" }),
    );
    await waitFor(() => {
      expect(trigger).toHaveFocus();
    });
  });

  it("CAT-2.3: a move that leaves the row in its place does not take the focus at a later change of place", async () => {
    const { rerender } = setup([dairy, bakery]);
    const trigger = screen.getByRole("button", {
      name: "Dairy & eggs actions",
    });
    // The order stays as it is: nothing moves the row.
    await userEvent.click(trigger);
    await userEvent.click(
      await screen.findByRole("menuitem", { name: "Move down" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
    // Someone else's change moves the row: the focus stays where it is.
    const other = screen.getByRole("button", { name: "Other" });
    other.focus();
    rerender([bakery, dairy]);
    await waitFor(() => {
      expect(other).toHaveFocus();
    });
  });
});
