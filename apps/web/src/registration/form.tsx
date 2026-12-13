// Purpose: what the registration forms share.
// Logic: after a refused submit, moves the focus to the first field with an
// error or, when there is none, to the error box.
// Exports: `focusRefusal`, for the login, register and resend pages.

// After a refused submit, move focus to the reason: the first invalid field,
// else the failure alert. Call it once the refusal is rendered (flushSync).
export function focusRefusal(form: HTMLFormElement): void {
  (
    form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    form.querySelector<HTMLElement>('[role="alert"]')
  )?.focus();
}
