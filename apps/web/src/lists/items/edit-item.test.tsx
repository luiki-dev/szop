// What is tested: the Edit item form, and the focus after it closes.
//
// Cases:
// - EditItem:
//   - ITM-6.1: every field is edited and saved
//   - LNG-3.1, LNG-3.3: in Polish the fields open with a comma, and stepping
//     reads and writes it
//   - UNT-1.3: the unit field shows the label until another unit is picked
//   - UNT-1.3: an item with a label offers No unit above it; a save that keeps
//     the label sends no unit, No unit sends none to clear it
//   - UNT-1.3, Review Focus 4: an editor opened with the item's own unit keeps
//     its edits when the save answers 404 for it
//   - #547: a deleted category says so at its field, empties it, reads the
//     catalog again, and a pick takes the message away
//   - #547: a unit and a category deleted: one message at a time, whichever is
//     refused first
//   - #547: a deleted unit or category that the form shows brings no toast
//   - #547: a save without a unit, refused for a deleted category, says so in
//     a toast and reads the catalog again
//   - #547: an item, list or template that is gone closes the form, with a
//     toast
//   - ITM-6.2: a save answering 404 sends no catalog price
//   - a save that sends no unit closes at once, and its catalog price goes
//     only after the item's save succeeded
//   - a save that sends a unit waits with Save busy and Cancel disabled, sends
//     once, and closes after the answer is in the cache
//   - Esc and ✕ do not close the form while a save with a unit waits
//   - ITM-6.1: the Category field opens the picker, and picking saves the
//     category (phone and desktop)
//   - APP-6.1: the fields come in order, each with its label, and none has the
//     focus
//   - APP-6.1: the optional fields say so by name, and Name is required
//   - an empty name marks the field and ties the error to it
//   - ITM-6.1: + on an empty quantity gives 1, and − is disabled at 1
//   - ITM-6.1: + is disabled at the largest quantity, and ArrowUp and ArrowDown
//     step like + and −
//   - ITM-6.5: − and + use the unit's step, also after the unit changes, and
//     ArrowUp and ArrowDown do the same
//   - ITM-6.5: − is disabled when the result is exactly 0
//   - ITM-6.5: + may land exactly on the largest quantity and is disabled one
//     step later
//   - ITM-6.5: an empty quantity in g steps to 100
//   - ITM-6.4: no box for a name that is not in the catalog
//   - ITM-6.4: the box is disabled at first, a price or a unit enables it, the
//     old values disable and untick it, a rename compares with the other
//     product
//   - ITM-6.4: no price shows with its unit, and an unreadable price disables
//     the box with an empty line, which keeps the box's height
//   - ITM-6.2: a tick does not follow a rename to another product that
//     differs too
//   - ITM-6.2: unticked sends no product request; ticked sends the price and
//     unit together
//   - ITM-6.2: the catalog price waits for another change of the same product
//   - ITM-6.2: a failed product save shows its toast with the form closed, and
//     the item's change stays
//   - the line total shows under the price
//   - with no quantity, no price or a bad number the line is empty
//     and keeps its place, and the price's error takes that place
//   - the password managers skip the name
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
//   - ITM-6.3: Remove pressed with the focus still on the item leaves it on the
//     page, also while the item is still drawn
//   - ITM-6.3: with the opener gone, the focus goes to the item's new row, also
//     when it is drawn a frame later
//   - ITM-6.3: a desktop dialog gives the focus back the same way
//   - OP-177: while an error blocks Save it is aria-disabled, and a click
//     moves the focus to the field with the error

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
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
import type { CatalogResponse, ListItem } from "@szop/shared";
import { bananas, listId, listWith, milk } from "../../test/items.ts";
import { smallCatalog } from "../../test/catalog.ts";
import { stubMatchMedia } from "../../test/match-media.ts";
import { server } from "../../test/server.ts";
import { desktopQuery } from "../../shell/use-media-query.ts";
import { Toasts, toastManager } from "../../shell/toasts.tsx";
import { switchLanguage } from "../../i18n/language.ts";
import { EditItem } from "./edit-item.tsx";

