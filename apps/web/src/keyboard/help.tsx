// Purpose: the window of ?: the keyboard shortcuts, in sections (KEY-3.1).
// Logic: the shortcuts come from the one list (shortcuts.ts); only the keys
// that move the focus, which the listener handles by itself, are named here.
// Of the shortcuts that belong to a row or a screen it shows those that the
// screen behind has as the window opens, the screen's own under its name.
// Exports: `Help`, for the keyboard's listener.

import { i18n } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { useState } from "react";
import { useMatches } from "react-router";
import { FormWindow } from "@/components/ui/form-window.tsx";
import type { RouteHandle } from "../routes.tsx";
import { useSession } from "../shell/use-session.ts";
import { Keys } from "./keys.tsx";
import { rowActions } from "./row-actions.tsx";
import { shortcutsFor } from "./shortcuts.ts";
import { findControl } from "./stops.ts";

const moving = [
  { keys: ["ArrowUp", "ArrowDown"], label: msg`Previous, next row` },
  { keys: ["K", "J"], label: msg`The same without the arrows` },
  { keys: ["Home", "End"], label: msg`First, last row` },
  {
    keys: ["ArrowRight", "ArrowLeft"],
    label: msg`Expand, collapse a category`,
  },
  { keys: ["Enter"], label: msg`Open or edit` },
  { keys: ["ArrowLeft", "ArrowRight"], label: msg`Leave a quantity` },
  // eslint-disable-next-line lingui/no-unlocalized-strings -- a key's name
  { keys: ["F6"], label: msg`To a message at the bottom` },
];

// The shortcuts that some row of the page has.
function idsOfRows() {
  const rows = document.querySelectorAll<HTMLElement>("[data-row]");
  const ids = [...rows].flatMap((row) =>
    rowActions(String(row.dataset["row"])).map((action) => action.id),
  );
  return new Set(ids.length > 0 ? [...ids, "row-menu"] : ids);
}

// The name of the screen, from its route.
function useScreenName() {
  const handles = useMatches().map(
    (match) => match.handle as RouteHandle | undefined,
  );
  const named = handles.findLast((handle) => handle?.name ?? handle?.title);
  return named?.name ?? named?.title ?? msg`This screen`;
}

export function Help({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useSession();
  const screen = useScreenName();
  const all = shortcutsFor(user !== null);
  // Once: a page that changes behind the window does not move its rows.
  const [here] = useState(() => {
    const ofRows = idsOfRows();
    const its = all.filter((one) => one.section === "here");
    return {
      row: its.filter(({ id }) => ofRows.has(id)),
      screen: its.filter(({ id }) => !ofRows.has(id) && findControl(id, null)),
    };
  });
  const of = (section: string) => all.filter((one) => one.section === section);
  const sections = [
    { id: "screens", title: msg`Screens`, first: [], keys: of("screens") },
    {
      id: "moving",
      title: msg`Moving around`,
      first: moving,
      keys: of("moving"),
    },
    { id: "row", title: msg`A row`, first: [], keys: here.row },
    { id: "screen", title: screen, first: [], keys: here.screen },
    { id: "help", title: msg`Help`, first: [], keys: of("help") },
  ].filter(({ keys }) => keys.length > 0);
  return (
    <FormWindow
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={t`Keyboard shortcuts`}
      finalFocus={() => true}
      picking={false}
      wide
    >
      {/* The focus on it lets the arrows scroll what does not fit. */}
      <div
        tabIndex={0}
        className="mt-3 gap-x-8 rounded-control outline-none focus-visible:ring-3 focus-visible:ring-ring sm:columns-2"
      >
        {sections.map(({ id, title, first, keys: its }) => (
          <section key={id} className="break-inside-avoid pb-3">
            <h3 className="mb-1 font-bold">{i18n._(title)}</h3>
            <dl>
              {[
                ...first,
                ...its.map(({ key, label }) => ({ keys: [key], label })),
              ].map(({ keys, label }) => (
                <div
                  key={keys[0]}
                  className="flex items-center justify-between gap-3 border-t border-border py-1.5 text-sm"
                >
                  <dt>{i18n._(label)}</dt>
                  <dd className="flex shrink-0 gap-1">
                    {keys.map((key) => (
                      <Keys key={key} name={key} />
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </FormWindow>
  );
}
