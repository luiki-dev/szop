// What is tested: what an import and a discard do to the cached lists
// (use-import.ts).
//
// Cases:
// - the import and discard mutations:
//   - ACC-4.2: after an import or a discard, also one answered 409 [Conflict],
//     what is cached of the lists is marked old, and Lists asks for them once
//     (OP-161)
//   - NFR-3.4: after an import or a discard the account's lists are in the
//     cache before Lists draws
//   - NFR-3.4: when the lists cannot be read the cache keeps what it had,
//     marked old

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { delay, http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { useLists } from "../lists/use-lists.ts";
import { threeLists } from "../test/lists.ts";
import { server } from "../test/server.ts";
import { useDiscardGuestLists, useImportLists } from "./use-import.ts";

const conflict = () =>
  HttpResponse.json(
    { error: { code: "nothing_to_import", message: "No." } },
    { status: 409 },
  );

describe("the import and discard mutations", () => {
  it.each([
    ["import", "/api/import", () => HttpResponse.json({ imported: 1 })],
    [
      "discard",
      "/api/import/discard",
      () => HttpResponse.json({ discarded: 1 }),
    ],
    ["import, answered 409", "/api/import", conflict],
    ["discard, answered 409", "/api/import/discard", conflict],
  ])(
    "ACC-4.2: after a %s what is cached of the lists is marked old, and Lists asks for them once",
    async (name, path, reply) => {
      let asked = 0;
      server.use(
        http.post(path, reply),
        http.get("/api/lists", () => {
          asked++;
          return HttpResponse.json({ lists: threeLists });
        }),
      );
      const queryClient = new QueryClient();
      queryClient.setQueryData(["lists"], []);
      queryClient.setQueryData(["lists", "one"], {});
      queryClient.setQueryData(["other"], []);
      const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
      const { result } = renderHook(
        () =>
          name.startsWith("import") ? useImportLists() : useDiscardGuestLists(),
        { wrapper },
      );

      // The two hooks take different variables: the cast is for the union.
      (result.current as { mutate: (v: unknown) => void }).mutate({
        listIds: [],
        templateIds: [],
      });

      await waitFor(() => {
        expect(queryClient.getQueryData(["import"])).toBeNull();
      });
      expect(queryClient.getQueryState(["lists", "one"])?.isInvalidated).toBe(
        true,
      );
      expect(queryClient.getQueryState(["other"])?.isInvalidated).toBe(false);
      // The page then moves to Lists.
      const lists = renderHook(() => useLists(), { wrapper });
      expect(lists.result.current.data).toEqual(threeLists);
      await act(() => delay(50));
      expect(asked).toBe(1);
    },
  );

  it.each([
    ["import", "/api/import", () => HttpResponse.json({ imported: 1 })],
    ["discard", "/api/import/discard", conflict],
  ])(
    "NFR-3.4: after a %s the account's lists are in the cache before Lists draws",
    async (name, path, reply) => {
      server.use(
        http.post(path, reply),
        http.get("/api/lists", () => HttpResponse.json({ lists: threeLists })),
      );
      const queryClient = new QueryClient();
      const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>
          {children}
        </QueryClientProvider>
      );
      const { result } = renderHook(
        () => (name === "import" ? useImportLists() : useDiscardGuestLists()),
        { wrapper },
      );

      // The two hooks take different variables: the cast is for the union.
      (result.current as { mutate: (v: unknown) => void }).mutate({
        listIds: [],
        templateIds: [],
      });

      await waitFor(() => {
        expect(queryClient.getQueryData(["lists"])).toEqual(threeLists);
      });
    },
  );

  it("NFR-3.4: when the lists cannot be read the cache keeps what it had, marked old", async () => {
    server.use(
      http.post("/api/import", () => HttpResponse.json({ imported: 1 })),
      http.get("/api/lists", () => new HttpResponse(null, { status: 500 })),
    );
    const queryClient = new QueryClient();
    queryClient.setQueryData(["lists"], threeLists);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useImportLists(), { wrapper });

    result.current.mutate({ listIds: [], templateIds: [] });

    await waitFor(() => {
      expect(queryClient.getQueryData(["import"])).toBeNull();
    });
    expect(queryClient.getQueryState(["lists"])).toMatchObject({
      data: threeLists,
      isInvalidated: true,
    });
  });
});
