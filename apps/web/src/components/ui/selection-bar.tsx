// Purpose: the flat, full-width bar of a selection's actions, at the bottom of
// a page that is selecting; each action is its icon over its label (mockup
// picture 2.2), Delete in red text.
// Logic: the actions share the width equally; they are given most used first
// and laid out reversed for Right, so the most used stands under the thumb
// (APR-2.4).
// Exports: `SelectionBar`, for the lists, the archive and the templates pages.

import { t } from "@lingui/core/macro";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils.ts";
import type { ShortcutId } from "../../keyboard/shortcuts.ts";
import { useHandedness } from "../../shell/handedness.ts";

export type SelectionAction = {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
  shortcut?: ShortcutId;
};

export function SelectionBar({ actions }: { actions: SelectionAction[] }) {
  const shown = useHandedness() === "left" ? actions : [...actions].reverse();
  return (
    <div
      role="group"
      aria-label={t`Selection actions`}
      className="flex overflow-hidden border-t border-border bg-card lg:rounded-t-surface"
    >
      {shown.map(
        ({ label, icon: Icon, onClick, destructive, disabled, shortcut }) => (
          <button
            key={label}
            type="button"
            disabled={disabled}
            data-shortcut={shortcut}
            onClick={onClick}
            className={cn(
              // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
              "flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 px-1 py-3 text-sm font-semibold outline-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset disabled:pointer-events-none disabled:opacity-50",
              destructive && "text-destructive-text",
            )}
          >
            <Icon aria-hidden="true" className="size-5" />
            {label}
          </button>
        ),
      )}
    </div>
  );
}
