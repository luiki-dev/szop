// Purpose: what the registration forms share, with the settings' too.
// Logic: after a refused submit, moves the focus to the first field with an
// error or, when there is none, to the error box. A shown error goes when its
// field is cleared; leaving an empty field changes nothing.
// Exports: `focusRefusal`, for the login, register and resend pages and the
// settings; `shownError`, for the settings.

// After a refused submit, move focus to the reason: the first invalid field,
// else the failure alert. Call it once the refusal is rendered (flushSync).
export function focusRefusal(form: HTMLFormElement): void {
  (
    form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    form.querySelector<HTMLElement>('[role="alert"]')
  )?.focus();
}

// The error to show after a field changed or was left; `verdict` is what the
// field's check says of `value`. Only Submit judges an empty field.
export function shownError(
  event: "change" | "leave",
  value: string,
  shown: string | undefined,
  verdict: string | undefined,
): string | undefined {
  if (value === "") return event === "change" ? undefined : shown;
  return event === "leave" || shown ? verdict : undefined;
}
