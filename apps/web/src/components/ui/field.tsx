// Purpose: a text field with its label, hint and error.
// Logic: ties the hint and the error to the input for screen readers, and gives
// a secret its Show and Hide button.
// Exports: `Field`, for the login, register and resend pages and the
// settings.

import { CircleAlert } from "lucide-react";
import { useId, useState, type ComponentProps } from "react";
import { t } from "@lingui/core/macro";
import { cn } from "@/lib/utils.ts";
import { TextAction } from "./text-action.tsx";

// A labelled field, its hint and its error under it, inside its own block so
// the gaps of the card never change (g7). A password field gets a Show button;
// `name` tells the two Show buttons apart for a screen reader.
export function Field({
  label,
  hint,
  error,
  secret,
  value,
  onChange,
  onBlur,
  className,
  type,
  "aria-describedby": describedBy,
  ...props
}: {
  label: string;
  hint?: string;
  error?: string | undefined;
  secret?: boolean;
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
} & Omit<ComponentProps<"input">, "onChange" | "onBlur" | "value">) {
  const id = useId();
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      <div className="relative">
        <input
          {...props}
          id={id}
          type={secret && !shown ? "password" : (type ?? "text")}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={
            [describedBy, (hint || error) && `${id}-note`]
              .filter(Boolean)
              .join(" ") || undefined
          }
          className={cn(
            // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
            "min-h-12 w-full rounded-control border-2 border-input bg-card px-3 text-base text-card-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring aria-invalid:border-destructive",
            secret && "pr-20",
            className,
          )}
        />
        {secret && (
          <TextAction
            aria-label={
              shown
                ? t`Hide ${{ field: label.toLowerCase() }}`
                : t`Show ${{ field: label.toLowerCase() }}`
            }
            aria-pressed={shown}
            onClick={() => {
              setShown(!shown);
            }}
            className="absolute inset-y-0 right-1 min-w-12 justify-center px-2 text-sm"
          >
            {shown ? t`Hide` : t`Show`}
          </TextAction>
        )}
      </div>
      <div id={`${id}-note`}>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        {error && (
          <p className="mt-1 flex items-start gap-1 text-sm font-semibold text-destructive-text">
            <CircleAlert
              aria-hidden="true"
              className="mt-0.5 size-4 shrink-0"
            />
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
