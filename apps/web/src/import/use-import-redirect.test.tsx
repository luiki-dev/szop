// What is tested: when the shell asks about guest lists and sends the person to
// /import (use-import-redirect.ts).
//
// Cases:
// - the shell's import question:
//   - ACC-4.8: an account session with guest lists is sent to /import at start,
//     with replace
//   - ACC-4.8: a deep link at start is replaced by /import
//   - ACC-4.8: a guest's session is not asked
//   - ACC-4.8: a 204 leaves the page where it is
//   - ACC-4.8: leaving /import within the same start does not bring it back
//   - ACC-4.8: after a login it asks and redirects
//   - ACC-4.8: a session going account, guest, account asks again
//   - ACC-4.8: a later answer with lists does not send the app back to /import
//   - ACC-4.8: a stale answer is not asked again when the window gets focus or
//     the connection returns
//   - ACC-3.3: the redirect waits on the pages of a forgotten password (each
//     path) and happens on the next page
//   - SHR-2.3: it waits on /join, and on the confirmation's page while an
//     invitation is kept in the tab or in the browser (each)
//   - SHR-2.3: with a login and a saved invitation it does not come before
//     /join
//   - SHR-2.3: elsewhere an invitation left behind does not hold it back

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { describe, expect, it } from "vitest";
import type { ImportSummary } from "@szop/shared";
import { forgetAccount } from "../api/account-marker.ts";
import { createRoutes } from "../routes.tsx";
import { saveJoin } from "../sharing/join-token.ts";
import { server } from "../test/server.ts";

const summary = {
  lists: [
    {
      id: "0198a000-0000-7000-8000-000000000001",
      name: "Weekly shop",
      itemCount: 3,
    },
  ],
  ownProductCount: 0,
  ownCategoryCount: 0,
  ownUnitCount: 0,
  templates: [],
  ownOrderCount: 0,
} satisfies ImportSummary;

// The session is a variable so a test can change who is signed in.
let signedIn: "account" | "guest" | "none" = "account";
let asked = 0;
let answer: ImportSummary | null = summary;

function setup(
  path = "/",
  who: typeof signedIn = "account",
  reply: ImportSummary | null = summary,
) {
  signedIn = who;
  asked = 0;
  answer = reply;
  server.use(
    http.get("/api/auth/get-session", () =>
      signedIn === "none"
        ? HttpResponse.json(null)
        : HttpResponse.json({
            user: {
              name: "Ania",
              email: "ania@example.com",
              isAnonymous: signedIn === "guest",
            },
          }),
    ),
    http.get("/api/import", () => {
      asked += 1;
      return answer
        ? HttpResponse.json(answer)
        : new HttpResponse(null, { status: 204 });
    }),
  );
  const queryClient = new QueryClient();
  const router = createMemoryRouter(createRoutes(queryClient), {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, queryClient };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 80));

