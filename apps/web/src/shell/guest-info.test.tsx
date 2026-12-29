// What is tested: the information for guests, on the real route table: when the
// panel is open, folded or absent.
//
// Cases:
// - GuestInfo:
//   - ACC-7.3: is open on a first visit, with its text and two links
//   - ACC-7.3, SHR-1.2: is folded for a guest who only joined a list
//   - ACC-7.3: is folded for a guest with a workspace, and never drawn open
//   - ACC-7.3: is absent for an account, which asks nothing about a workspace
//   - ACC-7.3: is absent on the pages of the login, the registration and the
//     forgotten password, where the shell asks nothing about a workspace
//   - ACC-7.3: does not send a converted guest away from those pages
//   - ACC-7.3: on a list's own screen is absent on a phone, not on a desktop
//   - ACC-7.3: is absent on a phone in a page's mode
//   - ACC-7.3: stays folded when the session or the workspace did not load
//   - ACC-7.3: folds on ✕, which gives the focus to the icon; the icon opens
//     and closes it
//   - ACC-7.3: folds on a move to another path, also when opened by hand
//   - ACC-7.3: folds when a change starts
//   - ACC-7.3: opens after a log out, and Back does not open it again

import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { describe, expect, it, vi } from "vitest";
import { smallCatalog } from "../test/catalog.ts";
import { threeLists } from "../test/lists.ts";
import { stubMatchMedia } from "../test/match-media.ts";
import { renderApp } from "../test/render-app.tsx";
import { server } from "../test/server.ts";
import { desktopQuery } from "./use-media-query.ts";

const title = "You're using Szop as a guest";
const panel = () => screen.queryByRole("region", { name: title });
const icon = () => screen.queryByRole("button", { name: "About guest mode" });

// What the API says about this browser's guest; counts the asks.
function workspace(hasWorkspace: boolean) {
  const asked = { lists: 0 };
  server.use(
    http.get("/api/lists", () => {
      asked.lists += 1;
      return HttpResponse.json({ lists: [], hasWorkspace });
    }),
  );
  return asked;
}

const account = () =>
  HttpResponse.json({
    user: { name: "Ala", email: "ala@example.com", isAnonymous: false },
  });

