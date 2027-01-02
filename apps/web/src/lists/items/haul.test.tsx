// What is tested: the haul and its drawer.
//
// Cases:
// - Haul:
//   - ITM-7.1, ORD-1.1: checking moves the item to the haul, its chip first
//   - ORD-1.3: the chips are newest first
//   - ORD-1.4: a chip puts its item back, sending checked: false
//   - ORD-1.4: a chip shows the name and the line total, or the name alone
//   - ORD-1.9: before any check the haul says to check items off
//   - ORD-1.5, ORD-1.10: the header counts k of n and the bar exposes value and
//     maximum
//   - ORD-1.2: a card disappears when its last item is checked
//   - ORD-1.8: with the add bar focused the haul folds to one line
//   - ORD-1.6, ORD-1.7, ORD-2.5: the header opens the drawer, newest first, and
//     Esc closes it
//   - ITM-6.6, ORD-1.7: editing from the drawer:
//     - a tap on a row opens the edit over the drawer; saving keeps the item
//       checked, the drawer open and the focus on the row
//     - ↶ puts the item back and opens no edit
//     - Esc closes only the edit
//     - the focus returns to the row after Esc and Cancel, with the ring only
//       after a keyboard opening
//     - removing returns to the drawer, tells the page for Undo and keeps the
//       focus inside the drawer
//   - ORD-1.6: ✕ closes the haul drawer
//   - ORD-1.6: closing the drawer after its only item was removed puts the
//     focus on the add field
//   - APR-2.2: the drawer's ↶ is after the name by default and before it with
//     Left
//   - ORD-1.3, ORD-1.6, ORD-1.10: chips that do not fit become +N more, which
//     opens the drawer
//   - ORD-1.8: the folded line opens the drawer
//   - ORD-1.6: dragging the handle up opens the drawer:
//     - opens past 24 px, and not at 24 px or less, or downwards
//     - a cancelled pointer opens nothing, and a drag that ended is not heard
//       again
//   - ORD-1.6: the drawer says the quantity with its unit, the price, and
//     nothing for what an item lacks
//   - UNT-1.3: the drawer shows a label where the unit is gone
//   - ORD-1.5: the bar's fill is the share of items checked
//   - ORD-1.4: a chip animates in only when it is new to the tray
//   - ORD-1.3: the chips that fit follow the tray's width:
//     - shows no +N more when everything fits, and counts the rest when not
//     - measures again when an item's name or price changes
//     - measures again when the row resizes, and stops when the haul goes
//   - ITM-8.1 to 8.5, ORD-1.5, ORD-1.8: the haul's amounts:
//     - the header says what is in the haul and of what, the bar's line what
//       is to go
//     - the no-price line counts 3 items and 1 item, and is absent when all
//       have a price
//     - with no price on the list no money shows, the no-price line included
//     - the folded line carries the amount
//   - CAT-5.5: chips and drawer rows have the icon in greyscale, the neutral
//     one with no category
//   - LST-5.1, LST-5.2: "Put all back":
//     - sends one request, closes the drawer and says "3 items put back"
//     - Undo sends only those items' former times, so an item checked
//       meanwhile stays in the haul
//     - Undo leaves out an item removed meanwhile, and brings the others back
//       with no error toast
//     - while the answer is on its way the items are already in the cards; a
//       refusal puts them back in the haul with the error toast; an Undo
//       tapped meanwhile is sent after the first request
//     - is disabled offline
//     - a refusal shows the error toast

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import {
  itemCards,
  orderCategories,
  type CatalogResponse,
  type CurrencyCode,
  type ListItem,
  type ListWithItems,
} from "@szop/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { smallCatalog } from "../../test/catalog.ts";
import { bananas, listId, listWith, milk } from "../../test/items.ts";
import { server } from "../../test/server.ts";
import { icons } from "../../test/icons.ts";
import { storeHandedness } from "../../shell/handedness.ts";
import * as toasts from "../../shell/toasts.tsx";
import { Haul } from "./haul.tsx";
import { ItemCards } from "./item-cards.tsx";

const bread: ListItem = {
  ...bananas,
  id: "0198b000-0000-7000-8000-000000000003",
  name: "Bread",
};
const caviar: ListItem = {
  ...bananas,
  id: "0198b000-0000-7000-8000-000000000004",
  name: "Extremely long caviar name",
  quantity: 2000,
  price: 150,
};
const at = (minute: number) => `2026-11-06T10:0${String(minute)}:00.000Z`;

