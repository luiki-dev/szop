// What is tested: a page whose chunk fails to load, through the real routes:
// the shell stays and the error element offers a reload, which waits for the
// connection.
// Cases:
// - a chunk that fails to load shows the error with Reload, inside the shell
// - offline it says so and Reload is off; back online, Reload is on
// - on a desktop a failed Templates chunk keeps the menu (OP-137)

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRoutes } from "../routes.tsx";
import { stubMatchMedia } from "../test/match-media.ts";
import { desktopQuery } from "./use-media-query.ts";

vi.mock("../lists/archive-page.tsx", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

vi.mock("../templates/new-template.tsx", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

function open(path: string) {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: [path],
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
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
    onlineManager.setOnline(true);
  });

  it("NFR-3.1: a chunk that fails to load shows the error with Reload, inside the shell", async () => {
    open("/archive");

    await failed();
    expect(reload()).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
  });

  it("NET-1.2: offline it says so and Reload is off; back online, Reload is on", async () => {
    open("/archive");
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
    open("/templates");

    await failed();
    expect(
      screen.getByRole("navigation", { name: "Menu" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("main")).toContainElement(
      screen.getByRole("alert"),
    );
  });
});
