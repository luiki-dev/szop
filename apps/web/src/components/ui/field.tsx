import { CircleAlert } from "lucide-react";
import { useId, useState, type ComponentProps } from "react";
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
          id={id}
          type={secret && !shown ? "password" : "text"}
          value={value}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          onBlur={onBlur}
          aria-invalid={error ? true : undefined}
          aria-describedby={hint || error ? `${id}-note` : undefined}
          className={cn(
            "min-h-12 w-full rounded-control border-2 border-input bg-card px-3 text-base text-card-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring aria-invalid:border-destructive",
            secret && "pr-20",
          )}
          {...props}
        />
        {secret && (
          <TextAction
            aria-label={`${shown ? "Hide" : "Show"} ${label.toLowerCase()}`}
            aria-pressed={shown}
            onClick={() => {
              setShown(!shown);
            }}
            className="absolute inset-y-0 right-1 min-w-12 justify-center px-2 text-sm"
          >
            {shown ? "Hide" : "Show"}
          </TextAction>
        )}
      </div>
      <div id={`${id}-note`}>
        {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
        {error && (
          <p className="mt-1 flex items-start gap-1 text-sm font-semibold text-destructive">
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

// A refusal that is not a field's: tabIndex -1 gives its alert a place for
// focus to go (focusRefusal).
export function Alert({ children }: { children: string }) {
  return (
    <p
      role="alert"
      tabIndex={-1}
      className="text-sm font-semibold text-destructive"
    >
      {children}
    </p>
  );
}
