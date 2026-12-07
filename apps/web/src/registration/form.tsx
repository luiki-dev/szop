// After a refused submit, move focus to the reason: the first invalid field,
// else the failure alert. Call it once the refusal is rendered (flushSync).
export function focusRefusal(form: HTMLFormElement): void {
  (
    form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
    form.querySelector<HTMLElement>('[role="alert"]')
  )?.focus();
}
