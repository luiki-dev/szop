// Purpose: a group of radio buttons with labels, where the whole row can be
// tapped.
// Logic: none, besides tying each label to its native input. Nothing
// is chosen when `value` is null.
// An option's `hint` is a second line, read as its description.
// Exports: `RadioGroup`, for the categories order dialog and the sharing
// window.

import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

// The one-of-many of a form: a 24 px circle in a 48 px row, the whole row a
// label so a tap anywhere picks. The native input stays the control (arrow
// keys, screen reader); the circle is its drawing, filled when chosen.
export function RadioGroup({
  label,
  value,
  onValueChange,
  options,
  disabled,
  className,
}: {
  // The group's name for a screen reader.
  label: string;
  value: string | null;
  onValueChange: (value: string) => void;
  options: { value: string; label: ReactNode; hint?: string }[];
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  return (
    <div role="radiogroup" aria-label={label} className={className}>
      {options.map((option) => (
        <label
          key={option.value}
          className={cn(
            "flex min-h-12 cursor-pointer items-center gap-3 pressable text-sm has-focus-visible:ring-3 has-focus-visible:ring-ring has-disabled:cursor-default has-disabled:opacity-50",
          )}
        >
          <input
            type="radio"
            name={id}
            aria-labelledby={`${id}-${option.value}-label`}
            aria-describedby={
              option.hint ? `${id}-${option.value}-hint` : undefined
            }
            value={option.value}
            checked={value === option.value}
            disabled={disabled}
            onChange={() => {
              onValueChange(option.value);
            }}
            className="size-6 shrink-0 cursor-pointer appearance-none rounded-full border-2 border-foreground bg-card outline-none checked:border-6 checked:border-primary disabled:cursor-default"
          />
          <span className="min-w-0 flex-1">
            <span
              id={`${id}-${option.value}-label`}
              className="block font-semibold"
            >
              {option.label}
            </span>
            {option.hint && (
              <span
                id={`${id}-${option.value}-hint`}
                className="block text-muted-foreground"
              >
                {option.hint}
              </span>
            )}
          </span>
        </label>
      ))}
    </div>
  );
}
