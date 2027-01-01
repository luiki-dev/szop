// What is tested: reordering a level of the category mode's tree by the
// keyboard (dnd-kit's keyboard sensor), drawn through the catalog tree with
// the catalog in the query cache, beside the app's own keyboard, which must
// leave a handle its keys (KEY-1.9). jsdom has no layout, so each row of a
// level is given a box by its place among its siblings.
//
// Cases:
// - SortableLevel:
//   - CAT-2.2: Space, ↓, Space on Yogurt's handle sends the new order and
//     says each step
//   - CAT-2.2: Esc after ↓ sends nothing and puts Yogurt back
//   - CAT-2.2: the top level is named in the pick-up sentence
//   - CAT-2.1: ↓ on the last row of a level goes nowhere
//   - Review Focus 3: a 409 on drop puts the row back and shows the toast
//   - Review Focus 3: an add followed at once by a drop reaches the server
//     first
//   - the handles are off offline
//   - the handles of a level are off while its order is saving, and Space on
//     one starts no drag
//   - the top level's handles are off while its order saves, a sublevel's
//     stay on
//   - CAT-2.2: the handle tells the keys
//   - CAT-2.1: a dragged row floats, leaves a dashed slot that moves, and
//     back over its place is said
//   - CAT-2.1: a drop draws the new order at once, before the cache brings it
//   - CAT-2.1: a drop lands the floating row
//   - CAT-2.1: the floating row keeps its row's chevron, ⋮ and height
//   - CAT-5.3: the floating row keeps the icon, also one inherited from above
//     its level
//   - CAT-2.2: a touch picks a row up only after a long press

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CatalogResponse } from "@szop/shared";
import { Keyboard } from "../keyboard/keyboard.tsx";
import * as toasts from "../shell/toasts.tsx";
import { icons } from "../test/icons.ts";
import { server } from "../test/server.ts";
import { CatalogTree } from "./catalog-tree.tsx";
import { buildCatalogTree } from "./tree.ts";
import { useCatalog } from "./use-catalog.ts";
import { useSaveCategory } from "./use-categories.ts";

const catalog = {
  units: [],
  categories: [
    { id: "d", parentId: null, position: 0, name: "Dairy & eggs" },
    { id: "milk", parentId: "d", position: 0, name: "Milk" },
    { id: "cheese", parentId: "d", position: 1, name: "Cheese" },
    { id: "yogurt", parentId: "d", position: 2, name: "Yogurt" },
    { id: "butter", parentId: "d", position: 3, name: "Butter" },
    { id: "eggs", parentId: "d", position: 4, name: "Eggs" },
    { id: "bakery", parentId: null, position: 1, name: "Bakery" },
  ],
  products: [],
  timesListed: {},
  currency: "EUR",
} satisfies CatalogResponse;

const dairyOrder = ["milk", "cheese", "yogurt", "butter", "eggs"];

function Tree() {
  const { data } = useCatalog();
  const save = useSaveCategory();
  if (!data) return null;
  return (
    <>
      <button
        onClick={() => {
          save.mutate({
            create: { id: "cream", name: "Cream", parentId: "d" },
          });
        }}
      >
        Add Cream
      </button>
      <CatalogTree
        nodes={buildCatalogTree(data).filter(
          (node) => node.category.id !== "none",
        )}
        open={new Set(["d"])}
        onToggle={() => undefined}
        unitNames={new Map()}
        currency="EUR"
        categoryMode
      />
    </>
  );
}

// The order bodies the server received.
let orders: unknown[] = [];
// The catalog the server answers with.
let served: CatalogResponse = catalog;

