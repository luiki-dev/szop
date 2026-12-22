// What is tested: what an import and a discard do to the cached lists
// (use-import.ts).
//
// Cases:
// - the import and discard mutations:
//   - ACC-4.2: after an import or a discard, also one answered 409 [Conflict],
//     the cached lists are marked stale
//   - NFR-3.4: after an import or a discard the account's lists are in the
//     cache before Lists draws
//   - NFR-3.4: when the lists cannot be read the cache keeps what it had

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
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
    "ACC-4.2: after a %s the cached lists are marked stale",
    async (name, path, reply) => {
      server.use(http.post(path, reply));
      const queryClient = new QueryClient();
      queryClient.setQueryData(["lists"], []);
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
        expect(queryClient.getQueryState(["lists"])?.isInvalidated).toBe(true);
      });
      expect(queryClient.getQueryState(["other"])?.isInvalidated).toBe(false);
      expect(queryClient.getQueryData(["import"])).toBeNull();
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

  it("NFR-3.4: when the lists cannot be read the cache keeps what it had", async () => {
    server.use(
      http.post("/api/import", () => HttpResponse.json({ imported: 1 })),
      http.get("/api/lists", () => new HttpResponse(null, { status: 500 })),
    );
    const queryClient = new QueryClient();
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useImportLists(), { wrapper });

    result.current.mutate({ listIds: [], templateIds: [] });

    await waitFor(() => {
      expect(queryClient.getQueryData(["import"])).toBeNull();
    });
    expect(queryClient.getQueryData(["lists"])).toBeUndefined();
  });
});
