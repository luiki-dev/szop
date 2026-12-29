// What is tested: the page at /design.
//
// Cases:
// - DesignPage:
//   - shows a swatch for every color role
//   - shows the sections
//   - opens a form window
//   - leaves the way back to the menu
//   - does not take focus on load

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { describe, expect, it } from "vitest";
import { createRoutes } from "../routes.tsx";
import { colorRoles } from "./roles.ts";

// The real route table, inside the shell, on a phone (setup.ts), so the menu
// and its API status are not rendered and /design makes no request.
async function renderDesign() {
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: ["/design"],
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  // The page is its own chunk (NFR-3.1): wait for it.
  await screen.findByRole("heading", { level: 2, name: "Colors" });
}

describe("DesignPage", () => {
  it("shows a swatch for every color role", async () => {
    await renderDesign();

    for (const role of colorRoles) {
      const swatch = document.querySelector(`[data-role="${role.name}"]`);
      expect(swatch, role.name).not.toBeNull();
      expect(swatch).toHaveTextContent(role.name);
    }
  });

  it("shows the sections", async () => {
    await renderDesign();

    expect(
      screen.getByRole("heading", { level: 1, name: "Design system" }),
    ).toBeInTheDocument();
    for (const name of [
      "Colors",
      "Type",
      "Buttons",
      "Forms",
      "Icons",
      "Shape",
      "Dragging",
      "Section",
    ]) {
      expect(
        screen.getByRole("heading", { level: 2, name }),
      ).toBeInTheDocument();
    }
  });

  it("shows the divider between two ways", async () => {
    await renderDesign();

    expect(screen.getByText("or another way")).toBeInTheDocument();
  });

  it("opens a form window", async () => {
    await renderDesign();

    await userEvent.click(
      screen.getByRole("button", { name: "Open a form window" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Form window" }),
    ).toBeInTheDocument();
  });

  it("leaves the way back to the menu", async () => {
    await renderDesign();

    expect(
      screen.queryByRole("link", { name: "← Back" }),
    ).not.toBeInTheDocument();
  });

  it("does not take focus on load", async () => {
    await renderDesign();

    expect(document.activeElement).toBe(document.body);
  });
});
