// What is tested: the hook that loads the catalog (use-catalog.ts).
//
// Cases:
// - useCatalog:
//   - keeps the catalog under the query key catalog
//   - a mount within a minute of the last answer does not fetch
//   - a mount after a minute fetches, and the old answer stays on screen
//     meanwhile

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import { createElement, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { useCatalog } from "./use-catalog.ts";

describe("useCatalog", () => {
  it("keeps the catalog under the query key catalog", async () => {
    server.use(http.get("/api/catalog", () => HttpResponse.json(smallCatalog)));
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);

    renderHook(() => useCatalog(), { wrapper });

    await waitFor(() => {
      expect(queryClient.getQueryData(["catalog"])).toEqual(smallCatalog);
    });
  });

  // The cache is primed with a given age, so no clock is faked.
  function mountWithAge(ageMs: number) {
    const fetched = vi.fn();
    server.use(
      http.get("/api/catalog", async () => {
        fetched();
        await delay("infinite");
      }),
    );
    const queryClient = new QueryClient();
    queryClient.setQueryData(["catalog"], smallCatalog, {
      updatedAt: Date.now() - ageMs,
    });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: queryClient }, children);
    const view = renderHook(() => useCatalog(), { wrapper });
    return { fetched, view };
  }

  it("a mount within a minute of the last answer does not fetch", async () => {
    const { fetched, view } = mountWithAge(30_000);

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(fetched).not.toHaveBeenCalled();
    expect(view.result.current.data).toEqual(smallCatalog);
  });

  it("a mount after a minute fetches, and the old answer stays on screen meanwhile", async () => {
    const { fetched, view } = mountWithAge(61_000);

    await waitFor(() => {
      expect(fetched).toHaveBeenCalledTimes(1);
    });
    expect(view.result.current.data).toEqual(smallCatalog);
    expect(view.result.current.isFetching).toBe(true);
  });
});