// The list and the haul over one cache, as the list page wires them.
function Screen({
  focused = false,
  currency = "EUR",
  onRemoved,
  catalog = smallCatalog,
}: {
  catalog?: CatalogResponse;
  currency?: CurrencyCode;
  focused?: boolean;
  onRemoved: (item: ListItem) => void;
}) {
  const { data } = useQuery<ListWithItems>({
    queryKey: ["lists", listId],
    queryFn: () => Promise.reject(new Error("seeded")),
    staleTime: Infinity,
  });
  if (!data) return null;
  return (
    <>
      <ItemCards
        listId={listId}
        cards={itemCards(
          data.items,
          orderCategories(smallCatalog.categories),
          true,
        )}
        units={smallCatalog.units}
        currency={currency}
        icons={new Map()}
        onEdit={() => undefined}
        onRemoved={() => undefined}
      />
      <Haul
        listId={listId}
        items={data.items}
        catalog={catalog}
        own={catalog}
        currency={currency}
        folded={focused}
        onRemoved={onRemoved}
      />
    </>
  );
}

function setup(items: ListItem[], focused = false) {
  return mount(items, focused).patches;
}

function mount(
  items: ListItem[],
  focused = false,
  currency: CurrencyCode = "EUR",
  catalog?: CatalogResponse,
) {
  const patches: unknown[] = [];
  const onRemoved = vi.fn();
  const deletes: string[] = [];
  server.use(
    http.patch(
      `/api/lists/${listId}/items/:id`,
      async ({ request, params }) => {
        const body = (await request.json()) as {
          checked?: boolean;
          name?: string;
        };
        patches.push(body);
        const item = items.find((i) => i.id === params["id"]);
        return HttpResponse.json({
          ...item,
          ...(body.name && { name: body.name }),
          checkedAt:
            body.checked === undefined
              ? item?.checkedAt
              : body.checked
                ? at(9)
                : null,
        });
      },
    ),
    http.delete(`/api/lists/${listId}/items/:id`, ({ params }) => {
      deletes.push(String(params["id"]));
      return new HttpResponse(null, { status: 204 });
    }),
    http.get(`/api/lists/${listId}`, () =>
      HttpResponse.json(listWith(...items)),
    ),
  );
  const client = new QueryClient();
  client.setQueryData(["lists", listId], listWith(...items));
  render(
    <QueryClientProvider client={client}>
      <Screen
        focused={focused}
        currency={currency}
        onRemoved={onRemoved}
        {...(catalog && { catalog })}
      />
    </QueryClientProvider>,
  );
  return { patches, client, onRemoved, deletes };
}

