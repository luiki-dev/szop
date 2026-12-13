// Purpose: the red box for an error that does not belong to one field.
// Logic: takes the focus when it appears, unless `focus` is off.
// Exports: `FormError`, for the forms and dialogs that send something.

import { TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";

// A refusal that is not a field's (g2-g10-v2): red border, light red fill, ⚠.
// It takes focus when it mounts, so a screen reader reads it and the Tab key
// continues from it; place it above the action row. With `focus` off the focus
// stays where it is (a field the box is tied to with `id`), and role="alert"
// alone announces it.
export function FormError({
  children,
  id,
  focus = true,
}: {
  children: string;
  id?: string;
  focus?: boolean;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(
    () => {
      // Stryker disable next-line OptionalChaining: the ref is set once the effect runs; the `?.` only satisfies the type
      if (focus) ref.current?.focus();
    },
    // Stryker disable next-line ArrayDeclaration: an array with one constant item runs the effect once, as an empty one does
    [], // eslint-disable-line react-hooks/exhaustive-deps -- a mount-only focus
  );
  return (
    <p
      ref={ref}
      id={id}
      role="alert"
      tabIndex={-1}
      className="flex items-start gap-2 rounded-control border-2 border-destructive bg-destructive-surface px-3 py-2 text-sm font-semibold text-destructive-text outline-none"
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}