afterEach(async () => {
  await switchLanguage("en");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function setup(
  item: ListItem = bananas,
  desktop = false,
  catalog: CatalogResponse = smallCatalog,
) {
  stubMatchMedia({ [desktopQuery]: desktop });
  const patches: Record<string, unknown>[] = [];
  const deletes: string[] = [];
  server.use(
    http.patch(`/api/lists/${listId}/items/${item.id}`, async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      patches.push(body);
      // The fixtures' unit IDs are not UUIDs, which the item's shape refuses, so
      // the echo leaves the unit out; the tests read the request, not the answer.
      return HttpResponse.json({ ...item, ...body, unitId: null });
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
        units={catalog.units}
        catalog={catalog}
        currency={catalog.currency}
      />
    </QueryClientProvider>,
  );
  return { patches, deletes, onOpenChange, onRemoved, client };
}

// Milk costs 1.29 per l in this catalog; "g" has a step of 100 (in thousandths).
const priced = {
  ...smallCatalog,
  units: [...smallCatalog.units, { id: "u4", name: "g", step: 100000 }],
  products: smallCatalog.products.map((p) =>
    p.id === "p3" ? { ...p, price: 129 } : p,
  ),
} satisfies CatalogResponse;
const milkItem: ListItem = { ...milk, unitId: "u2", price: 129 };
const toggle = () =>
  screen.getByRole("checkbox", { name: "Update catalog price" });

const six = { ...bananas, quantity: 6000, price: 33, unitId: "u1" };

describe("EditItem", () => {
  it("ITM-6.1: every field is edited and saved", async () => {
    const { patches, onOpenChange } = setup();

    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "Apples");
    await userEvent.type(screen.getByLabelText("Quantity (optional)"), "1,5");
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "kg",
    );
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "0.33",
    );
    await userEvent.type(screen.getByLabelText("Note (optional)"), "ripe");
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

  it("LNG-3.1, LNG-3.3: in Polish the fields open with a comma, and stepping reads and writes it", async () => {
    await switchLanguage("pl");
    setup({ ...bananas, quantity: 1_234_500, price: 250 });

    expect(screen.getByDisplayValue("2,50")).toBeVisible();
    const quantity = screen.getByDisplayValue("1234,5");
    await userEvent.type(quantity, "{ArrowUp}");
    expect(quantity).toHaveValue("1235,5");
    await userEvent.clear(quantity);
    await userEvent.type(quantity, "1.5{ArrowUp}");
    expect(quantity).toHaveValue("2,5");
  });

  it("UNT-1.3: the unit field shows the label until another unit is picked", async () => {
    setup({ ...bananas, unitLabel: "pack" });
    const unit = screen.getByLabelText("Unit (optional)");

    expect(unit).toHaveDisplayValue("pack");
    await userEvent.selectOptions(unit, "kg");

    expect(unit).toHaveDisplayValue("kg");
  });

  it("UNT-1.3: an item with a label offers No unit above it; a save that keeps the label sends no unit, No unit sends none to clear it", async () => {
    const kept = setup({ ...bananas, unitLabel: "pack" });
    const options = screen
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(options.slice(0, 2)).toEqual(["No unit", "pack"]);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(kept.patches).toHaveLength(1);
    });
    expect(kept.patches[0]).not.toHaveProperty("unitId");
    cleanup();

    const cleared = setup({ ...bananas, unitLabel: "pack" });
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "No unit",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(cleared.patches).toHaveLength(1);
    });
    expect(cleared.patches[0]).toMatchObject({ unitId: null });
  });

  // Each save answers 404 [Not found] with the next code; once they are used
  // up it succeeds. Returns the bodies sent.
  function refused(id: string, ...codes: string[]) {
    const bodies: unknown[] = [];
    server.use(
      http.patch(`/api/lists/${listId}/items/${id}`, async ({ request }) => {
        bodies.push(await request.json());
        const code = codes[bodies.length - 1];
        return code === undefined
          ? HttpResponse.json(bananas)
          : HttpResponse.json(
              { error: { code, message: "Not found" } },
              { status: 404 },
            );
      }),
    );
    return bodies;
  }

  const unitGone = "This unit was deleted. Pick another or save without one.";
  const categoryGone =
    "This category was deleted. Pick another or save without one.";
  const save = () =>
    userEvent.click(screen.getByRole("button", { name: "Save" }));

  it("UNT-1.3, Review Focus 4: an editor opened with the item's own unit keeps its edits when the save answers 404 for it", async () => {
    const item = { ...bananas, unitId: "u3" };
    const { onOpenChange } = setup(item);
    refused(item.id, "unit_not_found");
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "Apples");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText(
        "This unit was deleted. Pick another or save without one.",
      ),
    ).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByLabelText("Name")).toHaveValue("Apples");
    // M1: the field shows the deleted unit's name, the label the item keeps.
    expect(screen.getByLabelText("Unit (optional)")).toHaveDisplayValue("kg");
  });

  it("#547: a deleted category says so at its field, empties it, reads the catalog again, and a pick takes the message away", async () => {
    const item = { ...bananas, unitId: "u3", categoryId: "c5" };
    const { onOpenChange, client } = setup(item);
    client.setQueryData(["catalog"], smallCatalog);
    const bodies = refused(item.id, "category_not_found");
    const field = screen.getByRole("button", { name: /^Category/ });
    await save();

    expect(await screen.findByText(categoryGone)).toBeVisible();
    expect(field).toHaveTextContent("No category");
    expect(field).toHaveAccessibleDescription(categoryGone);
    expect(client.getQueryState(["catalog"])?.isInvalidated).toBe(true);
    expect(screen.queryByText(unitGone)).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);

    // Picking a category takes the message away.
    await userEvent.click(field);
    await userEvent.click(screen.getByRole("radio", { name: "Bakery" }));
    expect(screen.queryByText(categoryGone)).not.toBeInTheDocument();
    await save();
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(bodies[1]).toMatchObject({ categoryId: "c5", unitId: "u3" });
  });

  it.each([
    ["unit_not_found", "category_not_found", unitGone, categoryGone],
    ["category_not_found", "unit_not_found", categoryGone, unitGone],
  ])(
    "#547: a unit and a category deleted, %s first: one message, then the other",
    async (first, second, firstText, secondText) => {
      const item = { ...bananas, unitId: "u3", categoryId: "c5" };
      const { onOpenChange } = setup(item);
      const bodies = refused(item.id, first, second);
      await save();
      expect(await screen.findByText(firstText)).toBeVisible();
      expect(screen.queryByText(secondText)).not.toBeInTheDocument();

      // After the unit's refusal, another one is picked, as its message asks.
      if (first === "unit_not_found")
        await userEvent.selectOptions(
          screen.getByLabelText("Unit (optional)"),
          "l",
        );
      await save();
      expect(await screen.findByText(secondText)).toBeVisible();
      expect(screen.queryByText(firstText)).not.toBeInTheDocument();
      if (first === "category_not_found")
        expect(bodies[1]).toMatchObject({ categoryId: null, unitId: "u3" });
      expect(onOpenChange).not.toHaveBeenCalledWith(false);
    },
  );

  it.each([
    ["unit_not_found", unitGone],
    ["category_not_found", categoryGone],
  ])("#547: %s, shown by the form, brings no toast", async (code, text) => {
    const toast = vi.spyOn(toastManager, "add");
    const item = { ...bananas, unitId: "u3", categoryId: "c5" };
    setup(item);
    refused(item.id, code);
    await save();

    expect(await screen.findByText(text)).toBeVisible();
    expect(toast).not.toHaveBeenCalled();
  });

  it("#547: a save without a unit, refused for a deleted category, says so in a toast and reads the catalog again", async () => {
    const toast = vi.spyOn(toastManager, "add");
    const item = { ...bananas, categoryId: "c5" };
    const { client } = setup(item);
    client.setQueryData(["catalog"], smallCatalog);
    refused(item.id, "category_not_found");
    await save();

    await waitFor(() => {
      expect(client.getQueryState(["catalog"])?.isInvalidated).toBe(true);
    });
    expect(toast).toHaveBeenCalledOnce();
  });

  it("#547: an item, list or template that is gone closes the form, with a toast", async () => {
    const toast = vi.spyOn(toastManager, "add");
    const item = { ...bananas, unitId: "u3" };
    const { onOpenChange } = setup(item);
    refused(item.id, "not_found");
    await save();

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(toast).toHaveBeenCalledOnce();
    expect(screen.queryByText(unitGone)).not.toBeInTheDocument();
  });

  it("ITM-6.2: a save answering 404 sends no catalog price", async () => {
    const products: unknown[] = [];
    server.use(
      http.patch("/api/catalog/products/p3", async ({ request }) => {
        products.push(await request.json());
        return HttpResponse.json({ ...priced.products[2], price: 149 });
      }),
    );
    const { onOpenChange } = setup(milkItem, false, priced);
    refused(milkItem.id, "unit_not_found");
    const price = screen.getByLabelText("Price per unit (optional)");
    await userEvent.clear(price);
    await userEvent.type(price, "1.49");
    await userEvent.click(toggle());
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText(
        "This unit was deleted. Pick another or save without one.",
      ),
    ).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(products).toEqual([]);
  });

  // The PATCH answers when `release` is called.
  function slowPatch(item: ListItem, status = 200) {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const sent: unknown[] = [];
    server.use(
      http.patch(
        `/api/lists/${listId}/items/${item.id}`,
        async ({ request }) => {
          sent.push(await request.json());
          await gate;
          return status === 200
            ? HttpResponse.json({ ...item, name: "Apples", unitId: null })
            : HttpResponse.json({ error: "x" }, { status });
        },
      ),
    );
    return { release, sent };
  }

  it("a save that sends no unit closes at once, and its catalog price goes only after the item's save succeeded", async () => {
    const products: unknown[] = [];
    server.use(
      http.patch("/api/catalog/products/p3", async ({ request }) => {
        products.push(await request.json());
        return HttpResponse.json({ ...priced.products[2], price: 149 });
      }),
    );
    const item = { ...milkItem, unitId: null };
    const { onOpenChange } = setup(item, false, priced);
    const { release, sent } = slowPatch(item, 500);
    const price = screen.getByLabelText("Price per unit (optional)");
    await userEvent.clear(price);
    await userEvent.type(price, "1.49");
    await userEvent.click(toggle());
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    release();
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(products).toEqual([]);
  });

  it("a save that sends a unit waits with Save busy and Cancel disabled, sends once, and closes after the answer is in the cache", async () => {
    const item = { ...bananas, unitId: "u3" };
    const { onOpenChange, client } = setup(item);
    const { release, sent } = slowPatch(item);
    let cached: string | undefined;
    onOpenChange.mockImplementation(() => {
      cached = client
        .getQueryData<ReturnType<typeof listWith>>(["lists", listId])
        ?.items.find((i) => i.id === item.id)?.name;
    });
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "Apples");
    const save = screen.getByRole("button", { name: "Save" });
    await userEvent.click(save);

    await waitFor(() => {
      expect(save).toHaveAttribute("aria-busy", "true");
    });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    await userEvent.click(save);
    expect(onOpenChange).not.toHaveBeenCalled();

    release();
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(sent).toHaveLength(1);
    expect(cached).toBe("Apples");
  });

  it("Esc and ✕ do not close the form while a save with a unit waits", async () => {
    const item = { ...bananas, unitId: "u3" };
    const { onOpenChange } = setup(item);
    const { release, sent } = slowPatch(item);
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });

    await userEvent.keyboard("{Escape}");
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onOpenChange).not.toHaveBeenCalled();

    release();
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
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

  it("APP-6.1: the optional fields say so by name, and Name is required", () => {
    setup();

    for (const name of [
      "Quantity (optional)",
      "Unit (optional)",
      "Price per unit (optional)",
      "Category (optional)",
      "Note (optional)",
    ]) {
      expect(screen.getByLabelText(name)).toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", { name: /^Category \(optional\)/ }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAttribute(
      "aria-required",
      "true",
    );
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
    expect(screen.getByLabelText("Quantity (optional)")).toHaveValue("1");
    expect(minus).toBeDisabled();

    await userEvent.click(
      screen.getByRole("button", { name: "Increase quantity" }),
    );
    expect(screen.getByLabelText("Quantity (optional)")).toHaveValue("2");
    await userEvent.click(minus);
    expect(screen.getByLabelText("Quantity (optional)")).toHaveValue("1");
  });

  it("ITM-6.1: + is disabled at the largest quantity, and ArrowUp and ArrowDown step like + and −", async () => {
    setup(six);
    const quantity = screen.getByLabelText("Quantity (optional)");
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

  it("ITM-6.5: − and + use the unit's step, also after the unit changes, and ArrowUp and ArrowDown do the same", async () => {
    setup({ ...bananas, quantity: 300, unitId: "u3" }, false, priced);
    const quantity = screen.getByLabelText("Quantity (optional)");
    const minus = screen.getByRole("button", { name: "Decrease quantity" });
    expect(minus).toBeDisabled();
    await userEvent.click(
      screen.getByRole("button", { name: "Increase quantity" }),
    );
    expect(quantity).toHaveValue("0.8");
    expect(minus).toBeEnabled();
    await userEvent.click(minus);
    await userEvent.click(
      screen.getByRole("button", { name: "Increase quantity" }),
    );
    await userEvent.type(quantity, "{ArrowDown}");
    expect(quantity).toHaveValue("0.3");
    expect(minus).toBeDisabled();
    await userEvent.type(quantity, "{ArrowDown}");
    expect(quantity).toHaveValue("0.3");

    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "g",
    );
    await userEvent.type(quantity, "{ArrowUp}");
    expect(quantity).toHaveValue("100.3");
  });

  it("ITM-6.5: − is disabled when the result is exactly 0", () => {
    setup({ ...bananas, quantity: 500, unitId: "u3" }, false, priced);
    expect(
      screen.getByRole("button", { name: "Decrease quantity" }),
    ).toBeDisabled();
  });

  it("ITM-6.5: + may land exactly on the largest quantity and is disabled one step later", async () => {
    setup({ ...bananas, quantity: 9998500, unitId: "u3" }, false, priced);
    const plus = screen.getByRole("button", { name: "Increase quantity" });
    expect(plus).toBeEnabled();
    await userEvent.click(plus);
    expect(screen.getByLabelText("Quantity (optional)")).toHaveValue("9999");
    expect(plus).toBeDisabled();
  });

  it("ITM-6.5: an empty quantity in g steps to 100", async () => {
    setup({ ...bananas, unitId: "u4" }, false, priced);
    await userEvent.click(
      screen.getByRole("button", { name: "Increase quantity" }),
    );
    expect(screen.getByLabelText("Quantity (optional)")).toHaveValue("100");
    expect(
      screen.getByRole("button", { name: "Decrease quantity" }),
    ).toBeDisabled();
  });

  it("ITM-6.4: no box for a name that is not in the catalog", () => {
    setup(bananas, false, priced);
    expect(screen.queryByRole("checkbox")).toBeNull();
  });

  it("ITM-6.4: the box is disabled at first, a price or a unit enables it, the old values disable and untick it, a rename compares with the other product", async () => {
    setup(milkItem, false, priced);
    expect(toggle()).toBeDisabled();
    expect(toggle()).toHaveAccessibleDescription("Same as in the catalog");

    const price = screen.getByLabelText("Price per unit (optional)");
    await userEvent.clear(price);
    await userEvent.type(price, "1.49");
    expect(toggle()).toBeEnabled();
    expect(toggle()).not.toBeChecked();
    expect(toggle()).toHaveAccessibleDescription("€1.29 / l → €1.49 / l");
    await userEvent.click(toggle());
    expect(toggle()).toBeChecked();

    await userEvent.clear(price);
    await userEvent.type(price, "1.29");
    expect(toggle()).toBeDisabled();
    expect(toggle()).not.toBeChecked();

    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "pcs",
    );
    expect(toggle()).toBeEnabled();
    expect(toggle()).toHaveAccessibleDescription("€1.29 / l → €1.29 / pcs");

    await userEvent.type(price, "x");
    expect(toggle()).toBeDisabled();

    await userEvent.clear(price);
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "l",
    );
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "Eggs");
    expect(toggle()).toBeEnabled();
    expect(toggle()).toHaveAccessibleDescription(
      "no price / pcs → no price / l",
    );
  });

  it("ITM-6.4: no price shows with its unit, and an unreadable price disables the box with an empty line, which keeps the box's height", async () => {
    setup({ ...milk, name: "Eggs", unitId: "u3" }, false, priced);
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "g",
    );
    expect(toggle()).toHaveAccessibleDescription(
      "no price / pcs → no price / g",
    );

    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "x",
    );
    expect(toggle()).toBeDisabled();
    expect(toggle()).not.toHaveAccessibleDescription();
    const hint = document.getElementById(
      toggle().getAttribute("aria-describedby") ?? "",
    );
    // A no-break space: a plain one would give the line no height.
    expect(hint?.textContent).toBe("\u00a0");
  });

  it("ITM-6.2: a tick does not follow a rename to another product that differs too", async () => {
    const products: unknown[] = [];
    server.use(
      http.patch("/api/catalog/products/:id", async ({ request }) => {
        products.push(await request.json());
        return HttpResponse.json(priced.products[0]);
      }),
    );
    const { patches } = setup(milkItem, false, priced);
    await userEvent.clear(screen.getByLabelText("Price per unit (optional)"));
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1.49",
    );
    await userEvent.click(toggle());
    expect(toggle()).toBeChecked();

    // Pasted over the name: no half-typed name that matches no product.
    await userEvent.tripleClick(screen.getByLabelText("Name"));
    await userEvent.paste("Eggs");
    expect(toggle()).toBeEnabled();
    expect(toggle()).not.toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(patches).toHaveLength(1);
    });
    expect(products).toEqual([]);
  });

  it("ITM-6.2: unticked sends no product request; ticked sends the price and unit together", async () => {
    const products: unknown[] = [];
    server.use(
      http.patch("/api/catalog/products/p3", async ({ request }) => {
        products.push(await request.json());
        return HttpResponse.json({ ...priced.products[2], price: 149 });
      }),
    );
    const { patches } = setup(milkItem, false, priced);
    const price = screen.getByLabelText("Price per unit (optional)");
    await userEvent.clear(price);
    await userEvent.type(price, "1.49");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(patches).toHaveLength(1);
    });
    expect(products).toEqual([]);

    cleanup();
    patches.length = 0;
    setup(milkItem, false, priced);
    const again = screen.getByLabelText("Price per unit (optional)");
    await userEvent.clear(again);
    await userEvent.type(again, "1.49");
    await userEvent.click(toggle());
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(products).toEqual([{ price: 149, unitId: "u2" }]);
    });
  });

  it("ITM-6.2: the catalog price waits for another change of the same product", async () => {
    const products: unknown[] = [];
    server.use(
      http.patch("/api/catalog/products/p3", async ({ request }) => {
        products.push(await request.json());
        return HttpResponse.json(priced.products[2]);
      }),
    );
    const { client, patches } = setup(milkItem, false, priced);
    // Another change of the product is on its way.
    let answer: () => void = () => undefined;
    void client
      .getMutationCache()
      .build(client, {
        scope: { id: "p3" },
        mutationFn: () =>
          new Promise<void>((resolve) => {
            answer = resolve;
          }),
      })
      .execute(undefined);

    const price = screen.getByLabelText("Price per unit (optional)");
    await userEvent.clear(price);
    await userEvent.type(price, "1.49");
    await userEvent.click(toggle());
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(patches).toHaveLength(1);
    });
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(products).toEqual([]);
    answer();

    await waitFor(() => {
      expect(products).toEqual([{ price: 149, unitId: "u2" }]);
    });
  });

  it("ITM-6.2: a failed product save shows its toast with the form closed, and the item's change stays", async () => {
    server.use(
      http.patch("/api/catalog/products/p3", () =>
        HttpResponse.json({ error: "x" }, { status: 500 }),
      ),
    );
    const { patches, onOpenChange } = setup(milkItem, false, priced);
    const price = screen.getByLabelText("Price per unit (optional)");
    await userEvent.clear(price);
    await userEvent.type(price, "1.49");
    await userEvent.click(toggle());
    // The form is unmounted when it closes, as the list page does.
    onOpenChange.mockImplementation(() => {
      cleanup();
      render(<Toasts />);
    });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(
      await screen.findAllByText(/Milk's catalog price wasn't saved/),
    ).not.toHaveLength(0);
    expect(patches).toHaveLength(1);
  });

  it("ITM-1.3: the line total and the catalog's price are in the workspace's currency", async () => {
    setup(six, false, { ...priced, currency: "PLN" });
    expect(screen.getByText("6 × 0.33 zł = 1.98 zł")).toBeInTheDocument();

    const price = screen.getByLabelText("Price per unit (optional)");
    await userEvent.clear(price);
    await userEvent.type(price, "1.49");

    expect(screen.getByRole("dialog")).not.toHaveTextContent("€");
    expect(screen.getByRole("dialog")).toHaveTextContent("zł");
  });

  it("the line total shows under the price", () => {
    setup(six);
    expect(screen.getByText("6 × €0.33 = €1.98")).toBeInTheDocument();
  });

  it("with no quantity, no price or a bad number the line is empty and keeps its place, and the price's error takes that place", async () => {
    setup(six);
    const quantity = screen.getByLabelText("Quantity (optional)");
    const price = screen.getByLabelText("Price per unit (optional)");
    const line = screen.getByText("6 × €0.33 = €1.98");
    const expectEmpty = () => {
      expect(line).toBeInTheDocument();
      expect(line.textContent).toBe("\u00a0");
    };

    await userEvent.clear(quantity);
    expectEmpty();
    await userEvent.type(quantity, "x");
    expectEmpty();
    await userEvent.clear(quantity);
    await userEvent.type(quantity, "2");
    expect(line).toHaveTextContent("2 × €0.33 = €0.66");
    await userEvent.clear(price);
    expectEmpty();
    await userEvent.type(price, "x");
    expectEmpty();

    await userEvent.tab();
    expect(price).toHaveAttribute("aria-invalid", "true");
    expect(line).not.toBeInTheDocument();
  });

  it("the password managers skip the name", () => {
    setup();
    const name = screen.getByLabelText("Name");
    expect(name).toHaveAttribute("data-1p-ignore");
    expect(name).toHaveAttribute("data-protonpass-ignore", "true");
  });

  it("APP-6.2: the quantity and price errors are tied to their fields, and a valid field is not marked", async () => {
    setup();
    const quantity = screen.getByLabelText("Quantity (optional)");
    const price = screen.getByLabelText("Price per unit (optional)");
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
    const quantity = screen.getByLabelText("Quantity (optional)");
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
    await userEvent.click(screen.getByLabelText("Note (optional)"));
    await userEvent.paste("b".repeat(501));
    expect(screen.getByLabelText("Note (optional)")).toHaveValue(
      "b".repeat(500),
    );
  });

  it("APP-6.2: an error shows on leaving the field and on Save, and nothing is sent", async () => {
    const { patches, onOpenChange } = setup();

    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "12.345",
    );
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

  it("OP-177: while an error blocks Save it is aria-disabled, and a click moves the focus to the field with the error", async () => {
    setup();
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Enter a name.");
    const blocked = screen.getByRole("button", { name: "Save" });
    expect(blocked).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(blocked);
    expect(screen.getByLabelText("Name")).toHaveFocus();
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
          currency="EUR"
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

  // Safari gives a pressed button no focus, so the item behind the sheet still
  // has it, and the list may be drawn without the item only later.
  it("ITM-6.3: Remove pressed with the focus still on the item leaves it on the page, also while the item is still drawn", async () => {
    stubMatchMedia({ [desktopQuery]: false });
    const { row, main } = page();
    // In React's own root: React gives the focus back only to what is in it.
    const { container } = render(<Harness opener={row} />);
    container.append(row);
    row.focus();

    // fireEvent moves no focus, as in Safari.
    fireEvent.click(screen.getByRole("button", { name: "Remove item" }));

    await waitFor(() => {
      expect(main).toHaveFocus();
    });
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
