// Purpose: what the registration forms share, with the settings' too.
// Logic: after a refused submit, moves the focus to the first field with an
// error or, when there is none, to the error box. A shown error goes when its
// field is cleared; leaving an empty field changes nothing. In a form that sets
// a password, a shown mismatch follows the new password, and a value the server
// refused keeps its message until it changes.
// Exports:
// - `focusRefusal`: for the forms of the registration pages and the settings.
// - `shownError`: the same, also for the forms with no password to set.
// - `usePasswordFields`: the fields of a form that sets a password.

import { useState } from "react";
import { t } from "@lingui/core/macro";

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

// The fields of a form that sets the password in `chosen` and repeats it in
// `repeat`. `rules` check the other fields, and `chosen`, each by its value.
export function usePasswordFields<Name extends string>(
  chosen: NoInfer<Name>,
  rules: Record<Name, (value: string) => string | undefined>,
  initial: Partial<Record<NoInfer<Name> | "repeat", string>> = {},
) {
  type Key = Name | "repeat";
  const names = [...(Object.keys(rules) as Name[]), "repeat"] as Key[];
  const [values, setValues] = useState(
    () =>
      Object.fromEntries(
        names.map((name) => [name, initial[name] ?? ""]),
      ) as Record<Key, string>,
  );
  const [errors, setErrors] = useState<Partial<Record<Key, string>>>({});
  // The values the server refused, with what it said.
  const [refused, setRefused] = useState<
    Partial<Record<Key, { value: string; message: string }>>
  >({});

  const verdict = (name: Key, all: Record<Key, string>) => {
    if (name === "repeat") {
      return all.repeat === all[chosen]
        ? undefined
        : t`The passwords don't match.`;
    }
    const no = refused[name];
    return (
      rules[name](all[name]) ??
      (all[name] === no?.value ? no.message : undefined)
    );
  };

  const field = (name: Key) => ({
    value: values[name],
    error: errors[name],
    onChange: (value: string) => {
      const all = { ...values, [name]: value };
      setValues(all);
      const next = {
        ...errors,
        [name]: shownError("change", value, errors[name], verdict(name, all)),
      };
      // A shown mismatch is judged again with the new password; none appears.
      if (name === chosen && errors.repeat) {
        next.repeat = verdict("repeat", all);
      }
      setErrors(next);
    },
    onBlur: () => {
      setErrors({
        ...errors,
        [name]: shownError(
          "leave",
          values[name],
          errors[name],
          verdict(name, values),
        ),
      });
    },
  });

  // On submit: judges every field; true when none is refused.
  const check = () => {
    const found: Partial<Record<Key, string>> = {};
    for (const name of names) {
      const message = verdict(name, values);
      if (message) found[name] = message;
    }
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  // The server's refusal of the value in `name`.
  const refuse = (name: Name, message: string) => {
    setRefused({ ...refused, [name]: { value: values[name], message } });
    setErrors({ [name]: message } as Partial<Record<Key, string>>);
  };

  return { values, errors, field, check, refuse };
}
