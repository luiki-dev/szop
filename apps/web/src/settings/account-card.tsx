// Purpose: the "Account" card of the settings page: the name, the email and
// the password.
// Logic: the name has its own Save; an empty one is refused there. The saved
// name goes into the cached session, so the menu shows it with no reload. The
// email cannot be changed here.
// Exports: `AccountCard`, for the settings page.

import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { t } from "@lingui/core/macro";
import { flushSync } from "react-dom";
import { displayNameSchema } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { Field } from "@/components/ui/field.tsx";
import { Section } from "@/components/ui/section.tsx";
import { updateName, type getSession } from "../api/auth.ts";
import { focusRefusal, shownError } from "../registration/form.tsx";
import { showFailed, showNotice } from "../shell/toasts.tsx";
import { ChangePassword } from "./change-password.tsx";
import { useOnline } from "../shell/use-online.ts";

const nameError = (name: string) =>
  displayNameSchema.safeParse(name).error?.issues[0]?.message;

export function AccountCard({ name, email }: { name: string; email: string }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  // Undefined until the field is typed in: it shows the session's name.
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<string>();
  const [saving, setSaving] = useState(false);
  const value = draft ?? name;

  const save = async (form: HTMLFormElement) => {
    const found = nameError(value);
    flushSync(() => {
      setError(found);
    });
    if (found) {
      focusRefusal(form);
      return;
    }
    const sent = value.trim();
    setSaving(true);
    try {
      await updateName(sent);
    } catch (failed) {
      showFailed(t`The name wasn't saved.`, failed);
      return;
    } finally {
      setSaving(false);
    }
    // A session still on its way would bring the old name back.
    await queryClient.cancelQueries({ queryKey: ["session"] });
    queryClient.setQueryData<Awaited<ReturnType<typeof getSession>>>(
      ["session"],
      (session) =>
        session && { ...session, user: { ...session.user, name: sent } },
    );
    // What was typed while the save ran stays.
    setDraft((now) => (now?.trim() === sent ? undefined : now));
    showNotice(t`Name saved.`);
  };

  return (
    <Section title={t`Account`}>
      <form
        noValidate
        className="flex items-start gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void save(event.currentTarget);
        }}
      >
        <div className="min-w-0 flex-1">
          <Field
            label={t`Your name`}
            hint={t`Shown to people you share lists with.`}
            autoComplete="name"
            data-shortcut="name"
            data-stop
            value={value}
            error={error}
            onChange={(next) => {
              setDraft(next);
              setError(shownError("change", next, error, nameError(next)));
            }}
            onBlur={() => {
              setError(shownError("leave", value, error, nameError(value)));
            }}
          />
        </div>
        {/* Down by the label's height, to stand beside the input. */}
        <Button
          type="submit"
          variant="outline"
          className="mt-6"
          busy={saving}
          disabled={!online}
        >
          {t`Save`}
        </Button>
      </form>
      <div>
        <p className="mb-1 text-sm font-semibold">{t`Email`}</p>
        <p className="wrap-anywhere">{email}</p>
      </div>
      <div>
        <p className="mb-1 text-sm font-semibold">{t`Password`}</p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span aria-hidden="true">••••••••••</span>
          <ChangePassword email={email} />
        </div>
      </div>
    </Section>
  );
}
