// What is tested: the cards of items still to buy, with their rows.
//
// Cases:
// - ItemCards:
//   - ORD-1.2, ORD-2.3: a card per category with N left, headed by its own name
//   - ORD-2.4: the No category card is italic and last
//   - ORD-5.5: with sorting off one card says only N left
//   - ITM-6.3: tapping the name opens the edit
//   - ITM-6.3: Enter on the name opens the edit as a keyboard opening
//   - shows the quantity with its unit and the line total
//   - shows the quantity alone for an unknown unit
//   - UNT-1.3: an item whose unit is gone shows its label as the unit
// - the category icons:
//   - ORD-2.6, CAT-5.3: a category card's heading is a band with the icon
//   - CAT-5.4: the No category heading has the neutral icon in greyscale
//   - CAT-5.4: rows under a heading have no icon
//   - CAT-5.4: rows of an unsorted list have their category's icon, or the
//     neutral one in greyscale
//   - ORD-2.6: an unsorted list has no band
//   - CAT-5.3, ORD-2.6: an archived list has the bands, and unsorted the icons
//     before the names
// - the checkboxes' side:
//   - APR-2.1, APR-2.2: the checkbox is after the name by default and before it
//     with Left
//   - ORD-5.5: the one card of an unsorted list has its count at the right,
//     with no name
//   - ORD-2.3: a category card's header is its name and its count, with nothing
//     between
//   - CAT-5.4: with Left the order is checkbox, icon, name
//   - ORD-2.3: a card keeps its place in the page when the others around it
//     change

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  itemCards,
  orderCategories,
  type CurrencyCode,
  type ListItem,
} from "@szop/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { smallCatalog } from "../../test/catalog.ts";
import { bananas as bananasItem, milk as milkItem } from "../../test/items.ts";
import { icons } from "../../test/icons.ts";
import { storeHandedness } from "../../shell/handedness.ts";
import { ArchivedItemCards, ItemCards } from "./item-cards.tsx";
import { ItemRow } from "./item-row.tsx";

// Widened: the fixtures' literal types would pin every field to null.
const bananas: ListItem = bananasItem;
const milk: ListItem = milkItem;

const categories = orderCategories(smallCatalog.categories);
const iconMap = new Map([
  ["c2", "glass-of-milk" as const],
  ["c5", "bread" as const],
]);
const cards = (items = [bananas, milk], sort = true) =>
  itemCards(items, categories, sort);

function show(
  items = [bananas, milk],
  sort = true,
  onEdit: (item: unknown) => void = () => undefined,
  currency: CurrencyCode = "EUR",
) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ItemCards
        listId="list"
        cards={cards(items, sort)}
        units={smallCatalog.units}
        currency={currency}
        icons={iconMap}
        onEdit={onEdit}
        onRemoved={() => undefined}
      />
    </QueryClientProvider>,
  );
}

