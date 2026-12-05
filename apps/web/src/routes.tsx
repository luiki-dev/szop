import type { ReactNode } from "react";
import type { LoaderFunctionArgs, RouteObject } from "react-router";
import type { QueryClient } from "@tanstack/react-query";
import { listSchema } from "@szop/shared";
import { getSession } from "./api/auth.ts";
import {
  getCatalog,
  getImportSummary,
  getList,
  getLists,
} from "./api/client.ts";
import { CatalogPage } from "./catalog/catalog-page.tsx";
import { DesignPage } from "./design/design-page.tsx";
import { ImportPage } from "./import/import-page.tsx";
import { ListsPage, NewListLink } from "./lists/lists-page.tsx";
import { NewListPage } from "./lists/new-list-page.tsx";
import { NotFound } from "./not-found/not-found.tsx";
import { AppShell } from "./shell/app-shell.tsx";

// What a route tells the shell: the title of its page, shown as the h1 and
// in the tab; an action, shown beside the h1 on a desktop; and, for a page
// with a header of its own (a list), "list": the shell then draws neither
// its phone header nor its h1 and leaves the tab's title to the page.
export interface RouteHandle {
  title?: string;
  header?: "list";
  action?: ReactNode;
}

// The loaders only fill the cache before the move: they fetch what it lacks
// (never what is there), never throw for a failed request, and return null.
// The page's own query refetches as before and shows its LoadError on a
// failure. So the old page stays on screen until the next one's data is in.
type Query = [readonly string[], () => Promise<unknown>];
// The very first loader call is the app's first load: it does not wait, so the
// page draws at once with its own skeleton (until Task 3's HydrateFallback
// replaces this). Every later call is a move and waits for the data.
const makePrefetch = (queryClient: QueryClient) => {
  let first = true;
  return (...queries: ((args: LoaderFunctionArgs) => Query | null)[]) =>
    async (args: LoaderFunctionArgs) => {
      const fetching = Promise.all(
        queries
          .map((query) => query(args))
          .filter((q) => q !== null)
          .map(([queryKey, queryFn]) =>
            queryClient
              .query({ queryKey, queryFn, staleTime: Infinity, retry: false })
              .catch(() => undefined),
          ),
      );
      if (!first) await fetching;
      first = false;
      return null;
    };
};

const session = (): Query => [["session"], getSession];
const catalog = (): Query => [["catalog"], getCatalog];

// The list's screen is its own chunk (items, haul, edit sheet and their
// libraries), which keeps the entry chunk within the NFR-3.1 budget; the
// registration pages are one chunk too. A route's `lazy` loads it with the
// move, so the old page stays until it is in.
const registration = () => import("./registration/pages.ts");

// One table, used by the app and by the tests, so tests run the real routes.
// Every page sits in the shell, a layout route without a path of its own.
export function createRoutes(queryClient: QueryClient): RouteObject[] {
  const prefetch = makePrefetch(queryClient);
  // A change of the address's state or search (selecting, a sort) moves
  // nowhere: the cache has what the page needs, so nothing runs again.
  const samePage: RouteObject["shouldRevalidate"] = ({ currentUrl, nextUrl }) =>
    currentUrl.pathname !== nextUrl.pathname;
  return [
    {
      element: <AppShell />,
      children: [
        {
          index: true,
          element: <ListsPage />,
          shouldRevalidate: samePage,
          loader: prefetch(() => [["lists"], getLists]),
          handle: {
            title: "Lists",
            action: <NewListLink />,
          } satisfies RouteHandle,
        },
        {
          path: "lists/new",
          element: <NewListPage />,
          handle: { header: "list" } satisfies RouteHandle,
        },
        {
          path: "lists/:id",
          lazy: async () => ({
            Component: (await import("./lists/list-page.tsx")).ListPage,
          }),
          shouldRevalidate: samePage,
          loader: prefetch(
            // An address that is not a list ID never reaches the API.
            ({ params }) => {
              const id = params.id ?? "";
              return listSchema.shape.id.safeParse(id).success
                ? [["lists", id], () => getList(id)]
                : null;
            },
            catalog,
          ),
          handle: { header: "list" } satisfies RouteHandle,
        },
        {
          path: "register",
          lazy: async () => ({
            Component: (await registration()).RegisterPage,
          }),
          shouldRevalidate: samePage,
          loader: prefetch(session),
          handle: { title: "Create account" } satisfies RouteHandle,
        },
        {
          path: "register/sent",
          lazy: async () => ({
            Component: (await registration()).SentPage,
          }),
          handle: { title: "Check your inbox" } satisfies RouteHandle,
        },
        {
          path: "register/resend",
          lazy: async () => ({
            Component: (await registration()).ResendPage,
          }),
          handle: { title: "Send a new link" } satisfies RouteHandle,
        },
        {
          path: "verify",
          lazy: async () => ({
            Component: (await registration()).VerifyPage,
          }),
          handle: { title: "Confirm your address" } satisfies RouteHandle,
        },
        {
          path: "login",
          lazy: async () => ({
            Component: (await registration()).LoginPage,
          }),
          shouldRevalidate: samePage,
          loader: prefetch(session),
          handle: { title: "Log in" } satisfies RouteHandle,
        },
        {
          path: "import",
          element: <ImportPage />,
          shouldRevalidate: samePage,
          loader: prefetch(() => [["import"], getImportSummary]),
          handle: { title: "Lists in this browser" } satisfies RouteHandle,
        },
        {
          path: "catalog",
          element: <CatalogPage />,
          shouldRevalidate: samePage,
          loader: prefetch(catalog),
          handle: { title: "Catalog" } satisfies RouteHandle,
        },
        {
          path: "design",
          element: <DesignPage />,
          handle: { title: "Design system" } satisfies RouteHandle,
        },
        {
          path: "*",
          element: <NotFound message="This page doesn't exist." />,
          handle: { title: "Not found" } satisfies RouteHandle,
        },
      ],
    },
  ];
}
