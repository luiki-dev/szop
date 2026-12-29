// What is tested: a page whose chunk fails to load, through the real routes:
// the shell stays and the error element offers a reload, which waits for the
// connection.
// Cases:
// - a chunk that fails to load shows the error with Reload, inside the shell
// - LNG-1.1: in Polish its texts are Polish
// - Reload loads the app again
// - NET-1.1: with no connection it finds that out by itself: Reload goes off
//   though no request of the app failed, and one check runs
// - offline it says so and Reload is off; back online, Reload is on
// - on a desktop a failed Templates chunk keeps the menu (OP-137)

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { switchLanguage } from "../i18n/language.ts";
import { createRoutes } from "../routes.tsx";
import { stubMatchMedia } from "../test/match-media.ts";
import { server } from "../test/server.ts";
import { desktopQuery } from "./use-media-query.ts";

vi.mock("../lists/archive-page.tsx", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

vi.mock("../templates/new-template.tsx", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

async function open(path: string) {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const checked = vi.spyOn(onlineManager, "setOnline").mockClear();
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  // The page's check of the connection has ended. One that outlives its test
  // never gets its answer, and no later test could start its own.
  await waitFor(() => {
    expect(checked).toHaveBeenCalled();
  });
}

const failed = async () => {
  await waitFor(() => {
    expect(screen.getByRole("alert")).toHaveTextContent(
      "This page could not be loaded",
    );
  });
};
const reload = () => screen.getByRole("button", { name: "Reload" });

describe("RouteError", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    onlineManager.setOnline(true);
  });

  it("NFR-3.1: a chunk that fails to load shows the error with Reload, inside the shell", async () => {
    await open("/archive");

    await failed();
    expect(reload()).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("LNG-1.1: in Polish its texts are Polish", async () => {
    await switchLanguage("pl");
    await open("/archive");

    expect(
      await screen.findByRole("button", { name: "Wczytaj ponownie" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Nie udało się wczytać tej strony",
    );
  });

  it("Reload loads the app again", async () => {
    await open("/archive");
    await failed();
    const again = vi.fn();
    vi.stubGlobal("location", { reload: again });

    await userEvent.click(reload());

    expect(again).toHaveBeenCalledOnce();
  });

  it("NET-1.1: with no connection it finds that out by itself, and Reload goes off", async () => {
    let checks = 0;
    server.use(
      http.get("/api/live", () => {
        checks += 1;
        return HttpResponse.error();
      }),
    );
    await open("/archive");

    await failed();
    await waitFor(() => {
      expect(reload()).toBeDisabled();
    });
    expect(checks).toBe(1);

    // Ends the running check, which would go on into the next test.
    server.use(http.get("/api/live", () => HttpResponse.json({})));
    await waitFor(
      () => {
        expect(reload()).toBeEnabled();
      },
      { timeout: 7_000 },
    );
  }, 10_000);

  it("NET-1.2: offline it says so and Reload is off; back online, Reload is on", async () => {
    await open("/archive");
    await failed();
    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Check your connection and try again.");
    expect(reload()).toBeEnabled();

    act(() => {
      onlineManager.setOnline(false);
    });
    expect(alert).toHaveTextContent("This page could not be loaded");
    expect(alert).toHaveTextContent(
      "It can be loaded when the connection is back.",
    );
    expect(alert).not.toHaveTextContent("Check your connection");
    expect(reload()).toBeDisabled();

    act(() => {
      onlineManager.setOnline(true);
    });
    expect(reload()).toBeEnabled();
  });

  it("on a desktop a failed Templates chunk keeps the menu", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    await open("/templates");

    await failed();
    expect(
      screen.getByRole("navigation", { name: "Menu" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toContainElement(
      screen.getByRole("alert"),
    );
  });
});
