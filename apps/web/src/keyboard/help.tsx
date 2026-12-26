// Purpose: the window of ?: every keyboard shortcut, in sections (KEY-3.1).
// Logic: the shortcuts come from the one list (shortcuts.ts); only the keys
// that move the focus, which the listener handles by itself, are named here.
// Exports: `Help`, for the keyboard's listener.

import { i18n } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { useSession } from "../shell/use-session.ts";
import { Keys } from "./keys.tsx";
import { shortcutsFor } from "./shortcuts.ts";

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

const sections = [
  { id: "screens", title: msg`Screens`, first: [] },
  { id: "moving", title: msg`Moving around`, first: moving },
  { id: "row", title: msg`A row`, first: [] },
  { id: "screen", title: msg`This screen`, first: [] },
  { id: "help", title: msg`Help`, first: [] },
];

export function Help({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useSession();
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
        {sections.map(({ id, title, first }) => (
          <section key={id} className="break-inside-avoid pb-3">
            <h3 className="mb-1 font-bold">{i18n._(title)}</h3>
            <dl>
              {[
                ...first,
                ...shortcutsFor(user !== null)
                  .filter((one) => one.section === id)
                  .map(({ key, label }) => ({ keys: [key], label })),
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