describe("ItemCards", () => {
  it("UNT-1.3: an item whose unit is gone shows its label as the unit", () => {
    show([{ ...bananas, quantity: 2000, unitLabel: "pack" }]);
    expect(screen.getByText("2 pack")).toBeInTheDocument();
  });

  it("ORD-1.2, ORD-2.3: a card per category with N left, headed by its own name", () => {
    show([
      { ...milk, categoryId: "c2" },
      { ...bananas, categoryId: "c5" },
      {
        ...bananas,
        id: "0198b000-0000-7000-8000-000000000003",
        categoryId: "c5",
      },
    ]);

    const names = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(names).toEqual(["Milk", "Bakery"]);
    const bakery = screen
      .getByRole("heading", { name: "Bakery" })
      .closest("section");
    expect(within(bakery as HTMLElement).getByText("2 left")).toBeVisible();
  });

  it("ORD-2.4: the No category card is italic and last", () => {
    show([bananas, { ...milk, categoryId: "c5" }]);

    const headings = screen.getAllByRole("heading", { level: 2 });
    expect(headings.at(-1)).toHaveTextContent("No category");
    expect(headings.at(-1)).toHaveClass("italic");
  });

  it("ORD-5.5: with sorting off one card says only N left", () => {
    show([bananas, milk], false);

    expect(screen.queryByRole("heading")).not.toBeInTheDocument();
    expect(screen.getByText("2 left")).toBeVisible();
  });

  it("ITM-6.3: tapping the name opens the edit", async () => {
    const onEdit = vi.fn();
    show([bananas], true, onEdit);

    await userEvent.click(screen.getByRole("button", { name: /Bananas/ }));

    expect(onEdit).toHaveBeenCalledWith(
      bananas,
      false,
      expect.any(HTMLElement),
    );
  });

  it("ITM-6.3: Enter on the name opens the edit as a keyboard opening", async () => {
    const onEdit = vi.fn();
    show([bananas], true, onEdit);

    screen.getByRole("button", { name: /Bananas/ }).focus();
    await userEvent.keyboard("{Enter}");

    expect(onEdit).toHaveBeenCalledWith(bananas, true, expect.any(HTMLElement));
  });

  it("shows the quantity with its unit and the line total", () => {
    show([
      { ...bananas, quantity: 6000, unitId: "u1", price: 33, note: "ripe" },
    ]);

    expect(screen.getByText("6 pcs")).toBeVisible();
    expect(screen.getByText("€1.98")).toBeVisible();
    expect(screen.getByText("ripe")).toHaveClass("line-clamp-1");
  });

  it("ITM-1.3: shows the line total in the workspace's currency", () => {
    show([{ ...bananas, quantity: 6000, price: 33 }], true, undefined, "PLN");

    expect(screen.getByText("1.98 zł")).toBeVisible();
  });

  it("shows the quantity alone for an unknown unit", () => {
    show([
      {
        ...bananas,
        quantity: 1500,
        unitId: "0198b000-0000-7000-8000-0000000000ff",
      },
    ]);

    expect(screen.getByText("1.5")).toBeVisible();
  });
});

describe("the category icons", () => {
  const dairy = { ...milk, categoryId: "c2" };
  const card = (name: string) =>
    screen.getByRole("heading", { name }).closest("section");

  it("ORD-2.6, CAT-5.3: a category card's heading is a band with the icon", () => {
    show([dairy]);

    const header = screen.getByText("1 left").closest("header");
    expect(header).toHaveClass("bg-band", "min-h-11", "rounded-t-surface");
    expect(screen.getByRole("heading", { name: "Milk" })).toHaveClass(
      "text-base",
      "font-bold",
    );
    expect(icons(header)).toEqual(["glass-of-milk"]);
    expect(screen.getByText("1 left")).toHaveClass("text-band-muted");
  });

  it("CAT-5.4: the No category heading has the neutral icon in greyscale", () => {
    show([bananas]);

    expect(icons(card("No category")?.querySelector("header"))).toEqual([
      "label grey",
    ]);
  });

  it("CAT-5.4: rows under a heading have no icon", () => {
    show([dairy]);

    expect(icons(card("Milk")?.querySelector("ul"))).toEqual([]);
  });

  it("CAT-5.4: rows of an unsorted list have their category's icon, or the neutral one in greyscale", () => {
    show([bananas, dairy], false);

    expect(icons(screen.getByRole("button", { name: /Milk/ }))).toEqual([
      "glass-of-milk",
    ]);
    expect(icons(screen.getByRole("button", { name: /Bananas/ }))).toEqual([
      "label grey",
    ]);
  });

  it("ORD-2.6: an unsorted list has no band", () => {
    show([dairy], false);

    const header = screen.getByText("1 left").closest("header");
    expect(header).not.toHaveClass("bg-band");
    expect(icons(header)).toEqual([]);
  });

  it("CAT-5.3, ORD-2.6: an archived list has the bands, and unsorted the icons before the names", () => {
    const view = (sortByCategory: boolean) => (
      <ArchivedItemCards
        items={[dairy, bananas]}
        categories={smallCatalog.categories}
        units={smallCatalog.units}
        icons={iconMap}
        sortByCategory={sortByCategory}
      />
    );
    const { rerender, container } = render(view(true));

    const heading = screen.getByRole("heading", { name: "Milk" });
    expect(heading).toHaveClass("bg-band", "min-h-11", "text-base");
    expect(icons(heading)).toEqual(["glass-of-milk"]);
    expect(icons(screen.getByRole("heading", { name: "No category" }))).toEqual(
      ["label grey"],
    );
    expect(icons(container.querySelector("ul"))).toEqual([]);

    rerender(view(false));

    expect(screen.queryByRole("heading")).toBeNull();
    const rows = screen.getAllByRole("listitem");
    expect(rows.map(icons)).toEqual([["label grey"], ["glass-of-milk"]]);
    expect(rows[1]?.querySelector("img")?.nextElementSibling).toHaveTextContent(
      "Milk",
    );
  });
});

