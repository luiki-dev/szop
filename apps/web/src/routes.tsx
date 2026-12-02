import { lazy, Suspense, type ReactNode } from "react";
import type { RouteObject } from "react-router";
import { CatalogPage } from "./catalog/catalog-page.tsx";
import { DesignPage } from "./design/design-page.tsx";
import { ImportPage } from "./import/import-page.tsx";
import { ListHeader } from "./lists/list-screen.tsx";
import { ListsPage, NewListLink } from "./lists/lists-page.tsx";
import { NewListPage } from "./lists/new-list-page.tsx";
import { NotFound } from "./not-found/not-found.tsx";
import { AppShell } from "./shell/app-shell.tsx";

// The list's screen is its own chunk (items, haul, edit sheet and their
// libraries), which keeps the entry chunk within the NFR-3.1 budget. While it
// loads, the page shows the same bare header as a list that is loading.
const ListPage = lazy(async () => ({
  default: (await import("./lists/list-page.tsx")).ListPage,
}));

// The registration pages are one chunk too, so the entry chunk stays within
// the budget. A bare page while it loads: the shell still draws the title.
const registration = () => import("./registration/pages.ts");
const RegisterPage = lazy(async () => ({
  default: (await registration()).RegisterPage,
}));
const SentPage = lazy(async () => ({
  default: (await registration()).SentPage,
}));
const ResendPage = lazy(async () => ({
  default: (await registration()).ResendPage,
}));

const VerifyPage = lazy(async () => ({
  default: (await registration()).VerifyPage,
}));
const LoginPage = lazy(async () => ({
  default: (await registration()).LoginPage,
}));

function Loading({ children }: { children: ReactNode }) {
  return <Suspense fallback={null}>{children}</Suspense>;
}

// What a route tells the shell: the title of its page, shown as the h1 and
// in the tab; an action, shown beside the h1 on a desktop; and, for a page
// with a header of its own (a list), "list": the shell then draws neither
// its phone header nor its h1 and leaves the tab's title to the page.
export interface RouteHandle {
  title?: string;
  header?: "list";
  action?: ReactNode;
}

// One table, used by the app and by the tests, so tests run the real routes.
// Every page sits in the shell, a layout route without a path of its own.
export const routes: RouteObject[] = [
  {
    element: <AppShell />,
    children: [
      {
        index: true,
        element: <ListsPage />,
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
        element: (
          <Suspense
            fallback={
              <>
                <h1 className="sr-only">List</h1>
                <ListHeader field={null} />
              </>
            }
          >
            <ListPage />
          </Suspense>
        ),
        handle: { header: "list" } satisfies RouteHandle,
      },
      {
        path: "register",
        element: (
          <Loading>
            <RegisterPage />
          </Loading>
        ),
        handle: { title: "Create account" } satisfies RouteHandle,
      },
      {
        path: "register/sent",
        element: (
          <Loading>
            <SentPage />
          </Loading>
        ),
        handle: { title: "Check your inbox" } satisfies RouteHandle,
      },
      {
        path: "register/resend",
        element: (
          <Loading>
            <ResendPage />
          </Loading>
        ),
        handle: { title: "Send a new link" } satisfies RouteHandle,
      },
      {
        path: "verify",
        element: (
          <Loading>
            <VerifyPage />
          </Loading>
        ),
        handle: { title: "Confirm your address" } satisfies RouteHandle,
      },
      {
        path: "login",
        element: (
          <Loading>
            <LoginPage />
          </Loading>
        ),
        handle: { title: "Log in" } satisfies RouteHandle,
      },
      {
        path: "import",
        element: <ImportPage />,
        handle: { title: "Lists in this browser" } satisfies RouteHandle,
      },
      {
        path: "catalog",
        element: <CatalogPage />,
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
