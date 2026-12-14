// Purpose: a checkbox with a label, where the whole row can be tapped.
// Logic: none, besides tying the label and the hint to the native input.
// Exports: `Checkbox`, for the register, import and lists pages.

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
  disabled,
  className,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: ReactNode;
  hint?: ReactNode;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <label
      className={cn(
        "flex min-h-12 cursor-pointer items-center gap-3 text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring has-disabled:cursor-default has-disabled:opacity-50",
        className,
      )}
    >
      <span className="relative flex size-6 shrink-0 items-center justify-center">
        <input
          type="checkbox"
          checked={checked}
          disabled={disabled}
          onChange={(event) => {
            onCheckedChange(event.target.checked);
          }}
          aria-labelledby={`${id}-label`}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className="peer size-6 shrink-0 cursor-pointer appearance-none rounded-inner border-2 border-foreground outline-none checked:border-primary checked:bg-primary disabled:cursor-default"
        />
        <Check
          aria-hidden="true"
          className="pointer-events-none absolute size-4 text-primary-foreground opacity-0 peer-checked:opacity-100"
        />
      </span>
      <span className="min-w-0">
        <span id={`${id}-label`} className="block font-semibold">
          {label}
        </span>
        {hint && (
          <span id={`${id}-hint`} className="block text-muted-foreground">
            {hint}
          </span>
        )}
      </span>
    </label>
  );
}
