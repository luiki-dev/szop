// What is tested: the hooks that save, remove and restore a product
// (use-products.ts), and findProduct: what the cache holds after each, and
// when the user is told.
//
// Cases:
// - the product hooks:
//   - a created product is in the cache after the answer, before the refetch
//   - a changed product replaces its entry in the cache
//   - two saves of one product are sent one after the other
//   - a refusal with name_taken reaches the caller and shows no toast
//   - a removed product leaves the cache at once
//   - a failed remove puts the product (the first, the second) back in its
//     place and shows the "not saved" toast
//   - a product that is already gone (404 [Not Found]) stays removed
//   - a restored product comes back with every field
//   - a refused restore says the server's reason for a taken name, and "not
//     saved" for anything else
//   - a save with no catalog in the cache writes nothing and does not fail
//   - a removal with no catalog in the cache does not fail
//   - a failed removal of a product the catalog does not hold puts it last
//   - a failed removal does not add a product that is already back
//   - a save and a removal leave other screens' queries and changes alone
//   - NET-1.5: a removal and a restore whose answer was lost show what the
//     server holds
//   - two removals in a row: the first one's refetch does not bring the
//     second product back
//   - a refetch skipped for a write still running is made up for when that
//     write fails
//   - a save cancels a catalog fetch in flight, so it cannot land over the
//     write
//   - a product saved while the first load runs: the catalog still arrives,
//     with the product
// - findProduct:
//   - finds a product by its name, whatever the case

import {
  QueryClient,
  QueryClientProvider,
  useMutation,
  useQuery,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CatalogProduct, CatalogResponse } from "@szop/shared";
import { ApiRequestError, getCatalog } from "../api/client.ts";
import * as toasts from "../shell/toasts.tsx";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { useCatalog } from "./use-catalog.ts";
import {
  findProduct,
  useRemoveProduct,
  useRestoreProduct,
  useSaveProduct,
} from "./use-products.ts";

const key = ["catalog"];
const [first, second] = smallCatalog.products as [
  CatalogProduct,
  CatalogProduct,
];
const fresh = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Butter",
  categoryId: null,
  unitId: null,
  price: 450,
};

function setup() {
  const client = new QueryClient();
  client.setQueryData<CatalogResponse>(key, smallCatalog);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const products = () =>
    client.getQueryData<CatalogResponse>(key)?.products ?? [];
  return { client, wrapper, products };
}