describe("GuestInfo", () => {
  it("ACC-7.3: is open on a first visit, with its text and two links", async () => {
    workspace(false);
    await renderApp("/");

    expect(panel()).toHaveTextContent(
      "No account needed. Only this browser can open your lists: you won't see them on other devices, and clearing cookies cuts you off from them.",
    );
    expect(panel()).toHaveTextContent(
      "If you don't open Szop for 30 days, everything you made here is deleted. You can also delete it yourself in Settings.",
    );
    expect(panel()).toHaveTextContent(
      "Create an account to keep it all and use it on every device.",
    );
    expect(screen.getByRole("link", { name: "Settings" })).toHaveAttribute(
      "href",
      "/settings",
    );
    expect(
      screen.getByRole("link", { name: "Create account" }),
    ).toHaveAttribute("href", "/register");
    expect(icon()).toHaveAttribute("aria-expanded", "true");
    const controlled = icon()?.getAttribute("aria-controls") ?? "";
    expect(document.getElementById(controlled)).toContainElement(panel());
  });

  it("ACC-7.3, SHR-1.2: is folded for a guest who only joined a list", async () => {
    server.use(
      http.get("/api/lists", () =>
        HttpResponse.json({
          lists: [{ ...threeLists[0], role: "editor" }],
          hasWorkspace: false,
        }),
      ),
    );
    await renderApp("/");

    expect(icon()).toHaveAttribute("aria-expanded", "false");
  });

  it("ACC-7.3: is folded for a guest with a workspace, and never drawn open", async () => {
    workspace(true);
    let drawn = false;
    const observer = new MutationObserver(() => {
      drawn ||= panel() !== null;
    });
    observer.observe(document.body, { childList: true, subtree: true });

    await renderApp("/");
    observer.disconnect();

    expect(icon()).toHaveAttribute("aria-expanded", "false");
    expect(drawn).toBe(false);
  });

  it("ACC-7.3: is absent for an account, which asks nothing about a workspace", async () => {
    localStorage.setItem("szop-account", "1");
    const asked = workspace(false);
    server.use(http.get("/api/auth/get-session", account));
    await renderApp("/settings");
    await screen.findByRole("region", { name: "Account" });

    expect(icon()).toBeNull();
    expect(panel()).toBeNull();
    expect(asked.lists).toBe(0);
    localStorage.clear();
  });

  it.each([
    ["/login", 0],
    // The registration page asks on its own; the shell does not.
    ["/register", 1],
    ["/verify", 0],
    ["/forgot-password", 0],
    ["/forgot-password/sent", 0],
    ["/reset-password", 0],
  ])("ACC-7.3: is absent on %s", async (path, asks) => {
    const asked = workspace(false);
    await renderApp(path);
    await screen.findByRole("heading", { level: 1 });

    expect(icon()).toBeNull();
    expect(panel()).toBeNull();
    expect(asked.lists).toBe(asks);
  });

  it.each(["/forgot-password", "/verify?token=abc"])(
    "ACC-7.3: does not send a converted guest away from %s",
    async (path) => {
      const assign = vi.fn();
      vi.stubGlobal("location", {
        href: window.location.href,
        pathname: path.split("?")[0],
        assign,
      });
      server.use(
        http.get("/api/auth/verify-email", () =>
          HttpResponse.json({}, { status: 400 }),
        ),
        http.get("/api/lists", () =>
          HttpResponse.json(
            { error: { code: "guest_converted", message: "Log in again." } },
            { status: 401 },
          ),
        ),
      );
      await renderApp(path);
      await screen.findByRole("heading", { level: 1 });

      expect(assign).not.toHaveBeenCalled();
      vi.unstubAllGlobals();
    },
  );

  it.each([
    ["phone", false],
    ["desktop", true],
  ])("ACC-7.3: a list's own screen on a %s", async (_name, desktop) => {
    stubMatchMedia({ [desktopQuery]: desktop });
    workspace(false);
    server.use(
      http.get("/api/lists/:id", () =>
        HttpResponse.json({ error: {} }, { status: 500 }),
      ),
    );
    await renderApp("/lists/00000000-0000-4000-8000-000000000001");

    expect(icon() !== null).toBe(desktop);
    expect(panel() !== null).toBe(desktop);
  });

  it("ACC-7.3: is absent on a phone in a page's mode", async () => {
    workspace(true);
    server.use(http.get("/api/catalog", () => HttpResponse.json(smallCatalog)));
    await renderApp("/catalog");
    await userEvent.click(
      await screen.findByRole("button", { name: "Edit categories" }),
    );

    expect(icon()).toBeNull();
    expect(panel()).toBeNull();
  });

  it("ACC-7.3: stays folded when the workspace did not load", async () => {
    server.use(
      http.get("/api/lists", () => new HttpResponse(null, { status: 500 })),
    );
    await renderApp("/");

    expect(icon()).toHaveAttribute("aria-expanded", "false");
    expect(panel()).toBeNull();
  });

  it("ACC-7.3: shows nothing when the session did not load", async () => {
    workspace(false);
    server.use(
      http.get(
        "/api/auth/get-session",
        () => new HttpResponse(null, { status: 500 }),
      ),
    );
    await renderApp("/");

    expect(icon()).toBeNull();
    expect(panel()).toBeNull();
  });

  it("ACC-7.3: folds on ✕, and the icon opens and closes it", async () => {
    workspace(false);
    await renderApp("/");

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(panel()).toBeNull();
    expect(icon()).toHaveFocus();
    expect(icon()).toHaveAttribute("aria-expanded", "false");

    await userEvent.click(
      screen.getByRole("button", { name: "About guest mode" }),
    );
    expect(panel()).not.toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "About guest mode" }),
    );
    expect(panel()).toBeNull();
  });

  it("ACC-7.3: folds on a move to another path, also when opened by hand", async () => {
    workspace(false);
    const router = await renderApp("/");
    const move = (to: string) => act(() => router.navigate(to));

    // The same path again is no move.
    await move("/?sort=name");
    expect(panel()).not.toBeNull();

    await move("/settings");
    await waitFor(() => {
      expect(panel()).toBeNull();
    });

    await userEvent.click(
      screen.getByRole("button", { name: "About guest mode" }),
    );
    expect(panel()).not.toBeNull();
    await move("/");
    await waitFor(() => {
      expect(panel()).toBeNull();
    });
  });

  it("ACC-7.3: folds when a change starts", async () => {
    workspace(false);
    server.use(
      http.get("/api/catalog", () =>
        HttpResponse.json({ ...smallCatalog, currency: "EUR" }),
      ),
      http.patch(
        "/api/workspace",
        () => new HttpResponse(null, { status: 204 }),
      ),
    );
    await renderApp("/settings");
    expect(panel()).not.toBeNull();

    await userEvent.selectOptions(
      await screen.findByRole("combobox", { name: "Currency" }),
      "PLN",
    );

    await waitFor(() => {
      expect(panel()).toBeNull();
    });
  });

  it("ACC-7.3: opens after a log out, and Back does not open it again", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    workspace(true);
    let out = false;
    server.use(
      http.get("/api/auth/get-session", () =>
        out ? HttpResponse.json(null) : account(),
      ),
      http.post("/api/auth/sign-out", () => {
        out = true;
        return HttpResponse.json({});
      }),
    );
    const router = await renderApp("/");

    await userEvent.click(
      await screen.findByRole("button", { name: "Log out" }),
    );
    await screen.findByRole("region", { name: title });

    await act(() => router.navigate("/settings"));
    await act(() => router.navigate(-1));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe("/");
    });
    expect(panel()).toBeNull();
  });
});
