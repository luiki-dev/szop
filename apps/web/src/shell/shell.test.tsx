// What is tested: the frame around every page: the menu, the titles, the
// waiting bar and the first load's frame.
//
// Cases:
// - AppShell:
//   - APP-1.2, APP-1.3, APP-2.1: shows Lists at / with its title and the menu
//     in a sidebar on a desktop
//   - APP-1.3, APP-2.1: follows a link to the design system
//   - APP-2.1: the tab's title changes together with the page
//   - APP-1.1, NFR-2.5: opens the menu from ☰ on a phone and closes it with
//     Esc
//   - APP-1.1: closes the drawer after following the Szop logo, Lists or Design
//     system
//   - APP-1.2: swaps the drawer for the sidebar when the screen grows past lg
//   - APP-1.2: keeps the page mounted when the screen crosses lg
//   - APP-2.2: cuts a long title and keeps ☰ whole
// - AppShell fade:
//   - fades a change of screen only: the router's own updates on the same
//     page (its scroll on load, a move's pending state) start no view
//     transition
//   - starts no view transition while the phone's menu is still on the screen,
//     and fades again once it is gone
//   - starts no view transition under reduced motion
// - AppShell title:
//   - APP-2.1: is just Szop when no route names a title
//   - APP-2.1: the page's main and the title's h1 take focus by script only
//   - APP-2.1: on a desktop the h1 also takes focus by script only
//   - APP-2.1: a phone's page sits under the header, and a page with its own
//     header fills the screen
//   - APP-2.1: leaves the header and the tab's title to a page that asks for it
//   - APP-2.1: a route that only asks for its own header still hides the
//     shell's
//   - APP-2.1: takes the title of the deepest route that names one, past a
//     route with no handle, a null one, one without a title, or one that is not
//     an object
// - Menu:
//   - APP-1.3: marks only the current page's link as active
//   - APP-1.3: on a list's, an archived list's, a new list's and a template's
//     page, marks the entry it belongs to
//   - APP-1.11: lists Lists and Archive, Setup with Catalog, Units and
//     Templates, Developer, then Settings above the account box and the Server
//     line, for a guest and an account, with no color scheme or Handedness
//   - APP-1.11: marks Settings as the current page on /settings
// - NavigationBar:
//   - NFR-3.4: the bar shows only after 300 ms of a pending move
// - AppShellFallback:
//   - NFR-3.4: its placeholder is the deepest one a route gives, past a route
//     that gives none
//   - APP-3.1: a message shown while the first page loads stays when the page
//     comes
//   - APP-1.1: the menu opened or closed while the first page loads stays so
//     when the page comes, and does not open again after a desktop's width

import { msg } from "@lingui/core/macro";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createMemoryRouter, type RouteObject } from "react-router";
import { RouterProvider } from "react-router/dom";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import { smallCatalog } from "../test/catalog.ts";
import { bananas, listId, listWith } from "../test/items.ts";
import { server } from "../test/server.ts";
import { AppShell, AppShellFallback } from "./app-shell.tsx";
import { createRoutes } from "../routes.tsx";
import { stubMatchMedia } from "../test/match-media.ts";
import { renderApp as renderHeld } from "../test/render-app.tsx";
import { desktopQuery, reducedMotionQuery } from "./use-media-query.ts";
import { showError } from "./toasts.tsx";

// The real route table; the menu's status asks the API, which MSW answers
// as healthy. setup.ts stubs matchMedia as a phone before each test.
async function renderApp(path = "/") {
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  // The frame draws at once; the page, once the loaders are done.
  await waitFor(() => {
    expect(router.state.initialized).toBe(true);
  });
  // The router draws the page in a transition, one tick after it is ready.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
}

function openMenu() {
  fireEvent.click(screen.getByRole("button", { name: "Open menu" }));
  return screen.getByRole("dialog", { name: "Menu" });
}

