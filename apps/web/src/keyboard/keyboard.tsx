// Purpose: the whole app by the keyboard (KEY).
// Logic: one listener on the window. It works in the window or menu on top,
// else on the page or, after F6, in the message at the bottom. Arrows, J, K,
// Home and End move the focus (stops.ts); a shortcut runs the action of the row
// the focus is on (row-actions.tsx), or else clicks the control that carries it
// (data-shortcut), so it does what a click does. G waits 3 s for the letter of
// a screen and shows the letters. T changes the color scheme on every screen,
// also in a window. M opens the row's menu, ? the list of the
// shortcuts, and F draws the keys on the controls until the next key; the three
// load with the first press. A field keeps its letters. A press runs once
// however long the key is held. A key that leaves the screen while a change
// holds it (holdsScreen) is carried out once the change is saved; it is dropped
// when the save fails, when the change opens the next page itself
// (`meta.leaves`) or when the person has begun something else. Coming back to a
// page by the keyboard puts the focus on the row it was on. With the shortcuts
// turned off in Settings only the keys that are not letters work.
// Exports: `Keyboard`, for the app's shell.

import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { i18n } from "@lingui/core";
import { useIsMutating, useQueryClient } from "@tanstack/react-query";
import { useLocation, useNavigate } from "react-router";
import { Kbd } from "@/components/ui/kbd.tsx";
import { holdsScreen } from "../shell/holds-screen.ts";
import { nextColorScheme } from "../shell/next-color-scheme.ts";
import { useSession } from "../shell/use-session.ts";
import { useShortcutsChoice } from "./enabled.ts";
import { rowActions, runAction } from "./row-actions.tsx";
import {
  keyOf,
  shortcuts,
  shortcutsFor,
  type ShortcutId,
} from "./shortcuts.ts";
import {
  currentRow,
  currentToasts,
  findControl,
  keepsKey,
  listOpen,
  popupCloses,
  stopsIn,
  topPopup,
  typesInto,
} from "./stops.ts";

const ids = Object.keys(shortcuts) as ShortcutId[];

const moves: Partial<Record<string, "next" | "previous" | "first" | "last">> = {
  ArrowDown: "next",
  J: "next",
  ArrowRight: "next",
  ArrowUp: "previous",
  K: "previous",
  ArrowLeft: "previous",
  Home: "first",
  End: "last",
};

// The keys that work with the shortcuts turned off (KEY-3.4).
const plain = /Arrow|Home|End|Enter|Space|Escape/;

// What the keyboard draws over the page.
type Overlay =
  | { kind: "menu"; main: HTMLElement; open: boolean }
  | { kind: "help"; open: boolean }
  | { kind: "labels" };

const mainOf = (row: HTMLElement | null) =>
  row?.querySelector<HTMLElement>("[data-row-main]") ?? null;

// Stryker disable next-line OptionalChaining: every page has its main
const toPage = () => document.querySelector("main")?.focus();

const focused = () =>
  document.activeElement instanceof HTMLElement
    ? document.activeElement
    : document.body;

