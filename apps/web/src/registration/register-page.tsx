// Purpose: the page at /register.
// Logic: checks the fields on leaving them and on submit, asks for the language
// and the currency, offers to keep the guest's lists when there are any, keeps
// what was typed over a change of language, signs up, and words the errors,
// such as a password known from a data leak.
// Exports:
// - `RegisterPage`: the page, through pages.ts.
// - `emailError`: the check of an email address, also for the login and resend
//   pages.
// - `passwordError`: the check of a new password, also for the settings.

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { flushSync } from "react-dom";
import { Navigate, useLocation, useNavigate } from "react-router";
import {
  currencyFor,
  type CurrencyCode,
  displayNameSchema,
  type Language,
  passwordLimits,
  registrationSchema,
} from "@szop/shared";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { CardFooterLine } from "@/components/ui/text-action.tsx";
import { getSession, getWorkspace, signUp } from "../api/auth.ts";
import { ApiRequestError, refusalText } from "../api/client.ts";
import { Card } from "@/components/ui/card.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Field } from "@/components/ui/field.tsx";
import { fieldControl, FormField } from "@/components/ui/form-field.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { focusRefusal, usePasswordFields } from "./form.tsx";
import { useCatalog } from "../catalog/use-catalog.ts";
import { currentLanguage } from "../i18n/language.ts";
import { ownNames } from "../i18n/own-names.ts";
import { languageMutation, useSaveLanguage } from "../i18n/use-language.ts";
import { CurrencySelect } from "../lists/currency-dialog.tsx";
import { clearDraft, readDraft, writeDraft } from "./register-draft.ts";
import { saveRegisteredAddress } from "./registered-address.ts";
import { useCancel } from "./use-cancel.ts";
import { useOnline } from "../shell/use-online.ts";

export function emailError(email: string): string | undefined {
  // Stryker disable next-line MethodExpression: a value of spaces alone never arrives: the field strips them, and the saved address that fills the login's field was trimmed and checked before it was saved
  if (email.trim() === "") return t`Enter an email address.`;
  return registrationSchema.shape.email.safeParse(email.trim()).success
    ? undefined
    : t`Enter a valid email address.`;
}

// The password's length is counted in UTF-16 code units, as the server counts
// it (the schema's own refinements), so an emoji counts as 2.
export function passwordError(password: string): string | undefined {
  if (password.length < passwordLimits.min)
    return t`Use at least 15 characters.`;
  const issue =
    registrationSchema.shape.password.safeParse(password).error?.issues[0];
  return issue?.message;
}

function nameError(name: string): string | undefined {
  return displayNameSchema.safeParse(name).error?.issues[0]?.message;
}

const unreachable = () =>
  t`Couldn't create the account. Check your connection and try again.`;

