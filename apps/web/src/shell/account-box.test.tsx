// What is tested: the menu's account box, for a guest and for an account.
//
// Cases:
// - PH-18b: the menu's account box:
//   - renders nothing while the session loads, so an account holder sees no
//     guest box
//   - offers a guest to log in or to create an account
//   - treats an anonymous session as a guest
//   - marks the entry of /login and of /register as the current page
//   - shows an account's name and email
//   - shows the account after a reset, as the verify page does, with no reload
// - PH-18c: Log out:
//   - ACC-3.1: Log out ends the session, sets the guest's cache and goes to
//     Lists (sign-out answers 200 or 401 [Unauthorized]); ACC-3.8: the marker
//     goes and /login?ended does not open
//   - NFR-3.4: logging out sets the guest's session and empty lists without a
//     refetch, and takes the catalog out of the cache
//   - the next login reads its own catalog, not the account's
//   - ACC-3.1: Log out from a nested route lands on Lists, and with no
//     onNavigate still focuses the page
//   - shows Log out under the name and email
//   - makes the button busy while the request runs, and ignores a second click
//   - #475: Log out works again after logging in again, the box still mounted
//   - changes nothing and toasts when sign-out fails
// - OP-151: the page's own entry:
//   - on /login and on /register the entry has no hover of a pressable button

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { delay, http, HttpResponse } from "msw";
import { MemoryRouter, Route, Routes, useLocation } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buttonVariants } from "@/components/ui/button.tsx";
import { getCatalog } from "../api/client.ts";
import { ListsPage } from "../lists/lists-page.tsx";
import { smallCatalog } from "../test/catalog.ts";
import { server } from "../test/server.ts";
import { AccountBox } from "./account-box.tsx";
import { Toasts } from "./toasts.tsx";

// Some cases replace `location`.
afterEach(() => {
  vi.unstubAllGlobals();
});

function renderBox(path = "/") {
  const queryClient = new QueryClient();
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[path]}>
        <AccountBox />
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return queryClient;
}

const account = (isAnonymous = false) =>
  http.get("/api/auth/get-session", () =>
    HttpResponse.json({
      user: { name: "Ania", email: "ania@example.com", isAnonymous },
    }),
  );