export function Keyboard() {
  const navigate = useNavigate();
  // G was pressed: the next letter names a screen.
  const [waiting, setWaiting] = useState(false);
  const [overlay, setOverlay] = useState<Overlay>();
  const [overlays, setOverlays] = useState<typeof import("./overlays.ts")>();
  const letters = useShortcutsChoice() === "on";
  const { user } = useSession();
  const screens = shortcutsFor(user !== null).filter((one) => "to" in one);
  // The key that is down and has done its work, and whether the browser's own
  // click for it must not come (Space clicks when it is let go).
  const held = useRef<{ code: string; ours: boolean } | null>(null);
  // The window or menu on top when the key went down: a page's own listener
  // may have closed it by the time ours runs.
  const popup = useRef<HTMLElement | null>(null);
  // Where the focus was then, for the same reason, and whether it was in a
  // field with its suggestions open.
  // Stryker disable next-line ObjectLiteral: every press sets it before anything reads it
  // Stryker disable next-line BooleanLiteral: the same
  const from = useRef({ active: document.body, suggests: false });
  // The row the focus was last on, by page, and whether a key came last.
  const lastRow = useRef(new Map<string, string>());
  // Stryker disable next-line BooleanLiteral: before the first press there is no row to go back to
  const byKey = useRef(false);

  // Coming back to a page, or a page that draws its rows anew (selecting), by
  // the keyboard: the focus is on the same row again. A focus the page itself
  // moves (to its title) comes later and wins.
  const location = useLocation();
  useLayoutEffect(() => {
    const row = lastRow.current.get(location.pathname);
    if (!byKey.current || !row || document.activeElement !== document.body)
      return;
    document
      .querySelector<HTMLElement>(`[data-row="${row}"] [data-row-main]`)
      ?.focus();
  }, [location]);

  // A way out of the screen, pressed while a change held it, and how many
  // changes had failed by then.
  const later = useRef<{
    go: () => void;
    path: string;
    failed: number;
  }>(undefined);
  const queryClient = useQueryClient();
  const changes = (status: "pending" | "error") =>
    queryClient.getMutationCache().findAll({ status, predicate: holdsScreen });
  const saving = useIsMutating({ predicate: holdsScreen }) > 0;
  const leave = (go: () => void) => {
    const pending = changes("pending");
    if (pending.length === 0) go();
    else if (!pending.some((one) => one.meta?.["leaves"]))
      later.current = {
        go,
        path: location.pathname,
        failed: changes("error").length,
      };
  };
  const leaveNow = useEffectEvent(() => {
    const way = later.current;
    // Another change may have begun just now, before this component knows.
    if (!way || changes("pending").length > 0) return;
    later.current = undefined;
    if (
      changes("error").length === way.failed &&
      location.pathname === way.path &&
      !topPopup() &&
      !typesInto(focused())
    )
      way.go();
  });
  // After the page has drawn its controls as working again.
  useEffect(() => {
    if (!saving) leaveNow();
  }, [saving]);

  useEffect(() => {
    // Stryker disable next-line ConditionalExpression: a timer set for nothing changes nothing
    if (!waiting) return;
    const timer = setTimeout(() => {
      setWaiting(false);
    }, 3000);
    return () => {
      clearTimeout(timer);
    };
  }, [waiting]);

  const done = (event: KeyboardEvent) => {
    event.preventDefault();
    held.current = { code: event.code, ours: true };
  };

  // Whether the key moved the focus.
  const move = (key: string, active: HTMLElement) => {
    const to = moves[key];
    // Stryker disable next-line ConditionalExpression: only for the compiler
    if (!to) return false;
    const scope = currentToasts(active) ?? popup.current;
    // A menu moves by itself.
    if (scope?.role === "menu") return false;
    const { rows, stops } = stopsIn(scope, scope !== null || !letters);
    const main = mainOf(currentRow(active));
    if (key === "ArrowRight" || key === "ArrowLeft") {
      // A category opens and closes; another row of a page has no sideways.
      if (main?.ariaExpanded === String(key === "ArrowLeft")) {
        main.click();
        return true;
      }
      if (main && !scope) return false;
    }
    const inPlace = stops.indexOf(active);
    const at = inPlace < 0 && main ? stops.indexOf(main) : inPlace;
    const ends = rows.length > 0 && !scope ? rows : stops;
    const stop = {
      first: ends[0],
      last: ends.at(-1),
      next: stops[at + 1],
      previous: stops[at - 1],
    }[to];
    stop?.focus();
    return stop !== undefined;
  };

  // Whether the shortcut has something here; one that is off does nothing.
  const run = (id: ShortcutId, active: HTMLElement) => {
    const row = currentRow(active);
    const main = mainOf(row);
    const onTop = popup.current?.contains(active) ?? true;
    // Stryker disable next-line LogicalOperator: a row has a main control
    if (row && main && onTop) {
      const actions = rowActions(String(row.dataset["row"]));
      if (id === "row-menu" && actions.length > 0) {
        setOverlay({ kind: "menu", main, open: true });
        return true;
      }
      // Space on another control of the row is that control's own.
      const action = actions.find(
        (one) => one.id === id && (id !== "check" || active === main),
      );
      if (action) {
        runAction(action, main);
        return true;
      }
    }
    if (id === "check") {
      // A link has no Space of its own.
      if (!active.matches("a[data-row-main]")) return false;
      active.click();
      return true;
    }
    if (id === "colors") {
      if (popup.current?.role === "menu") return false;
      nextColorScheme();
      return true;
    }
    if (id === "labels") {
      setOverlay({ kind: "labels" });
      return true;
    }
    if (id === "help") {
      // A window's own keys are few, and it would be left behind this one.
      if (popup.current) return false;
      setOverlay({ kind: "help", open: true });
      return true;
    }
    // A message stands over a window too.
    const control =
      findControl(id, popup.current) ??
      (id === "undo" ? findControl(id, null) : undefined);
    if (!control) return false;
    if (typesInto(control)) control.focus();
    else if (control.role === "radiogroup")
      // Of two choices, the other one.
      control
        .querySelector<HTMLElement>('[role="radio"][aria-checked="false"]')
        ?.click();
    else if (control.matches("a")) leave(() => findControl(id, null)?.click());
    else control.click();
    return true;
  };

  const escape = (active: HTMLElement) => {
    const toasts = currentToasts(active);
    if (toasts) {
      // Its last control is Close.
      // Stryker disable next-line OptionalChaining: every message has it
      // Stryker disable next-line BooleanLiteral: Close is the last in both orders
      stopsIn(toasts, true).stops.at(-1)?.click();
      return true;
    }
    // A window and a menu close themselves; the second Esc of a quick pair is
    // still theirs.
    if (popup.current || popupCloses() || from.current.suggests) return false;
    if (!typesInto(active)) return run("back", active);
    const main = mainOf(currentRow(active));
    if (main) main.focus();
    else toPage();
    return true;
  };

  // Whether the key was one of ours.
  const act = (event: KeyboardEvent, key: string) => {
    const { active } = from.current;
    // The window has just closed: its last key is not the page's.
    if (active.closest("[data-closed]")) return false;
    if (!letters && !plain.test(key)) return false;
    const typing = typesInto(active);
    if (waiting && !popup.current && !typing) {
      setWaiting(false);
      const screen = screens.find((one) => one.key === `G ${key}`);
      if (screen && screen.to !== location.pathname)
        leave(() => void navigate(screen.to));
      return true;
    }
    if (key === "Escape") return escape(active);
    // Enter does what a click on the row does; a checkbox has only Space.
    if (key === "Enter" && active.matches("input[data-row-main]")) {
      active.click();
      return true;
    }
    // A held ← or → that came to the end of a number stays there.
    const sideways = event.repeat && /Left|Right/.test(key);
    if (typing && (event.key.length === 1 || sideways || keepsKey(active, key)))
      return false;
    if (move(key, active)) return true;
    if (key === "G" && !popup.current) {
      setWaiting(true);
      return true;
    }
    return (
      !typing && ids.some((id) => shortcuts[id].key === key && run(id, active))
    );
  };

  const onKey = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      /Shift|CapsLock/.test(event.key)
    )
      return;
    const key = keyOf(event);
    if (!act(event, key)) return;
    if (moves[key]) event.preventDefault();
    else done(event);
  });

  // Whether the press did nothing but take the labels away.
  const unlabel = useEffectEvent((event: KeyboardEvent) => {
    if (overlay?.kind !== "labels") return false;
    setOverlay(undefined);
    return ["Escape", "F"].includes(keyOf(event));
  });

  const keepRow = useEffectEvent((row: string) => {
    lastRow.current.set(location.pathname, row);
  });

  useEffect(
    () => {
      const stop = (event: KeyboardEvent) => {
        event.preventDefault();
        event.stopPropagation();
      };
      // Before the page's own listeners.
      const before = (event: KeyboardEvent) => {
        // On every press: offline it may come later.
        void import("./overlays.ts").then(setOverlays, () => {
          setOverlay(undefined);
        });
        popup.current = topPopup();
        const active = focused();
        from.current = {
          active,
          suggests: listOpen(active),
        };
        byKey.current = true;
        if (event.repeat && held.current?.code === event.code) {
          stop(event);
          return;
        }
        held.current = null;
        if (unlabel(event)) {
          // Stryker disable next-line BooleanLiteral: only Space and Enter click when let go
          held.current = { code: event.code, ours: true };
          stop(event);
          return;
        }
        // The window under a message would close with it.
        if (event.key === "Escape" && currentToasts(active)) {
          onKey(event);
          event.stopPropagation();
          return;
        }
        const presses =
          ["Enter", " "].includes(event.key) &&
          active.tabIndex >= 0 &&
          !typesInto(active);
        // The window is open, though the focus has not reached it yet.
        if (presses && popup.current && active.closest("main")) {
          stop(event);
          return;
        }
        // The menu is open, though the focus has not reached it yet: from outside
        // it the key would close the window under it too.
        const menu = popup.current?.role === "menu" ? popup.current : null;
        if (
          event.key === "Escape" &&
          menu &&
          !event.composedPath().includes(menu)
        ) {
          stop(event);
          menu.dispatchEvent(new KeyboardEvent(event.type, event));
          return;
        }
        // A window with a step inside goes back to it before it closes.
        const step =
          event.key === "Escape" &&
          popup.current &&
          findControl("back", popup.current);
        if (step) {
          step.click();
          // Stryker disable next-line BooleanLiteral: only Space and Enter click when let go
          held.current = { code: event.code, ours: true };
          stop(event);
          return;
        }
        if (presses || event.key === "Escape")
          held.current = { code: event.code, ours: false };
        // Passing a group of choices must not choose; the library's own listener
        // would. A grid that moves between its rows does ↑ and ↓ itself.
        if (
          /Up|Down/.test(event.key) &&
          active.matches('[role="radio"]') &&
          !active.closest("[data-own-rows]")
        ) {
          onKey(event);
          event.stopPropagation();
        }
        // A menu would look for an entry that starts with the letter.
        if (popup.current?.role === "menu") {
          onKey(event);
          if (event.defaultPrevented) event.stopPropagation();
        }
      };
      const after = (event: KeyboardEvent) => {
        onKey(event);
        // The browser's own choices must not change either.
        const field = from.current.active;
        if (
          field.matches('select, [type="radio"]') &&
          !listOpen(field) &&
          /Arrow|Home|End/.test(event.key) &&
          !(event.ctrlKey || event.altKey || event.metaKey)
        )
          event.preventDefault();
      };
      const up = (event: KeyboardEvent) => {
        if (event.code !== held.current?.code) return;
        if (held.current.ours) event.preventDefault();
        held.current = null;
      };
      const pointer = () => {
        byKey.current = false;
        later.current = undefined;
      };
      const focusIn = (event: FocusEvent) => {
        const row = currentRow(event.target as Element);
        if (row) keepRow(String(row.dataset["row"]));
      };
      const mounted = new AbortController();
      const { signal } = mounted;
      const first = { signal, capture: true };
      window.addEventListener("pointerdown", pointer, first);
      // Stryker disable next-line ObjectLiteral: a second listener keeps the same row
      window.addEventListener("focusin", focusIn, { signal });
      window.addEventListener("keydown", before, first);
      window.addEventListener("keydown", after, { signal });
      window.addEventListener("keyup", up, first);
      return () => {
        mounted.abort();
      };
    },
    // Stryker disable next-line ArrayDeclaration: a list that never changes runs it once too
    [],
  );

  return (
    <>
      {waiting && (
        <div
          role="status"
          className="fixed bottom-6 left-(--column-center) z-overlay flex w-max max-w-(--column-width) -translate-x-1/2 flex-wrap gap-x-3.5 gap-y-1.5 rounded-control border border-haul-foreground bg-haul px-4 py-2.5 text-sm text-haul-foreground shadow-md"
        >
          {screens.map(({ key, label }) => (
            <span key={key}>
              <Kbd>{key.slice(2)}</Kbd> {i18n._(label)}
            </span>
          ))}
        </div>
      )}
      {overlays && overlay?.kind === "menu" && (
        <overlays.RowMenu
          {...overlay}
          onClose={() => {
            setOverlay({ ...overlay, open: false });
          }}
          onClosed={() => {
            setOverlay(undefined);
          }}
        />
      )}
      {overlays && overlay?.kind === "help" && (
        <overlays.Help
          open={overlay.open}
          onClose={() => {
            // Stryker disable next-line ObjectLiteral: only its fading out tells, which jsdom lacks
            // Stryker disable next-line StringLiteral: the same
            setOverlay({ kind: "help", open: false });
          }}
        />
      )}
      {overlays && overlay?.kind === "labels" && (
        <overlays.Labels
          onClose={() => {
            setOverlay(undefined);
          }}
        />
      )}
    </>
  );
}