// /register: the form of the mockup. Errors show under their field when it is
// left and on submit; the breached-password refusal comes from the server.
export function RegisterPage() {
  const online = useOnline();
  const navigate = useNavigate();
  const cancel = useCancel();
  const location = useLocation();
  const [draft] = useState(readDraft);
  const { values, field, check, refuse } = usePasswordFields(
    "password",
    { name: nameError, email: emailError, password: passwordError },
    draft ?? {
      name: (location.state as { name?: string } | null)?.name ?? "",
    },
  );
  const [keep, setKeep] = useState(draft?.keep ?? true);
  // The currency picked by hand.
  const [picked, setPicked] = useState(draft?.currency);
  const [failed, setFailed] = useState<string>();
  const [sending, setSending] = useState(false);

  const session = useQuery({
    queryKey: ["session"],
    queryFn: getSession,
    // Stryker disable next-line BooleanLiteral: a retry only repeats a failed request a second later; the page reads the same
    retry: false,
  });
  const workspace = useQuery({
    // The shell's guest panel reads this key too (use-guest-info.ts).
    queryKey: ["workspace"],
    queryFn: getWorkspace,
    // Stryker disable next-line BooleanLiteral: a retry only repeats a failed request a second later; the page reads the same
    retry: false,
  });

  const catalog = useCatalog();
  // Without a workspace the currency follows the language at once. With one,
  // or when that is not known, the catalog says it.
  const currency =
    picked ??
    (workspace.data?.hasWorkspace === false
      ? undefined
      : catalog.data?.currency) ??
    currencyFor(currentLanguage());

  useEffect(() => {
    writeDraft({ ...values, keep, currency: picked });
  }, [values, keep, picked]);
  useEffect(
    () => () => {
      // Still at this address: only a change of language draws the page anew.
      if (!/^\/register\/?$/.test(window.location.pathname)) clearDraft();
    },
    [],
  );

  // An account's session (after a verification, then Back): nothing to register.
  if (session.data && !session.data.user.isAnonymous) {
    return <Navigate to="/" replace />;
  }

  const submit = async (form: HTMLFormElement) => {
    const passes = flushSync(() => {
      setFailed(undefined);
      return check();
    });
    if (!passes) {
      focusRefusal(form);
      return;
    }

    // Stryker disable next-line ConditionalExpression: `true` is equivalent (the box is unticked only while it shows); `false` is killed by "ACC-2.7: the checkbox shows, ticked" (unticked sends keepGuestData: false), so a change that breaks that test shows up there
    const hasWorkspace = workspace.data?.hasWorkspace === true;
    // A kept workspace has its currency, which may still change in Settings
    // before the link is opened.
    const startsAfresh = workspace.data?.hasWorkspace === false || !keep;
    const body = registrationSchema.parse({
      name: values.name,
      // Stryker disable next-line MethodExpression: an email field strips the spaces around its value itself, so the trim never changes what arrives
      email: values.email.trim(),
      password: values.password,
      // No checkbox: a workspace made before the link is opened is moved too.
      keepGuestData: hasWorkspace ? keep : true,
      // With no catalog the currency shown may not be the guest's own.
      currency: picked ?? (catalog.data && startsAfresh ? currency : undefined),
    });
    setSending(true);
    try {
      await signUp(body);
      clearDraft();
      saveRegisteredAddress(body.email);
      await navigate("/register/sent", { state: { name: body.name } });
    } catch (error) {
      flushSync(() => {
        if (
          error instanceof ApiRequestError &&
          error.code === "password_breached"
        ) {
          refuse("password", error.message);
        } else {
          setFailed(
            refusalText(
              error,
              t`Creating an account isn't working right now. Try again in a few minutes.`,
            ) ??
              (error instanceof ApiRequestError &&
              error.status < 500 &&
              error.status !== 401
                ? error.message
                : unreachable),
          );
        }
      });
      focusRefusal(form);
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Card
        as="form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(event.currentTarget);
        }}
      >
        <Field
          label={t`Your name`}
          hint={t`Shown to people you share lists with.`}
          autoComplete="name"
          {...field("name")}
        />
        <Field
          label={t`Email`}
          type="email"
          autoComplete="email"
          {...field("email")}
        />
        <Field
          label={t`Password`}
          secret
          hint={t`15 to 128 characters. A phrase works well.`}
          autoComplete="new-password"
          {...field("password")}
        />
        <Field
          label={t`Repeat password`}
          secret
          autoComplete="new-password"
          {...field("repeat")}
        />
        <LocaleFields
          loading={session.isPending}
          currency={currency}
          currencyLoading={catalog.isPending}
          onCurrencyChange={setPicked}
          sending={sending}
        />
        {workspace.data?.hasWorkspace && (
          <Checkbox
            label={t`Keep this browser's lists`}
            hint={kept(workspace.data.lists)}
            checked={keep}
            onCheckedChange={setKeep}
          />
        )}
        {failed && <FormError>{failed}</FormError>}
        <div className="mt-3">
          <ActionRow
            primary={
              <Button type="submit" busy={sending} disabled={!online}>
                {t`Create account`}
              </Button>
            }
            cancel={
              <Button
                type="button"
                variant="outline"
                data-shortcut="back"
                onClick={cancel}
              >
                {t`Cancel`}
              </Button>
            }
          />
        </div>
      </Card>
      <CardFooterLine question={t`Have an account?`} to="/login">
        {t`Log in`}
      </CardFooterLine>
    </>
  );
}

// The language, saved at once as in Settings, and the account's currency.
function LocaleFields({
  loading,
  currency,
  currencyLoading,
  onCurrencyChange,
  sending,
}: {
  // The session: before it, its language could undo the choice.
  loading: boolean;
  currency: CurrencyCode;
  currencyLoading: boolean;
  onCurrencyChange: (currency: CurrencyCode) => void;
  // A change of language would draw the page anew and lose the answer. The
  // selects ignore changes rather than turn disabled, which drops the focus.
  sending: boolean;
}) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const save = useSaveLanguage();
  const field = useRef<HTMLSelectElement>(null);

  // The change of language drew the page anew.
  useEffect(() => {
    if (queryClient.isMutating({ mutationKey: languageMutation }))
      field.current?.focus();
  }, [queryClient]);

  return (
    <div>
      <div className="flex flex-col gap-3 md:flex-row">
        <FormField label={t`Language`} htmlFor="register-language">
          <select
            ref={field}
            id="register-language"
            value={save.isPending ? save.variables : currentLanguage()}
            disabled={!online || loading}
            aria-disabled={sending || undefined}
            onChange={(event) => {
              // The options are the languages' codes.
              if (!sending) save.mutate(event.target.value as Language);
            }}
            className={fieldControl}
          >
            {Object.entries(ownNames).map(([code, name]) => (
              <option key={code} value={code} lang={code}>
                {name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={t`Currency`} htmlFor="register-currency">
          <CurrencySelect
            id="register-currency"
            value={currency}
            disabled={!online || currencyLoading}
            busy={sending}
            onChange={(next) => {
              if (!sending) onCurrencyChange(next);
            }}
          />
        </FormField>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {t`For prices in the catalog and on new lists.`}
      </p>
    </div>
  );
}

function kept(lists: number): string {
  return lists === 0
    ? t`Your catalog moves into the account. Untick to start fresh.`
    : plural(lists, {
        one: "# list and your catalog move into the account. Untick to start fresh.",
        other:
          "# lists and your catalog move into the account. Untick to start fresh.",
      });
}
