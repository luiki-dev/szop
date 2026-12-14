// What is tested: the hooks that save, remove and restore a product
// (use-products.ts), and findProduct: what the cache holds after each, and
// when the user is told.
//
// Cases:
// - the product hooks:
//   - a created product is in the cache after the answer, before the refetch
//   - a changed product replaces its entry in the cache
//   - a refusal with name_taken reaches the caller and shows no toast
//   - a removed product leaves the cache at once
//   - a failed remove puts the product back in its place and shows the "not
//     saved" toast
//   - a product that is already gone (404 [Not Found]) stays removed
//   - a restored product comes back with every field
// - findProduct:
//   - finds a product by its name, whatever the case

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CatalogProduct, CatalogResponse } from "@szop/shared";
import { ApiRequestError } from "../api/client.ts";
import * as toasts from "../shell/toasts.tsx";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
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
    const { result } = renderHook(() => useRemoveProduct(), { wrapper });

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

  it('a failed remove puts the product back in its place and shows the "not saved" toast', async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.delete(`/api/catalog/products/${second.id}`, () =>
        HttpResponse.json({}, { status: 500 }),
      ),
      http.get("/api/catalog", async () => {
        await delay("infinite");
      }),
    );
    const { wrapper, products } = setup();
    const { result } = renderHook(() => useRemoveProduct(), { wrapper });

    act(() => {
      result.current.mutate(second);
    });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(products()).toEqual(smallCatalog.products);
    expect(shown).toHaveBeenCalledOnce();
    expect(shown.mock.calls[0]?.[0].description).toContain(
      `${second.name} wasn't saved.`,
    );
    shown.mockRestore();
  });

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
    const { result } = renderHook(() => useRemoveProduct(), { wrapper });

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
    const { result } = renderHook(() => useRestoreProduct(), { wrapper });

    await act(() => result.current.mutateAsync(fresh));

    expect(sent).toHaveBeenCalledWith(fresh);
    expect(products()).toContainEqual(fresh);
  });
});

describe("findProduct", () => {
  it("finds a product by its name, whatever the case", () => {
    expect(findProduct(smallCatalog, "CRÈME FRAÎCHE")?.id).toBe("p2");
    expect(findProduct(smallCatalog, "Nothing like it")).toBeUndefined();
  });
});
