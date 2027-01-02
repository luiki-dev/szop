// Purpose: the one table of routes, used by the application and by the tests.
// Logic: each page's path, title, skeleton and loader. A loader fills the query
// cache before the page opens and never throws. On the first load the loaders
// and the pages' files also hold the page until the skeleton has been up for
// its minimum time, after a failed request too. Offline a loader asks
// for nothing, and the page opens at once with its skeleton. The shell's own
// loader runs on the first load only, for the guest's panel. A list's screen
// and the registration pages, the catalog, the units and the add-from-catalog
// page, a template's editor, and the Archive, Templates, New list, Import,
// Settings, Contacts, Join and Design pages are loaded as separate chunks,
// which keeps the entry within the first-screen budget (NFR-3.1).
// Exports:
// - `createRoutes`: makes the table, for app.tsx and for the tests' renderApp.
// - `RouteHandle`: what a route tells the shell about its page (title, own
//   header, button in the header, skeleton), for app-shell.tsx.

import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";
import { msg, t } from "@lingui/core/macro";
import type { LoaderFunctionArgs, RouteObject } from "react-router";
import { onlineManager, type QueryClient } from "@tanstack/react-query";
import {
  listSchema,
  templateSchema,
  type List,
  type ListWithItems,
} from "@szop/shared";
import { hasAccount, isVisitorPath } from "./api/account-marker.ts";
import { getSession, getWorkspace } from "./api/auth.ts";
import {
  ApiRequestError,
  getCatalog,
  getImportSummary,
  getList,
  getLists,
  getTemplates,
  templateOwner,
} from "./api/client.ts";
import { CatalogSkeleton } from "./catalog/catalog-skeleton.tsx";
import { ListsPage, ListsSkeleton, NewListLink } from "./lists/lists-page.tsx";
import { listQuery, listsQuery } from "./lists/use-lists.ts";
import { RouteError } from "./shell/route-error.tsx";
import { NotFound } from "./not-found/not-found.tsx";
import { AppShell, AppShellFallback } from "./shell/app-shell.tsx";
import {
  CardSkeleton,
  SectionSkeleton,
  SKELETON_DELAY,
  SKELETON_MINIMUM,
} from "@/components/ui/skeleton.tsx";
import { ItemCardsSkeleton } from "./lists/items/item-cards-skeleton.tsx";

// What a route tells the shell: the title of its page, shown as the h1 and
// in the tab; an action, shown beside the h1 on a desktop; and, for a page
// with a header of its own (a list), "list": the shell then draws neither
// its phone header nor its h1 and leaves the tab's title to the page. `name` is
// that screen's name in the ? window.
export interface RouteHandle {
  title?: MessageDescriptor;
  name?: MessageDescriptor;
  header?: "list";
  action?: ReactNode;
  // The page's placeholder, which the shell draws while the first page loads.
  skeleton?: ReactNode;
}

// The loaders only fill the cache before the move: they fetch what it lacks
// (never what is there), never throw for a failed request, and return null.
// The page's own query refetches as before and shows its LoadError on a
// failure. So the old page stays on screen until the next one's data is in,
// and on the app's first load the shell's HydrateFallback is on screen.
// Offline a query would wait here for the connection, and the move with it: the
// page opens without its data, and its own query waits instead.
type Query = [
  readonly string[],
  () => Promise<unknown>,
  staleTime?: number | "static",
];
// The data, or nothing when the request failed.
const fill = (
  queryClient: QueryClient,
  [queryKey, queryFn, staleTime = Infinity]: Query,
) =>
  queryClient
    .query({ queryKey, queryFn, staleTime, retry: false })
    .catch(() => undefined);
// On the app's first load the fallback's skeleton is on screen from the
// delay; it is gone the moment the router is ready, so the loader holds the
// router until the skeleton's minimum is over (NFR-3.4, item 9).
const holdRouter = async (start: number, failed = false) => {
  const took = Date.now() - start;
  if (
    (failed || took >= SKELETON_DELAY) &&
    took < SKELETON_DELAY + SKELETON_MINIMUM
  ) {
    await new Promise((resolve) =>
      setTimeout(resolve, SKELETON_DELAY + SKELETON_MINIMUM - took),
    );
  }
};
// A page whose request got no answer, or a 5xx, asks again by itself: opened
// before the delay, its own skeleton could flash. A 4xx is an answer, which the
// page's own request most likely gets as fast, so nothing waits for it. The
// guest's panel (`workspace`) has no skeleton.
const someFailed = (queryClient: QueryClient) =>
  queryClient
    .getQueryCache()
    .getAll()
    .some(
      ({ queryKey, state: { error } }) =>
        error !== null &&
        queryKey[0] !== "workspace" &&
        !(error instanceof ApiRequestError && error.status < 500),
    );
