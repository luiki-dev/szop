// What is tested: the category hooks (use-categories.ts): what the cache
// holds after each write, and when the user is told.
//
// Cases:
// - a created category is in the cache after the answer
// - a moved category takes the answered parent and position
// - name_taken, too_deep and inside_itself reach the caller and show no toast
// - a reorder is in the cache before the answer, the other levels as they
//   were; another screen's query runs on
// - a reorder sends the parent and the IDs
// - a failed reorder puts the old order back and shows the "not saved" toast
// - NET-1.5: two reorders that both fail end at the order before them
// - order_stale puts the old order back, refetches the catalog and says why
// - a removed category leaves the cache with its subcategories only when the
//   answer comes
// - a failed remove keeps the category and its subcategories, and says so
// - a category that is already gone (404 [Not Found]) stays removed
// - a removed category makes the lists' items load again
// - the usage count is fetched for the category
// - a failed usage count is an error, not a count
// - two writes run one after the other: the second is sent after the first
//   is answered

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CatalogCategory, CatalogResponse } from "@szop/shared";
import { ApiRequestError } from "../api/client.ts";
import * as toasts from "../shell/toasts.tsx";
import { listId, listWith } from "../test/items.ts";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { useCatalog } from "./use-catalog.ts";
import {
  useCategoryUsage,
  useRemoveCategory,
  useReorderCategories,
  useSaveCategory,
} from "./use-categories.ts";

const key = ["catalog"];
const fresh = { id: "c9", parentId: null, position: 3, name: "Drinks" };
const topLevel = ["c5", "c6", "c1"];

function setup() {
  const client = new QueryClient();
  client.setQueryData<CatalogResponse>(key, smallCatalog);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const categories = () =>
    client.getQueryData<CatalogResponse>(key)?.categories ?? [];
  // The IDs of one level, in the cache's positions.
  const level = (parentId: string | null) =>
    categories()
      .filter((one) => one.parentId === parentId)
      .toSorted((a, b) => a.position - b.position)
      .map((one) => one.id);
  return { client, wrapper, categories, level };
}

const refusal = (code: string, status = 409) =>
  HttpResponse.json({ error: { code, message: `Said ${code}.` } }, { status });
const neverRefetch = http.get("/api/catalog", async () => {
  await delay("infinite");
});

