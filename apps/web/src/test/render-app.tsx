// Purpose: draws the real route table at an address, for the tests of whole
// pages.
// Logic: makes a query client and a router in memory, and waits until the
// loaders are done, unless the test holds a request back on purpose.
// Exports: `renderApp`, which returns the router, for the page tests.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { createRoutes } from "../routes.tsx";
import { OfflineBanner } from "../shell/offline-banner.tsx";
import { Toasts } from "../shell/toasts.tsx";

// The real route table; a phone unless a test says otherwise (setup.ts).
export async function renderApp(
  path: string | { pathname: string; state: unknown },
  before: string[] = [],
  held = false,
) {
  const client = new QueryClient();
  const router = createMemoryRouter(createRoutes(client), {
    initialEntries: [...before, path],
    initialIndex: before.length,
  });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
      <Toasts />
      <OfflineBanner />
    </QueryClientProvider>,
  );
  // The frame draws at once; the page, once the loaders are done (a test that
  // holds a request says `held`, and the frame is what it gets).
  if (!held) {
    await waitFor(() => {
      expect(router.state.initialized).toBe(true);
    });
    // The router draws the page in a transition, one tick after it is ready.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
  }
  await waitFor(() => {
    expect(screen.getByRole("main")).toBeInTheDocument();
  });
  return router;
}
