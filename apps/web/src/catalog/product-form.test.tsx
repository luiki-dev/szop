// What is tested: the Add product and Edit product form, drawn alone over a
// catalog already in the cache, with the products API's answers replaced.
//
// Cases:
// - ProductForm:
//   - PRD-1.1: Add product opens with the focus in Name, Edit product does not
//   - PRD-1.1: leaving an empty Name shows no error before Save, and clearing
//     the name the form opened with does
//   - APP-6.1: Unit, Price and Category say they are optional, and Name is
//     required
//   - PRD-1.1: adds a product with the name alone
//   - PRD-1.1: adds a product with every field
//   - LIM-2.2: refuses an empty name and a 101-character name before sending
//   - refuses a price that is not a number before sending
//   - PRD-1.5: shows name_taken under the name and keeps the window open
//   - shows the quota's message above Save
//   - shows the connection message offline and keeps what was typed
//   - PRD-1.2: sends only the fields that changed
//   - PRD-1.2: closes without a request when nothing changed
//   - PRD-1.2: a save waits for another change of the same product
//   - PRD-1.3: removes the product and tells the caller
//   - PRD-1.3: Remove product pressed with the focus still on the row leaves it
//     on the page, also while the row is still drawn
//   - PRD-1.7: starts with the category it is given, and Cancel saves nothing
//   - after a lost answer, a corrected create sends the difference as a change
//   - after a lost answer, a corrected create shows a refusal of the change
//   - after a lost answer, an edit sent again sends every field
//   - while a save is on its way nothing closes the window, Cancel and Remove
//     product are off, and a refusal after that is still shown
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
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CatalogProduct } from "@szop/shared";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { ProductForm } from "./product-form.tsx";

function setup(props: Partial<Parameters<typeof ProductForm>[0]> = {}) {
  const client = new QueryClient();
  client.setQueryData(["catalog"], smallCatalog);
  const onSaved = vi.fn();
  const onOpenChange = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <ProductForm onSaved={onSaved} onOpenChange={onOpenChange} {...props} />
    </QueryClientProvider>,
  );
  return { client, onSaved, onOpenChange };
}

// Records what the API is sent and answers with the product.
function serveCreate() {
  const sent: Record<string, unknown>[] = [];
  server.use(
    http.post("/api/catalog/products", async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push(body);
      return HttpResponse.json(body, { status: 201 });
    }),
  );
  return sent;
}

const milk = smallCatalog.products[2] as CatalogProduct;
const refuse = (code: string, message: string) =>
  http.post("/api/catalog/products", () =>
    HttpResponse.json({ error: { code, message } }, { status: 409 }),
  );

