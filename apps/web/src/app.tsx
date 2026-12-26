// Purpose: the application's root component.
// Logic: wiring only: the query client, the router made from routes.tsx, the
// toasts, the offline banner, and Base UI told to add no style elements, which
// the content security policy forbids. A change of language draws every
// page anew.
// Exports: `App` and `createRouter`, which main.tsx mounts and calls.

// Stryker disable all: wiring: builds the providers and the router, no logic a test should check
import { CSPProvider } from "@base-ui/react/csp-provider";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter } from "react-router";
import { RouterProvider } from "react-router/dom";
import { useCurrentLanguage } from "./i18n/language.ts";
import { createRoutes } from "./routes.tsx";
import { OfflineBanner } from "./shell/offline-banner.tsx";
import { Toasts } from "./shell/toasts.tsx";

const queryClient = new QueryClient();

// Called once the language is known: a router asks the server for the first
// page's data at once, and the answer is in the language of the request.
export const createRouter = () =>
  createBrowserRouter(createRoutes(queryClient));

export function App({ router }: { router: ReturnType<typeof createRouter> }) {
  const language = useCurrentLanguage();
  // The CSP allows no <style> elements, so Base UI renders none; the CSS it
  // would inject is in index.css (ADR 0013, decision 9).
  return (
    <CSPProvider disableStyleElements>
      <QueryClientProvider client={queryClient}>
        {/* A change of language draws every page anew, so any text can be read with a plain `t`; the router and the query client live outside and stay. The toasts and the banner only draw again, so a toast outlives the change. */}
        <RouterProvider key={language} router={router} />
        {/* Outside the router: the frame of the first load gives way to the page's, and a toast and the banner must outlive it. */}
        <Toasts />
        <OfflineBanner />
      </QueryClientProvider>
    </CSPProvider>
  );
}
