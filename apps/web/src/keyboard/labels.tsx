// Purpose: the labels of F: the key of every visible control that has one, on
// the control (KEY-3.2).
// Logic: measures the controls when F is pressed, and again when the page or
// window changes, and draws the keys over it; a click, a scroll or a new window size takes them away, as
// the next key does (keyboard.tsx). The row the focus is on shows the keys of
// its actions.
// Exports: `Labels`, for the keyboard's listener.

import { useEffect, useEffectEvent, useState } from "react";
import { createPortal } from "react-dom";
import { Keys } from "./keys.tsx";
import { rowActions } from "./row-actions.tsx";
import { shortcuts, type ShortcutId } from "./shortcuts.ts";
import { currentRow, shortcutControls, stopsIn, topPopup } from "./stops.ts";

const isShortcut = (id: string): id is ShortcutId => id in shortcuts;

function measure() {
  const popup = topPopup();
  const labels = shortcutControls(popup).map((control) => {
    const { top, height, right } = control.getBoundingClientRect();
    return {
      keys: (control.dataset["shortcut"] ?? "")
        .split(" ")
        .filter(isShortcut)
        .map((id) => shortcuts[id].key),
      box: { top, height, right },
      // The menu's links stand close to each other: the key is inside.
      inside: control.closest("nav") !== null,
    };
  });
  const row = currentRow(document.activeElement);
  if (row && (popup?.contains(row) ?? true)) {
    const actions = rowActions(row.dataset["row"] ?? "");
    const ids = actions.filter((one) => !one.off).map((one) => one.id);
    if (actions.length > 0) ids.push("row-menu");
    const { top, height, left, right } = row.getBoundingClientRect();
    // Before the controls at the row's end, such as an item's checkbox.
    const ends = stopsIn(row, true)
      .stops.map((one) => one.getBoundingClientRect().left)
      .filter((one) => one > (left + right) / 2);
    labels.push({
      keys: ids.filter(isShortcut).map((id) => shortcuts[id].key),
      box: { top, height, right: Math.min(right, ...ends) },
      inside: true,
    });
  }
  return labels;
}

export function Labels({ onClose }: { onClose: () => void }) {
  const [labels, setLabels] = useState(measure);
  const close = useEffectEvent(onClose);
  useEffect(() => {
    // Nothing to show, as in a window without shortcuts.
    if (labels.length === 0) close();
  }, [labels]);
  useEffect(() => {
    // An item just checked is still on its way when F follows at once.
    const watched = topPopup() ?? document.querySelector("main");
    const changes = new MutationObserver(() => {
      setLabels(measure());
    });
    if (watched)
      changes.observe(watched, {
        attributes: true,
        childList: true,
        subtree: true,
      });
    return () => {
      changes.disconnect();
    };
  }, []);
  useEffect(() => {
    const events = ["pointerdown", "scroll", "resize"];
    const gone = () => {
      close();
    };
    for (const name of events) window.addEventListener(name, gone, true);
    return () => {
      for (const name of events) window.removeEventListener(name, gone, true);
    };
  }, []);

  // Beside the windows, not under them: a label may stand on a window's button.
  return createPortal(
    <div aria-hidden="true" data-testid="shortcut-labels">
      {labels.map(({ keys, box, inside }, at) => (
        <span
          key={at}
          className="pointer-events-none fixed z-toast flex -translate-y-1/2 gap-0.5"
          style={{
            top: inside ? box.top + box.height / 2 : Math.max(box.top, 12),
            right: Math.max(
              document.documentElement.clientWidth -
                box.right +
                (inside ? 8 : -6),
              4,
            ),
          }}
        >
          {keys.map((name) => (
            <Keys
              key={name}
              name={name}
              className="border-hint-foreground bg-hint text-hint-foreground shadow-md"
            />
          ))}
        </span>
      ))}
    </div>,
    document.body,
  );
}
