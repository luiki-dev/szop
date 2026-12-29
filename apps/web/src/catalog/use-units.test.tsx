// What is tested: the unit hooks (use-units.ts): what the cache holds after
// each write, and when the user is told.
//
// Cases:
// - UNT-1.8: a created unit lands in its alphabetical place in the cache
// - UNT-1.8: a renamed unit moves to its new alphabetical place
// - a step change keeps the unit's place
// - a refusal with name_taken reaches the caller and shows no toast
// - a removed unit stays in the cache until the server has answered, then
//   leaves
// - a failed remove leaves the unit and shows the "not saved" toast
// - a unit that is already gone (404 [Not Found]) stays removed
// - a removed unit makes the lists' items load again, so the labels show

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import type { CatalogResponse } from "@szop/shared";
import { ApiRequestError } from "../api/client.ts";
import * as toasts from "../shell/toasts.tsx";
import { smallCatalog } from "../test/catalog.ts";
import { listId, listWith } from "../test/items.ts";
import { server } from "../test/server.ts";
import { useRemoveUnit, useSaveUnit } from "./use-units.ts";

const key = ["catalog"];
const g = { id: "ug", name: "g", step: 100 };
const kg = { id: "ukg", name: "kg", step: 500 };
const pcs = { id: "upcs", name: "pcs", step: 1000 };
const box = { id: "ubox", name: "box", step: 1000 };

function setup() {
  const client = new QueryClient();
  client.setQueryData<CatalogResponse>(key, {
    ...smallCatalog,
    units: [g, kg, pcs],
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  const names = () =>
    client.getQueryData<CatalogResponse>(key)?.units.map((one) => one.name);
  return { client, wrapper, names };
}

const neverRefetch = http.get("/api/catalog", async () => {
  await delay("infinite");
});

describe("the unit hooks", () => {
  it("UNT-1.8: a created unit lands in its alphabetical place in the cache", async () => {
    server.use(
      http.post("/api/catalog/units", () =>
        HttpResponse.json(box, { status: 201 }),
      ),
      neverRefetch,
    );
    const { wrapper, names } = setup();
    const { result } = renderHook(() => useSaveUnit(), { wrapper });

    await act(() =>
      result.current.mutateAsync({
        create: { id: box.id, name: "box", step: 1000 },
      }),
    );

    expect(names()).toEqual(["box", "g", "kg", "pcs"]);
  });

  it("UNT-1.8: a renamed unit moves to its new alphabetical place", async () => {
    server.use(
      http.patch(`/api/catalog/units/${pcs.id}`, () =>
        HttpResponse.json({ ...pcs, name: "each" }),
      ),
      neverRefetch,
    );
    const { wrapper, names } = setup();
    const { result } = renderHook(() => useSaveUnit(), { wrapper });

    await act(() =>
      result.current.mutateAsync({ id: pcs.id, changes: { name: "each" } }),
    );

    expect(names()).toEqual(["each", "g", "kg"]);
  });

  it("a step change keeps the unit's place", async () => {
    server.use(
      http.patch(`/api/catalog/units/${g.id}`, () =>
        HttpResponse.json({ ...g, step: 50 }),
      ),
      neverRefetch,
    );
    const { wrapper, client, names } = setup();
    const { result } = renderHook(() => useSaveUnit(), { wrapper });

    await act(() =>
      result.current.mutateAsync({ id: g.id, changes: { step: 50 } }),
    );

    expect(names()).toEqual(["g", "kg", "pcs"]);
    expect(client.getQueryData<CatalogResponse>(key)?.units[0]?.step).toBe(50);
  });

  it("a refusal with name_taken reaches the caller and shows no toast", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.post("/api/catalog/units", () =>
        HttpResponse.json(
          { error: { code: "name_taken", message: "A unit named kg exists." } },
          { status: 409 },
        ),
      ),
    );
    const { wrapper } = setup();
    const { result } = renderHook(() => useSaveUnit(), { wrapper });

    const refused = await act(() =>
      result.current
        .mutateAsync({ create: { id: box.id, name: "KG", step: 1 } })
        .catch((e: unknown) => e),
    );

    expect(refused).toBeInstanceOf(ApiRequestError);
    expect(refused).toMatchObject({ status: 409, code: "name_taken" });
    expect(shown).not.toHaveBeenCalled();
    shown.mockRestore();
  });

  it("a removed unit stays in the cache until the server has answered, then leaves", async () => {
    let answer = () => {};
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    server.use(
      http.delete(`/api/catalog/units/${kg.id}`, async () => {
        await answered;
        return new HttpResponse(null, { status: 204 });
      }),
      neverRefetch,
    );
    const { wrapper, names } = setup();
    const { result } = renderHook(() => useRemoveUnit(), { wrapper });

    act(() => {
      result.current.mutate(kg);
    });
    await vi.waitFor(() => {
      expect(result.current.isPending).toBe(true);
    });
    expect(names()).toEqual(["g", "kg", "pcs"]);

    answer();
    await vi.waitFor(() => {
      expect(names()).toEqual(["g", "pcs"]);
    });
  });

  it('a failed remove leaves the unit and shows the "not saved" toast', async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.delete(
        `/api/catalog/units/${kg.id}`,
        () => new HttpResponse(null, { status: 500 }),
      ),
      neverRefetch,
    );
    const { wrapper, names } = setup();
    const { result } = renderHook(() => useRemoveUnit(), { wrapper });

    await act(() => result.current.mutateAsync(kg).catch(() => null));

    expect(names()).toEqual(["g", "kg", "pcs"]);
    expect(shown).toHaveBeenCalledOnce();
    shown.mockRestore();
  });

  it("a unit that is already gone (404 [Not Found]) stays removed", async () => {
    const shown = vi.spyOn(toasts.toastManager, "add");
    server.use(
      http.delete(
        `/api/catalog/units/${kg.id}`,
        () => new HttpResponse(null, { status: 404 }),
      ),
      neverRefetch,
    );
    const { wrapper, names } = setup();
    const { result } = renderHook(() => useRemoveUnit(), { wrapper });

    await act(() => result.current.mutateAsync(kg));

    expect(names()).toEqual(["g", "pcs"]);
    expect(shown).not.toHaveBeenCalled();
    shown.mockRestore();
  });

  it("a removed unit makes the lists' items load again, so the labels show", async () => {
    server.use(
      http.delete(
        `/api/catalog/units/${kg.id}`,
        () => new HttpResponse(null, { status: 204 }),
      ),
      neverRefetch,
    );
    const { wrapper, client } = setup();
    client.setQueryData(["lists", listId], listWith());
    const { result } = renderHook(() => useRemoveUnit(), { wrapper });

    await act(() => result.current.mutateAsync(kg));

    expect(client.getQueryState(["lists", listId])?.isInvalidated).toBe(true);
  });
});