afterEach(() => {
  storeHandedness("right");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Haul", () => {
  it("CAT-5.5: chips and drawer rows have the icon in greyscale, the neutral one with no category", async () => {
    mount(
      [
        { ...milk, categoryId: "c5", checkedAt: at(2) },
        { ...bananas, checkedAt: at(1) },
      ],
      false,
      "EUR",
      {
        ...smallCatalog,
        categories: smallCatalog.categories.map((one) =>
          one.id === "c5" ? { ...one, startingIcon: "bread" as const } : one,
        ),
      },
    );
    const chip = screen.getByRole("button", { name: "Put Milk back" });
    expect(icons(chip)).toEqual(["bread grey"]);
    expect(
      icons(screen.getByRole("button", { name: "Put Bananas back" })),
    ).toEqual(["label grey"]);

    await userEvent.click(screen.getByRole("button", { name: /^Cart/ }));

    const drawer = await screen.findByRole("dialog", { name: "Cart" });
    expect(within(drawer).getAllByRole("listitem").map(icons)).toEqual([
      ["bread grey"],
      ["label grey"],
    ]);
  });

  it("ITM-7.1, ORD-1.1: checking moves the item to the haul, its chip first", async () => {
    const patches = setup([bananas, milk, { ...bread, checkedAt: at(1) }]);
    await userEvent.click(screen.getByRole("checkbox", { name: "Milk" }));

    await waitFor(() => {
      expect(screen.queryByRole("checkbox", { name: "Milk" })).toBeNull();
    });
    const chips = screen.getAllByRole("button", { name: /^Put .* back$/ });
    expect(chips.map((c) => c.getAttribute("aria-label"))).toEqual([
      "Put Milk back",
      "Put Bread back",
    ]);
    expect(patches).toContainEqual({ checked: true });
  });

  it("ORD-1.3: the chips are newest first", () => {
    setup([
      { ...bananas, checkedAt: at(1) },
      { ...milk, checkedAt: at(3) },
      { ...bread, checkedAt: at(2) },
    ]);
    expect(
      screen
        .getAllByRole("button", { name: /^Put .* back$/ })
        .map((c) => c.getAttribute("aria-label")),
    ).toEqual(["Put Milk back", "Put Bread back", "Put Bananas back"]);
  });

  it("ORD-1.4: a chip puts its item back, sending checked: false", async () => {
    const patches = setup([bananas, { ...milk, checkedAt: at(1) }]);
    await userEvent.click(
      screen.getByRole("button", { name: "Put Milk back" }),
    );
    expect(
      await screen.findByRole("checkbox", { name: "Milk" }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(patches).toContainEqual({ checked: false });
    });
  });

  it("ORD-1.4: a chip shows the name and the line total, or the name alone", () => {
    setup([
      { ...caviar, checkedAt: at(1) },
      { ...milk, checkedAt: at(2) },
    ]);
    const priced = screen.getByRole("button", {
      name: "Put Extremely long caviar name back",
    });
    expect(priced).toHaveTextContent("€3.00");
    expect(priced.children[1]).toHaveClass("max-w-chip", "truncate");
    expect(
      screen.getByRole("button", { name: "Put Milk back" }),
    ).toHaveTextContent(/^Milk$/);
  });

  it("ITM-1.3: the chips, the totals and the drawer's rows are in the workspace's currency", async () => {
    mount([{ ...caviar, checkedAt: at(1) }, bananas], false, "PLN");
    const haul = screen.getByRole("region", { name: "Cart" });
    expect(haul).toHaveTextContent("of 3.00 zł");
    expect(
      screen.getByRole("button", {
        name: "Put Extremely long caviar name back",
      }),
    ).toHaveTextContent("3.00 zł");
    expect(haul).not.toHaveTextContent("€");

    await userEvent.click(screen.getByRole("button", { name: /^Cart.*zł/ }));

    const dialog = await screen.findByRole("dialog");
    expect(dialog).toHaveTextContent("0.00 zł to go");
    expect(within(dialog).getByRole("listitem")).toHaveTextContent("3.00 zł");
    expect(dialog).not.toHaveTextContent("€");
  });

  it("ORD-1.9: before any check the haul says to check items off", () => {
    setup([bananas, milk]);
    expect(screen.getByText("Check items off to drop them here")).toBeVisible();
    expect(screen.getByText("0 of 2 items")).toBeVisible();
  });

  it("ORD-1.5, ORD-1.10: the header counts k of n and the bar exposes value and maximum", () => {
    setup([bananas, milk, { ...bread, checkedAt: at(1) }]);
    expect(screen.getByText("1 of 3 items")).toBeVisible();
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "1");
    expect(bar).toHaveAttribute("aria-valuemax", "3");
  });

  it("ORD-1.2: a card disappears when its last item is checked", async () => {
    setup([bananas]);
    expect(screen.getByText("1 left")).toBeVisible();
    await userEvent.click(screen.getByRole("checkbox", { name: "Bananas" }));
    await waitFor(() => {
      expect(screen.queryByText("1 left")).toBeNull();
    });
  });

  it("ORD-1.8: with the add bar focused the haul folds to one line", () => {
    setup([bananas, { ...milk, checkedAt: at(1) }], true);
    expect(screen.getByText("Cart · 1 of 2 items")).toBeVisible();
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.queryByRole("button", { name: "Put Milk back" })).toBeNull();
  });

  it("ORD-1.6, ORD-1.7, ORD-2.5: the header opens the drawer, newest first, and Esc closes it", async () => {
    const patches = setup([
      { ...bananas, checkedAt: at(1) },
      { ...milk, checkedAt: at(2) },
    ]);
    await userEvent.click(screen.getByRole("button", { name: /Cart/ }));
    const dialog = await screen.findByRole("dialog", { name: "Cart" });
    expect(
      within(dialog).getByText("Newest first · ↶ puts an item back"),
    ).toBeVisible();
    expect(
      within(dialog)
        .getAllByRole("button", {
          name: (name) => /^Put .* back$/.test(name) && name !== "Put all back",
        })
        .map((b) => b.getAttribute("aria-label")),
    ).toEqual(["Put Milk back", "Put Bananas back"]);

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Put Milk back" }),
    );
    await waitFor(() => {
      expect(patches).toContainEqual({ checked: false });
    });

    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  describe("ITM-6.6, ORD-1.7: editing from the drawer", () => {
    const checked = [
      { ...bananas, checkedAt: at(1) },
      { ...milk, checkedAt: at(2) },
    ];
    const openDrawer = async () => {
      await userEvent.click(screen.getByRole("button", { name: /Cart/ }));
      return screen.findByRole("dialog", { name: "Cart" });
    };

    it("a tap on a row opens the edit over the drawer; saving keeps the item checked, the drawer open and the focus on the row", async () => {
      const { patches } = mount(checked);
      const drawer = await openDrawer();
      const row = within(drawer).getByRole("button", { name: /^Milk/ });
      await userEvent.click(row);
      const edit = await screen.findByRole("dialog", { name: "Edit item" });
      await userEvent.clear(within(edit).getByLabelText("Name"));
      await userEvent.type(within(edit).getByLabelText("Name"), "Oat milk");
      await userEvent.click(within(edit).getByRole("button", { name: "Save" }));

      await waitFor(() => {
        expect(patches).toEqual([
          expect.objectContaining({ name: "Oat milk" }),
        ]);
      });
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "Edit item" })).toBeNull();
      });
      expect(screen.getByRole("dialog", { name: "Cart" })).toBeVisible();
      expect(
        await within(drawer).findByRole("button", { name: /^Oat milk/ }),
      ).toBeVisible();
      await waitFor(() => {
        expect(
          within(drawer).getByRole("button", { name: /^Oat milk/ }),
        ).toHaveFocus();
      });
    });

    it("↶ puts the item back and opens no edit", async () => {
      const { patches } = mount(checked);
      const drawer = await openDrawer();
      await userEvent.click(
        within(drawer).getByRole("button", { name: "Put Milk back" }),
      );
      await waitFor(() => {
        expect(patches).toEqual([{ checked: false }]);
      });
      expect(screen.queryByRole("dialog", { name: "Edit item" })).toBeNull();
    });

    it("Esc closes only the edit", async () => {
      mount(checked);
      const drawer = await openDrawer();
      await userEvent.click(
        within(drawer).getByRole("button", { name: /^Milk/ }),
      );
      await screen.findByRole("dialog", { name: "Edit item" });
      await userEvent.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "Edit item" })).toBeNull();
      });
      expect(screen.getByRole("dialog", { name: "Cart" })).toBeVisible();
    });

    it("the focus returns to the row after Esc and Cancel, with the ring only after a keyboard opening", async () => {
      mount(checked);
      const focus = vi.spyOn(HTMLElement.prototype, "focus");
      const drawer = await openDrawer();
      const row = () => within(drawer).getByRole("button", { name: /^Milk/ });
      const closeBy = async (close: () => Promise<unknown>) => {
        await screen.findByRole("dialog", { name: "Edit item" });
        focus.mockClear();
        await close();
        await waitFor(() => {
          expect(
            screen.queryByRole("dialog", { name: "Edit item" }),
          ).toBeNull();
        });
        await waitFor(() => {
          expect(row()).toHaveFocus();
        });
      };

      await userEvent.click(row());
      await closeBy(() => userEvent.keyboard("{Escape}"));
      expect(focus).toHaveBeenLastCalledWith({ focusVisible: false });

      row().focus();
      await userEvent.keyboard("{Enter}");
      await closeBy(() =>
        userEvent.click(screen.getByRole("button", { name: "Cancel" })),
      );
      expect(focus).toHaveBeenLastCalledWith({ focusVisible: true });
    });

    it("removing returns to the drawer, tells the page for Undo and keeps the focus inside the drawer", async () => {
      const { onRemoved, deletes } = mount([checked[0] ?? bananas, milk]);
      const drawer = await openDrawer();
      await userEvent.click(
        within(drawer).getByRole("button", { name: /^Bananas/ }),
      );
      await userEvent.click(
        await screen.findByRole("button", { name: "Remove item" }),
      );

      expect(onRemoved).toHaveBeenCalledWith(checked[0]);
      await waitFor(() => {
        expect(deletes).toEqual([bananas.id]);
      });
      await waitFor(() => {
        expect(screen.queryByRole("dialog", { name: "Edit item" })).toBeNull();
      });
      expect(screen.getByRole("dialog", { name: "Cart" })).toBeVisible();
      await waitFor(() => {
        expect(within(drawer).getByRole("list")).toHaveFocus();
      });
    });
  });

  it("ORD-1.6: ✕ closes the haul drawer", async () => {
    setup([{ ...bananas, checkedAt: at(1) }]);
    await userEvent.click(screen.getByRole("button", { name: /Cart/ }));
    const dialog = await screen.findByRole("dialog", { name: "Cart" });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Close" }),
    );

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("ORD-1.6: closing the drawer after its only item was removed puts the focus on the add field", async () => {
    render(<input data-add-bar aria-label="Add an item" />);
    mount([{ ...bananas, checkedAt: at(1) }]);
    await userEvent.click(screen.getByRole("button", { name: /Cart/ }));
    const dialog = await screen.findByRole("dialog", { name: "Cart" });
    await userEvent.click(
      within(dialog).getByRole("button", { name: /^Bananas/ }),
    );
    await userEvent.click(
      await screen.findByRole("button", { name: "Remove item" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog", { name: "Edit item" })).toBeNull();
    });

    await userEvent.click(
      within(dialog).getByRole("button", { name: "Close" }),
    );

    await waitFor(() => {
      expect(screen.getByLabelText("Add an item")).toHaveFocus();
    });
  });

  it("APR-2.2: the drawer's ↶ is after the name by default and before it with Left", async () => {
    setup([{ ...bananas, checkedAt: at(1) }]);
    const undoIsFirst = async () => {
      await userEvent.click(screen.getByRole("button", { name: /Cart/ }));
      const dialog = await screen.findByRole("dialog", { name: "Cart" });
      const row = within(dialog).getByRole("listitem");
      const first = row.firstElementChild;
      await userEvent.keyboard("{Escape}");
      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      return first?.getAttribute("aria-label") === "Put Bananas back";
    };
    expect(await undoIsFirst()).toBe(false);
    act(() => {
      storeHandedness("left");
    });
    expect(await undoIsFirst()).toBe(true);
  });

  it("ORD-1.3, ORD-1.6, ORD-1.10: chips that do not fit become +N more, which opens the drawer", async () => {
    // Every chip and the +N more button measure 40 px in a row of 100 px.
    vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(40);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(100);
    setup([
      { ...bananas, checkedAt: at(1) },
      { ...milk, checkedAt: at(2) },
      { ...bread, checkedAt: at(3) },
    ]);
    expect(
      screen.getAllByRole("button", { name: /^Put .* back$/ }),
    ).toHaveLength(1);
    await userEvent.click(
      screen.getByRole("button", { name: "Show all 3 items in the cart" }),
    );
    expect(await screen.findByRole("dialog", { name: "Cart" })).toBeVisible();
  });

  it("ORD-1.8: the folded line opens the drawer", async () => {
    setup([bananas, { ...milk, checkedAt: at(1) }], true);

    await userEvent.click(screen.getByText("Cart · 1 of 2 items"));

    expect(await screen.findByRole("dialog", { name: "Cart" })).toBeVisible();
  });

  describe("ORD-1.6: dragging the handle up opens the drawer", () => {
    const handle = () => screen.getByRole("button", { name: /Cart/ });
    const drag = (from: number, to: number, type = "pointerup") => {
      fireEvent.pointerDown(handle(), { clientY: from });
      fireEvent(window, new PointerEvent(type, { clientY: to }));
    };
    const drawer = () => screen.queryByRole("dialog", { name: "Cart" });

    it("opens past 24 px, and not at 24 px or less, or downwards", async () => {
      setup([{ ...bananas, checkedAt: at(1) }]);

      drag(100, 76);
      expect(drawer()).toBeNull();
      drag(100, 130);
      expect(drawer()).toBeNull();
      drag(100, 75);
      expect(await screen.findByRole("dialog", { name: "Cart" })).toBeVisible();
    });

    it("a cancelled pointer opens nothing, and a drag that ended is not heard again", () => {
      setup([{ ...bananas, checkedAt: at(1) }]);

      drag(100, 10, "pointercancel");
      expect(drawer()).toBeNull();
      fireEvent(window, new PointerEvent("pointerup", { clientY: 0 }));
      expect(drawer()).toBeNull();
      drag(100, 90);
      fireEvent(window, new PointerEvent("pointercancel", { clientY: 0 }));
      fireEvent(window, new PointerEvent("pointerup", { clientY: 0 }));
      expect(drawer()).toBeNull();
    });
  });

  it("ORD-1.6: the drawer says the quantity with its unit, the price, and nothing for what an item lacks", async () => {
    setup([
      {
        ...bananas,
        checkedAt: at(1),
        quantity: 2000,
        unitId: "u3",
        price: 150,
      },
      { ...milk, checkedAt: at(2), quantity: 3000 },
      { ...bread, checkedAt: at(3) },
    ]);
    await userEvent.click(screen.getByRole("button", { name: /Cart/ }));
    const dialog = await screen.findByRole("dialog", { name: "Cart" });
    const rows = within(dialog).getAllByRole("listitem");
    const detail = (row: HTMLElement) =>
      row.querySelector("span.text-sm") as HTMLElement;

    // Newest first: Bread, Milk, Bananas.
    expect(detail(rows[0] as HTMLElement).children).toHaveLength(0);
    expect(detail(rows[1] as HTMLElement).textContent).toBe("3");
    expect(detail(rows[2] as HTMLElement).textContent).toBe("2 kg€3.00");
    expect(
      within(rows[2] as HTMLElement).getByText("€3.00"),
    ).toBeInTheDocument();
  });

  it("UNT-1.3: the drawer shows a label where the unit is gone", async () => {
    setup([
      {
        ...bananas,
        checkedAt: at(1),
        quantity: 2000,
        unitLabel: "pack",
      },
    ]);
    await userEvent.click(screen.getByRole("button", { name: /Cart/ }));
    const dialog = await screen.findByRole("dialog", { name: "Cart" });
    expect(within(dialog).getByText("2 pack")).toBeInTheDocument();
  });

  it("ORD-1.5: the bar's fill is the share of items checked", () => {
    setup([{ ...bananas, checkedAt: at(1) }, milk, bread, caviar]);

    const bar = screen.getByRole("progressbar", { name: "Cart" });
    expect(bar.firstElementChild).toHaveStyle({ width: "25%" });
  });

  it("ORD-1.4: a chip animates in only when it is new to the tray", async () => {
    const { client } = mount([{ ...bananas, checkedAt: at(1) }]);
    const chip = (name: string) =>
      screen.getByRole("button", { name: `Put ${name} back` });
    expect(chip("Bananas")).not.toHaveClass("motion-safe:animate-chip-in");

    act(() => {
      client.setQueryData(
        ["lists", listId],
        listWith(
          { ...bananas, checkedAt: at(1) },
          { ...milk, checkedAt: at(2) },
        ),
      );
    });

    await waitFor(() => {
      expect(chip("Milk")).toHaveClass("motion-safe:animate-chip-in");
    });
    expect(chip("Bananas")).not.toHaveClass("motion-safe:animate-chip-in");
  });

  describe("ORD-1.3: the chips that fit follow the tray's width", () => {
    // A chip is as wide as its text, 10 px a letter, in a row of 200 px.
    function fitting() {
      vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockImplementation(
        function (this: HTMLElement) {
          return this.textContent.length * 10;
        },
      );
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
        200,
      );
    }

    it("shows no +N more when everything fits, and counts the rest when not", () => {
      fitting();
      setup([
        { ...bananas, checkedAt: at(1) },
        { ...bread, checkedAt: at(2) },
      ]);
      expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();
      cleanup();

      // Three chips of 140 to 170 px, with 300 px: one fits, with the button.
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
        300,
      );
      setup([
        { ...bananas, checkedAt: at(1), name: "Bananas from afar" },
        { ...bread, checkedAt: at(2), name: "Bread from afar" },
        { ...milk, checkedAt: at(3), name: "Milk from afar" },
      ]);
      expect(
        screen.getByRole("button", { name: "Show all 3 items in the cart" }),
      ).toHaveTextContent("+2 more");
      expect(
        screen.getAllByRole("button", { name: /^Put .* back$/ }),
      ).toHaveLength(1);
    });

    it("measures again when an item's name or price changes", async () => {
      fitting();
      const { client } = mount([
        { ...bananas, checkedAt: at(1), name: "Bananas" },
        { ...bread, checkedAt: at(2), name: "Bread" },
      ]);
      expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();

      act(() => {
        client.setQueryData(
          ["lists", listId],
          listWith(
            { ...bananas, checkedAt: at(1), name: "Bananas of every colour" },
            { ...bread, checkedAt: at(2), name: "Bread" },
          ),
        );
      });

      expect(
        await screen.findByRole("button", { name: /Show all 2/ }),
      ).toBeInTheDocument();
    });

    it("measures again when the row resizes, and stops when the haul goes", () => {
      fitting();
      const observers: {
        callback: () => void;
        observe: ReturnType<typeof vi.fn>;
        disconnect: ReturnType<typeof vi.fn>;
      }[] = [];
      vi.stubGlobal(
        "ResizeObserver",
        class {
          observe = vi.fn();
          disconnect = vi.fn();
          constructor(callback: () => void) {
            observers.push({
              callback,
              observe: this.observe,
              disconnect: this.disconnect,
            });
          }
        },
      );
      setup([
        { ...bananas, checkedAt: at(1), name: "Bananas from afar" },
        { ...bread, checkedAt: at(2), name: "Bread from afar" },
      ]);
      const [watching] = observers;
      expect(watching?.observe).toHaveBeenCalledTimes(1);
      expect(screen.getByRole("button", { name: /Show all 2/ })).toBeVisible();

      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(
        1000,
      );
      act(() => {
        watching?.callback();
      });
      expect(screen.queryByRole("button", { name: /Show all/ })).toBeNull();

      cleanup();
      expect(watching?.disconnect).toHaveBeenCalledTimes(1);
    });
  });
});