describe("the product hooks", () => {
  it("a created product is in the cache after the answer, before the refetch", async () => {
    // A refetch that never answers: only the answer to the write can fill it.
    server.use(
      http.post("/api/catalog/products", () =>
        HttpResponse.json(fresh, { status: 201 }),
      ),
      http.get("/api/catalog", async () => {
        await delay("infinite");
      }),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(() => useSaveProduct(), { wrapper });

    await act(() => result.current.mutateAsync({ create: fresh }));

    expect(products()).toContainEqual(fresh);
  });

  it("a changed product replaces its entry in the cache", async () => {
    server.use(
      http.patch(`/api/catalog/products/${first.id}`, () =>
        HttpResponse.json({ ...first, price: 99 }),
      ),
      http.get("/api/catalog", async () => {
        await delay("infinite");
      }),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(() => useSaveProduct(), { wrapper });

    await act(() =>
      result.current.mutateAsync({ id: first.id, changes: { price: 99 } }),
    );

    expect(products().find((one) => one.id === first.id)?.price).toBe(99);
    expect(products()).toHaveLength(smallCatalog.products.length);
  });

  it("two saves of one product are sent one after the other", async () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const sent: unknown[] = [];
    server.use(
      http.patch(`/api/catalog/products/${first.id}`, async ({ request }) => {
        sent.push(await request.json());
        await gate;
        return HttpResponse.json(first);
      }),
    );
    const { client, wrapper } = setup();
    const { result } = renderHook(
      () => ({
        one: useSaveProduct(first.id),
        two: useSaveProduct(first.id),
      }),
      { wrapper },
    );

    act(() => {
      result.current.one.mutate({ id: first.id, changes: { price: 1 } });
      result.current.two.mutate({ id: first.id, changes: { price: 2 } });
    });
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(sent).toEqual([{ price: 1 }]);
    release();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(sent).toEqual([{ price: 1 }, { price: 2 }]);
  });

  it("a refusal with name_taken reaches the caller and shows no toast", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.post("/api/catalog/products", () =>
        HttpResponse.json(
          {
            error: {
              code: "name_taken",
              message: "Butter is already in the catalog.",
            },
          },
          { status: 409 },
        ),
      ),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(() => useSaveProduct(), { wrapper });

    const refused = await act(() =>
      result.current.mutateAsync({ create: fresh }).catch((e: unknown) => e),
    );

    expect(refused).toBeInstanceOf(ApiRequestError);
    expect(refused).toMatchObject({ status: 409, code: "name_taken" });
    expect(shown).not.toHaveBeenCalled();
    expect(products()).toEqual(smallCatalog.products);
    shown.mockRestore();
  });

  it("a removed product leaves the cache at once", async () => {
    server.use(
      http.delete(`/api/catalog/products/${first.id}`, async () => {
        await delay(50);
        return new HttpResponse(null, { status: 204 });
      }),
      http.get("/api/catalog", async () => {
        await delay("infinite");
      }),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(() => useRemoveProduct(first.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate(first);
    });

    await waitFor(() => {
      expect(products().some((one) => one.id === first.id)).toBe(false);
    });
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true);
    });
  });

  it.each([
    ["first", first],
    ["second", second],
  ])(
    'a failed remove puts the %s product back in its place and shows the "not saved" toast',
    async (_, product) => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      server.use(
        http.delete(`/api/catalog/products/${product.id}`, () =>
          HttpResponse.json({}, { status: 500 }),
        ),
        http.get("/api/catalog", async () => {
          await delay("infinite");
        }),
      );
      const { wrapper, products } = setup();
      const { result } = renderHook(() => useRemoveProduct(first.id), {
        wrapper,
      });

      act(() => {
        result.current.mutate(product);
      });

      await waitFor(() => {
        expect(result.current.isError).toBe(true);
      });
      expect(products()).toEqual(smallCatalog.products);
      expect(shown).toHaveBeenCalledOnce();
      expect(shown.mock.calls[0]?.[0].description).toContain(
        `${product.name} wasn't saved.`,
      );
      shown.mockRestore();
    },
  );

  it("a product that is already gone (404 [Not Found]) stays removed", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.delete(`/api/catalog/products/${first.id}`, () =>
        HttpResponse.json(
          { error: { code: "not_found", message: "Not found" } },
          { status: 404 },
        ),
      ),
      http.get("/api/catalog", async () => {
        await delay("infinite");
      }),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(() => useRemoveProduct(first.id), {
      wrapper,
    });

    await act(() => result.current.mutateAsync(first));

    expect(products().some((one) => one.id === first.id)).toBe(false);
    expect(shown).not.toHaveBeenCalled();
    shown.mockRestore();
  });

  it("a restored product comes back with every field", async () => {
    const sent = vi.fn<(body: unknown) => void>();
    server.use(
      http.post("/api/catalog/products", async ({ request }) => {
        sent((await request.json()) as unknown);
        return HttpResponse.json(fresh, { status: 201 });
      }),
      http.get("/api/catalog", async () => {
        await delay("infinite");
      }),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(() => useRestoreProduct(fresh.id), {
      wrapper,
    });

    await act(() => result.current.mutateAsync(fresh));

    expect(sent).toHaveBeenCalledWith(fresh);
    expect(products()).toContainEqual(fresh);
  });

  it.each([
    [409, "name_taken", "Butter is already in the catalog."],
    [500, "internal", "Butter wasn't saved."],
  ])(
    "a refused restore (%i, %s) says why it failed",
    async (status, code, text) => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      const message = "Butter is already in the catalog.";
      server.use(
        http.post("/api/catalog/products", () =>
          HttpResponse.json({ error: { code, message } }, { status }),
        ),
      );
      const { wrapper } = setup();
      const { result } = renderHook(() => useRestoreProduct(fresh.id), {
        wrapper,
      });

      await act(() => result.current.mutateAsync(fresh).catch(() => undefined));

      expect(shown).toHaveBeenCalledOnce();
      expect(shown.mock.calls[0]?.[0].description).toMatch(
        new RegExp(`^${text}`),
      );
      shown.mockRestore();
    },
  );
});