describe("the shell's import question", () => {
  const hang = () => {
    server.use(
      http.get("/api/auth/verify-email", () => new Promise<never>(() => 0)),
      http.get("/api/join", () => new HttpResponse(null, { status: 500 })),
    );
  };

  it.each([
    ["/join", "tab"],
    ["/verify?token=abc", "tab"],
    ["/verify?token=abc", "browser"],
  ])(
    "SHR-2.3: it waits on %s with the invitation in the %s",
    async (path, where) => {
      hang();
      if (where === "tab") sessionStorage.setItem("szop.join", "abc");
      else saveJoin("abc");
      const { router } = setup(path);

      await waitFor(() => {
        expect(asked).toBeGreaterThan(0);
      });
      await settle();

      expect(router.state.location.pathname).not.toBe("/import");
    },
  );

  it("SHR-2.3: with a login and a saved invitation it does not come before /join", async () => {
    server.use(
      http.get("/api/join", () => new HttpResponse(null, { status: 500 })),
    );
    saveJoin("abc");
    const { router } = setup("/login");
    const visited: string[] = [];
    router.subscribe((state) => visited.push(state.location.pathname));

    await screen.findByRole("heading", { name: "The invitation didn't open." });
    await settle();

    expect(visited).not.toContain("/import");
  });

  it.each(["tab", "browser"])(
    "SHR-2.3: elsewhere an invitation left in the %s does not hold it back",
    async (where) => {
      if (where === "tab") sessionStorage.setItem("szop.join", "abc");
      else saveJoin("abc");
      const { router } = setup("/catalog");

      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/import");
      });
    },
  );

  it("ACC-4.8: an account session with guest lists is sent to /import at start, with replace", async () => {
    const { router } = setup("/catalog");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/import");
    });
    expect(router.state.historyAction).toBe("REPLACE");
  });

  it("ACC-4.8: a deep link at start is replaced by /import", async () => {
    const { router } = setup("/lists/new");

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/import");
    });
    expect(
      await screen.findByRole("heading", { name: "Lists in this browser" }),
    ).toBeInTheDocument();
  });

  it("ACC-4.8: a guest's session is not asked", async () => {
    const { router } = setup("/", "guest");

    await settle();

    expect(router.state.location.pathname).toBe("/");
    expect(asked).toBe(0);
  });

  it("ACC-4.8: a 204 leaves the page where it is", async () => {
    const { router } = setup("/", "account", null);

    await waitFor(() => {
      expect(asked).toBeGreaterThan(0);
    });
    await settle();

    expect(router.state.location.pathname).toBe("/");
  });

  it("ACC-4.8: leaving /import within the same start does not bring it back", async () => {
    const user = userEvent.setup();
    const { router } = setup();
    await screen.findByRole("heading", { name: "Lists in this browser" });

    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByRole("link", { name: "Catalog" }));
    await settle();

    expect(router.state.location.pathname).toBe("/catalog");
    expect(asked).toBe(1);
  });

  it("ACC-4.8: after a login it asks and redirects", async () => {
    const { router, queryClient } = setup("/", "none");
    await settle();
    expect(router.state.location.pathname).toBe("/");
    expect(asked).toBe(0);

    signedIn = "account";
    await queryClient.resetQueries();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/import");
    });
    expect(asked).toBe(1);
  });

  it("ACC-4.8: a session going account, guest, account asks again", async () => {
    const user = userEvent.setup();
    const { router, queryClient } = setup();
    await screen.findByRole("heading", { name: "Lists in this browser" });
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByRole("link", { name: "Catalog" }));
    expect(asked).toBe(1);

    signedIn = "guest";
    // As a log out leaves it (ACC-3.8).
    forgetAccount();
    await queryClient.resetQueries();
    await settle();
    expect(router.state.location.pathname).toBe("/catalog");
    const before = asked;
    signedIn = "account";
    await queryClient.resetQueries();

    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/import");
    });
    expect(asked).toBeGreaterThan(before);
  });

  it("ACC-4.8: a later answer with lists does not send the app back to /import", async () => {
    const user = userEvent.setup();
    const { router, queryClient } = setup();
    await screen.findByRole("heading", { name: "Lists in this browser" });
    await user.click(screen.getByRole("button", { name: "Open menu" }));
    await user.click(await screen.findByRole("link", { name: "Catalog" }));

    answer = { ...summary, ownProductCount: 3 };
    await queryClient.invalidateQueries({ queryKey: ["import"] });
    await settle();

    expect(router.state.location.pathname).toBe("/catalog");
  });

  it("ACC-4.8: a stale answer is not asked again when the window gets focus or the connection returns", async () => {
    const { queryClient } = setup();
    await screen.findByRole("heading", { name: "Lists in this browser" });
    // The heading draws before the page's own observer subscribes (an
    // effect). Invalidating in that gap would make its mount refetch, which
    // is not what this test checks: wait for both observers (the shell's and
    // the page's) first.
    await waitFor(() => {
      expect(
        queryClient
          .getQueryCache()
          .find({ queryKey: ["import"] })
          ?.getObserversCount(),
      ).toBe(2);
    });
    await queryClient.invalidateQueries({
      queryKey: ["import"],
      refetchType: "none",
    });
    expect(asked).toBe(1);

    window.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));
    await settle();

    expect(asked).toBe(1);
  });

  it.each([
    "/forgot-password",
    "/forgot-password/sent",
    "/reset-password?token=abc",
  ])(
    "ACC-3.3: the redirect waits on %s and happens on the next page",
    async (path) => {
      const { router } = setup(path);
      await waitFor(() => {
        expect(asked).toBe(1);
      });
      await settle();
      expect(router.state.location.pathname).not.toBe("/import");

      await act(() => router.navigate("/catalog"));
      await waitFor(() => {
        expect(router.state.location.pathname).toBe("/import");
      });
    },
  );
});
