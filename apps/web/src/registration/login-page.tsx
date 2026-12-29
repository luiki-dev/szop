// Purpose: the page at /login.
// Logic: checks the fields, logs in, empties the cache of the guest's data, and
// goes to /join when an invitation is saved, to /import when guest lists wait,
// otherwise to Lists. For an address that is not confirmed it offers to send
// the link again. It words the errors, and says why it opened (?confirmed,
// ?ended, ?reset). With ?confirmed it ends the converted guest's session, so
// the other pages open as a new visitor's. It hands the typed email to "Forgot
// password".
// Exports: `LoginPage`, through pages.ts.

import { Trans } from "@lingui/react/macro";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { flushSync } from "react-dom";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { CardFooterLine, TextAction } from "@/components/ui/text-action.tsx";
import {
  getSession,
  leaveConvertedGuest,
  resendLink,
  signIn,
} from "../api/auth.ts";
import { getImportSummary, refusalText } from "../api/client.ts";
import { Card } from "@/components/ui/card.tsx";
import { Field } from "@/components/ui/field.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { joinSaved, moveJoin } from "../sharing/join-token.ts";
import { focusRefusal, shownError } from "./form.tsx";
import { emailError } from "./register-page.tsx";
import {
  forgetRegisteredAddress,
  registeredAddress,
  saveRegisteredAddress,
} from "./registered-address.ts";
import { linkUnavailable } from "./resend-page.tsx";
import { useCancel } from "./use-cancel.ts";
import { useOnline } from "../shell/use-online.ts";