describe("Haul: amounts and Put all back", () => {
  const priced = (item: ListItem, price: number | null, minute?: number) => ({
    ...item,
    price,
    checkedAt: minute === undefined ? null : at(minute),
  });

  it("ITM-8.1, ITM-8.5, ORD-1.5: the header says what is in the haul and of what, the bar's line what is to go", () => {
    setup([priced(bananas, 500, 1), priced(milk, 300), priced(bread, null)]);
    const header = screen.getByRole("button", { name: /^Cart/ });
    expect(header).toHaveTextContent("€5.00");
    expect(header).toHaveTextContent("of €8.00");
    expect(header).toHaveTextContent("1 item has no price");
    expect(screen.getByText("1 of 3 items")).toBeVisible();
    expect(screen.getByText("€3.00 to go")).toBeVisible();
  });

  it("ITM-8.5: the no-price line counts 3 items, and is absent when all have a price", () => {
    setup([
      priced(bananas, 500, 1),
      priced(milk, null),
      priced(bread, null),
      priced(caviar, null),
    ]);
    expect(screen.getByText("3 items have no price")).toBeVisible();
    cleanup();
    setup([priced(bananas, 500, 1), priced(milk, 300)]);
    expect(screen.queryByText(/no price/)).toBeNull();
  });

  it("ITM-8.3: with no price on the list no money shows, the no-price line included", () => {
    setup([priced(bananas, null, 1), priced(milk, null)]);
    expect(screen.getByText("1 of 2 items")).toBeVisible();
    expect(screen.queryByText(/€|to go|no price/)).toBeNull();
  });

  it("ITM-8.1, ORD-1.8: the folded line carries the amount", () => {
    setup([priced(bananas, 500, 1), priced(milk, 300)], true);
    expect(screen.getByRole("button", { name: "Cart · €5.00" })).toBeVisible();
  });

  it("ITM-8.5: the drawer says it too", async () => {
    setup([priced(bananas, 500, 1), priced(milk, 300), priced(bread, null)]);
    await userEvent.click(screen.getByRole("button", { name: /^Cart/ }));
    const dialog = await screen.findByRole("dialog", { name: "Cart" });
    expect(within(dialog).getByText("1 item has no price")).toBeVisible();
    expect(within(dialog).getByText("€3.00 to go")).toBeVisible();
  });

  describe("LST-5.1, LST-5.2: Put all back", () => {
    const former = [at(1), at(2), at(3)];
    const checked = () => [
      { ...bananas, checkedAt: former[0] as string },
      { ...milk, checkedAt: former[1] as string },
      { ...bread, checkedAt: former[2] as string },
    ];

    function batchSetup(items: ListItem[], status = 200) {
      const batches: { items: { id: string; checkedAt: string | null }[] }[] =
        [];
      server.use(
        http.patch(`/api/lists/${listId}/items`, async ({ request }) => {
          const body = (await request.json()) as (typeof batches)[number];
          batches.push(body);
          if (status !== 200) return new HttpResponse(null, { status });
          return HttpResponse.json({
            items: body.items.map((one) => ({
              ...items.find((i) => i.id === one.id),
              checkedAt: one.checkedAt,
            })),
          });
        }),
      );
      const view = mount(items);
      return { batches, ...view };
    }

    async function putAllBack() {
      await userEvent.click(screen.getByRole("button", { name: /^Cart/ }));
      const dialog = await screen.findByRole("dialog", { name: "Cart" });
      await userEvent.click(
        within(dialog).getByRole("button", { name: "Put all back" }),
      );
    }

    it("sends one request, closes the drawer and says how many came back", async () => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      const { batches } = batchSetup(checked());
      await putAllBack();

      await waitFor(() => {
        expect(screen.queryByRole("dialog")).toBeNull();
      });
      expect(batches).toEqual([
        {
          items: checked()
            .reverse() // the haul is newest first
            .map((item) => ({ id: item.id, checkedAt: null })),
        },
      ]);
      const toast = shown.mock.calls[0]?.[0];
      expect(toast?.description).toBe("3 items put back");
      expect(toast?.actionProps?.children).toBe("Undo");
      expect(
        await screen.findByRole("checkbox", { name: "Milk" }),
      ).toBeInTheDocument();
    });

    it("Undo sends only those items' former times, so an item checked meanwhile stays in the haul", async () => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      const later = { ...caviar, checkedAt: null };
      const { batches } = batchSetup([...checked(), later]);
      await putAllBack();
      await screen.findByRole("checkbox", { name: "Milk" });

      // Checked between the two.
      await userEvent.click(screen.getByRole("checkbox", { name: later.name }));
      await waitFor(() => {
        expect(
          screen.getByRole("button", { name: `Put ${later.name} back` }),
        ).toBeInTheDocument();
      });

      const toast = shown.mock.calls[0]?.[0];
      act(() => {
        toast?.actionProps?.onClick?.({} as never);
      });
      await waitFor(() => {
        expect(batches).toHaveLength(2);
      });
      expect(batches[1]).toEqual({
        items: checked()
          .reverse()
          .map((item) => ({ id: item.id, checkedAt: item.checkedAt })),
      });
      expect(
        await screen.findByRole("button", { name: "Put Milk back" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: `Put ${later.name} back` }),
      ).toBeInTheDocument();
    });

    it("Undo leaves out an item removed meanwhile and brings the others back, with no error toast", async () => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      const { batches, client } = batchSetup(checked());
      await putAllBack();
      await screen.findByRole("checkbox", { name: "Milk" });
      await waitFor(() => {
        expect(batches).toHaveLength(1);
      });

      // Removed on another device; the list's cache no longer holds it.
      act(() => {
        client.setQueryData(["lists", listId], (list: ListWithItems) => ({
          ...list,
          items: list.items.filter((item) => item.id !== milk.id),
        }));
      });
      act(() => {
        shown.mock.calls[0]?.[0].actionProps?.onClick?.({} as never);
      });
      await waitFor(() => {
        expect(batches).toHaveLength(2);
      });
      expect(batches[1]?.items.map((one) => one.id).sort()).toEqual(
        [bananas.id, bread.id].sort(),
      );
      expect(
        await screen.findByRole("button", { name: "Put Bananas back" }),
      ).toBeInTheDocument();
      expect(shown.mock.calls.map(([t]) => t.description)).not.toContain(
        "Undo wasn't saved. Check your connection and try again.",
      );
    });

    describe("while the answer is on its way", () => {
      // The first request is held until `release`; later ones answer at once.
      function slow(items: ListItem[], status = 200) {
        const batches: { items: { id: string; checkedAt: string | null }[] }[] =
          [];
        let release = () => {};
        const held = new Promise<void>((resolve) => {
          release = resolve;
        });
        server.use(
          http.patch(`/api/lists/${listId}/items`, async ({ request }) => {
            const body = (await request.json()) as (typeof batches)[number];
            batches.push(body);
            if (batches.length === 1) await held;
            if (status !== 200 && batches.length === 1)
              return new HttpResponse(null, { status });
            return HttpResponse.json({
              items: body.items.map((one) => ({
                ...items.find((i) => i.id === one.id),
                checkedAt: one.checkedAt,
              })),
            });
          }),
        );
        return { batches, release, ...mount(items) };
      }

      it("the items have left the haul and are in the cards at the tap", async () => {
        const { release } = slow(checked());
        await putAllBack();

        expect(
          await screen.findByRole("checkbox", { name: "Milk" }),
        ).toBeInTheDocument();
        expect(screen.getByText("0 of 3 items")).toBeVisible();
        release();
      });

      it("a refusal puts the items back in the haul and shows the error toast", async () => {
        const shown = vi.spyOn(toasts.toastManager, "add");
        const { release } = slow(checked(), 500);
        await putAllBack();
        await screen.findByRole("checkbox", { name: "Milk" });
        release();

        expect(
          await screen.findByRole("button", { name: "Put Milk back" }),
        ).toBeInTheDocument();
        expect(screen.queryByRole("checkbox", { name: "Milk" })).toBeNull();
        expect(shown.mock.calls.map(([t]) => t.description)).toContain(
          "Put all back wasn't saved. Check your connection and try again.",
        );
      });

      it("an Undo tapped meanwhile is sent after the first request", async () => {
        const shown = vi.spyOn(toasts.toastManager, "add");
        const { batches, release } = slow(checked());
        await putAllBack();
        await screen.findByRole("checkbox", { name: "Milk" });

        act(() => {
          shown.mock.calls[0]?.[0].actionProps?.onClick?.({} as never);
        });
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(batches).toHaveLength(1);

        release();
        await waitFor(() => {
          expect(batches).toHaveLength(2);
        });
        expect(batches[1]?.items.map((one) => one.checkedAt)).toEqual(
          checked()
            .reverse()
            .map((item) => item.checkedAt),
        );
        expect(
          await screen.findByRole("button", { name: "Put Milk back" }),
        ).toBeInTheDocument();
      });
    });

    it("is disabled offline", async () => {
      batchSetup(checked());
      await userEvent.click(screen.getByRole("button", { name: /^Cart/ }));
      const dialog = await screen.findByRole("dialog", { name: "Cart" });
      act(() => {
        onlineManager.setOnline(false);
      });
      try {
        expect(
          within(dialog).getByRole("button", { name: "Put all back" }),
        ).toBeDisabled();
      } finally {
        onlineManager.setOnline(true);
      }
    });

    it("a refusal shows the error toast and takes the offer away", async () => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      const closed = vi.spyOn(toasts.toastManager, "close");
      batchSetup(checked(), 500);
      await putAllBack();

      await waitFor(() => {
        expect(shown.mock.calls.map(([t]) => t.description)).toContain(
          "Put all back wasn't saved. Check your connection and try again.",
        );
      });
      expect(closed).toHaveBeenCalled();
    });
  });
});
