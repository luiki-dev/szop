// What is tested: the Categories order dialog, for one list or template and
// for many lists, with its requests.
//
// Cases:
// - CategoriesOrderDialog:
//   - CAT-4.3: lists "Current order" and the saved orders by name, marks the
//     current pick, and Apply sends it
//   - CAT-4.3: for many lists no pick is marked, and Apply waits for one
//   - CAT-4.3: picking "Current order" sends null
//   - CAT-4.3: offline, Apply is disabled
//   - CAT-4.3: Cancel closes without a request
//   - CAT-4.3: after Apply, stays busy and open until what it sorts is read
//     again, for lists and for templates
//   - CAT-4.3: closes with no "wasn't saved" when that read fails

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toasts } from "../shell/toasts.tsx";
import { server } from "../test/server.ts";
import { CategoriesOrderDialog } from "./categories-order-dialog.tsx";

const lidl = "0192b1a0-0000-7000-8000-000000000001";
const biedronka = "0192b1a0-0000-7000-8000-000000000002";
const orders = [
  { id: biedronka, name: "Biedronka", listCount: 2, templateCount: 0 },
  { id: lidl, name: "Lidl", listCount: 0, templateCount: 1 },
];

// A page under the dialog: it shows what the server sends and reads it again
// when the query is invalidated.
function Page({ name }: { name: string }) {
  const read = useQuery({
    queryKey: [name],
    queryFn: async () => (await fetch(`/api/${name}`)).text(),
    retry: false,
  });
  return <output>{read.data}</output>;
}

function setup(
  owners: string[],
  pick: string | null | undefined,
  page?: string,
) {
  const onOpenChange = vi.fn();
  const sent: unknown[] = [];
  server.use(
    http.get("/api/catalog/orders", () => HttpResponse.json({ orders })),
    http.post("/api/lists/category-order", async ({ request }) => {
      sent.push(await request.json());
      return new HttpResponse(null, { status: 204 });
    }),
    http.patch("/api/lists/:id", async ({ request }) => {
      sent.push(await request.json());
      return HttpResponse.json({}, { status: 500 });
    }),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      {page !== undefined && <Page name={page} />}
      <CategoriesOrderDialog
        owners={owners}
        pick={pick}
        open
        onOpenChange={onOpenChange}
      />
      <Toasts />
    </QueryClientProvider>,
  );
  return { sent, onOpenChange };
}

const radio = (name: string) =>
  screen.findByRole("radio", { name: new RegExp(`^${name}`) });

afterEach(() => {
  onlineManager.setOnline(true);
});

describe("CategoriesOrderDialog", () => {
  it('CAT-4.3: lists "Current order" and the saved orders by name, marks the current pick, and Apply sends it', async () => {
    const { sent, onOpenChange } = setup(["a", "b"], biedronka);

    expect(
      await screen.findByRole("dialog", {
        name: "Categories order for 2 lists",
      }),
    ).toBeInTheDocument();
    expect(await radio("Biedronka")).toBeChecked();
    expect(await radio("Lidl")).not.toBeChecked();
    expect(screen.getAllByRole("radio")).toHaveLength(3);
    await userEvent.click(await radio("Lidl"));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(sent).toEqual([{ ids: ["a", "b"], categoryOrderId: lidl }]);
  });

  it("CAT-4.3: for many lists no pick is marked, and Apply waits for one", async () => {
    setup(["a", "b", "c"], undefined);

    await radio("Lidl");
    for (const one of screen.getAllByRole("radio"))
      expect(one).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
    await userEvent.click(await radio("Lidl"));
    expect(screen.getByRole("button", { name: "Apply" })).toBeEnabled();
  });

  it('CAT-4.3: picking "Current order" sends null', async () => {
    const { sent } = setup(["a", "b"], lidl);

    await userEvent.click(await radio("Current order"));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(sent).toEqual([{ ids: ["a", "b"], categoryOrderId: null }]);
    });
  });

  it("CAT-4.3: one owner goes through its own update", async () => {
    const { sent } = setup(["a"], null);

    expect(
      await screen.findByRole("dialog", { name: "Categories order" }),
    ).toBeInTheDocument();
    await userEvent.click(await radio("Lidl"));
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(sent).toEqual([{ categoryOrderId: lidl }]);
    });
  });

  it("CAT-4.3: offline, Apply is disabled", async () => {
    setup(["a", "b"], lidl);
    await radio("Lidl");
    onlineManager.setOnline(false);

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Apply" })).toBeDisabled();
    });
  });

  it("CAT-4.3: Cancel closes without a request", async () => {
    const { sent, onOpenChange } = setup(["a", "b"], lidl);

    await userEvent.click(
      await screen.findByRole("button", { name: "Cancel" }),
    );

    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(sent).toEqual([]);
  });

  it.each(["lists", "templates"])(
    "CAT-4.3: after Apply, stays busy and open until the %s are read again",
    async (page) => {
      let reads = 0;
      let release = () => {};
      const held = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.get(`/api/${page}`, async () => {
          reads += 1;
          if (reads === 1) return HttpResponse.text("unsorted");
          await held;
          return HttpResponse.text("sorted");
        }),
      );
      const { onOpenChange } = setup(["a", "b"], lidl, page);
      await screen.findByText("unsorted");
      await radio("Lidl");
      const apply = screen.getByRole("button", { name: "Apply" });
      await userEvent.click(apply);
      await waitFor(() => {
        expect(reads).toBe(2);
      });

      await userEvent.keyboard("{Escape}");
      for (const close of screen.getAllByRole("button", { name: "Close" }))
        await userEvent.click(close);
      expect(apply).toHaveAttribute("aria-busy", "true");
      expect(onOpenChange).not.toHaveBeenCalled();

      release();
      await waitFor(() => {
        expect(onOpenChange).toHaveBeenCalledWith(false);
      });
      // The dialog is modal, so the page under it is out of the roles.
      expect(screen.getByText("sorted")).toBeInTheDocument();
    },
  );

  it(`CAT-4.3: closes with no "wasn't saved" when that read fails`, async () => {
    let reads = 0;
    server.use(
      http.get("/api/lists", () => {
        reads += 1;
        return reads === 1
          ? HttpResponse.text("unsorted")
          : HttpResponse.error();
      }),
    );
    const { onOpenChange } = setup(["a", "b"], lidl, "lists");
    await screen.findByText("unsorted");
    await radio("Lidl");
    await userEvent.click(screen.getByRole("button", { name: "Apply" }));

    await waitFor(() => {
      expect(onOpenChange).toHaveBeenCalledWith(false);
    });
    expect(reads).toBe(2);
    expect(screen.queryByText(/wasn't saved/)).not.toBeInTheDocument();
  });
});
