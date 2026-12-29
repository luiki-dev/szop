// Purpose: the frame around every page.
// Logic: the header with a menu drawer on a phone (loaded on demand, so it is
// not part of the first screen) and the sidebar on a desktop,
// the page's title from its route, a place in the desktop header for the page's
// own button (and a tinted title row for a page's mode), the user's language,
// the redirect to /import, keeping an invitation on the way from /join to a
// login, following what other people change (use-live-changes.ts), no leaving
// the page while a change that holds the screen (holds-screen.ts) is being
// saved, the page's question before it is left, the scroll position, the fade
// between screens (none under reduced motion or while the phone's menu is still
// on the screen), the information for guests (guest-info.tsx) and the
// keyboard's shortcuts.
// Exports:
// - `AppShell`: the frame, for the routes.
// - `AppShellFallback`: the frame with the page's skeleton, shown on the first
//   load until the data is there, for the routes.

import { i18n } from "@lingui/core";
import { Menu as MenuIcon } from "lucide-react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  ViewTransition,
  type ReactNode,
  type RefObject,
} from "react";
import { t } from "@lingui/core/macro";
import {
  Outlet,
  ScrollRestoration,
  useBlocker,
  useLocation,
  useMatches,
} from "react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button.tsx";
import { NavigationBar } from "@/components/ui/navigation-bar.tsx";
import { cn } from "@/lib/utils.ts";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { ListHeader } from "../lists/list-screen.tsx";
import { Keyboard } from "../keyboard/keyboard.tsx";
import { drawerPiece } from "./drawer-piece.ts";
import { holdsScreen } from "./holds-screen.ts";
import { GuestInfo } from "./guest-info.tsx";
import { useGuestInfo, type GuestInfoState } from "./use-guest-info.ts";
import { showError } from "./toasts.tsx";
import { useSessionLanguage } from "../i18n/use-language.ts";
import { useImportRedirect } from "../import/use-import-redirect.ts";
import { useLiveChanges } from "../live/use-live-changes.ts";
import { useKeepJoin } from "../sharing/use-keep-join.ts";
import type { RouteHandle } from "../routes.tsx";
import { LeaveQuestionContext } from "./leave-question.tsx";
import { Menu } from "./menu.tsx";
import { useRememberOrigin } from "../registration/use-cancel.ts";
import { HeaderModeSetter, HeaderSlot } from "./header-slot.ts";
import {
  desktopQuery,
  reducedMotionQuery,
  useMediaQuery,
} from "./use-media-query.ts";

function isRouteHandle(handle: unknown): handle is RouteHandle {
  return typeof handle === "object" && handle !== null;
}

// What the deepest route that names a title says: the title and its action;
// and the deepest route that asks for its own header (a page needs no title
// then, since it sets the tab's itself).
function useRouteHandle(): Omit<RouteHandle, "title"> & { title?: string } {
  const handles = useMatches()
    .map((match) => match.handle)
    .filter(isRouteHandle);
  const named = handles.findLast((handle) => handle.title !== undefined);
  const header = handles.findLast((handle) => handle.header)?.header;
  const skeleton = handles.findLast(
    (handle) => handle.skeleton !== undefined,
  )?.skeleton;
  return {
    // Stryker disable next-line ConditionalExpression: only the value is read, so a `skeleton: undefined` key behaves like no key
    ...(skeleton === undefined ? {} : { skeleton }),
    ...(named?.title === undefined ? {} : { title: i18n._(named.title) }),
    // Stryker disable next-line ConditionalExpression: only the truthiness of header is read, so a `header: undefined` key behaves like no key
    ...(header === undefined ? {} : { header }),
    ...(named?.action === undefined ? {} : { action: named.action }),
  };
}

// The router swaps the first load's frame for the shell's own, a new one, so
// the menu's open state is handed over: a menu opened while the page loads
// must not close when the page comes.
interface FirstLoadMenu {
  menuLeftOpen?: () => boolean;
  onMenuOpenChange?: (open: boolean) => void;
}

