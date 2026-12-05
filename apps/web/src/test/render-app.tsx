import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { createRoutes } from "../routes.tsx";

// The real route table; a phone unless a test says otherwise (setup.ts).
export async function renderApp(
  path: string | { pathname: string; state: unknown },
  before: string[] = [],
) {
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: [...before, path],
    initialIndex: before.length,
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  // The loaders run before the first paint.
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
  return router;
}
