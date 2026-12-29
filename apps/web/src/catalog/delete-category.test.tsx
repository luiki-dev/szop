// What is tested: the dialog that confirms deleting a category, with the
// usage and the delete answered by the API's replacements. The catalog is
// passed in, as the page holds it; the focus goes back to the opener, or to
// the page's main when the opener is gone.
//
// Cases:
// - DeleteCategoryDialog:
//   - CAT-3.2: counts the subcategories, the products and the items on
//     the lists
//   - CAT-3.2: leaves out each clause whose count is 0
//   - CAT-3.2: Delete is disabled while the usage loads
//   - CAT-3.2: Cancel has the focus and closes without a request
//   - CAT-3.1: Delete sends the request and closes the dialog
//   - CAT-3.1: a refused delete keeps the dialog open with the focus on Delete
//     and says so in a toast
//   - CAT-3.2: a failed usage count says so and keeps Delete disabled
//   - CAT-3.2: Try again after a failed usage count loads it and enables Delete
//   - CAT-2.3: Delete is disabled offline, also when the connection goes while
//     the dialog is open
//   - the focus after Cancel goes back to the opener
//   - the focus after a delete lands on the page's main

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { useState } from "react";
import * as toasts from "../shell/toasts.tsx";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { CatalogCategory, CatalogResponse } from "@szop/shared";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { DeleteCategoryDialog } from "./delete-category.tsx";

// Dairy & eggs with 5 subcategories and 31 products below it.
const subcategories: CatalogCategory[] = [1, 2, 3, 4, 5].map((n) => ({
  id: `s${String(n)}`,
  parentId: "c1",
  position: n,
  name: `Sub ${String(n)}`,
}));
const dairy: CatalogCategory = {
  id: "c1",
  parentId: null,
  position: 0,
  name: "Dairy & eggs",
};
const counted: CatalogResponse = {
  ...smallCatalog,
  categories: [dairy, ...subcategories],
  products: Array.from({ length: 31 }, (_, n) => ({
    id: `p${String(n)}`,
    name: `Product ${String(n)}`,
    categoryId: n % 2 ? "s1" : "c1",
    unitId: null,
    price: null,
  })),
};

function setup({
  catalog = counted,
  usage = 6,
  usageDelay,
  onDeleted = vi.fn(),
  detached = false,
  usageFails = false,
  deleteStatus = 204,
}: {
  catalog?: CatalogResponse;
  usage?: number;
  usageDelay?: Promise<void>;
  onDeleted?: () => void;
  // The opener is no longer on the page, as after the row's removal.
  detached?: boolean;
  usageFails?: boolean;
  deleteStatus?: number;
} = {}) {
  const client = new QueryClient();
  const deletes: string[] = [];
  const onOpenChange = vi.fn();
  server.use(
    http.get("/api/auth/get-session", () => HttpResponse.json({ ok: true })),
    http.get("/api/catalog/categories/:id/usage", async () => {
      if (usageDelay) await usageDelay;
      if (usageFails) return new HttpResponse(null, { status: 500 });
      return HttpResponse.json({ items: usage });
    }),
    http.delete("/api/catalog/categories/:id", ({ params }) => {
      deletes.push(String(params["id"]));
      onDeleted();
      return new HttpResponse(null, { status: deleteStatus });
    }),
  );
  const detachedOpener = document.createElement("button");
  // As the page does: the dialog is drawn while it is open, with the button
  // that opened it.
  function Harness() {
    const [open, setOpen] = useState(true);
    const [opener, setOpener] = useState<HTMLButtonElement | null>(null);
    return (
      <>
        <button
          ref={setOpener}
          onClick={() => {
            setOpen(true);
          }}
        >
          Opener
        </button>
        {open && opener && (
          <DeleteCategoryDialog
            category={dairy}
            catalog={catalog}
            opener={detached ? detachedOpener : opener}
            onOpenChange={(next) => {
              onOpenChange(next);
              setOpen(next);
            }}
          />
        )}
      </>
    );
  }
  render(
    <QueryClientProvider client={client}>
      <main tabIndex={-1}>
        <Harness />
      </main>
    </QueryClientProvider>,
  );
  return {
    deletes,
    onOpenChange,
    // Not by role: the open dialog hides the rest of the page from it.
    opener: screen.getByText("Opener"),
  };
}