describe("PH-18b: the menu's account box", () => {
  it("renders nothing while the session loads, so an account holder sees no guest box", async () => {
    server.use(
      http.get("/api/auth/get-session", async () => {
        await delay("infinite");
        return HttpResponse.json(null);
      }),
    );
    const { container } = render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <AccountBox />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(container).toBeEmptyDOMElement();
  });

  it("offers a guest to log in or to create an account", async () => {
    renderBox();

    expect(
      await screen.findByText("Keep your lists on every device."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.getByRole("link", { name: "Log in" })).not.toHaveAttribute(
      "aria-current",
    );
    expect(screen.getByText(/No account\?/)).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Create account" }),
    ).toHaveAttribute("href", "/register");
  });

  it("treats an anonymous session as a guest", async () => {
    server.use(account(true));
    renderBox();

    expect(await screen.findByRole("link", { name: "Log in" })).toBeVisible();
    expect(screen.queryByText("Ania")).not.toBeInTheDocument();
  });

  it.each([
    ["/login", "Log in"],
    ["/register", "Create account"],
  ])("marks the entry of %s as the current page", async (path, name) => {
    renderBox(path);

    expect(await screen.findByRole("link", { name })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("shows an account's name and email", async () => {
    server.use(account());
    renderBox();

    expect(await screen.findByText("Ania")).toBeInTheDocument();
    expect(screen.getByText("ania@example.com")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Log in" })).toBeNull();
  });

  it("shows the account after a reset, as the verify page does, with no reload", async () => {
    const queryClient = renderBox();
    expect(await screen.findByRole("link", { name: "Log in" })).toBeVisible();

    server.use(account());
    await queryClient.resetQueries();

    expect(await screen.findByText("Ania")).toBeInTheDocument();
  });
});

describe("PH-18c: Log out", () => {
  const signOutAnswers = (status: number) => {
    const calls = vi.fn();
    server.use(
      account(),
      http.post("/api/auth/sign-out", () => {
        calls();
        return HttpResponse.json({}, { status });
      }),
    );
    return calls;
  };

  function renderLoggedIn(onNavigate = vi.fn()) {
    const queryClient = new QueryClient();
    queryClient.setQueryData(["lists"], [{ id: "1", name: "Cached list" }]);
    const reset = vi.spyOn(queryClient, "resetQueries");
    const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter initialEntries={["/lists/1"]}>
          <Toasts />
          <AccountBox onNavigate={onNavigate} />
          <Where />
          <main tabIndex={-1} />
          <Routes>
            <Route path="/" element={<ListsPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    return { reset, onNavigate, queryClient };
  }

  it.each([200, 401])(
    "ACC-3.1: Log out ends the session, sets the guest's cache and goes to Lists (sign-out answers %i)",
    async (status) => {
      const calls = signOutAnswers(status);
      const assign = vi.fn();
      vi.stubGlobal("location", {
        href: window.location.href,
        pathname: "/lists/1",
        assign,
      });
      server.use(
        http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
      );
      const { reset, onNavigate } = renderLoggedIn();
      await screen.findByText("ania@example.com");
      expect(localStorage.getItem("szop-account")).not.toBeNull();

      await userEvent.click(screen.getByRole("button", { name: "Log out" }));

      await waitFor(() => {
        expect(screen.getByTestId("where")).toHaveTextContent(/^\/$/);
      });
      expect(calls).toHaveBeenCalledOnce();
      expect(reset).not.toHaveBeenCalled();
      expect(screen.getByRole("main")).toHaveFocus();
      expect(onNavigate).toHaveBeenCalled();
      expect(screen.queryByText("Cached list")).not.toBeInTheDocument();
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
      // ACC-3.8: ended on purpose.
      expect(localStorage.getItem("szop-account")).toBeNull();
      expect(assign).not.toHaveBeenCalled();
    },
  );

  it("NFR-3.4: logging out sets the guest's session and empty lists without a refetch", async () => {
    const sessions = vi.fn();
    signOutAnswers(200);
    server.use(
      http.get("/api/auth/get-session", () => {
        sessions();
        return HttpResponse.json({
          user: { name: "Ania", email: "ania@example.com", isAnonymous: false },
        });
      }),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
    );
    const { queryClient } = renderLoggedIn();
    await screen.findByText("ania@example.com");
    queryClient.setQueryData(["lists", "1"], { id: "1", items: [] });
    queryClient.setQueryData(["import"], { lists: [] });
    queryClient.setQueryData(["catalog"], { units: [] });
    queryClient.setQueryData(["catalog", "search"], { units: [] });
    const listsEntry = queryClient
      .getQueryCache()
      .find({ queryKey: ["lists"], exact: true });
    sessions.mockClear();

    await userEvent.click(screen.getByRole("button", { name: "Log out" }));

    expect(await screen.findByRole("link", { name: "Log in" })).toBeVisible();
    expect(queryClient.getQueryData(["session"])).toBeNull();
    expect(queryClient.getQueryData(["lists"])).toEqual([]);
    // The lists query itself stays: it is set, not removed and made again.
    expect(
      queryClient.getQueryCache().find({ queryKey: ["lists"], exact: true }),
    ).toBe(listsEntry);
    expect(queryClient.getQueryData(["lists", "1"])).toBeUndefined();
    // The account's other answers go, the catalog with its products too.
    expect(queryClient.getQueryData(["import"])).toBeUndefined();
    expect(queryClient.getQueryData(["catalog"])).toBeUndefined();
    expect(queryClient.getQueryData(["catalog", "search"])).toBeUndefined();
    expect(sessions).not.toHaveBeenCalled();
  });

  it("the next login reads its own catalog, not the account's", async () => {
    signOutAnswers(200);
    server.use(
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
      http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
    );
    const { queryClient } = renderLoggedIn();
    await screen.findByText("ania@example.com");
    queryClient.setQueryData(["catalog"], {
      ...smallCatalog,
      products: [],
    });

    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    await screen.findByRole("link", { name: "Log in" });
    const own = await queryClient.query({
      queryKey: ["catalog"],
      queryFn: getCatalog,
    });

    expect(own.products).toEqual(smallCatalog.products);
  });

  it("ACC-3.1: Log out from a nested route lands on Lists, and with no onNavigate still focuses the page", async () => {
    server.use(
      account(),
      http.post("/api/auth/sign-out", () => HttpResponse.json({})),
      http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
    );
    const Where = () => <p data-testid="where">{useLocation().pathname}</p>;
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter initialEntries={["/lists/1"]}>
          <Where />
          <main tabIndex={-1} />
          <Routes>
            <Route path="/lists/:id" element={<AccountBox />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );

    await userEvent.click(
      await screen.findByRole("button", { name: "Log out" }),
    );

    await waitFor(() => {
      expect(screen.getByTestId("where")).toHaveTextContent(/^\/$/);
    });
    await waitFor(() => {
      expect(screen.getByRole("main")).toHaveFocus();
    });
  });

  it("shows Log out under the name and email", async () => {
    signOutAnswers(200);
    renderLoggedIn();
    const button = await screen.findByRole("button", { name: "Log out" });

    expect(
      button.compareDocumentPosition(screen.getByText("ania@example.com")),
    ).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it("makes the button busy while the request runs, and ignores a second click", async () => {
    let calls = 0;
    server.use(
      account(),
      http.post("/api/auth/sign-out", async () => {
        calls++;
        await delay("infinite");
        return HttpResponse.json({});
      }),
    );
    renderLoggedIn();

    await userEvent.click(
      await screen.findByRole("button", { name: "Log out" }),
    );

    expect(screen.getByRole("button", { name: "Log out" })).toHaveAttribute(
      "aria-busy",
      "true",
    );
    await userEvent.click(screen.getByRole("button", { name: "Log out" }));
    expect(calls).toBe(1);
  });

  it("#475: Log out works again after logging in again, the box still mounted", async () => {
    let loggedIn = true;
    server.use(
      http.get("/api/auth/get-session", () =>
        HttpResponse.json({
          user: {
            name: "Ania",
            email: "ania@example.com",
            isAnonymous: !loggedIn,
          },
        }),
      ),
      http.post("/api/auth/sign-out", () => {
        loggedIn = false;
        return HttpResponse.json({});
      }),
    );
    const queryClient = renderBox();

    await userEvent.click(
      await screen.findByRole("button", { name: "Log out" }),
    );
    await screen.findByRole("link", { name: "Log in" });
    loggedIn = true;
    await queryClient.resetQueries();

    const logOut = await screen.findByRole("button", { name: "Log out" });
    expect(logOut).toBeEnabled();
    expect(logOut).not.toHaveAttribute("aria-busy");
  });

  it("changes nothing and toasts when sign-out fails", async () => {
    const calls = signOutAnswers(500);
    const { reset, onNavigate } = renderLoggedIn();

    await userEvent.click(
      await screen.findByRole("button", { name: "Log out" }),
    );

    expect(
      await within(screen.getByRole("region")).findByText(
        "Couldn't log out. Check your connection and try again.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByTestId("where")).toHaveTextContent("/lists/1");
    expect(reset).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
    expect(screen.getByText("ania@example.com")).toBeInTheDocument();
    const logOut = screen.getByRole("button", { name: "Log out" });
    expect(logOut).toBeEnabled();
    expect(logOut).not.toHaveAttribute("aria-busy");
    await userEvent.click(logOut);
    await waitFor(() => {
      expect(calls).toHaveBeenCalledTimes(2);
    });
  });
});

describe("OP-151: the page's own entry", () => {
  it.each([
    ["/login", "Log in"],
    ["/register", "Create account"],
  ])(
    "on %s the entry has no hover of a pressable button",
    async (path, name) => {
      renderBox(path);

      const entry = await screen.findByRole("link", { name });

      expect(entry).toHaveAttribute("aria-current", "page");
      // The hover classes the default button carries.
      const pressable = buttonVariants()
        .split(" ")
        .filter((name) => name.startsWith("hover:"));
      expect(pressable).not.toEqual([]);
      for (const name of pressable) expect(entry.className).not.toContain(name);
    },
  );
});
