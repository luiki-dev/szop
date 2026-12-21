// Purpose: the full-width bar of a selection's actions, at the bottom of a
// page that is selecting.
// Logic: the actions share the width equally; they are given most used first
// and laid out reversed for Right, so the most used stands under the thumb
// (APR-2.4).
// Exports: `SelectionBar`, for the lists, the archive and the templates pages.

import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { useHandedness } from "../../shell/handedness.ts";

export type SelectionAction = {
  label: string;
  icon: LucideIcon;
  onClick: () => void;
  destructive?: boolean;
  disabled?: boolean;
};

export function SelectionBar({ actions }: { actions: SelectionAction[] }) {
  const shown = useHandedness() === "left" ? actions : [...actions].reverse();
  return (
    <div
      role="group"
      aria-label="Selection actions"
      className="flex gap-2 border-t border-border bg-card p-2"
    >
      {shown.map(({ label, icon: Icon, onClick, destructive, disabled }) => (
        <Button
          key={label}
          variant={destructive ? "destructive" : "outline"}
          disabled={disabled}
          onClick={onClick}
          className="flex-1"
        >
          <Icon aria-hidden="true" />
          {label}
        </Button>
      ))}
    </div>
  );
}
