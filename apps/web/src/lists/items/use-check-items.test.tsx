// What is tested: the hook that sets many items' checked times at once
// (use-check-items.ts).
//
// Cases:
// - the items are sent in one PATCH and the answered items replace the cached
//   ones
// - a refusal reaches the caller, the cache stays and no toast shows

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { ListWithItems } from "@szop/shared";
import { ApiRequestError } from "../../api/client.ts";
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
});