describe("AppShell", () => {
  it("APP-1.2, APP-1.3, APP-2.1: shows Lists at / with its title and the menu in a sidebar on a desktop", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    await renderApp();

    expect(
      screen.getByRole("heading", { level: 1, name: "Lists" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Lists · Szop");
    const menu = screen.getByRole("navigation", { name: "Menu" });
    expect(
      within(menu).getByRole("link", { name: "Szop, Lists" }),
    ).toHaveAttribute("href", "/");
    expect(within(menu).getByRole("link", { name: "Lists" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.queryByText("Start")).not.toBeInTheDocument();
    expect(
      within(menu).getByRole("link", { name: "Design system" }),
    ).toHaveAttribute("href", "/design");
    expect(within(menu).getByRole("link", { name: "Catalog" })).toHaveAttribute(
      "href",
      "/catalog",
    );
    expect(within(menu).getByText("Developer")).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open menu" }),
    ).not.toBeInTheDocument();
  });

  it("APP-1.3, APP-2.1: follows a link to the design system", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    await renderApp();

    fireEvent.click(screen.getByRole("link", { name: "Design system" }));

    expect(
      await screen.findByRole("heading", { level: 1, name: "Design system" }),
    ).toBeInTheDocument();
    expect(document.title).toBe("Design system · Szop");
    expect(screen.getByRole("link", { name: "Design system" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  it("APP-2.1: the tab's title changes together with the page", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    await renderApp();
    const titles: string[] = [];
    const observer = new MutationObserver(() => {
      if (screen.queryByRole("heading", { level: 1, name: "Design system" })) {
        titles.push(document.title);
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    fireEvent.click(screen.getByRole("link", { name: "Design system" }));
    await screen.findByRole("heading", { level: 1, name: "Design system" });
    observer.disconnect();

    expect(titles[0]).toBe("Design system · Szop");
  });

  it("APP-1.1, NFR-2.5: opens the menu from ☰ on a phone and closes it with Esc", async () => {
    await renderApp();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();

    const dialog = openMenu();
    expect(
      within(dialog).getByRole("link", { name: "Design system" }),
    ).toBeInTheDocument();

    fireEvent.keyDown(document.activeElement ?? document.body, {
      key: "Escape",
    });

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveFocus();
  });

  it.each(["Szop, Lists", "Lists", "Design system"])(
    "APP-1.1: closes the drawer after following %s",
    async (name) => {
      await renderApp("/design");

      fireEvent.click(within(openMenu()).getByRole("link", { name }));

      await waitFor(() => {
        expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      });
    },
  );

  it("APP-1.2: swaps the drawer for the sidebar when the screen grows past lg", async () => {
    const media = stubMatchMedia();
    await renderApp();
    openMenu();

    media.set(desktopQuery, true);

    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(
      screen.getByRole("navigation", { name: "Menu" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open menu" }),
    ).not.toBeInTheDocument();

    // Back on a phone, the drawer does not reopen by itself.
    media.set(desktopQuery, false);
    expect(
      await screen.findByRole("button", { name: "Open menu" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("APP-1.2: keeps the page mounted when the screen crosses lg", async () => {
    const media = stubMatchMedia();
    await renderApp("/design");
    const button = screen.getByRole("button", { name: "Primary" });
    button.focus();

    media.set(desktopQuery, true);
    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: "Open menu" }),
      ).not.toBeInTheDocument();
    });

    // The same element, still focused: the page was not rebuilt, so a page
    // with typed input or other state keeps it when a tablet rotates.
    expect(screen.getByRole("button", { name: "Primary" })).toBe(button);
    expect(button).toHaveFocus();
  });

  it("APP-2.2: cuts a long title and keeps ☰ whole", async () => {
    await renderApp();

    const title = screen.getByRole("heading", { level: 1 });
    expect(title).toHaveClass("min-w-0", "truncate");
    expect(screen.getByRole("button", { name: "Open menu" })).toHaveClass(
      "shrink-0",
    );
  });
});

// The browser's View Transitions, which jsdom lacks: each call runs React's
// update at once and is counted.
function stubViewTransitions() {
  const start = vi.fn((options: { update: () => unknown }) => {
    const done = Promise.resolve(options.update()).then(() => undefined);
    return {
      ready: done,
      finished: done,
      updateCallbackDone: done,
      skipTransition: () => undefined,
    };
  });
  Object.assign(document, {
    startViewTransition: start,
    fonts: { status: "loaded", ready: Promise.resolve() },
  });
  document.documentElement.getAnimations = () => [];
  return start;
}

describe("AppShell fade", () => {
  // The shell on a desktop with the View Transitions counted, on Lists and
  // then on the design system.
  async function changeScreen(media: Record<string, boolean>) {
    stubMatchMedia({ [desktopQuery]: true, ...media });
    const start = stubViewTransitions();
    // The router restores the scroll in a transition of its own on load.
    await renderApp();
    expect(start).not.toHaveBeenCalled();

    // A move first marks the link as pending, on the same page, in a
    // transition too; only the new screen fades.
    fireEvent.click(screen.getByRole("link", { name: "Design system" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Design system" }),
    ).toBeInTheDocument();
    return start;
  }

  afterEach(() => {
    Reflect.deleteProperty(document, "startViewTransition");
    Reflect.deleteProperty(document, "fonts");
    Reflect.deleteProperty(document.documentElement, "getAnimations");
  });

  // React ignores every event while a view transition is being prepared
  // (finding 202), so one that changes nothing on the screen must not start.
  it("fades a change of screen only: the router's own updates on the same page (its scroll on load, a move's pending state) start no view transition", async () => {
    const start = await changeScreen({});

    expect(start).toHaveBeenCalledOnce();
  });

  // The fade would start from a picture with the half-closed menu in it, and
  // draw it over the menu that has moved on (#592).
  it("starts no view transition while the phone's menu is still on the screen, and fades again once it is gone", async () => {
    const start = stubViewTransitions();
    await renderApp("/design");
    const dialog = openMenu();
    // jsdom has no animations, so the drawer would go at once: this one slides
    // until the test ends it.
    const slide = Promise.withResolvers<undefined>();
    dialog.getAnimations = () => [
      { finished: slide.promise } as unknown as Animation,
    ];

    fireEvent.click(within(dialog).getByRole("link", { name: "Lists" }));
    const newList = await screen.findByRole("link", {
      name: "New list",
      hidden: true,
    });
    expect(dialog).toBeInTheDocument();
    expect(start).not.toHaveBeenCalled();

    slide.resolve(undefined);
    await waitFor(() => {
      expect(dialog).not.toBeInTheDocument();
    });
    fireEvent.click(newList);
    await waitFor(() => {
      expect(start).toHaveBeenCalled();
    });
  });

  it("starts no view transition under reduced motion", async () => {
    const start = await changeScreen({ [reducedMotionQuery]: true });

    expect(start).not.toHaveBeenCalled();
  });
});

describe("AppShell title", () => {
  // The shell around one child route whose handle the test sets; the shell
  // itself may carry a title, as a parent route.
  function renderWith(handle: unknown, shellHandle?: unknown) {
    // The tab's title outlives a test; a shell that fails to set it must show.
    document.title = "";
    const table: RouteObject[] = [
      {
        element: <AppShell />,
        ...(shellHandle === undefined ? {} : { handle: shellHandle }),
        children: [{ index: true, element: <p>Page</p>, handle }],
      },
    ];
    render(
      <QueryClientProvider client={new QueryClient()}>
        <RouterProvider router={createMemoryRouter(table)} />
      </QueryClientProvider>,
    );
  }

  it("APP-2.1: is just Szop when no route names a title", () => {
    renderWith(undefined);

    expect(document.title).toBe("Szop");
    // The shell with no onMounted draws its page, with no error screen.
    expect(screen.getByText("Page")).toBeVisible();
  });

  it("APP-2.1: the page's main and the title's h1 take focus by script only", () => {
    renderWith({ title: msg`Party` });

    expect(screen.getByRole("main")).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("heading", { level: 1 })).toHaveAttribute(
      "tabindex",
      "-1",
    );
  });

  it("APP-2.1: on a desktop the h1 also takes focus by script only", () => {
    stubMatchMedia({ [desktopQuery]: true });
    renderWith({ title: msg`Party` });

    expect(screen.getByRole("heading", { level: 1 })).toHaveAttribute(
      "tabindex",
      "-1",
    );
    expect(screen.getByRole("main")).not.toHaveClass("pt-4");
    expect(screen.getByRole("main")).not.toHaveClass("flex");
  });

  it("APP-2.1: a phone's page sits under the header, and a page with its own header fills the screen", () => {
    renderWith({ title: msg`Party` });
    expect(screen.getByRole("main")).toHaveClass("pt-4");
    expect(screen.getByRole("main")).not.toHaveClass("flex");
    expect(screen.getByRole("main")).not.toHaveClass("min-h-page");
    cleanup();

    renderWith({ header: "list" });
    expect(screen.getByRole("main")).toHaveClass(
      "flex",
      "min-h-page",
      "flex-col",
    );
    expect(screen.getByRole("main")).not.toHaveClass("pt-4");
  });

  it("APP-2.1: leaves the header and the tab's title to a page that asks for it", () => {
    renderWith({ title: msg`Party`, header: "list" });

    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open menu" }),
    ).not.toBeInTheDocument();
    expect(document.title).toBe("");
  });

  it("APP-2.1: a route that only asks for its own header still hides the shell's", () => {
    renderWith({ header: "list" });

    expect(screen.queryByRole("heading", { level: 1 })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Open menu" }),
    ).not.toBeInTheDocument();
  });

  it.each([
    ["no handle", undefined],
    ["a null handle", null],
    ["a handle without a title", {}],
    ["a handle that is not an object", "Lists"],
  ])(
    "APP-2.1: takes the title of the deepest route that names one, past %s",
    (_name, handle) => {
      renderWith(handle, { title: msg`Parent` });

      expect(document.title).toBe("Parent · Szop");
    },
  );
});

describe("Menu", () => {
  it("APP-1.3: marks only the current page's link as active", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    await renderApp("/design");

    const menu = screen.getByRole("navigation", { name: "Menu" });
    expect(
      within(menu).getByRole("link", { name: "Design system" }),
    ).toHaveClass("bg-accent");
    expect(within(menu).getByRole("link", { name: "Lists" })).not.toHaveClass(
      "bg-accent",
    );
  });

  const listHandler = (archivedAt: string | null) =>
    http.get(`/api/lists/${listId}`, () =>
      HttpResponse.json({ ...listWith(bananas), archivedAt }),
    );
  it.each([
    ["a list", `/lists/${listId}`, "Lists", listHandler(null)],
    [
      "an archived list",
      `/lists/${listId}`,
      "Archive",
      listHandler("2026-10-30T12:00:00.000Z"),
    ],
    ["a new list", "/lists/new", "Lists", listHandler(null)],
    [
      "a template",
      `/templates/${listId}`,
      "Templates",
      http.get(`/api/templates/${listId}`, () => HttpResponse.error()),
    ],
  ])(
    "APP-1.3: on the page of %s, marks the entry it belongs to",
    async (_, path, entry, handler) => {
      server.use(handler);
      stubMatchMedia({ [desktopQuery]: true });
      await renderApp(path);

      const menu = screen.getByRole("navigation", { name: "Menu" });
      await waitFor(() => {
        expect(
          within(menu)
            .getAllByRole("link")
            .filter((link) => link.classList.contains("bg-accent"))
            .map((link) => [
              link.textContent,
              link.getAttribute("aria-current"),
            ]),
        ).toEqual([[entry, "true"]]);
      });
    },
  );

  it.each([
    ["a guest", null, "Keep your lists on every device."],
    [
      "an account",
      { user: { name: "Ania", email: "ania@example.com" } },
      "ania@example.com",
    ],
  ])(
    "APP-1.11: lists Lists and Archive, Setup, Developer, then Settings above the account box and the Server line, for %s",
    async (_, session, inBox) => {
      server.use(
        http.get("/api/auth/get-session", () => HttpResponse.json(session)),
      );
      stubMatchMedia({ [desktopQuery]: true });
      await renderApp("/design");

      const menu = screen.getByRole("navigation", { name: "Menu" });
      const links = within(menu)
        .getAllByRole("link")
        .map((link) => link.textContent);
      // After these come a guest's account links.
      // Contacts are only for an account.
      const contacts = session ? ["Contacts"] : [];
      expect(links.slice(0, 8 + contacts.length)).toEqual([
        "szop",
        "Lists",
        "Archive",
        ...contacts,
        "Catalog",
        "Units",
        "Templates",
        "Design system",
        "Settings",
      ]);
      const settings = within(menu).getByRole("link", { name: "Settings" });
      expect(settings).toHaveAttribute("href", "/settings");
      expect(settings).not.toHaveAttribute("aria-current");
      const box = await within(menu).findByText(inBox);
      const status = await within(menu).findByRole("button", {
        name: "Server: ok",
      });
      const follows = (a: Element, b: Element) =>
        Boolean(
          a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING,
        );
      expect(follows(settings, box)).toBe(true);
      expect(follows(box, status)).toBe(true);
      expect(
        follows(
          within(menu).getByText("Setup"),
          within(menu).getByText("Developer"),
        ),
      ).toBe(true);
      // The two settings moved to the Settings page.
      expect(within(menu).queryByRole("radiogroup")).toBeNull();
    },
  );

  it("APP-1.11: marks Settings as the current page on /settings", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    await renderApp("/settings");

    const menu = screen.getByRole("navigation", { name: "Menu" });
    expect(
      within(menu).getByRole("link", { name: "Settings" }),
    ).toHaveAttribute("aria-current", "page");
  });
});

describe("NavigationBar", () => {
  it("NFR-3.4: the bar shows only after 300 ms of a pending move", async () => {
    let release = () => {};
    server.use(
      http.get("/api/catalog", async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return HttpResponse.json(smallCatalog);
      }),
    );
    stubMatchMedia({ [desktopQuery]: true });
    await renderApp();
    // The catalog is a lazy chunk: load it now, so the move waits only for the
    // request held above.
    await import("../catalog/catalog-page.tsx");
    vi.useFakeTimers({ shouldAdvanceTime: false });
    try {
      fireEvent.click(
        within(screen.getByRole("navigation", { name: "Menu" })).getByRole(
          "link",
          { name: "Catalog" },
        ),
      );
      await act(() => vi.advanceTimersByTimeAsync(299));
      expect(document.querySelector("[data-slot=navigation-bar]")).toBeNull();
      await act(() => vi.advanceTimersByTimeAsync(1));
      expect(
        document.querySelector("[data-slot=navigation-bar]"),
      ).toHaveAttribute("aria-hidden", "true");
      release();
      await act(() => vi.advanceTimersByTimeAsync(50));
      expect(document.querySelector("[data-slot=navigation-bar]")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("AppShellFallback", () => {
  it("NFR-3.4: its placeholder is the deepest one a route gives, past a route that gives none", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    try {
      const table: RouteObject[] = [
        {
          element: <AppShellFallback />,
          handle: { skeleton: <p>Placeholder</p> },
          children: [
            { index: true, element: null, handle: { title: "Lists" } },
          ],
        },
      ];
      render(
        <QueryClientProvider client={new QueryClient()}>
          <RouterProvider router={createMemoryRouter(table)} />
        </QueryClientProvider>,
      );
      expect(screen.queryByText("Placeholder")).toBeNull();

      await act(() => vi.advanceTimersByTimeAsync(300));

      expect(screen.getByText("Placeholder")).toBeVisible();
    } finally {
      vi.useRealTimers();
    }
  });

  it("APP-3.1: a message shown while the first page loads stays when the page comes", async () => {
    let release = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    server.use(
      http.get("/api/lists", async () => {
        await gate;
        return HttpResponse.json({ lists: [] });
      }),
    );
    await renderHeld("/", [], true);
    act(() => {
      showError("Logging out failed.");
    });
    // Its spoken copy is the role="alert"; the toast itself is hidden from it.
    const toast = () => screen.getByRole("alertdialog", { hidden: true });
    expect(toast()).toHaveTextContent("Logging out failed.");

    release();
    await screen.findByText("Create your first list");
    expect(toast()).toHaveTextContent("Logging out failed.");
  });

  it.each([true, false])(
    "APP-1.1: the menu left open (%s) while the first page loads stays so when the page comes",
    async (left) => {
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      server.use(
        http.get("/api/lists", async () => {
          await gate;
          return HttpResponse.json({ lists: [] });
        }),
      );
      const media = stubMatchMedia();
      await renderHeld("/", [], true);
      const menu = openMenu();
      if (!left) {
        fireEvent.click(
          within(menu).getByRole("button", { name: "Close menu" }),
        );
      }

      release();
      await screen.findByText("Create your first list");

      const drawer = () => screen.queryByRole("dialog", { name: "Menu" });
      if (left) expect(drawer()).toBeInTheDocument();
      else expect(drawer()).toBeNull();

      // Past lg and back: the drawer does not open by itself.
      act(() => {
        media.set(desktopQuery, true);
      });
      act(() => {
        media.set(desktopQuery, false);
      });
      expect(drawer()).toBeNull();
    },
  );
});
