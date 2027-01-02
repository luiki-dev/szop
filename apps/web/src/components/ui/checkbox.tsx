// Purpose: a checkbox with a label, where the whole row can be tapped.
// Logic: none, besides tying the label, the hint and the text at the end to
// the native input. The square can sit after the text (`boxLast`), and a busy
// box ignores its changes but keeps the focus, which `disabled` would not.
// Exports: `Checkbox`, for the register, import, lists and catalog browser
// pages.

import { Check } from "lucide-react";
import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

// The yes/no of a form and the lists' pick (g7): a 24 px square, `rounded-inner`,
// in a 48 px row, the whole row a label so a tap anywhere toggles. The native
// input stays the control (keyboard, screen reader, forms); the square is its
// drawing. The item's round tick is another element.
export function Checkbox({
  checked,
  onCheckedChange,
  label,
  hint,
  end,
  boxLast = false,
  busy = false,
  disabled,
  rowMain,
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  // Text at the right of the label, read with it (a price per unit, after
  // the product's name).
  end?: ReactNode;
  // The square at the right of the row, after the text.
  boxLast?: boolean;
  // A change is on its way: the box says so and does not change.
  busy?: boolean;
  disabled?: boolean;
  // The main control of a page's row, for the keyboard (KEY).
  rowMain?: boolean;
  className?: string;
}) {
  const id = useId();
  const box = (
    <span className="relative flex size-6 shrink-0 items-center justify-center">
      <input
        type="checkbox"
        data-row-main={rowMain || undefined}
        checked={checked}
        disabled={disabled}
        aria-disabled={busy || undefined}
        onChange={(event) => {
          if (!busy) onCheckedChange(event.target.checked);
        }}
        aria-labelledby={`${id}-label${end ? ` ${id}-end` : ""}`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="peer size-6 shrink-0 cursor-pointer appearance-none rounded-inner border-2 border-foreground outline-none checked:border-primary checked:bg-primary disabled:cursor-default"
      />
      <Check
        aria-hidden="true"
        className="pointer-events-none absolute size-4 text-primary-foreground opacity-0 peer-checked:opacity-100"
      />
    </span>
  );
  return (
    <label
      className={cn(
        "flex min-h-12 cursor-pointer items-center gap-3 text-sm has-disabled:cursor-default has-disabled:opacity-50 has-aria-disabled:opacity-50",
        // A page's row is highlighted as a whole (APP-8).
        rowMain && "pressable",
        // It draws its ring itself (index.css).
        !rowMain && "has-focus-visible:ring-3 has-focus-visible:ring-ring",
        className,
      )}
    >
      {!boxLast && box}
      <span className="min-w-0 flex-1">
        <span id={`${id}-label`} className="block font-semibold">
          {label}
        </span>
        {hint && (
          <span id={`${id}-hint`} className="block text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
      {end && (
        <span id={`${id}-end`} className="shrink-0 text-muted-foreground">
          {end}
        </span>
      )}
      {boxLast && box}
    </label>
  );
}
