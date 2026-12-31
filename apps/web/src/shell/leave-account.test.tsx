// What is tested: what stays in memory after an account or a guest is left.
//
// Cases:
// - leaveAccount (OP-162):
//   - from a page that shows the catalog itself (/settings, /catalog) and from
//     Lists, no answer of the account stays
//   - a load still running (the lists, the session, the workspace, the
//     catalog) does not fill the cache again
//   - SHR-2.3: an invitation saved for later is cleared

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { describe, expect, it, vi } from "vitest";
import { createRoutes } from "../routes.tsx";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { leaveAccount } from "./leave-account.ts";
import { joinSaved, saveJoin } from "../sharing/join-token.ts";

const theirs = [
  "workspace",
  "templates",
  "category-orders",
  "catalog",
  "import",
];

describe("leaveAccount", () => {
  it.each(["/settings", "/catalog", "/"])(
    "OP-162: from %s the account's answers are gone",
    async (path) => {
      let gone = false;
      server.use(
        http.get("/api/auth/get-session", () =>
          HttpResponse.json(
            gone
              ? null
              : {
                  user: {
                    name: "Ala",
                    email: "ala@example.com",
                    isAnonymous: false,
                  },
                },
          ),
        ),
        http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
        http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
        http.get("/api/category-orders", () => {
          return HttpResponse.json({
            orders: gone
              ? []
              : [
                  {
                    id: "00000000-0000-4000-8000-000000000001",
                    name: "The account's",
                    lists: 0,
                    templates: 0,
                  },
                ],
          });
        }),
      );
      const client = new QueryClient();
      const router = createMemoryRouter(createRoutes(client), {
        initialEntries: [path],
      });
      render(
        <QueryClientProvider client={client}>
          <RouterProvider router={router} />
        </QueryClientProvider>,
      );
      await screen.findByRole("main");
      await vi.waitFor(() => {
        expect(client.isFetching()).toBe(0);
        expect(client.getQueryData(["session"])).toBeTruthy();
      });
      for (const key of theirs) client.setQueryData([key], [{ of: "Ala" }]);
      client.setQueryData(["lists", "1"], { of: "Ala" });
      const account = theirs.map((key) => client.getQueryData([key]));

      gone = true;
      await act(async () => {
        await leaveAccount(client, router.navigate.bind(router));
        await new Promise((resolve) => setTimeout(resolve, 50));
      });

      expect(router.state.location.pathname).toBe("/");
      expect(router.state.location.state).toEqual({ guestInfo: true });
      expect(client.getQueryData(["session"])).toBeNull();
      expect(client.getQueryData(["lists"])).toEqual([]);
      expect(client.getQueryData(["lists", "1"])).toBeUndefined();
      // Lists loads the saved orders, and the page being left may load its own
      // once more: whatever is there now is the new visitor's.
      theirs.forEach((key, i) => {
        const now = client.getQueryData([key]);
        if (now !== undefined) expect(now).not.toBe(account[i]);
        expect(client.getQueryData([key])).not.toEqual([{ of: "Ala" }]);
        expect(
          JSON.stringify(client.getQueryData([key]) ?? null),
        ).not.toContain("The account's");
      });
      // Set, not removed: the guest's panel opens from it.
      expect(client.getQueryData(["workspace"])).toEqual({
        lists: 0,
        hasWorkspace: false,
        empty: true,
      });
      expect(client.getQueryData(["templates"])).toBeUndefined();
    },
  );

  // The first three are set, not removed: only the cancel stops a late answer.
  it.each([
    ["lists", []],
    ["session", null],
    ["workspace", { lists: 0, hasWorkspace: false, empty: true }],
    ["catalog", undefined],
  ])("a load of %s still running does not fill it again", async (key, left) => {
    const client = new QueryClient();
    let answer: (value: string) => void = () => undefined;
    void client
      .query({
        queryKey: [key],
        queryFn: () =>
          new Promise<string>((resolve) => {
            answer = resolve;
          }),
      })
      .catch(() => undefined);

    await leaveAccount(client, vi.fn());
    answer("the account's");
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(client.getQueryData([key])).toEqual(left);
  });

  it("SHR-2.3: an invitation saved for later is cleared", async () => {
    saveJoin("abc");

    await leaveAccount(new QueryClient(), vi.fn());

    expect(joinSaved()).toBe(false);
  });
});
