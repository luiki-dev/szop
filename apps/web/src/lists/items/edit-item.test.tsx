// What is tested: the Edit item form, and the focus after it closes.
//
// Cases:
// - EditItem:
//   - ITM-6.1: every field is edited and saved
//   - ITM-6.1: the Category field opens the picker, and picking saves the
//     category (phone and desktop)
//   - APP-6.1: the fields come in order, each with its label, and none has the
//     focus
//   - an empty name marks the field and ties the error to it
//   - ITM-6.1: + on an empty quantity gives 1, and − is disabled at 1
//   - ITM-6.1: + is disabled at the largest quantity, and ArrowUp and ArrowDown
//     step like + and −
//   - ITM-5.1: the line total shows under the price
//   - ITM-5.1: with no quantity the line is the price alone, and with no price
//     or a bad number there is none
//   - APP-6.2: the quantity and price errors are tied to their fields, and a
//     valid field is not marked
//   - ITM-6.1: a quantity of exactly 1 cannot be lowered, and only the arrow
//     keys step
//   - ITM-6.1: the category field names the category, or says No category in
//     italics
//   - ITM-6.1: on a phone the edit is a bottom sheet, and on a desktop a dialog
//   - ITM-6.1: on a desktop the picker takes the dialog's place, and Back
//     brings the fields back to the Category field
//   - ITM-6.1: on a phone the fields stay in place under the picker's sheet,
//     with the title and ✕
//   - LIM-2.2: the name and note take no character past 100 and 500
//   - APP-6.2: an error shows on leaving the field and on Save, and nothing is
//     sent
//   - ITM-6.3: Cancel, ✕ and Esc close without saving
//   - Remove item is a red text action below Save and Cancel
//   - APP-3.2: Remove takes the item off without asking
//   - ITM-6.1: on a desktop it is a dialog with the same fields
// - EditItem, the focus after closing (#415):
//   - ITM-6.3: Cancel gives the focus back to the item, with the ring only for
//     a keyboard opening
//   - ITM-6.3: a focus lost in the frame after closing is given back to the
//     item
//   - ITM-6.3: after a pointer opening the item gets the focus without the ring
//   - ITM-6.3: Remove leaves the focus on the add bar after a keyboard opening,
//     on the page after a pointer one
//   - ITM-6.3: with the opener gone, the focus goes to the item's new row, also
//     when it is drawn a frame later
//   - ITM-6.3: a desktop dialog gives the focus back the same way

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ListItem } from "@szop/shared";
import { bananas, listId, listWith } from "../../test/items.ts";
import { smallCatalog } from "../../test/catalog.ts";
import { stubMatchMedia } from "../../test/match-media.ts";
import { server } from "../../test/server.ts";
import { desktopQuery } from "../../shell/use-media-query.ts";
import { EditItem } from "./edit-item.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(item: ListItem = bananas, desktop = false) {
  stubMatchMedia({ [desktopQuery]: desktop });
  const patches: Record<string, unknown>[] = [];
  const deletes: string[] = [];
  server.use(
    http.patch(`/api/lists/${listId}/items/${item.id}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      patches.push(body);
      return HttpResponse.json({ ...item, ...body });
    }),
    http.delete(`/api/lists/${listId}/items/${item.id}`, () => {
      deletes.push(item.id);
      return new HttpResponse(null, { status: 204 });
    }),
  );
  const client = new QueryClient();
  client.setQueryData(["lists", listId], listWith(item));
  const onOpenChange = vi.fn();
  const onRemoved = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <EditItem
        listId={listId}
        item={item}
        open
        opener={document.body}
        ringOnClose={false}
        onOpenChange={onOpenChange}
        onRemoved={onRemoved}
        units={smallCatalog.units}
        catalog={smallCatalog}
      />
    </QueryClientProvider>,
  );
  return { patches, deletes, onOpenChange, onRemoved };
}

const six = { ...bananas, quantity: 6000, price: 33, unitId: "u1" };

describe("EditItem", () => {
  it("ITM-6.1: every field is edited and saved", async () => {
    const { patches, onOpenChange } = setup();

    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "Apples");
    await userEvent.type(screen.getByLabelText("Quantity"), "1,5");
    await userEvent.selectOptions(screen.getByLabelText("Unit"), "kg");
    await userEvent.type(screen.getByLabelText("Price per unit"), "0.33");
    await userEvent.type(screen.getByLabelText("Note"), "ripe");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(patches).toEqual([
        {
          name: "Apples",
          quantity: 1500,
          unitId: "u3",
          price: 33,
          categoryId: null,
          note: "ripe",
        },
      ]);
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it.each([false, true])(
    "ITM-6.1: the Category field opens the picker, and picking saves the category (desktop %s)",
    async (desktop) => {
      const { patches } = setup(bananas, desktop);
      await userEvent.click(screen.getByRole("button", { name: /^Category/ }));
      await userEvent.click(
        screen.getByRole("button", { name: "Dairy & eggs, subcategories" }),
      );
      await userEvent.click(screen.getByRole("radio", { name: "Cheese" }));

      const field = screen.getByRole("button", { name: /^Category/ });
      await waitFor(() => {
        expect(field).toHaveFocus();
      });
      expect(field).toHaveTextContent("Cheese");
      await userEvent.click(screen.getByRole("button", { name: "Save" }));
      await waitFor(() => {
        expect(patches[0]).toMatchObject({ categoryId: "c4" });
      });
    },
  );

  it("APP-6.1: the fields come in order, each with its label, and none has the focus", async () => {
    setup();

    await screen.findByRole("heading", { name: "Edit item" });
    const labels = [
      "Name",
      "Quantity",
      "Unit",
      "Price per unit",
      "Category",
      "Note",
    ];
    const places = labels.map((label) =>
      screen.getByText(label, { selector: "label, span" }),
    );
    places.reduce((before, place) => {
      expect(
        before.compareDocumentPosition(place) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      return place;
    });
    expect(screen.getByLabelText("Name")).not.toHaveFocus();
    // Not even the ✕: nothing in the sheet takes the focus when it opens.
    expect(screen.getByRole("button", { name: "Close" })).not.toHaveFocus();
    expect(document.body.contains(document.activeElement)).toBe(true);
    expect(
      ["INPUT", "TEXTAREA", "SELECT"].includes(
        document.activeElement?.tagName ?? "",
      ),
    ).toBe(false);
    expect(screen.getByRole("option", { name: "No unit" })).toBeInTheDocument();
  });

  it("an empty name marks the field and ties the error to it", async () => {
    setup();

    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const name = await screen.findByLabelText("Name");
    expect(name).toHaveAttribute("aria-invalid", "true");
    const error = screen.getByRole("alert");
    expect(error.id).toBe(name.getAttribute("aria-describedby"));
    expect(error).toHaveTextContent(/\S/);
  });

  it("ITM-6.1: + on an empty quantity gives 1, and − is disabled at 1", async () => {
    setup();
    const minus = screen.getByRole("button", { name: "Decrease quantity" });
    expect(minus).toBeDisabled();

    await userEvent.click(
      screen.getByRole("button", { name: "Increase quantity" }),
    );
    expect(screen.getByLabelText("Quantity")).toHaveValue("1");
    expect(minus).toBeDisabled();

    await userEvent.click(
      screen.getByRole("button", { name: "Increase quantity" }),
    );
    expect(screen.getByLabelText("Quantity")).toHaveValue("2");
    await userEvent.click(minus);
    expect(screen.getByLabelText("Quantity")).toHaveValue("1");
  });

  it("ITM-6.1: + is disabled at the largest quantity, and ArrowUp and ArrowDown step like + and −", async () => {
    setup(six);
    const quantity = screen.getByLabelText("Quantity");
    await userEvent.type(quantity, "{ArrowUp}");
    expect(quantity).toHaveValue("7");
    await userEvent.type(quantity, "{ArrowDown}{ArrowDown}");
    expect(quantity).toHaveValue("5");

    await userEvent.clear(quantity);
    await userEvent.type(quantity, "9999");
    const plus = screen.getByRole("button", { name: "Increase quantity" });
    expect(plus).toBeDisabled();
    await userEvent.type(quantity, "{ArrowUp}");
    expect(quantity).toHaveValue("9999");
    await userEvent.type(quantity, "{ArrowDown}");
    expect(quantity).toHaveValue("9998");
    expect(plus).toBeEnabled();
  });

  it("ITM-5.1: the line total shows under the price", () => {
    setup(six);
    expect(screen.getByText("6 × €0.33 = €1.98")).toBeInTheDocument();
  });

  it("ITM-5.1: with no quantity the line is the price alone, and with no price or a bad number there is none", async () => {
    setup({ ...six, quantity: null });
    expect(screen.getByText("€0.33 = €0.33")).toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Quantity"), "x");
    expect(screen.queryByText(/=/)).toBeNull();
    await userEvent.clear(screen.getByLabelText("Quantity"));
    expect(screen.getByText("€0.33 = €0.33")).toBeInTheDocument();

    await userEvent.clear(screen.getByLabelText("Price per unit"));
    expect(screen.queryByText(/=/)).toBeNull();
    await userEvent.type(screen.getByLabelText("Price per unit"), "x");
    expect(screen.queryByText(/=/)).toBeNull();
  });

  it("APP-6.2: the quantity and price errors are tied to their fields, and a valid field is not marked", async () => {
    setup();
    const quantity = screen.getByLabelText("Quantity");
    const price = screen.getByLabelText("Price per unit");
    expect(quantity).toHaveAttribute("aria-invalid", "false");
    expect(quantity).not.toHaveAttribute("aria-describedby");
    expect(price).toHaveAttribute("aria-invalid", "false");
    expect(price).not.toHaveAttribute("aria-describedby");

    await userEvent.type(quantity, "x");
    await userEvent.type(price, "x");
    await userEvent.tab();

    expect(quantity).toHaveAttribute("aria-invalid", "true");
    expect(quantity.getAttribute("aria-describedby")).toBe(
      screen.getAllByRole("alert")[0]?.id,
    );
    expect(price).toHaveAttribute("aria-invalid", "true");
    expect(price.getAttribute("aria-describedby")).toBe(
      screen.getAllByRole("alert")[1]?.id,
    );
    expect(screen.getAllByRole("alert").map((a) => a.id)).toEqual([
      "edit-quantity-error",
      "edit-price-error",
    ]);
    // A bad quantity cannot be stepped.
    expect(
      screen.getByRole("button", { name: "Increase quantity" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Decrease quantity" }),
    ).toBeDisabled();
    expect(fireEvent.keyDown(quantity, { key: "ArrowUp" })).toBe(false);
    expect(quantity).toHaveValue("x");
  });

  it("ITM-6.1: a quantity of exactly 1 cannot be lowered, and only the arrow keys step", () => {
    setup({ ...bananas, quantity: 1000 });
    const quantity = screen.getByLabelText("Quantity");
    expect(
      screen.getByRole("button", { name: "Decrease quantity" }),
    ).toBeDisabled();
    expect(fireEvent.keyDown(quantity, { key: "ArrowDown" })).toBe(false);
    expect(quantity).toHaveValue("1");
    // Another key is not caught.
    expect(fireEvent.keyDown(quantity, { key: "a" })).toBe(true);
  });

  it("ITM-6.1: the category field names the category, or says No category in italics", () => {
    setup({ ...bananas, categoryId: "c5" });
    expect(screen.getByText("Bakery")).not.toHaveClass("italic");
    cleanup();

    setup();
    expect(screen.getByText("No category")).toHaveClass("italic");
  });

  it("ITM-6.1: on a phone the edit is a bottom sheet, and on a desktop a dialog", () => {
    setup();
    expect(
      document.querySelector('[data-slot="sheet-content"]'),
    ).toBeInTheDocument();
    cleanup();

    setup(bananas, true);
    expect(document.querySelector('[data-slot="sheet-content"]')).toBeNull();
    expect(screen.getByRole("dialog", { name: "Edit item" })).toBeVisible();
    // Nothing but the form's own words: a comment must not leak into the page.
    expect(screen.getByRole("dialog").textContent).not.toMatch(/Stryker|\/\//);
  });

  it("ITM-6.1: on a desktop the picker takes the dialog's place, and Back brings the fields back to the Category field", async () => {
    setup(bananas, true);
    const dialog = screen.getByRole("dialog", { name: "Edit item" });
    expect(dialog).not.toHaveClass("h-sheet-tall");
    expect(screen.getByRole("heading", { name: "Edit item" })).not.toHaveClass(
      "sr-only",
    );
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    expect(document.activeElement).not.toBe(
      screen.getByRole("button", { name: /^Category/ }),
    );

    await userEvent.click(screen.getByRole("button", { name: /^Category/ }));

    expect(dialog).toHaveClass("h-sheet-tall");
    expect(screen.getByRole("heading", { name: "Edit item" })).toHaveClass(
      "sr-only",
    );
    expect(screen.queryByRole("button", { name: "Close" })).toBeNull();
    expect(screen.getByLabelText("Name").closest("form")).toHaveClass("hidden");

    await userEvent.click(screen.getByRole("button", { name: "Back" }));

    expect(screen.getByLabelText("Name").closest("form")).not.toHaveClass(
      "hidden",
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^Category/ })).toHaveFocus();
    });
    expect(screen.queryByRole("radiogroup")).toBeNull();
  });

  it("ITM-6.1: on a phone the fields stay in place under the picker's sheet, with the title and ✕", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: /^Category/ }));

    expect(screen.getByLabelText("Name").closest("form")).not.toHaveClass(
      "hidden",
    );
    expect(
      screen.getByRole("heading", { name: "Edit item", hidden: true }),
    ).not.toHaveClass("sr-only");
    expect(screen.getByRole("radiogroup")).toBeInTheDocument();
  });

  it("LIM-2.2: the name and note take no character past 100 and 500", async () => {
    setup();
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "a".repeat(101));
    expect(screen.getByLabelText("Name")).toHaveValue("a".repeat(100));
    await userEvent.click(screen.getByLabelText("Note"));
    await userEvent.paste("b".repeat(501));
    expect(screen.getByLabelText("Note")).toHaveValue("b".repeat(500));
  });

  it("APP-6.2: an error shows on leaving the field and on Save, and nothing is sent", async () => {
    const { patches, onOpenChange } = setup();

    await userEvent.type(screen.getByLabelText("Price per unit"), "12.345");
    await userEvent.tab();
    expect(
      await screen.findByText("Enter a number, such as 1.5."),
    ).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(await screen.findByText("Enter a name.")).toBeInTheDocument();
    expect(patches).toEqual([]);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("ITM-6.3: Cancel, ✕ and Esc close without saving", async () => {
    const { patches, onOpenChange } = setup();
    await userEvent.type(screen.getByLabelText("Name"), "x");

    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    await userEvent.keyboard("{Escape}");

    expect(onOpenChange).toHaveBeenCalledTimes(3);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(patches).toEqual([]);
  });

  it("Remove item is a red text action below Save and Cancel", () => {
    setup();

    const names = screen
      .getAllByRole("button")
      .map((button) => button.textContent);
    const remove = screen.getByRole("button", { name: "Remove item" });
    expect(remove).toHaveClass("text-destructive", "underline");
    expect(names.indexOf("Remove item")).toBeGreaterThan(
      names.indexOf("Cancel"),
    );
    expect(names.indexOf("Cancel")).toBeGreaterThan(names.indexOf("Save"));
  });

  it("APP-3.2: Remove takes the item off without asking", async () => {
    const { deletes, onRemoved, onOpenChange } = setup();

    await userEvent.click(screen.getByRole("button", { name: "Remove item" }));

    expect(onRemoved).toHaveBeenCalledWith(bananas);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => {
      expect(deletes).toEqual([bananas.id]);
    });
  });

  it("ITM-6.1: on a desktop it is a dialog with the same fields", () => {
    setup(bananas, true);
    expect(
      screen.getByRole("dialog", { name: "Edit item" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveValue("Bananas");
  });
});

describe("EditItem, the focus after closing (#415)", () => {
  function Harness({
    opener,
    ringOnClose = false,
  }: {
    opener: HTMLElement;
    ringOnClose?: boolean;
  }) {
    const [open, setOpen] = useState(true);
    const [client] = useState(() => new QueryClient());
    return open ? (
      <QueryClientProvider client={client}>
        <EditItem
          listId={listId}
          item={bananas}
          open
          opener={opener}
          ringOnClose={ringOnClose}
          onOpenChange={(next) => {
            setOpen(next);
          }}
          onRemoved={() => undefined}
          units={smallCatalog.units}
          catalog={smallCatalog}
        />
      </QueryClientProvider>
    ) : null;
  }

  // The page behind the sheet: the row's button, an add bar and the main area.
  function page() {
    const row = document.createElement("button");
    row.dataset["itemId"] = bananas.id;
    const bar = document.createElement("input");
    bar.dataset["addBar"] = "";
    const main = document.createElement("main");
    main.tabIndex = -1;
    document.body.append(row, bar, main);
    return { row, bar, main };
  }

  beforeEach(() => {
    server.use(
      http.delete(
        `/api/lists/${listId}/items/${bananas.id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
  });

  afterEach(async () => {
    // A frame callback of this test must not find the next test's rows.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    document.body.replaceChildren();
    vi.restoreAllMocks();
  });

  async function cancel() {
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  }

  it("ITM-6.3: Cancel gives the focus back to the item, with the ring only for a keyboard opening", async () => {
    stubMatchMedia({ [desktopQuery]: false });
    const { row } = page();
    const focus = vi.spyOn(row, "focus");
    render(<Harness opener={row} ringOnClose />);

    await cancel();

    expect(row).toHaveFocus();
    expect(focus).toHaveBeenCalledWith({ focusVisible: true });
  });

  it("ITM-6.3: a focus lost in the frame after closing is given back to the item", async () => {
    stubMatchMedia({ [desktopQuery]: false });
    const { row } = page();
    const frames: FrameRequestCallback[] = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((frame) => {
      frames.push(frame);
      return frames.length;
    });
    render(<Harness opener={row} ringOnClose />);

    await cancel();
    expect(row).toHaveFocus();
    // The list is drawn again and the row loses the focus.
    row.blur();
    expect(document.body).toHaveFocus();
    frames.splice(0).forEach((frame) => {
      frame(0);
    });

    expect(row).toHaveFocus();
    // The next test's cleanup waits for real frames.
    vi.restoreAllMocks();
  });

  it("ITM-6.3: after a pointer opening the item gets the focus without the ring", async () => {
    stubMatchMedia({ [desktopQuery]: false });
    const { row } = page();
    const focus = vi.spyOn(row, "focus");
    let focused = 0;
    row.addEventListener("focus", () => {
      focused += 1;
    });
    render(<Harness opener={row} />);

    await cancel();
    // The frame after: the focus is held, so it is not asked again.
    await new Promise((resolve) => requestAnimationFrame(resolve));
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(focused).toBe(1);

    expect(focus).toHaveBeenCalledWith({ focusVisible: false });
  });

  it("ITM-6.3: Remove leaves the focus on the add bar after a keyboard opening, on the page after a pointer one", async () => {
    stubMatchMedia({ [desktopQuery]: false });
    const { row, bar } = page();
    render(<Harness opener={row} ringOnClose />);
    await userEvent.click(screen.getByRole("button", { name: "Remove item" }));
    expect(bar).toHaveFocus();

    document.body.replaceChildren();
    const again = page();
    render(<Harness opener={again.row} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove item" }));
    expect(again.main).toHaveFocus();
  });

  it("ITM-6.3: with the opener gone, the focus goes to the item's new row, also when it is drawn a frame later", async () => {
    stubMatchMedia({ [desktopQuery]: false });
    const gone = document.createElement("button");
    render(<Harness opener={gone} ringOnClose />);

    const row = document.createElement("button");
    row.dataset["itemId"] = bananas.id;
    // Drawn in the next frame, as the list is: this callback is queued before
    // the dialog's own, so the row is there when the dialog looks for it. A
    // test that appended it after `await cancel()` raced that frame.
    const drawn = new Promise((resolve) =>
      requestAnimationFrame(() => {
        document.body.append(row);
        resolve(undefined);
      }),
    );

    await cancel();
    await drawn;

    await waitFor(() => {
      expect(row).toHaveFocus();
    });
  });

  it("ITM-6.3: a desktop dialog gives the focus back the same way", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    const { row } = page();
    render(<Harness opener={row} />);

    await cancel();

    expect(row).toHaveFocus();
  });
});
