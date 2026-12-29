// What is tested: the hook that saves the currency (use-currency.ts), for what
// the Settings page's tests (settings-page.test.tsx) cannot show: when the
// catalog is loaded again, and a save without a catalog.
//
// Cases:
// - NET-1.5: the last of the saves to settle loads the catalog again, also
//   while a list is being saved; other screens' queries are left alone
// - with no catalog in the cache a save is still sent, and its failure said

import {
  QueryClient,
  QueryClientProvider,
  useMutation,
} from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { expect, it, vi } from "vitest";
import * as toasts from "../shell/toasts.tsx";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { useCatalog } from "./use-catalog.ts";
import { useSaveCurrency } from "./use-currency.ts";

const key = ["catalog"];

function setup() {
  const client = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper };
}

it("NET-1.5: the last of the saves to settle loads the catalog again, also while a list is being saved; other screens' queries are left alone", async () => {
  let answered = 0;
  const loadedAfter: number[] = [];
  server.use(
    http.patch("/api/workspace", () => {
      answered += 1;
      return new HttpResponse(null, { status: 204 });
    }),
    http.get("/api/catalog", () => {
      loadedAfter.push(answered);
      return HttpResponse.json({ ...smallCatalog, currency: "CHF" });
    }),
  );
  const { client, wrapper } = setup();
  client.setQueryData(key, smallCatalog);
  client.setQueryData(["templates"], []);
  let answerLists: (lists: string[]) => void = () => undefined;
  const lists = client.query({
    queryKey: ["lists"],
    queryFn: () => new Promise<string[]>((done) => (answerLists = done)),
  });
  // The page shows the catalog: an observer, so the reload runs.
  const { result } = renderHook(
    () => {
      useCatalog();
      return {
        save: useSaveCurrency(),
        list: useMutation({
          mutationKey: ["lists", "one"],
          mutationFn: () => new Promise(() => undefined),
        }),
      };
    },
    { wrapper },
  );

  act(() => {
    result.current.list.mutate();
    result.current.save.mutate("PLN");
    result.current.save.mutate("CHF");
  });

  await waitFor(() => {
    expect(loadedAfter).toEqual([2]);
  });
  expect(client.getQueryState(["templates"])?.isInvalidated).toBe(false);
  answerLists(["Party"]);
  await expect(lists).resolves.toEqual(["Party"]);
});

it("with no catalog in the cache a save is still sent, and its failure said", async () => {
  const shown = vi.spyOn(toasts, "showFailed");
  const sent: unknown[] = [];
  server.use(
    http.patch("/api/workspace", async ({ request }) => {
      sent.push(await request.json());
      return new HttpResponse(null, { status: 500 });
    }),
  );
  const { client, wrapper } = setup();
  const { result } = renderHook(() => useSaveCurrency(), { wrapper });

  await act(() => result.current.mutateAsync("PLN").catch(() => null));

  expect(sent).toEqual([{ currency: "PLN" }]);
  expect(shown).toHaveBeenCalledWith(
    "The currency wasn't saved.",
    expect.anything(),
  );
  expect(client.getQueryData(key)).toBeUndefined();
  shown.mockRestore();
});