function setup(start: CatalogResponse = catalog) {
  served = start;
  server.use(
    http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
    http.get("/api/catalog", () => HttpResponse.json(served)),
    http.put("/api/catalog/categories/order", async ({ request }) => {
      const body = (await request.json()) as { ids: string[] };
      orders.push(body);
      // The refetch after the save gets the order the server keeps.
      served = {
        ...served,
        categories: served.categories.map((one) =>
          body.ids.includes(one.id)
            ? { ...one, position: body.ids.indexOf(one.id) }
            : one,
        ),
      };
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const client = new QueryClient();
  client.setQueryData(["catalog"], start);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <main tabIndex={-1}>
          <Tree />
        </main>
        <Keyboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return { user: userEvent.setup() };
}

const handle = (name: string) =>
  screen.getByRole("button", { name: `Move ${name}` });

// The names of Dairy & eggs' subcategories, in the order they are drawn.
const dairyNames = () =>
  within(
    screen.getByRole("group", { name: /^Milk/ }).closest("ul") as HTMLElement,
  )
    .getAllByRole("button", { name: /^Move / })
    .map((one) => one.getAttribute("aria-label")?.slice(5));

// jsdom lays nothing out: a row of a level gets a 50 px box by its place, so
// the keyboard sensor finds the row above and below; the floating row (fixed,
// placed by its inline style) gets the box its style gives it.
beforeEach(() => {
  orders = [];
  served = catalog;
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
    function (this: Element) {
      // dnd-kit measures a row's only child in place of the row.
      const row =
        this.parentElement?.tagName === "LI" &&
        this.parentElement.children.length === 1
          ? this.parentElement
          : this;
      const parent = row.parentElement;
      const fixed = [this, this.parentElement].find(
        (node) =>
          node instanceof HTMLElement && node.style.position === "fixed",
      ) as HTMLElement | undefined;
      if (fixed) {
        const moved = /translate3d\([^,]+, (-?[\d.]+)px/.exec(
          fixed.style.transform,
        );
        const top = parseFloat(fixed.style.top) + Number(moved?.[1] ?? 0);
        return new DOMRect(0, top, 300, 50);
      }
      if (row.tagName !== "LI" || !parent) return new DOMRect();
      const top = [...parent.children].indexOf(row) * 50;
      return new DOMRect(0, top, 300, 50);
    },
  );
});

describe("SortableLevel", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    onlineManager.setOnline(true);
  });

  it("CAT-2.2: Space, ↓, Space on Yogurt's handle sends the new order and says each step", async () => {
    const { user } = setup();
    handle("Yogurt").focus();
    await user.keyboard(" ");
    expect(
      await screen.findByText(
        "Picked up Yogurt, position 3 of 5 in Dairy & eggs. Use the arrow keys to move, Space to drop, Escape to cancel.",
      ),
    ).toBeInTheDocument();
    await user.keyboard("{ArrowDown}");
    expect(
      await screen.findByText("Yogurt moved to position 4 of 5"),
    ).toBeInTheDocument();
    await user.keyboard(" ");
    expect(
      await screen.findByText("Yogurt dropped at position 4 of 5"),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(orders).toEqual([
        { parentId: "d", ids: ["milk", "cheese", "butter", "yogurt", "eggs"] },
      ]);
    });
    expect(dairyNames()).toEqual([
      "Milk",
      "Cheese",
      "Butter",
      "Yogurt",
      "Eggs",
    ]);
    await waitFor(() => {
      expect(handle("Yogurt")).toHaveFocus();
    });
  });

  it("CAT-2.2: Esc after ↓ sends nothing and puts Yogurt back", async () => {
    const { user } = setup();
    handle("Yogurt").focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await screen.findByText("Yogurt moved to position 4 of 5");
    await user.keyboard("{Escape}");
    expect(
      await screen.findByText("Moving cancelled, Yogurt is back at position 3"),
    ).toBeInTheDocument();
    await delay(50);
    expect(orders).toEqual([]);
    expect(dairyNames()).toEqual([
      "Milk",
      "Cheese",
      "Yogurt",
      "Butter",
      "Eggs",
    ]);
  });

  it("CAT-2.2: the top level is named in the pick-up sentence", async () => {
    const { user } = setup();
    handle("Bakery").focus();
    await user.keyboard(" ");
    expect(
      await screen.findByText(
        "Picked up Bakery, position 2 of 2 in the top level. Use the arrow keys to move, Space to drop, Escape to cancel.",
      ),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
  });

  it("CAT-2.1: ↓ on the last row of a level goes nowhere", async () => {
    const { user } = setup();
    handle("Eggs").focus();
    await user.keyboard(" ");
    await screen.findByText(/^Picked up Eggs, position 5 of 5/);
    await user.keyboard("{ArrowDown}");
    await user.keyboard(" ");
    expect(
      await screen.findByText("Eggs dropped at position 5 of 5"),
    ).toBeInTheDocument();
    await delay(50);
    expect(orders).toEqual([]);
    expect(dairyNames()).toEqual(dairyOrder.map(nameOf));
  });

  it("Review Focus 3: a 409 on drop puts the row back and shows the toast", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    const { user } = setup();
    server.use(
      http.put("/api/catalog/categories/order", () =>
        HttpResponse.json(
          {
            error: {
              code: "order_stale",
              message: "The categories changed meanwhile. Try again.",
            },
          },
          { status: 409 },
        ),
      ),
    );
    handle("Yogurt").focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await screen.findByText("Yogurt moved to position 4 of 5");
    await user.keyboard(" ");
    await waitFor(() => {
      expect(shown.mock.calls[0]?.[0].description).toBe(
        "The categories changed meanwhile. Try again.",
      );
    });
    expect(dairyNames()).toEqual([
      "Milk",
      "Cheese",
      "Yogurt",
      "Butter",
      "Eggs",
    ]);
    shown.mockRestore();
  });

  it("Review Focus 3: an add followed at once by a drop reaches the server first", async () => {
    const { user } = setup();
    const sent: string[] = [];
    let answer = (): void => {};
    const gate = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.post("/api/catalog/categories", async () => {
        sent.push("add");
        await gate;
        return HttpResponse.json(
          { id: "cream", parentId: "d", position: 5, name: "Cream" },
          { status: 201 },
        );
      }),
      http.put("/api/catalog/categories/order", () => {
        sent.push("order");
        return new HttpResponse(null, { status: 204 });
      }),
    );
    await user.click(screen.getByRole("button", { name: "Add Cream" }));
    handle("Yogurt").focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await screen.findByText("Yogurt moved to position 4 of 5");
    await user.keyboard(" ");
    await delay(50);
    expect(sent).toEqual(["add"]);
    answer();
    await waitFor(() => {
      expect(sent).toEqual(["add", "order"]);
    });
  });

  it("the handles are off offline", () => {
    setup();
    onlineManager.setOnline(false);
    return waitFor(() => {
      expect(handle("Yogurt")).toHaveAttribute("aria-disabled", "true");
      expect(handle("Bakery")).toHaveAttribute("aria-disabled", "true");
    });
  });

  it("the handles of a level are off while its order is saving, and Space on one starts no drag", async () => {
    const { user } = setup();
    let answer = (): void => {};
    const gate = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.put("/api/catalog/categories/order", async () => {
        await gate;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    handle("Yogurt").focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowDown}");
    await screen.findByText("Yogurt moved to position 4 of 5");
    await user.keyboard(" ");
    await waitFor(() => {
      expect(handle("Milk")).toHaveAttribute("aria-disabled", "true");
    });
    expect(handle("Bakery")).toHaveAttribute("aria-disabled", "false");
    // A disabled handle cannot start a drag.
    handle("Milk").focus();
    await user.keyboard(" ");
    await delay(50);
    expect(screen.queryByText(/^Picked up Milk/)).not.toBeInTheDocument();
    answer();
    await waitFor(() => {
      expect(handle("Milk")).toHaveAttribute("aria-disabled", "false");
    });
  });

  it("the top level's handles are off while its order saves, a sublevel's stay on", async () => {
    const { user } = setup();
    let answer = (): void => {};
    const gate = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.put("/api/catalog/categories/order", async () => {
        await gate;
        return new HttpResponse(null, { status: 204 });
      }),
    );
    handle("Bakery").focus();
    await user.keyboard(" ");
    await user.keyboard("{ArrowUp}");
    await screen.findByText("Bakery moved to position 1 of 2");
    await user.keyboard(" ");
    await waitFor(() => {
      expect(handle("Dairy & eggs")).toHaveAttribute("aria-disabled", "true");
    });
    expect(handle("Milk")).toHaveAttribute("aria-disabled", "false");
    answer();
    await waitFor(() => {
      expect(handle("Bakery")).toHaveAttribute("aria-disabled", "false");
    });
  });
  it("CAT-2.2: the handle tells the keys", () => {
    setup();

    expect(handle("Yogurt")).toHaveAccessibleDescription(
      "Press Space to pick up the category, then use the arrow keys to move it, Space to drop, Escape to cancel. With a screen reader, turn off scan or browse mode first.",
    );
  });

  it("CAT-2.1: a dragged row floats, leaves a dashed slot that moves, and back over its place is said", async () => {
    const { user } = setup();
    const row = (name: string) => handle(name).closest("li");
    handle("Yogurt").focus();
    await user.keyboard(" ");
    await screen.findByText(/^Picked up Yogurt/);

    expect(screen.getAllByText("Yogurt")).toHaveLength(2);
    expect(row("Yogurt")).toHaveClass("outline-dashed");
    expect(row("Cheese")).not.toHaveClass("outline-dashed");
    await user.keyboard("{ArrowDown}");
    await screen.findByText("Yogurt moved to position 4 of 5");
    expect(row("Yogurt")?.style.transform).toMatch(/translate/);
    await user.keyboard("{ArrowUp}");
    expect(
      await screen.findByText("Yogurt moved to position 3 of 5"),
    ).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.getAllByText("Yogurt")).toHaveLength(1);
    });
    expect(row("Yogurt")).not.toHaveClass("outline-dashed");
  });

  it("CAT-2.1: a drop draws the new order at once, before the cache brings it", async () => {
    const { user } = setup();
    handle("Yogurt").focus();
    await user.keyboard(" ");
    await screen.findByText(/^Picked up Yogurt/);
    await user.keyboard("{ArrowDown}");
    await screen.findByText("Yogurt moved to position 4 of 5");

    // fireEvent renders synchronously; the query cache tells React only later.
    fireEvent.keyDown(handle("Yogurt"), { key: " ", code: "Space" });

    expect(dairyNames()).toEqual([
      "Milk",
      "Cheese",
      "Butter",
      "Yogurt",
      "Eggs",
    ]);
  });

  it("CAT-2.1: a drop lands the floating row", async () => {
    const { user } = setup();
    handle("Yogurt").focus();
    await user.keyboard(" ");
    await screen.findByText(/^Picked up Yogurt/);
    await user.keyboard(" ");

    await waitFor(() => {
      expect(screen.getAllByText("Yogurt")).toHaveLength(1);
    });
  });

  it("CAT-2.1: the floating row keeps its row's chevron, ⋮ and height", async () => {
    const { user } = setup();
    handle("Dairy & eggs").focus();
    await user.keyboard(" ");
    await screen.findByText(/^Picked up Dairy & eggs/);

    const floating = screen.getAllByText("Dairy & eggs").at(-1)?.parentElement;
    // The grip, the open chevron and ⋮.
    expect(floating?.querySelectorAll("svg")).toHaveLength(3);
    expect(floating?.querySelector(".lucide-chevron-down")).not.toBeNull();
    // As tall as a top-level row (jsdom has no layout: the class says it).
    expect(floating).toHaveClass("min-h-14");
    await user.keyboard("{Escape}");
  });

  it("CAT-5.3: the floating row keeps the icon, also one inherited from above its level", async () => {
    const { user } = setup({
      ...catalog,
      categories: catalog.categories.map((category) =>
        category.id === "d" ? { ...category, icon: "cheese-wedge" } : category,
      ),
    });
    handle("Yogurt").focus();
    await user.keyboard(" ");
    await screen.findByText(/^Picked up Yogurt/);

    const floating = screen.getAllByText("Yogurt").at(-1)?.parentElement;
    expect(icons(floating)).toEqual(["cheese-wedge"]);
    await user.keyboard("{Escape}");
  });

  it("CAT-2.2: a touch picks a row up only after a long press", async () => {
    setup();
    fireEvent.touchStart(handle("Yogurt"), {
      touches: [{ clientX: 5, clientY: 5 }],
    });
    await delay(100);

    expect(screen.queryByText(/^Picked up Yogurt/)).toBeNull();
    expect(await screen.findByText(/^Picked up Yogurt/)).toBeInTheDocument();
    fireEvent.touchEnd(handle("Yogurt"));
  });
});

function nameOf(id: string) {
  return catalog.categories.find((one) => one.id === id)?.name;
}