// `ended` says the first load is over (the shell mounted), so later moves do
// not wait.
const makePrefetch = (queryClient: QueryClient, ended: () => boolean) => {
  return (
      ...queries: ((
        args: LoaderFunctionArgs,
      ) => Query | Promise<unknown> | null)[]
    ) =>
    async (args: LoaderFunctionArgs) => {
      if (!onlineManager.isOnline()) return null;
      const first = !ended();
      const start = Date.now();
      await Promise.all(
        queries
          .map((query) => query(args))
          .filter((q) => q !== null)
          .map((q) => (Array.isArray(q) ? fill(queryClient, q) : q)),
      );
      if (first) await holdRouter(start, someFailed(queryClient));
      return null;
    };
};
// A page's file holds the first load as its data does, also when it fails.
const holdFiles = (ended: () => boolean, pages: RouteObject[]) =>
  pages.map((page): RouteObject => {
    const { lazy } = page;
    // Stryker disable next-line ConditionalExpression: a page without a file has no `lazy` to call; the other form of `lazy`, an object, is not used
    if (typeof lazy !== "function") return page;
    return {
      ...page,
      lazy: async () => {
        const first = !ended();
        const start = Date.now();
        try {
          return await lazy();
        } finally {
          if (first) await holdRouter(start);
        }
      },
    };
  });

const session = (): Query => [["session"], getSession];
const catalog = (): Query => [["catalog"], getCatalog];
// "static": a list or Lists that another's change, or my own, made old is drawn
// as it is, and its page asks again. Waiting here would hold Back for as long
// as a bad connection takes.
const lists = (): Query => [listsQuery.queryKey, getLists, "static"];
const list = (id: string): Query => [
  listQuery(id).queryKey,
  () => getList(id),
  "static",
];
// A list shared with me brings its owner's catalog, so both are asked at once;
// `needsMine` says whether the page waits for mine too. A shopper's pages have
// no use for it (PH-32).
const listAndCatalog = async (
  queryClient: QueryClient,
  id: string,
  needsMine: (list: ListWithItems | undefined) => boolean,
) => {
  const shopper =
    queryClient.getQueryData<ListWithItems>(["lists", id])?.role ===
      "shopper" ||
    queryClient
      .getQueryData<List[]>(["lists"])
      ?.some((list) => list.id === id && list.role === "shopper");
  const mine = shopper ? undefined : fill(queryClient, catalog());
  const loaded = (await fill(queryClient, list(id))) as
    ListWithItems | undefined;
  if (needsMine(loaded)) await mine;
};
// An account has no guest's panel, nor do the visitor's pages: from them a
// converted guest would be sent to /login, and a link's token lost.
const workspace = ({ request }: LoaderFunctionArgs): Query | null =>
  hasAccount() || isVisitorPath(new URL(request.url).pathname)
    ? null
    : [["workspace"], getWorkspace];

// The list's screen is its own chunk (items, haul, edit sheet and their
// libraries), which keeps the entry chunk within the NFR-3.1 budget; the
// registration pages are one chunk too. A route's `lazy` loads it with the
// move, so the old page stays until it is in.
const registration = () => import("./registration/pages.ts");