describe("the checkboxes' side", () => {
  afterEach(() => {
    storeHandedness("right");
  });
  const order = () =>
    screen
      .getAllByRole("listitem")
      .map((row) => row.firstElementChild?.tagName);

  it("APR-2.1, APR-2.2: the checkbox is after the name by default and before it with Left", () => {
    render(
      <ItemRow
        item={bananas}
        unitName={null}
        currency="EUR"
        onEdit={() => undefined}
        checkbox={<input type="checkbox" aria-label="Bananas" />}
      />,
    );
    expect(screen.getByRole("listitem").lastElementChild?.tagName).toBe(
      "INPUT",
    );

    act(() => {
      storeHandedness("left");
    });

    expect(order()).toEqual(["INPUT"]);
  });

  it("CAT-5.4: with Left the order is checkbox, icon, name", () => {
    storeHandedness("left");
    render(
      <ItemRow
        item={bananas}
        unitName={null}
        currency="EUR"
        icon={<img alt="" />}
        onEdit={() => undefined}
        checkbox={<input type="checkbox" aria-label="Bananas" />}
      />,
    );

    const row = screen.getByRole("listitem");
    expect(row.firstElementChild?.tagName).toBe("INPUT");
    const button = screen.getByRole("button", { name: /Bananas/ });
    expect(button.firstElementChild?.tagName).toBe("IMG");
    expect(button.children[1]).toHaveTextContent("Bananas");
  });

  it("ORD-5.5: the one card of an unsorted list has its count at the right, with no name", () => {
    show([bananas, milk], false);

    const header = screen.getByText("2 left").closest("header");
    expect(header?.children).toHaveLength(2);
    expect(header?.firstElementChild).toBeEmptyDOMElement();
    expect(header?.firstElementChild?.tagName).toBe("SPAN");
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();
  });

  it("ORD-2.3: a category card's header is its name and its count, with nothing between", () => {
    show([{ ...milk, categoryId: "c5" }]);

    const header = screen.getByText("1 left").closest("header");
    expect(header?.children).toHaveLength(2);
    expect(header?.firstElementChild?.tagName).toBe("H2");
  });

  it("ORD-2.3: a card keeps its place in the page when the others around it change", () => {
    const view = (items: ListItem[]) => (
      <QueryClientProvider client={new QueryClient()}>
        <ItemCards
          listId="list"
          cards={cards(items)}
          units={smallCatalog.units}
          currency="EUR"
          icons={iconMap}
          onEdit={() => undefined}
          onRemoved={() => undefined}
        />
      </QueryClientProvider>
    );
    const dairy = { ...milk, categoryId: "c2" };
    const bakery = { ...bananas, categoryId: "c5" };
    const { rerender } = render(view([dairy, bakery]));
    const section = (name: string) =>
      screen.getByRole("heading", { name }).closest("section");
    const before = section("Bakery");

    rerender(view([bakery]));

    expect(section("Bakery")).toBe(before);
  });
});