describe("the category hooks", () => {
  it("a created category is in the cache after the answer", async () => {
    server.use(
      http.post("/api/catalog/categories", () =>
        HttpResponse.json(fresh, { status: 201 }),
      ),
      neverRefetch,
    );
    const { wrapper, categories } = setup();
    const { result } = renderHook(() => useSaveCategory(), { wrapper });

    await act(() =>
      result.current.mutateAsync({
        create: { id: "c9", parentId: null, name: "Drinks" },
      }),
    );

    expect(categories()).toContainEqual(fresh);
  });

  it("a moved category takes the answered parent and position", async () => {
    server.use(
      http.patch("/api/catalog/categories/c4", () =>
        HttpResponse.json({
          id: "c4",
          parentId: "c5",
          position: 0,
          name: "Cheese",
        }),
      ),
      neverRefetch,
    );
    const { wrapper, categories } = setup();
    const { result } = renderHook(() => useSaveCategory(), { wrapper });

    await act(() =>
      result.current.mutateAsync({ id: "c4", changes: { parentId: "c5" } }),
    );

    expect(categories().find((one) => one.id === "c4")).toMatchObject({
      parentId: "c5",
      position: 0,
    });
    expect(categories()).toHaveLength(smallCatalog.categories.length);
  });

  it.each(["name_taken", "too_deep", "inside_itself"])(
    "a refusal with %s reaches the caller and shows no toast",
    async (code) => {
      const shown = vi.spyOn(toasts.toastManager, "add");
      server.use(http.patch("/api/catalog/categories/c4", () => refusal(code)));
      const { wrapper } = setup();
      const { result } = renderHook(() => useSaveCategory(), { wrapper });

      const refused = await act(() =>
        result.current
          .mutateAsync({ id: "c4", changes: { parentId: "c5" } })
          .catch((e: unknown) => e),
      );

      expect(refused).toBeInstanceOf(ApiRequestError);
      expect(refused).toMatchObject({ status: 409, code });
      expect(shown).not.toHaveBeenCalled();
      shown.mockRestore();
    },
  );

  it("a reorder is in the cache before the answer, the other levels as they were; another screen's query runs on", async () => {
    server.use(
      http.put("/api/catalog/categories/order", async () => {
        await delay("infinite");
      }),
    );
    const { client, wrapper, categories, level } = setup();
    let answerLists: (lists: string[]) => void = () => undefined;
    const lists = client.query({
      queryKey: ["lists"],
      queryFn: () => new Promise<string[]>((done) => (answerLists = done)),
    });
    const { result } = renderHook(() => useReorderCategories(null), {
      wrapper,
    });

    act(() => {
      result.current.mutate(topLevel);
    });

    await waitFor(() => {
      expect(level(null)).toEqual(topLevel);
    });
    const below = (all: CatalogCategory[]) =>
      all.filter((one) => one.parentId !== null);
    expect(below(categories())).toEqual(below(smallCatalog.categories));
    answerLists(["Party"]);
    await expect(lists).resolves.toEqual(["Party"]);
  });

  it("a reorder sends the parent and the IDs", async () => {
    let body: unknown;
    server.use(
      http.put("/api/catalog/categories/order", async ({ request }) => {
        body = await request.json();
        return new HttpResponse(null, { status: 204 });
      }),
      neverRefetch,
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => useReorderCategories("c1"), {
      wrapper,
    });

    await act(() => result.current.mutateAsync(["c4", "c2"]));

    expect(body).toEqual({ parentId: "c1", ids: ["c4", "c2"] });
  });

  it('a failed reorder puts the old order back and shows the "not saved" toast', async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.put(
        "/api/catalog/categories/order",
        () => new HttpResponse(null, { status: 500 }),
      ),
      neverRefetch,
    );
    const { wrapper, categories } = setup();
    const { result } = renderHook(() => useReorderCategories(null), {
      wrapper,
    });

    await act(() => result.current.mutateAsync(topLevel).catch(() => null));

    expect(categories()).toEqual(smallCatalog.categories);
    expect(shown).toHaveBeenCalledOnce();
    expect(shown.mock.calls[0]?.[0].description).toBe(
      "The order wasn't saved. Check your connection and try again.",
    );
    shown.mockRestore();
  });

  it("NET-1.5: two reorders that both fail end at the order before them", async () => {
    let answer = (): void => undefined;
    const answered = new Promise<void>((resolve) => (answer = resolve));
    server.use(
      http.put("/api/catalog/categories/order", async () => {
        await answered;
        return new HttpResponse(null, { status: 500 });
      }),
      neverRefetch,
    );
    const { client, wrapper, level } = setup();
    const before = level(null);
    const { result } = renderHook(() => useReorderCategories(null), {
      wrapper,
    });

    act(() => {
      result.current.mutate(topLevel);
      result.current.mutate(topLevel.toReversed());
    });
    await waitFor(() => {
      expect(level(null)).toEqual(topLevel.toReversed());
    });
    answer();

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(level(null)).toEqual(before);
  });

  it("order_stale puts the old order back, refetches the catalog and says why", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    let fetched = 0;
    server.use(
      http.put("/api/catalog/categories/order", () => refusal("order_stale")),
      http.get("/api/catalog", () => {
        fetched += 1;
        return HttpResponse.json(smallCatalog);
      }),
    );
    const { wrapper, level } = setup();
    const before = level(null);
    // The page shows the catalog: an observer, so the refetch runs.
    const { result } = renderHook(
      () => ({ order: useReorderCategories(null), catalog: useCatalog() }),
      { wrapper },
    );

    await act(() =>
      result.current.order.mutateAsync(topLevel).catch(() => null),
    );

    await waitFor(() => {
      expect(fetched).toBe(1);
    });
    expect(level(null)).toEqual(before);
    expect(shown.mock.calls[0]?.[0].description).toBe("Said order_stale.");
    shown.mockRestore();
  });

  it("a removed category leaves the cache with its subcategories only when the answer comes", async () => {
    let answer = (): void => {};
    const gate = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.delete("/api/catalog/categories/c1", async () => {
        await gate;
        return new HttpResponse(null, { status: 204 });
      }),
      neverRefetch,
    );
    const { wrapper, categories } = setup();
    const { result } = renderHook(() => useRemoveCategory(), { wrapper });

    act(() => {
      result.current.mutate("c1");
    });
    // Still waiting: the category is on the page.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(categories()).toHaveLength(smallCatalog.categories.length);

    await act(async () => {
      answer();
      await gate;
    });
    await waitFor(() => {
      expect(categories().map((one) => one.id)).toEqual(["c5", "c6"]);
    });
  });

  it("a failed remove keeps the category and its subcategories, and says so", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.delete(
        "/api/catalog/categories/c1",
        () => new HttpResponse(null, { status: 500 }),
      ),
      neverRefetch,
    );
    const { wrapper, categories } = setup();
    const { result } = renderHook(() => useRemoveCategory(), { wrapper });

    await act(() => result.current.mutateAsync("c1").catch(() => null));

    expect(
      categories()
        .map((one) => one.id)
        .toSorted(),
    ).toEqual(smallCatalog.categories.map((one) => one.id).toSorted());
    expect(shown).toHaveBeenCalledOnce();
    shown.mockRestore();
  });

  it("a category that is already gone (404 [Not Found]) stays removed", async () => {
    server.use(
      http.delete(
        "/api/catalog/categories/c6",
        () => new HttpResponse(null, { status: 404 }),
      ),
      neverRefetch,
    );
    const { wrapper, categories } = setup();
    const { result } = renderHook(() => useRemoveCategory(), { wrapper });

    await act(() => result.current.mutateAsync("c6"));

    expect(categories().some((one) => one.id === "c6")).toBe(false);
  });

  it("the usage count is fetched for the category", async () => {
    server.use(
      http.get("/api/catalog/categories/c1/usage", () =>
        HttpResponse.json({ items: 7 }),
      ),
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => useCategoryUsage("c1"), { wrapper });

    await waitFor(() => {
      expect(result.current.data).toBe(7);
    });
  });

  it("a removed category makes the lists' items load again", async () => {
    server.use(
      http.delete(
        "/api/catalog/categories/c6",
        () => new HttpResponse(null, { status: 204 }),
      ),
      neverRefetch,
    );
    const { wrapper, client } = setup();
    client.setQueryData(["lists", listId], listWith());
    const { result } = renderHook(() => useRemoveCategory(), { wrapper });

    await act(() => result.current.mutateAsync("c6"));

    expect(client.getQueryState(["lists", listId])?.isInvalidated).toBe(true);
  });

  it("a failed usage count is an error, not a count", async () => {
    server.use(
      http.get(
        "/api/catalog/categories/c1/usage",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => useCategoryUsage("c1"), { wrapper });

    await waitFor(() => {
      expect(result.current.isError).toBe(true);
    });
    expect(result.current.data).toBeUndefined();
  });

  it("two writes run one after the other: the second is sent after the first is answered", async () => {
    const seen: string[] = [];
    server.use(
      http.post("/api/catalog/categories", async () => {
        seen.push("post sent");
        await delay(50);
        seen.push("post answered");
        return HttpResponse.json(fresh, { status: 201 });
      }),
      http.put("/api/catalog/categories/order", () => {
        seen.push("put sent");
        return new HttpResponse(null, { status: 204 });
      }),
      neverRefetch,
    );
    const { wrapper } = setup();
    const { result } = renderHook(
      () => ({
        save: useSaveCategory(),
        order: useReorderCategories(null),
      }),
      { wrapper },
    );

    await act(async () => {
      const saved = result.current.save.mutateAsync({
        create: { id: "c9", parentId: null, name: "Drinks" },
      });
      const ordered = result.current.order.mutateAsync(topLevel);
      await Promise.all([saved, ordered]);
    });

    expect(seen).toEqual(["post sent", "post answered", "put sent"]);
  });
});