// /login: the form of the mockup (section 4). One message for any wrong
// credential, since the app can't say which; "Confirm your address first" only
// after the right password.
export function LoginPage() {
  const online = useOnline();
  const navigate = useNavigate();
  const cancel = useCancel();
  const queryClient = useQueryClient();
  const [params] = useSearchParams();
  const confirmed = params.has("confirmed");
  const ended = params.has("ended");
  const reset = params.has("reset");
  const [email, setEmail] = useState(
    (confirmed ? registeredAddress() : null) ?? "",
  );
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>(
    {},
  );
  // Stryker disable next-line StringLiteral: an unknown view renders as the form
  const [view, setView] = useState<"form" | "unverified">("form");
  const [failed, setFailed] = useState<string>();
  const [sending, setSending] = useState(false);
  // Once this form has logged in, `submit` picks the page to open.
  const [loggedIn, setLoggedIn] = useState(false);
  const notice = useRef<HTMLParagraphElement>(null);

  const session = useQuery({
    // Stryker disable next-line ArrayDeclaration: another key only adds a request, the result is the same
    // Stryker disable next-line StringLiteral: another key only adds a request, the result is the same
    queryKey: ["session"],
    queryFn: getSession,
    // Stryker disable next-line BooleanLiteral: the form shows while the session loads anyway
    retry: false,
  });
  const leaving = useRef<Promise<void>>(undefined);
  useEffect(() => {
    // Without an answer the next page brings the person back here.
    if (confirmed)
      leaving.current = leaveConvertedGuest().catch(() => undefined);
  }, [confirmed]);
  // The form is gone when this shows: move focus to its reason.
  useEffect(() => {
    // Stryker disable next-line ConditionalExpression: the ref is empty only when the state is not shown
    // Stryker disable next-line OptionalChaining: the ref is empty only when the state is not shown
    if (view === "unverified") notice.current?.focus();
  }, [view]);
  // An account's session: nothing to log in to.
  if (!loggedIn && session.data && !session.data.user.isAnonymous) {
    return <ToInvitationOrLists />;
  }

  const checks = {
    email: (value: string) => emailError(value),
    password: (value: string) =>
      value === "" ? t`Enter your password.` : undefined,
  };
  const check = (
    event: "change" | "leave",
    field: "email" | "password",
    value: string,
  ) => {
    setErrors((now) => ({
      ...now,
      [field]: shownError(event, value, now[field], checks[field](value)),
    }));
  };

  const submit = async (form: HTMLFormElement) => {
    const found = {
      email: checks.email(email),
      password: checks.password(password),
    };
    const refused = Boolean(found.email ?? found.password);
    flushSync(() => {
      setErrors(found);
      setFailed(undefined);
    });
    if (refused) {
      focusRefusal(form);
      return;
    }

    setSending(true);
    try {
      // Its answer clears the cookie, which must not be the new session's.
      await leaving.current;
      const result = await signIn(email.trim(), password);
      if (result === "signed-in") {
        setLoggedIn(true);
        forgetRegisteredAddress();
        // The cookie is the account's now: drop the guest's cached answers.
        void queryClient.resetQueries();
        // Guest lists to import go first: Lists would draw the account's own
        // (empty, maybe) for the moment before the shell's redirect (NFR-3.4).
        const guest = await queryClient
          .query({
            queryKey: ["import"],
            queryFn: getImportSummary,
            staleTime: Infinity,
          })
          .catch(
            // Stryker disable next-line ArrowFunction: only whether the answer is there is read, and null and undefined both say no
            () => null,
          );
        // An invitation goes first: the import question follows the joining.
        const next = moveJoin() ? "/join" : guest ? "/import" : "/";
        await navigate(next, { replace: true });
      } else if (result === "unverified") {
        setView("unverified");
      } else {
        flushSync(() => {
          setPassword("");
          setFailed(t`Wrong email or password.`);
        });
      }
    } catch (error) {
      flushSync(() => {
        setFailed(
          refusalText(
            error,
            t`Logging in isn't working right now. Try again in a few minutes.`,
          ) ?? t`Couldn't log in. Check your connection and try again.`,
        );
      });
    } finally {
      setSending(false);
    }
  };

  const again = async () => {
    setSending(true);
    setFailed(undefined);
    try {
      await resendLink(email.trim());
      saveRegisteredAddress(email.trim());
      await navigate("/register/sent");
    } catch (error) {
      setFailed(
        refusalText(error, linkUnavailable()) ??
          t`The link wasn't sent. Wait a minute and try again.`,
      );
    } finally {
      setSending(false);
    }
  };

  if (view === "unverified") {
    const address = email.trim();
    return (
      <Card>
        <p
          ref={notice}
          tabIndex={-1}
          className="rounded-surface bg-warning px-3 py-2.5 text-sm leading-snug text-warning-foreground outline-none"
        >
          <Trans>
            Confirm your address first. Open the link we sent to{" "}
            <b className="wrap-anywhere">{address}</b>.
          </Trans>
        </p>
        {failed && <FormError>{failed}</FormError>}
        <ActionRow
          primary={
            <Button
              type="button"
              busy={sending}
              disabled={!online}
              onClick={() => {
                void again();
              }}
            >
              {t`Send the link again`}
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
      </Card>
    );
  }

  return (
    <>
      <Card
        as="form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit(event.currentTarget);
        }}
      >
        {confirmed && (
          <p role="status" className="font-semibold">
            {t`Your address was confirmed in another browser. Log in here to see your lists.`}
          </p>
        )}
        {ended && (
          <p role="status" className="font-semibold">
            {t`You were logged out. Log in again.`}
          </p>
        )}
        {reset && (
          <p role="status" className="font-semibold">
            {t`Your password was changed. Log in with the new one.`}
          </p>
        )}
        {failed && <FormError>{failed}</FormError>}
        <Field
          label={t`Email`}
          type="email"
          autoComplete="email"
          value={email}
          error={errors.email}
          onChange={(value) => {
            setEmail(value);
            check("change", "email", value);
          }}
          onBlur={() => {
            check("leave", "email", email);
          }}
        />
        <Field
          label={t`Password`}
          secret
          autoComplete="current-password"
          value={password}
          error={errors.password}
          onChange={(value) => {
            setPassword(value);
            check("change", "password", value);
          }}
          onBlur={() => {
            check("leave", "password", password);
          }}
        />
        <TextAction
          to="/forgot-password"
          state={{ email }}
          className="-mt-2 -mb-3 self-start text-sm"
        >
          {t`Forgot password?`}
        </TextAction>
        <div className="mt-3">
          <ActionRow
            primary={
              <Button type="submit" busy={sending} disabled={!online}>
                {t`Log in`}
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
      <CardFooterLine question={t`No account?`} to="/register">
        {t`Create account`}
      </CardFooterLine>
    </>
  );
}

// An account's session with an invitation saved goes to it. Moved in an effect,
// after the address is chosen, as StrictMode renders twice.
function ToInvitationOrLists() {
  const [to] = useState(() => (joinSaved() ? "/join" : "/"));
  useEffect(() => {
    moveJoin();
  }, []);
  return <Navigate to={to} replace />;
}
