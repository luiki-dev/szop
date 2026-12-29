// What is tested: the hook that sets many items' checked times at once
// (use-check-items.ts).
//
// Cases:
// - the items are sent in one PATCH and the answered items replace the cached
//   ones
// - a refusal reaches the caller, the cache stays and no toast shows
// - the times are in the cache before the answer, and a refusal puts back only
//   the items sent
// - SHR-4.6: an item set names nobody before the answer, the others keep who
//   checked them
// - a second call waits for the first one's answer, and the first one's
//   answer does not undo it
// - NET-1.5: calls that all fail end at the times before them, also for an
//   item only some of them hold
// - NET-1.5: the last of the calls to settle loads the list again

import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ListWithItems } from "@szop/shared";
import { ApiRequestError, getList } from "../../api/client.ts";
import * as toasts from "../../shell/toasts.tsx";
import { bananas, listId, listWith, milk } from "../../test/items.ts";
import { server } from "../../test/server.ts";
import { useCheckItems } from "./use-check-items.ts";

const key = ["lists", listId];
const path = `/api/lists/${listId}/items`;
const at = "2026-12-19T10:00:00.000Z";

function setup() {
  const client = new QueryClient();
  client.setQueryData(key, listWith({ ...bananas, checkedAt: at }, milk));
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

const neverRefetch = http.get(`/api/lists/${listId}`, async () => {
  await delay("infinite");
});

describe("useCheckItems", () => {
  it("the items are sent in one PATCH and the answered items replace the cached ones", async () => {
    let body: unknown;
    server.use(
      http.patch(path, async ({ request }) => {
        body = await request.json();
        return HttpResponse.json({ items: [bananas] });
      }),
      neverRefetch,
    );
    const { wrapper, client } = setup();
    const { result } = renderHook(() => useCheckItems(listId), { wrapper });

    await act(() =>
      result.current.mutateAsync({
        items: [{ id: bananas.id, checkedAt: null }],
      }),
    );

    expect(body).toEqual({ items: [{ id: bananas.id, checkedAt: null }] });
    expect(client.getQueryData<ListWithItems>(key)?.items).toEqual([
      bananas,
      milk,
    ]);
  });

  it("a refusal reaches the caller, the cache stays and no toast shows", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.patch(path, () =>
        HttpResponse.json(
          { error: { code: "not_found", message: "No." } },
          { status: 404 },
        ),
      ),
      neverRefetch,
    );
    const { wrapper, client } = setup();
    const { result } = renderHook(() => useCheckItems(listId), { wrapper });

    const refused = await act(() =>
      result.current
        .mutateAsync({ items: [{ id: bananas.id, checkedAt: null }] })
        .catch((e: unknown) => e),
    );

    expect(refused).toBeInstanceOf(ApiRequestError);
    expect(client.getQueryData<ListWithItems>(key)?.items[0]?.checkedAt).toBe(
      at,
    );
    expect(shown).not.toHaveBeenCalled();
    shown.mockRestore();
  });

  it("SHR-4.6: an item set names nobody before the answer, the others keep who checked them", async () => {
    const checkedBy = "0198d000-0000-7000-8000-000000000001";
    server.use(
      http.patch(path, () => delay("infinite")),
      neverRefetch,
    );
    const { wrapper, client } = setup();
    client.setQueryData(
      key,
      listWith(
        { ...bananas, checkedAt: at, checkedBy },
        { ...milk, checkedAt: at, checkedBy },
      ),
    );
    const { result } = renderHook(() => useCheckItems(listId), { wrapper });

    act(() => {
      result.current.mutate({ items: [{ id: bananas.id, checkedAt: null }] });
    });

    await waitFor(() => {
      expect(client.getQueryData<ListWithItems>(key)?.items).toEqual([
        bananas,
        { ...milk, checkedAt: at, checkedBy },
      ]);
    });
  });

  it("the times are in the cache before the answer, and a refusal puts back only the items sent", async () => {
    server.use(
      http.patch(path, async () => {
        await delay(50);
        return HttpResponse.json(
          { error: { code: "not_found", message: "No." } },
          { status: 404 },
        );
      }),
      neverRefetch,
    );
    const { wrapper, client } = setup();
    const { result } = renderHook(() => useCheckItems(listId), { wrapper });

    let refused: Promise<unknown> = Promise.resolve();
    act(() => {
      refused = result.current
        .mutateAsync({ items: [{ id: bananas.id, checkedAt: null }] })
        .catch((e: unknown) => e);
    });
    await waitFor(() => {
      expect(
        client.getQueryData<ListWithItems>(key)?.items[0]?.checkedAt,
      ).toBeNull();
    });
    // Another item's change meanwhile keeps its state through the rollback.
    client.setQueryData<ListWithItems>(
      key,
      (list) =>
        list && {
          ...list,
          items: list.items.map((i) =>
            i.id === milk.id ? { ...i, checkedAt: at } : i,
          ),
        },
    );
    await act(() => refused);

    const items = client.getQueryData<ListWithItems>(key)?.items;
    expect(items?.[0]?.checkedAt).toBe(at);
    expect(items?.[1]?.checkedAt).toBe(at);
  });

  it("a second call waits for the first one's answer, and the first one's answer does not undo it", async () => {
    const order: unknown[] = [];
    server.use(
      http.patch(path, async ({ request }) => {
        const body = (await request.json()) as {
          items: { id: string; checkedAt: string | null }[];
        };
        order.push(body.items[0]?.checkedAt);
        if (order.length === 1) await delay(50);
        return HttpResponse.json({
          items: body.items.map((one) => ({ ...bananas, ...one })),
        });
      }),
      neverRefetch,
    );
    const { wrapper, client } = setup();
    const { result } = renderHook(() => useCheckItems(listId), { wrapper });

    await act(async () => {
      const first = result.current.mutateAsync({
        items: [{ id: bananas.id, checkedAt: null }],
      });
      const second = result.current.mutateAsync({
        items: [{ id: bananas.id, checkedAt: at }],
      });
      await Promise.all([first, second]);
    });

    expect(order).toEqual([null, at]);
    expect(client.getQueryData<ListWithItems>(key)?.items[0]?.checkedAt).toBe(
      at,
    );
  });

  it("NET-1.5: calls that all fail end at the times before them, also for an item only some of them hold", async () => {
    const later = "2026-12-19T11:00:00.000Z";
    server.use(
      http.patch(path, () => new HttpResponse(null, { status: 500 })),
      neverRefetch,
    );
    const { wrapper, client } = setup();
    const before = client.getQueryData<ListWithItems>(key)?.items;
    const { result } = renderHook(() => useCheckItems(listId), { wrapper });
    const both = (checkedAt: string | null) => ({
      items: [bananas, milk].map(({ id }) => ({ id, checkedAt })),
    });

    act(() => {
      result.current.mutate(both(later));
      result.current.mutate({ items: [{ id: milk.id, checkedAt: null }] });
      result.current.mutate(both(null));
    });
    await waitFor(() => {
      expect(client.isMutating()).toBe(3);
    });

    await waitFor(() => {
      expect(client.isMutating()).toBe(0);
    });
    expect(client.getQueryData<ListWithItems>(key)?.items).toEqual(before);
  });

  it("NET-1.5: the last of the calls to settle loads the list again", async () => {
    let answered = 0;
    const loadedAfter: number[] = [];
    server.use(
      http.patch(path, () => {
        answered += 1;
        return new HttpResponse(null, { status: 500 });
      }),
      http.get(`/api/lists/${listId}`, () => {
        loadedAfter.push(answered);
        return HttpResponse.json(listWith(bananas, milk));
      }),
    );
    const { wrapper, client } = setup();
    // The page shows the list: an observer, so the reload runs.
    const { result } = renderHook(
      () => {
        useQuery({
          queryKey: key,
          queryFn: () => getList(listId),
          staleTime: Infinity,
        });
        return useCheckItems(listId);
      },
      { wrapper },
    );

    act(() => {
      result.current.mutate({ items: [{ id: bananas.id, checkedAt: null }] });
      result.current.mutate({ items: [{ id: milk.id, checkedAt: at }] });
    });

    await waitFor(() => {
      expect(client.getQueryData<ListWithItems>(key)?.items).toEqual([
        bananas,
        milk,
      ]);
    });
    expect(loadedAfter).toEqual([2]);
  });
});
