// Purpose: a label and an error around any control of a form.
// Logic: none; the error's ID is the control's ID with "-error", for the
// control's `aria-describedby`.
// Exports: `FormField` and `fieldControl` (the class of a plain control), for
// the Edit item and product forms, the add bar and the design page;
// `noPasswordManager`, for the fields that take the name of a thing.

import { CircleAlert } from "lucide-react";

export const fieldControl =
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  "min-h-12 w-full rounded-control border-2 border-input bg-card px-3 outline-none focus:ring-3 focus:ring-ring aria-invalid:border-destructive";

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

// `Field` is for the pages' text inputs (hint, Show button); this one is for
// a form's own control: a select, a stepper, a textarea.
export function FormField({
  label,
  htmlFor,
  error,
  children,
}: {
  label: string;
  htmlFor: string;
  error?: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={htmlFor} className="mb-1 block text-sm font-semibold">
        {label}
      </label>
      {children}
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