const deleteButton = () => screen.getByRole("button", { name: "Delete" });

describe("DeleteCategoryDialog", () => {
  it("CAT-3.2: counts the subcategories, the products and the items on the lists", async () => {
    setup();
    expect(
      await screen.findByText(
        "Its 5 subcategories go with it. 31 catalog products and 6 items on your lists will have no category. This can't be undone.",
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: 'Delete category "Dairy & eggs"?' }),
    ).toBeInTheDocument();
  });

  it("CAT-3.2: leaves out each clause whose count is 0", async () => {
    setup({
      catalog: {
        ...counted,
        categories: [dairy],
        products: [],
      },
      usage: 0,
    });
    expect(
      await screen.findByText("This can't be undone."),
    ).toBeInTheDocument();
    expect(screen.queryByText(/subcategor/)).not.toBeInTheDocument();
    expect(screen.queryByText(/catalog product/)).not.toBeInTheDocument();
    expect(screen.queryByText(/on your lists/)).not.toBeInTheDocument();
  });

  it("CAT-3.2: Delete is disabled while the usage loads", async () => {
    let release = (): void => {};
    setup({
      usageDelay: new Promise<void>((resolve) => {
        release = resolve;
      }),
    });
    expect(deleteButton()).toBeDisabled();
    release();
    await waitFor(() => {
      expect(deleteButton()).toBeEnabled();
    });
  });

  it("CAT-3.2: Cancel has the focus and closes without a request", async () => {
    const { deletes, onOpenChange } = setup();
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
    });
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(deletes).toEqual([]);
  });

  it("CAT-3.1: Delete sends the request and closes the dialog", async () => {
    const { deletes, onOpenChange } = setup();
    await waitFor(() => {
      expect(deleteButton()).toBeEnabled();
    });
    await userEvent.click(deleteButton());
    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(deletes).toEqual(["c1"]);
  });

  it("a refused delete keeps the dialog open with the focus on Delete and says so in a toast", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    const { onOpenChange } = setup({ deleteStatus: 500 });
    await waitFor(() => {
      expect(deleteButton()).toBeEnabled();
    });
    await userEvent.click(deleteButton());

    await waitFor(() => {
      expect(shown).toHaveBeenCalledOnce();
    });
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(
      screen.getByRole("heading", { name: 'Delete category "Dairy & eggs"?' }),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(deleteButton()).toHaveFocus();
    });
    shown.mockRestore();
  });

  it("a failed usage count says so and keeps Delete disabled", async () => {
    setup({ usageFails: true });
    expect(
      await screen.findByText("Couldn't count the items on your lists."),
    ).toBeInTheDocument();
    expect(deleteButton()).toBeDisabled();
  });

  it("CAT-3.2: Try again after a failed usage count loads it and enables Delete", async () => {
    setup({ usageFails: true });
    await screen.findByText("Couldn't count the items on your lists.");
    server.use(
      http.get("/api/catalog/categories/:id/usage", () =>
        HttpResponse.json({ items: 2 }),
      ),
    );
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => {
      expect(deleteButton()).toBeEnabled();
    });
    expect(
      screen.queryByText("Couldn't count the items on your lists."),
    ).toBeNull();
  });

  it("Delete is disabled offline, also when the connection goes while the dialog is open", async () => {
    setup();
    await waitFor(() => {
      expect(deleteButton()).toBeEnabled();
    });
    act(() => {
      onlineManager.setOnline(false);
    });
    expect(deleteButton()).toBeDisabled();
    act(() => {
      onlineManager.setOnline(true);
    });
    expect(deleteButton()).toBeEnabled();
  });

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("the focus after Cancel goes back to the opener", async () => {
    const { opener } = setup();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(opener).toHaveFocus();
    });
  });

  it("the focus after a delete lands on the page's main", async () => {
    setup({ detached: true });
    await waitFor(() => {
      expect(deleteButton()).toBeEnabled();
    });
    await userEvent.click(deleteButton());
    await waitFor(() => {
      expect(document.querySelector("main")).toHaveFocus();
    });
  });
});