// One table, used by the app and by the tests, so tests run the real routes.
// Every page sits in the shell, a layout route without a path of its own.
export function createRoutes(queryClient: QueryClient): RouteObject[] {
  let firstLoadEnded = false;
  let menuLeftOpen = false;
  const ended = () => firstLoadEnded;
  const prefetch = makePrefetch(queryClient, ended);
  // An address that is not a template ID never reaches the API.
  const template = ({ params }: LoaderFunctionArgs) => {
    // Stryker disable next-line StringLiteral: the route always has an id; the fallback only satisfies the type
    const id = params.id ?? "";
    return templateSchema.shape.id.safeParse(id).success
      ? list(templateOwner(id))
      : null;
  };
  // A change of the address's state or search (selecting, a sort) moves
  // nowhere: the cache has what the page needs, so nothing runs again.
  const samePage: RouteObject["shouldRevalidate"] = ({ currentUrl, nextUrl }) =>
    currentUrl.pathname !== nextUrl.pathname;
  return [
    {
      element: (
        <AppShell
          onMounted={() => {
            firstLoadEnded = true;
          }}
          menuLeftOpen={() => menuLeftOpen && !firstLoadEnded}
        />
      ),
      // So the guest's panel is there, open or folded, on the first draw.
      loader: prefetch(session, workspace),
      shouldRevalidate: () => false,
      HydrateFallback: () => (
        <AppShellFallback
          onMenuOpenChange={(open) => {
            menuLeftOpen = open;
          }}
        />
      ),
      children: [
        {
          // A page whose chunk fails to load shows the error inside the shell.
          errorElement: <RouteError />,
          children: holdFiles(ended, [
            {
              index: true,
              element: <ListsPage />,
              shouldRevalidate: samePage,
              loader: prefetch(lists),
              handle: {
                title: msg`Lists`,
                action: <NewListLink />,
                skeleton: <ListsSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "archive",
              lazy: async () => ({
                Component: (await import("./lists/archive-page.tsx"))
                  .ArchivePage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(lists),
              handle: {
                title: msg`Archive`,
                skeleton: <ListsSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "templates",
              lazy: async () => ({
                Component: (await import("./templates/templates-page.tsx"))
                  .TemplatesPage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(() => [["templates"], getTemplates]),
              handle: {
                title: msg`Templates`,
                skeleton: <ListsSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "templates/:id",
              lazy: async () => ({
                Component: (await import("./templates/template-page.tsx"))
                  .TemplatePage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(template, catalog),
              handle: {
                header: "list",
                name: msg`Template`,
                skeleton: <ItemCardsSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "templates/:id/add",
              lazy: async () => ({
                Component: (await import("./lists/browser/browser-page.tsx"))
                  .BrowserPage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(template, catalog),
              handle: {
                header: "list",
                name: msg`Add from the catalog`,
                skeleton: <CatalogSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "lists/new",
              lazy: async () => ({
                Component: (await import("./lists/new-list-page.tsx"))
                  .NewListPage,
              }),
              handle: {
                header: "list",
                name: msg`New list`,
                skeleton: <ItemCardsSkeleton />,
              } satisfies RouteHandle,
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
                  // Stryker disable next-line StringLiteral: the route always has an id; the fallback only satisfies the type
                  const id = params.id ?? "";
                  return listSchema.shape.id.safeParse(id).success
                    ? // The list's page needs mine on my own list only.
                      listAndCatalog(
                        queryClient,
                        id,
                        (list) => list?.catalog === null,
                      )
                    : null;
                },
              ),
              handle: {
                header: "list",
                name: msg`List`,
                skeleton: <ItemCardsSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "lists/:id/add",
              lazy: async () => ({
                Component: (await import("./lists/browser/browser-page.tsx"))
                  .BrowserPage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(({ params }) => {
                // Stryker disable next-line StringLiteral: the route always has an id; the fallback only satisfies the type
                const id = params.id ?? "";
                return listSchema.shape.id.safeParse(id).success
                  ? listAndCatalog(
                      queryClient,
                      id,
                      // The browser draws my products, for all but a shopper.
                      (list) => list?.role !== "shopper",
                    )
                  : null;
              }),
              handle: {
                header: "list",
                name: msg`Add from the catalog`,
                skeleton: <CatalogSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "register",
              lazy: async () => ({
                Component: (await registration()).RegisterPage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(session),
              handle: {
                title: msg`Create account`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "register/sent",
              lazy: async () => ({
                Component: (await registration()).SentPage,
              }),
              handle: {
                title: msg`Check your inbox`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "register/resend",
              lazy: async () => ({
                Component: (await registration()).ResendPage,
              }),
              handle: {
                title: msg`Send a new link`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "verify",
              lazy: async () => ({
                Component: (await registration()).VerifyPage,
              }),
              handle: {
                title: msg`Confirm your address`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "forgot-password",
              lazy: async () => ({
                Component: (await registration()).ForgotPasswordPage,
              }),
              handle: {
                title: msg`Forgot password`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "forgot-password/sent",
              lazy: async () => ({
                Component: (await registration()).ForgotSentPage,
              }),
              handle: {
                title: msg`Check your inbox`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "reset-password",
              lazy: async () => ({
                Component: (await registration()).ResetPasswordPage,
              }),
              handle: {
                title: msg`Set a new password`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "login",
              lazy: async () => ({
                Component: (await registration()).LoginPage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(session),
              handle: {
                title: msg`Log in`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "join",
              lazy: async () => ({
                Component: (await import("./sharing/join-page.tsx")).JoinPage,
              }),
              loader: prefetch(session),
              handle: {
                title: msg`List invitation`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "import",
              lazy: async () => ({
                Component: (await import("./import/import-page.tsx"))
                  .ImportPage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(() => [["import"], getImportSummary]),
              handle: {
                title: msg`Lists in this browser`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "catalog",
              lazy: async () => ({
                Component: (await import("./catalog/catalog-page.tsx"))
                  .CatalogPage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(catalog),
              handle: {
                title: msg`Catalog`,
                skeleton: <CatalogSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "units",
              lazy: async () => ({
                Component: (await import("./units/units-page.tsx")).UnitsPage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(catalog),
              handle: {
                title: msg`Units`,
                skeleton: <CatalogSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "contacts",
              lazy: async () => ({
                Component: (await import("./contacts/contacts-page.tsx"))
                  .ContactsPage,
              }),
              handle: {
                title: msg`Contacts`,
                skeleton: <CatalogSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "settings",
              lazy: async () => ({
                Component: (await import("./settings/settings-page.tsx"))
                  .SettingsPage,
              }),
              shouldRevalidate: samePage,
              loader: prefetch(session, catalog),
              handle: {
                title: msg`Settings`,
                skeleton: <SectionSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "design",
              lazy: async () => ({
                Component: (await import("./design/design-page.tsx"))
                  .DesignPage,
              }),
              handle: {
                title: msg`Design system`,
                skeleton: <CardSkeleton />,
              } satisfies RouteHandle,
            },
            {
              path: "*",
              Component: () => (
                <NotFound message={t`This page doesn't exist.`} />
              ),
              handle: { title: msg`Not found` } satisfies RouteHandle,
            },
          ]),
        },
      ],
    },
  ];
}
