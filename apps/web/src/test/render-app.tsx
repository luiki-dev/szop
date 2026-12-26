// Purpose: draws the real route table at an address, for the tests of whole
// pages.
// Logic: makes a query client and a router in memory, and waits until the
// loaders are done, unless the test holds a request back on purpose.
// Exports: `renderApp`, which returns the router, for the page tests.

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { expect } from "vitest";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createMemoryRouter } from "react-router";
import { RouterProvider, type RouterProviderProps } from "react-router/dom";
import { useCurrentLanguage } from "../i18n/language.ts";
import { createRoutes } from "../routes.tsx";
import { OfflineBanner } from "../shell/offline-banner.tsx";
import { Toasts } from "../shell/toasts.tsx";

// As app.tsx draws it, the change of the language included.
function Drawn({
  client,
  router,
}: {
  client: QueryClient;
  router: RouterProviderProps["router"];
}) {
  const language = useCurrentLanguage();
  return (
    <QueryClientProvider client={client}>
      <RouterProvider key={language} router={router} />
      <Toasts />
      <OfflineBanner />
    </QueryClientProvider>
  );
}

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
  render(<Drawn client={client} router={router} />);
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