// The phone's header bar: ☰ and the page's title, with the menu in a
// drawer. Its open state lives here, so it goes when the screen grows past
// lg and the drawer never reopens by itself when it shrinks again.
function PhoneHeader({
  title,
  mode,
  slotRef,
  guest,
  drawerRef,
  menuLeftOpen,
  onMenuOpenChange,
}: {
  title: string | undefined;
  // The page's mode: the row is tinted, says the mode and has no ☰.
  mode: string | null;
  slotRef: (element: HTMLElement | null) => void;
  guest: GuestInfoState | undefined;
  drawerRef: RefObject<HTMLElement | null> | undefined;
} & FirstLoadMenu) {
  const [menuOpen, setMenuOpen] = useState(() => menuLeftOpen?.() ?? false);
  const changeMenu = (open: boolean) => {
    setMenuOpen(open);
    onMenuOpenChange?.(open);
  };

  // The drawer is a piece of its own: fetched once the header is on the
  // screen, so the first tap has nothing to wait for, and again at a tap if
  // that failed.
  const [piece, setPiece] = useState(() => drawerPiece.loaded);
  const load = () =>
    drawerPiece.load().then((loaded) => {
      drawerPiece.loaded = loaded;
      setPiece(loaded);
    });
  useEffect(
    () => {
      if (!piece) load().catch(() => {});
    },
    // Stryker disable next-line ArrayDeclaration: any constant list runs it once
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once a header
    [],
  );
  const openMenu = () => {
    changeMenu(true);
    if (piece) return;
    load().catch(() => {
      changeMenu(false);
      showError(
        t`The menu could not be loaded. Check your connection and reload the page.`,
      );
    });
  };
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <header
        className={cn(
          "flex flex-wrap items-center gap-2 px-2 pt-2",
          mode && "rounded-b-surface bg-accent pb-2 text-accent-foreground",
        )}
      >
        {!mode && (
          <Button
            ref={trigger}
            variant="ghost"
            size="icon"
            aria-label={t`Open menu`}
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className="shrink-0 text-foreground"
            onClick={openMenu}
          >
            <MenuIcon aria-hidden="true" />
          </Button>
        )}
        <h1
          tabIndex={-1}
          className={cn(
            "min-w-0 flex-1 truncate text-xl font-extrabold outline-none",
            mode && "pl-2",
          )}
        >
          {mode ?? title}
        </h1>
        {/* No box of its own: the page's buttons are flex items of the row. */}
        <div ref={slotRef} className="contents" />
        {!mode && guest && <GuestInfo {...guest} />}
      </header>
      {piece && (
        <piece.MenuDrawer
          open={menuOpen}
          onOpenChange={changeMenu}
          trigger={trigger}
          drawerRef={drawerRef}
        />
      )}
    </>
  );
}

// The frame around a page: on a phone a header bar with ☰ and a drawer, from
// lg a permanent sidebar (only one of the two is rendered, so the menu is
// never in the page twice), and the page's <main> with the shell's h1. The
// shell owns the page's h1 and the tab's title. The page's <main> keeps its
// place in the tree whichever chrome surrounds it, so crossing lg (a tablet
// rotating) does not rebuild the page and lose what it holds. `after` is
// what sits beside <main>; `drawerRef` holds the phone's menu for as long as
// it is on the screen, its slide out included.
function Frame({
  children,
  after,
  guest,
  drawerRef,
  ...menu
}: {
  children: ReactNode;
  after?: ReactNode;
  guest?: GuestInfoState | undefined;
  drawerRef?: RefObject<HTMLElement | null>;
} & FirstLoadMenu) {
  const desktop = useMediaQuery(desktopQuery);
  const { title, header, action } = useRouteHandle();
  // The desktop header's place for a page's own button (see header-slot.ts).
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [mode, setMode] = useState<string | null>(null);

  // A layout effect: the title comes in the same commit as the page.
  useLayoutEffect(() => {
    // A page with its own header sets the tab's title itself.
    if (header) return;
    document.title = title ? `${title} · Szop` : "Szop";
  }, [title, header]);

  return (
    // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
    <div className={desktop ? "flex min-h-dvh" : "pt-(--banner-height)"}>
      {desktop ? (
        <aside className="sticky top-0 h-dvh w-64 shrink-0 overflow-y-auto bg-card text-card-foreground">
          <nav aria-label={t`Menu`} className="h-full">
            <Menu />
          </nav>
        </aside>
      ) : (
        !header && (
          <PhoneHeader
            title={title}
            mode={mode}
            slotRef={setSlot}
            guest={guest}
            drawerRef={drawerRef}
            {...menu}
          />
        )
      )}
      <main
        // Focusable by script only: the place the focus falls back to when
        // what held it is gone (Edit item, after Remove).
        tabIndex={-1}
        // A page with its own header (a list's screen) fills the screen, so
        // its add bar can sit at the bottom of a short page.
        className={cn(
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "outline-none",
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          header && "flex min-h-page flex-col",
          desktop
            ? // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
              "mx-auto w-full max-w-column px-6 pt-page-top pb-6"
            : // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
              "mx-auto max-w-column px-4 pb-6 md:px-6",
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          !desktop && !header && "pt-4",
        )}
      >
        {desktop && !header && (
          // The row is 48 px whether or not it holds an action, so the title sits
          // at the same height on every page. The title takes the free width, so
          // the page's buttons stand together at the right. A mode's row stays
          // at the top while the page scrolls (data-mode-bar: index.css keeps a
          // focused row clear of it).
          <div
            data-mode-bar={mode ? "" : undefined}
            className={cn(
              "mb-4 flex min-h-12 items-center gap-4",
              mode &&
                "sticky top-0 z-raised -mx-6 -mt-page-top rounded-b-surface bg-accent px-6 pt-page-top pb-2 text-accent-foreground",
            )}
          >
            <h1
              tabIndex={-1}
              className="min-w-0 flex-1 truncate text-2xl font-extrabold outline-none"
            >
              {mode ?? title}
            </h1>
            {action}
            {/* No box of its own: a page's button is a flex item of the row. */}
            <div ref={setSlot} className="contents" />
          </div>
        )}
        <HeaderModeSetter value={setMode}>
          <HeaderSlot value={slot}>{children}</HeaderSlot>
        </HeaderModeSetter>
      </main>
      {desktop && guest && (
        <GuestInfo {...guest} desktop listScreen={!!header} />
      )}
      {after}
    </div>
  );
}

