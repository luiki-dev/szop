// Purpose: a label and an error around any control of a form.
// Logic: an optional field adds " (optional)" to its label's text, so the
// accessible name carries it; a hint (12 px, muted) shows while there is no
// error; the error's ID is the control's ID with
// "-error", for the control's `aria-describedby`.
// Exports: `FormField`, `FieldRow` (fields side by side, their labels lined
// up; under each other where there is no room), `fieldControl` (the class of a
// plain control) and `fieldBox` (the same look around a bare input), for the
// forms and the design page;
// `noPasswordManager`, for the fields that take the name of a thing.

import { t } from "@lingui/core/macro";
import { CircleAlert } from "lucide-react";

const controlLook =
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  "min-h-12 w-full rounded-control border-2 border-input bg-card px-3";

// Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
export const fieldControl = `${controlLook} outline-none focus:ring-3 focus:ring-ring disabled:opacity-50 aria-disabled:opacity-50 aria-invalid:border-destructive`;

// The same look for a box around a bare input and what stands beside it.
// Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
export const fieldBox = `${controlLook} flex items-center gap-2 focus-within:ring-3 focus-within:ring-ring has-aria-invalid:border-destructive`;

// Password managers ignore autocomplete="off" and offer a login in a field that
// looks like a name (#434). These are the opt-outs of 1Password, LastPass,
// Bitwarden, Dashlane and Proton Pass.
export const noPasswordManager = {
  "data-1p-ignore": true,
  "data-lpignore": true,
  "data-bwignore": true,
  "data-form-type": "other",
  "data-protonpass-ignore": true,
};

export function OptionalMark() {
  return (
    <span className="font-normal text-muted-foreground">{t`(optional)`}</span>
  );
}

// Fields side by side, or under each other where there is no room: each field
// takes three grid rows (label, control, error) so a label that wraps pushes
// the other labels' controls down with it.
// The space between stacked fields is a margin, not a row gap, which would add
// height to fields side by side too.
// min-w-0 on the controls: a grid item never gets narrower than its content,
// and a stepper's input would push it out of its column.
export function FieldRow({ children }: { children: React.ReactNode }) {
  return (
    <div className="-mb-3 grid field-row gap-x-3 [&>div]:row-span-3 [&>div]:mb-3 [&>div]:grid [&>div]:grid-rows-subgrid [&>div>*]:min-w-0 [&>div>label]:self-end">
      {children}
    </div>
  );
}

// `Field` is for the pages' text inputs (hint, Show button); this one is for
// a form's own control: a select, a stepper, a textarea.
export function FormField({
  label,
  htmlFor,
  optional,
  error,
  hint,
  children,
}: {
  label: string;
  htmlFor: string;
  optional?: boolean;
  error?: string | undefined;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-semibold">
        {label}
        {optional && (
          <>
            {" "}
            <OptionalMark />
          </>
        )}
      </label>
      {children}
      {hint && !error && (
        <p className="mt-1 text-xs text-muted-foreground">{hint}</p>
      )}
      {error && (
        <p
          id={`${htmlFor}-error`}
          role="alert"
          className="mt-1 flex items-start gap-1 text-sm font-semibold text-destructive-text"
        >
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
    </div>
  );
}