describe("ProductForm", () => {
  it("PRD-1.1: Add product opens with the focus in Name, Edit product does not", async () => {
    setup();
    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveFocus();
    });
    cleanup();

    setup({ product: milk });
    // The window moves the focus a moment after it opens.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.getByLabelText("Name")).not.toHaveFocus();
  });

  it("APP-6.1: Unit, Price and Category say they are optional, and Name is required", () => {
    setup();

    for (const name of ["Unit", "Price per unit", "Category"]) {
      expect(screen.getByText(name).closest("label,span")).toHaveTextContent(
        `${name} (optional)`,
      );
    }
    expect(
      screen.getByRole("button", { name: /^Category \(optional\)/ }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Name")).toHaveAttribute(
      "aria-required",
      "true",
    );
  });

  it("PRD-1.1: leaving an empty Name shows no error before Save, and clearing the name the form opened with does", async () => {
    setup();
    await userEvent.click(screen.getByLabelText("Name"));
    await userEvent.click(screen.getByLabelText("Price per unit (optional)"));
    // The check of a left field is not instant: give it time to show.
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.queryByText("Enter a name.")).not.toBeInTheDocument();

    cleanup();

    setup({ initialName: "Rice drink" });
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.tab();
    expect(await screen.findByText("Enter a name.")).toBeVisible();
  });

  it("PRD-1.1: adds a product with the name alone", async () => {
    const sent = serveCreate();
    const { onSaved, onOpenChange } = setup();
    expect(screen.getByRole("heading", { name: "Add product" })).toBeVisible();

    await userEvent.type(screen.getByLabelText("Name"), "  Rice drink ");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      name: "Rice drink",
      categoryId: null,
      unitId: null,
      price: null,
    });
    expect(sent[0]?.id).toEqual(expect.any(String));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("PRD-1.1: adds a product with every field", async () => {
    const sent = serveCreate();
    setup();

    await userEvent.type(screen.getByLabelText("Name"), "Rice drink");
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "l",
    );
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1,99",
    );
    await userEvent.click(screen.getByRole("button", { name: /Category/ }));
    await userEvent.click(
      screen.getByRole("button", { name: "Dairy & eggs, subcategories" }),
    );
    await userEvent.click(screen.getByRole("radio", { name: "Cheese" }));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]).toMatchObject({
      name: "Rice drink",
      categoryId: "c4",
      unitId: "u2",
      price: 199,
    });
  });

  it("LIM-2.2: refuses an empty name and a 101-character name before sending", async () => {
    const sent = serveCreate();
    setup();

    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("Enter a name.")).toBeVisible();

    const name = screen.getByLabelText("Name");
    // The field's maxLength stops typing at 100, not a pasted or filled text.
    await userEvent.clear(name);
    fireEvent.change(name, { target: { value: "a".repeat(101) } });
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(/100/);
    });
    expect(sent).toHaveLength(0);
  });

  it("refuses a price that is not a number before sending", async () => {
    const sent = serveCreate();
    setup();

    await userEvent.type(screen.getByLabelText("Name"), "Rice drink");
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "abc",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText("Enter a number, such as 1.5."),
    ).toBeVisible();
    expect(sent).toHaveLength(0);
  });

  it("PRD-1.5: shows name_taken under the name and keeps the window open", async () => {
    server.use(refuse("name_taken", "Milk is already in the catalog."));
    const { onSaved, onOpenChange } = setup();

    await userEvent.type(screen.getByLabelText("Name"), "milk");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const message = await screen.findByText("Milk is already in the catalog.");
    expect(screen.getByLabelText("Name").getAttribute("aria-describedby")).toBe(
      message.id,
    );
    expect(screen.getByLabelText("Name")).toHaveValue("milk");
    expect(onSaved).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("shows the quota's message above Save", async () => {
    const text =
      "You've reached the limit of 2,000 products. Remove some to make room.";
    server.use(refuse("quota_exceeded", text));
    setup();

    await userEvent.type(screen.getByLabelText("Name"), "Rice drink");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    const box = await screen.findByText(text);
    const save = screen.getByRole("button", { name: "Save" });
    expect(
      box.compareDocumentPosition(save) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByLabelText("Name")).toHaveValue("Rice drink");
  });

  it("shows the connection message offline and keeps what was typed", async () => {
    server.use(http.post("/api/catalog/products", () => HttpResponse.error()));
    const { onOpenChange } = setup();

    await userEvent.type(screen.getByLabelText("Name"), "Rice drink");
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1.99",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText(
        "Not saved. Check your connection and try again.",
      ),
    ).toBeVisible();
    expect(screen.getByLabelText("Name")).toHaveValue("Rice drink");
    expect(screen.getByLabelText("Price per unit (optional)")).toHaveValue(
      "1.99",
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("PRD-1.2: sends only the fields that changed", async () => {
    const sent: unknown[] = [];
    server.use(
      http.patch("/api/catalog/products/p3", async ({ request }) => {
        const changes = (await request.json()) as object;
        sent.push(changes);
        return HttpResponse.json({ ...milk, ...changes });
      }),
    );
    const { onSaved } = setup({ product: milk });
    expect(screen.getByRole("heading", { name: "Edit product" })).toBeVisible();

    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1.29",
    );
    await userEvent.selectOptions(
      screen.getByLabelText("Unit (optional)"),
      "No unit",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(sent).toEqual([{ unitId: null, price: 129 }]);
  });

  it("PRD-1.2: closes without a request when nothing changed", async () => {
    const sent = vi.fn();
    server.use(
      http.patch("/api/catalog/products/p3", () => {
        sent();
        return HttpResponse.json(milk);
      }),
    );
    const { onSaved, onOpenChange } = setup({ product: milk });

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(sent).not.toHaveBeenCalled();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("PRD-1.2: a save waits for another change of the same product", async () => {
    const sent: unknown[] = [];
    server.use(
      http.patch("/api/catalog/products/p3", async ({ request }) => {
        sent.push(await request.json());
        return HttpResponse.json(milk);
      }),
    );
    const { client, onSaved } = setup({ product: milk });
    // Another change of the product, a removal's Undo say, is on its way.
    let answer: () => void = () => undefined;
    void client
      .getMutationCache()
      .build(client, {
        scope: { id: milk.id },
        mutationFn: () =>
          new Promise<void>((resolve) => {
            answer = resolve;
          }),
      })
      .execute(undefined);

    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1.29",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(sent).toEqual([]);
    answer();

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(sent).toEqual([{ price: 129 }]);
  });

  it("after a lost answer, a corrected create sends the difference as a change", async () => {
    let posts = 0;
    const patched: unknown[] = [];
    const stored = {
      id: "",
      name: "Rice drink",
      categoryId: null,
      unitId: null,
      price: 199,
    };
    server.use(
      http.post("/api/catalog/products", async ({ request }) => {
        posts += 1;
        const body = (await request.json()) as typeof stored;
        if (posts === 1) {
          Object.assign(stored, body);
          return HttpResponse.error();
        }
        return HttpResponse.json(stored, { status: 200 });
      }),
      http.patch("/api/catalog/products/:id", async ({ request }) => {
        const changes = (await request.json()) as object;
        patched.push(changes);
        return HttpResponse.json({ ...stored, ...changes });
      }),
    );
    const { onSaved } = setup();

    await userEvent.type(screen.getByLabelText("Name"), "Rice drink");
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1.99",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Not saved. Check your connection and try again.");
    await userEvent.clear(screen.getByLabelText("Price per unit (optional)"));
    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "2.49",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(patched).toEqual([{ price: 249 }]);
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({ price: 249 }),
    );
  });

  it("after a lost answer, a corrected create shows a refusal of the change", async () => {
    const stored = {
      id: "",
      name: "Rice drink",
      categoryId: null,
      unitId: null,
      price: null,
    };
    let posts = 0;
    server.use(
      http.post("/api/catalog/products", async ({ request }) => {
        posts += 1;
        if (posts === 1) {
          Object.assign(stored, await request.json());
          return HttpResponse.error();
        }
        return HttpResponse.json(stored);
      }),
      http.patch("/api/catalog/products/:id", () =>
        HttpResponse.json(
          {
            error: {
              code: "name_taken",
              message: "Milk is already in the catalog.",
            },
          },
          { status: 409 },
        ),
      ),
    );
    const { onSaved, onOpenChange } = setup();

    await userEvent.type(screen.getByLabelText("Name"), "Rice drink");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Not saved. Check your connection and try again.");
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "milk");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(
      await screen.findByText("Milk is already in the catalog."),
    ).toBeVisible();
    expect(onSaved).not.toHaveBeenCalled();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("after a lost answer, an edit sent again sends every field", async () => {
    const sent: unknown[] = [];
    server.use(
      http.patch("/api/catalog/products/p3", async ({ request }) => {
        sent.push(await request.json());
        return sent.length === 1
          ? HttpResponse.error()
          : HttpResponse.json(milk);
      }),
    );
    const { onSaved } = setup({ product: milk });

    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "2",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Not saved. Check your connection and try again.");
    await userEvent.clear(screen.getByLabelText("Price per unit (optional)"));
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(sent[1]).toEqual({
      name: milk.name,
      categoryId: milk.categoryId,
      unitId: milk.unitId,
      price: milk.price,
    });
  });

  it("PRD-1.3: removes the product and tells the caller", async () => {
    const removed = vi.fn();
    server.use(
      http.delete("/api/catalog/products/p3", () => {
        removed();
        return new HttpResponse(null, { status: 204 });
      }),
    );
    const onRemoved = vi.fn();
    const { onOpenChange } = setup({ product: milk, onRemoved });

    await userEvent.click(
      screen.getByRole("button", { name: "Remove product" }),
    );

    expect(onRemoved).toHaveBeenCalledWith(milk);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await waitFor(() => {
      expect(removed).toHaveBeenCalled();
    });
  });

  // Safari gives a pressed button no focus, so the row behind the sheet still
  // has it, and the list may be drawn without the row only later.
  it("PRD-1.3: Remove product pressed with the focus still on the row leaves it on the page, also while the row is still drawn", async () => {
    server.use(
      http.delete(
        "/api/catalog/products/p3",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    const client = new QueryClient();
    client.setQueryData(["catalog"], smallCatalog);
    function Page() {
      const [opener, setOpener] = useState<HTMLElement | null>(null);
      return (
        <main tabIndex={-1}>
          <button
            onClick={(event) => {
              setOpener(event.currentTarget);
            }}
          >
            Milk
          </button>
          {opener && (
            <ProductForm
              product={milk}
              opener={opener}
              onSaved={() => undefined}
              onOpenChange={() => {
                setOpener(null);
              }}
            />
          )}
        </main>
      );
    }
    render(
      <QueryClientProvider client={client}>
        <Page />
      </QueryClientProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Milk" }));

    // fireEvent moves no focus, as in Safari.
    fireEvent.click(screen.getByRole("button", { name: "Remove product" }));

    await waitFor(() => {
      expect(screen.getByRole("main")).toHaveFocus();
    });
  });

  it("PRD-1.7: starts with the category it is given, and Cancel saves nothing", async () => {
    const sent = serveCreate();
    const { onSaved, onOpenChange } = setup({ initialCategoryId: "c4" });

    expect(screen.getByRole("button", { name: /Category/ })).toHaveTextContent(
      "Cheese",
    );
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).not.toHaveBeenCalled();
    expect(sent).toHaveLength(0);
  });

  it("while a save is on its way nothing closes the window, Cancel and Remove product are off, and a refusal after that is still shown", async () => {
    let answer: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.patch("/api/catalog/products/p3", async () => {
        await gate;
        return HttpResponse.json(
          { error: { code: "internal", message: "Broke." } },
          { status: 500 },
        );
      }),
    );
    const { onOpenChange } = setup({ product: milk });

    await userEvent.type(
      screen.getByLabelText("Price per unit (optional)"),
      "1.29",
    );
    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Remove product" }),
    ).toBeDisabled();
    await userEvent.keyboard("{Escape}");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("heading", { name: "Edit product" })).toBeVisible();

    answer();
    expect(await screen.findByRole("alert")).toBeVisible();
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("OP-177: while an error blocks Save it is aria-disabled, and a click moves the focus to the field with the error", async () => {
    setup();
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    await screen.findByText("Enter a name.");
    const blocked = screen.getByRole("button", { name: "Save" });
    expect(blocked).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(blocked);
    expect(screen.getByLabelText(/^Name/)).toHaveFocus();
  });
});