// The app shell around every page (ADR 0013, decision 17; ADR 0049).
export function AppShell({
  onMounted,
  menuLeftOpen,
}: { onMounted?: () => void } & Pick<FirstLoadMenu, "menuLeftOpen">) {
  useRememberOrigin();
  useSessionLanguage();
  useImportRedirect();
  useKeepJoin();
  useLiveChanges();
  const guest = useGuestInfo();

  // While a change holds the screen (holdsScreen) it cannot be left: Back and
  // every in-app link do nothing. A function, read at the moment of the
  // navigation, so a change that just ended (and navigates from its onSuccess)
  // is not counted.
  const queryClient = useQueryClient();
  useEffect(
    () => {
      onMounted?.();
    },
    // Stryker disable next-line ArrayDeclaration: the one caller's function is made once and never changes
    [onMounted],
  );
  // A page may also ask before it is left (useLeaveQuestion); the save wins.
  // Only a change of the path counts as leaving.
  const wanted = useRef(false);
  const saving = useRef(false);
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    saving.current = queryClient.isMutating({ predicate: holdsScreen }) > 0;
    return (
      saving.current ||
      (wanted.current && currentLocation.pathname !== nextLocation.pathname)
    );
  });
  useEffect(() => {
    if (blocker.state === "blocked" && saving.current) blocker.reset();
  }, [blocker]);
  // Stable, so a new blocker object never re-runs the page's effect and
  // turns a released question on again.
  const want = useCallback((on: boolean) => {
    wanted.current = on;
  }, []);
  const isSaving = useCallback(() => saving.current, []);
  const question = useMemo(
    () => ({ want, saving: isSaving, blocker }),
    [want, isSaving, blocker],
  );
  // Only a change of screen fades. The router also updates in transitions
  // on the same page (its scroll restoration after a load, a move's pending
  // state), and React ignores every event while it prepares a view
  // transition, so such a fade could drop what was just typed (finding 202).
  const { pathname } = useLocation();
  const shownPath = useRef(pathname);
  useLayoutEffect(() => {
    shownPath.current = pathname;
  }, [pathname]);
  // Under reduced motion none may start at all, even with its animation off.
  const still = useMediaQuery(reducedMotionQuery);
  // Nor while the phone's menu slides out: the fade starts from a picture of
  // the whole screen, and would draw the half-closed menu over the one that
  // has moved on (#592).
  const drawer = useRef<HTMLElement>(null);
  const fade =
    // eslint-disable-next-line react-hooks/refs -- the path last drawn and the drawer on the screen, both set by a commit, so a render left unfinished does not change them
    still || drawer.current || shownPath.current === pathname ? "none" : "auto";

  return (
    <Frame
      {...(menuLeftOpen && { menuLeftOpen })}
      guest={guest}
      drawerRef={drawer}
      after={
        <>
          <NavigationBar />
          {/* A new page starts at the top; Back and Forward restore the scroll. */}
          <ScrollRestoration />
          <Keyboard />
        </>
      }
    >
      <LeaveQuestionContext value={question}>
        {/* A screen change cross-fades (OP-176): React Router wraps its updates in a transition, which wakes this boundary. index.css makes the whole screen fade as one picture. */}
        <ViewTransition update={fade}>
          <Outlet />
        </ViewTransition>
      </LeaveQuestionContext>
    </Frame>
  );
}

// What the router draws while the app's first page loads: the frame and the
// title at once, then the page's placeholder, which shows only if the load
// is slow (NFR-3.4). A list has its own header, so it gets its bare one.
export function AppShellFallback(
  props: Pick<FirstLoadMenu, "onMenuOpenChange">,
) {
  const { header, skeleton } = useRouteHandle();
  return (
    <Frame {...props}>
      {header && <ListHeader field={null} />}
      <Skeleton loading>{skeleton}</Skeleton>
    </Frame>
  );
}
