// What is tested: a page whose chunk fails to load, through the real routes:
// the shell stays and the error element offers a reload.
// Cases:
// - a chunk that fails to load shows the error with Reload, inside the shell

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { createRoutes } from "../routes.tsx";

vi.mock("../lists/archive-page.tsx", () => {
  throw new Error("Failed to fetch dynamically imported module");
});

describe("RouteError", () => {
  it("NFR-3.1: a chunk that fails to load shows the error with Reload, inside the shell", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const client = new QueryClient();
    const router = createMemoryRouter(createRoutes(client), {
      initialEntries: ["/archive"],
    });
    render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("alert")).toHaveTextContent(
        "This page could not be loaded",
      );
    });
    expect(screen.getByRole("button", { name: "Reload" })).toBeInTheDocument();
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
});