describe("the product hooks, writes in flight together", () => {
  it("a save with no catalog in the cache writes nothing and does not fail", async () => {
    server.use(
      http.post("/api/catalog/products", () =>
        HttpResponse.json(fresh, { status: 201 }),
      ),
      http.get("/api/catalog", async () => {
        await delay("infinite");
      }),
    );
    const client = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useSaveProduct(), { wrapper });

    await act(() => result.current.mutateAsync({ create: fresh }));

    expect(client.getQueryData(key)).toBeUndefined();
  });

  it("a removal with no catalog in the cache does not fail", async () => {
    server.use(
      http.delete(
        `/api/catalog/products/${first.id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    const { client, wrapper } = setup();
    client.removeQueries({ queryKey: key });
    const { result } = renderHook(() => useRemoveProduct(first.id), {
      wrapper,
    });

    await act(() => result.current.mutateAsync(first));

    expect(client.getQueryData(key)).toBeUndefined();
  });

  it("a failed removal of a product the catalog does not hold puts it last", async () => {
    server.use(
      http.delete(`/api/catalog/products/${fresh.id}`, () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(() => useRemoveProduct(fresh.id), {
      wrapper,
    });

    await act(() => result.current.mutateAsync(fresh).catch(() => undefined));

    expect(products()).toEqual([...smallCatalog.products, fresh]);
  });

  it("a failed removal does not add a product that is already back", async () => {
    let fail: () => void = () => undefined;
    const failed = new Promise<void>((resolve) => {
      fail = resolve;
    });
    server.use(
      http.delete(`/api/catalog/products/${first.id}`, async () => {
        await failed;
        return HttpResponse.json({}, { status: 500 });
      }),
    );
    const { client, wrapper, products } = setup();
    const { result } = renderHook(() => useRemoveProduct(first.id), {
      wrapper,
    });

    act(() => {
      result.current.mutate(first);
    });
    await waitFor(() => {
      expect(products()).not.toContainEqual(first);
    });
    // The catalog loaded again meanwhile, as on a return to the tab.
    client.setQueryData(key, smallCatalog);
    fail();
    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });

    expect(products()).toEqual(smallCatalog.products);
  });

  it("a save and a removal leave other screens' queries and changes alone", async () => {
    const read = vi.fn();
    server.use(
      http.post("/api/catalog/products", () =>
        HttpResponse.json(fresh, { status: 201 }),
      ),
      http.delete(
        `/api/catalog/products/${first.id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.get("/api/catalog", () => {
        read();
        return HttpResponse.json(smallCatalog);
      }),
    );
    const { client, wrapper } = setup();
    client.setQueryData(["answered"], "x");
    const { result } = renderHook(
      () => ({
        save: useSaveProduct(),
        remove: useRemoveProduct(first.id),
        catalog: useCatalog(),
        waiting: useQuery({
          queryKey: ["waiting"],
          queryFn: () => new Promise<string>(() => {}),
        }),
        // A change of another screen, in flight meanwhile.
        other: useMutation({ mutationFn: () => new Promise<void>(() => {}) }),
      }),
      { wrapper },
    );
    act(() => {
      result.current.other.mutate();
    });

    await act(() => result.current.save.mutateAsync({ create: fresh }));
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(1);
    });
    await act(() => result.current.remove.mutateAsync(first));
    await waitFor(() => {
      expect(read).toHaveBeenCalledTimes(2);
    });

    expect(client.getQueryState(["waiting"])?.fetchStatus).toBe("fetching");
    expect(client.getQueryState(["answered"])?.isInvalidated).toBe(false);
  });

  it("NET-1.5: a removal whose answer was lost shows the product gone", async () => {
    server.use(
      http.delete(`/api/catalog/products/${first.id}`, () =>
        HttpResponse.error(),
      ),
      http.get("/api/catalog", () =>
        HttpResponse.json({
          ...smallCatalog,
          products: smallCatalog.products.filter((one) => one.id !== first.id),
        }),
      ),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(
      () => ({ remove: useRemoveProduct(first.id), catalog: useCatalog() }),
      { wrapper },
    );

    await act(() =>
      result.current.remove.mutateAsync(first).catch(() => undefined),
    );

    await waitFor(() => {
      expect(products()).toEqual(smallCatalog.products.slice(1));
    });
  });

  it("NET-1.5: a restore whose answer was lost shows the product back", async () => {
    server.use(
      http.post("/api/catalog/products", () => HttpResponse.error()),
      http.get("/api/catalog", () =>
        HttpResponse.json({
          ...smallCatalog,
          products: [...smallCatalog.products, fresh],
        }),
      ),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(
      () => ({ restore: useRestoreProduct(fresh.id), catalog: useCatalog() }),
      { wrapper },
    );

    await act(() =>
      result.current.restore.mutateAsync(fresh).catch(() => undefined),
    );

    await waitFor(() => {
      expect(products()).toContainEqual(fresh);
    });
  });

  it("two removals in a row: the first one's refetch does not bring the second product back", async () => {
    // The server answers the refetch with a catalog that still holds B.
    server.use(
      http.delete(`/api/catalog/products/${first.id}`, () => {
        return new HttpResponse(null, { status: 204 });
      }),
      http.delete(`/api/catalog/products/${second.id}`, async () => {
        await delay(150);
        return new HttpResponse(null, { status: 204 });
      }),
      http.get("/api/catalog", () =>
        HttpResponse.json({
          ...smallCatalog,
          products: smallCatalog.products.filter((one) => one.id !== first.id),
        }),
      ),
    );
    const { wrapper, products } = setup();
    // An observer, so that a refetch really runs.
    const { result } = renderHook(
      () => ({
        a: useRemoveProduct(first.id),
        b: useRemoveProduct(second.id),
        catalog: useCatalog(),
      }),
      { wrapper },
    );

    act(() => {
      result.current.a.mutate(first);
      result.current.b.mutate(second);
    });
    await waitFor(() => {
      expect(result.current.a.isSuccess).toBe(true);
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(products().some((one) => one.id === second.id)).toBe(false);
    await waitFor(() => {
      expect(result.current.b.isSuccess).toBe(true);
    });
  });

  it("a refetch skipped for a write still running is made up for when that write fails", async () => {
    const fetched = vi.fn();
    server.use(
      http.delete(
        `/api/catalog/products/${first.id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
      http.post("/api/catalog/products", async () => {
        await delay(100);
        return HttpResponse.json({}, { status: 500 });
      }),
      http.get("/api/catalog", () => {
        fetched();
        return HttpResponse.json(smallCatalog);
      }),
    );
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({
        remove: useRemoveProduct(first.id),
        save: useSaveProduct(),
        catalog: useCatalog(),
      }),
      { wrapper },
    );

    act(() => {
      result.current.save.mutate({ create: fresh });
      result.current.remove.mutate(first);
    });
    await waitFor(() => {
      expect(result.current.remove.isSuccess).toBe(true);
    });
    expect(fetched).not.toHaveBeenCalled();
    await waitFor(() => {
      expect(result.current.save.isError).toBe(true);
    });

    await waitFor(() => {
      expect(fetched).toHaveBeenCalledTimes(1);
    });
  });

  it("a save cancels a catalog fetch in flight, so it cannot land over the write", async () => {
    server.use(
      http.post("/api/catalog/products", () =>
        HttpResponse.json(fresh, { status: 201 }),
      ),
      http.get("/api/catalog", async () => {
        await delay(100);
        return HttpResponse.json(smallCatalog);
      }),
    );
    const { client, wrapper, products } = setup();
    const { result } = renderHook(() => useSaveProduct(), { wrapper });
    // A fetch with no observer, as the route loader's.
    const loading = client.query({
      queryKey: key,
      queryFn: () => getCatalog(),
      staleTime: 0,
    });
    loading.catch(() => undefined);

    await act(() => result.current.mutateAsync({ create: fresh }));
    await new Promise((resolve) => setTimeout(resolve, 200));

    expect(products()).toContainEqual(fresh);
  });

  it("a product saved while the first load runs: the catalog still arrives, with the product", async () => {
    let saved = false;
    let loads = 0;
    server.use(
      http.post("/api/catalog/products", () => {
        saved = true;
        return HttpResponse.json(fresh, { status: 201 });
      }),
      http.get("/api/catalog", async () => {
        loads += 1;
        if (!saved) await delay("infinite");
        return HttpResponse.json({
          ...smallCatalog,
          products: [...smallCatalog.products, fresh],
        });
      }),
    );
    const { client, wrapper, products } = setup();
    client.removeQueries({ queryKey: key });
    const { result } = renderHook(
      () => ({ catalog: useCatalog(), save: useSaveProduct() }),
      { wrapper },
    );
    await waitFor(() => {
      expect(loads).toBe(1);
    });

    await act(() => result.current.save.mutateAsync({ create: fresh }));

    await waitFor(() => {
      expect(products()).toEqual([...smallCatalog.products, fresh]);
    });
  });
});

describe("findProduct", () => {
  it("finds a product by its name, whatever the case", () => {
    expect(findProduct(smallCatalog, "CRÈME FRAÎCHE")?.id).toBe("p2");
    expect(findProduct(smallCatalog, "Nothing like it")).toBeUndefined();
  });
});
