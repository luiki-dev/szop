// Purpose: the page at /join, where somebody with a link or an invitation
// lands.
// Logic: shows who shares which list and what the level allows, with a login, a
// new account or a name for a guest; or that the link is dead, the list full,
// or that there was no answer. A tab that has joined opens Lists for /join with
// no token. The shell keeps the token on the way to a login or a new account.
// Exports: `JoinPage`, a route of its own chunk.

import { useEffect, useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { joinSchema, type JoinPreview } from "@szop/shared";
import { flushSync } from "react-dom";
import { Link, Navigate, useNavigate } from "react-router";
import brokenLink from "@/brand/broken-link.svg";
import hourglass from "@/brand/hourglass.svg";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { Field } from "@/components/ui/field.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { OrDivider } from "@/components/ui/or-divider.tsx";
import { useDelayedShow } from "@/components/ui/skeleton.tsx";
import { CardFooterLine } from "@/components/ui/text-action.tsx";
import { refusalText } from "../api/client.ts";
import { focusRefusal, shownError } from "../registration/form.tsx";
import { useOnline } from "../shell/use-online.ts";
import { joinUsed, takeJoin } from "./join-token.ts";
import { useJoin } from "./use-join.ts";

const noAnswer = () =>
  t`We couldn't reach Szop. Check your connection and try again.`;

export function JoinPage() {
  const online = useOnline();
  const navigate = useNavigate();
  const [token] = useState(takeJoin);
  const [used] = useState(() => token === null && joinUsed());
  const join = useJoin(token);
  const heading = useRef<HTMLHeadingElement>(null);
  const failed = join.ended || join.unanswered !== undefined;
  const card = join.dead || join.full || failed;
  // A card that takes the place of what was used takes its focus; one the page
  // opens with does not.
  const focus = join.dead || join.full ? Boolean(join.refused) : failed;
  // An answer that comes within 300 ms shows no wait at all (NFR-3.4).
  const waiting = useDelayedShow(!card && !join.preview);

  useEffect(() => {
    if (focus) heading.current?.focus();
  }, [focus]);

  const logIn = () => void navigate("/login");

  if (used) return <Navigate to="/" replace />;
  if (join.dead || join.full) {
    return (
      <Card picture={{ src: brokenLink, alt: "" }}>
        <h2
          ref={heading}
          tabIndex={-1}
          className="text-center text-lg font-bold outline-none"
        >
          {join.dead
            ? t`This link no longer works`
            : t`There's no room left on this list`}
        </h2>
        <p className="text-center">
          {join.dead
            ? t`It may have expired, been switched off or been used. Ask the person you got it from for a new one.`
            : t`Ask the person who sent you the link to make room, then open it again.`}
        </p>
        <Link to="/" className={`${buttonVariants()} mt-3`}>
          {t`Go to Szop`}
        </Link>
      </Card>
    );
  }
  if (failed) {
    return (
      <Card picture={{ src: hourglass, alt: "" }}>
        <div role="alert" className="flex flex-col gap-3 text-center">
          <h2
            ref={heading}
            tabIndex={-1}
            className="text-lg font-bold outline-none"
          >
            {t`The invitation didn't open.`}
          </h2>
          <p>
            {join.ended
              ? t`You were logged out. Log in again.`
              : (refusalText(join.refused, noAnswer()) ?? noAnswer())}
          </p>
        </div>
        <Button
          className="mt-3"
          disabled={!online}
          onClick={join.ended ? logIn : join.unanswered}
        >
          {join.ended ? t`Log in` : t`Try again`}
        </Button>
      </Card>
    );
  }
  if (!join.preview) {
    if (!waiting) return null;
    return (
      <Card picture={{ src: hourglass, alt: "" }}>
        <p role="status" className="text-center">
          {t`Opening the invitation…`}
        </p>
      </Card>
    );
  }
  return (
    <>
      <Invitation preview={join.preview} onLogIn={logIn}>
        <GuestForm
          online={online}
          joining={join.joining}
          refused={
            join.refused &&
            (refusalText(join.refused, noAnswer()) ?? noAnswer())
          }
          join={join.join}
        />
      </Invitation>
      <CardFooterLine question={t`No account?`} to="/register">
        {t`Create account`}
      </CardFooterLine>
    </>
  );
}

function Invitation({
  preview,
  onLogIn,
  children,
}: {
  preview: JoinPreview;
  onLogIn: () => void;
  children: React.ReactNode;
}) {
  const { sharedBy, listName, role } = preview;
  return (
    <Card>
      <h2 className="text-center text-lg font-bold">
        {sharedBy
          ? t`${sharedBy} shares the list “${listName}” with you`
          : t`The list “${listName}” was shared with you`}
      </h2>
      <p className="text-center">
        {role === "shopper"
          ? t`You can tick off items and write notes.`
          : t`You can add, change, delete and tick off items, and write notes.`}
      </p>
      <Button onClick={onLogIn}>{t`Log in`}</Button>
      <OrDivider>{t`or without an account`}</OrDivider>
      {children}
    </Card>
  );
}

function GuestForm({
  online,
  joining,
  refused,
  join,
}: {
  online: boolean;
  joining: boolean;
  refused: string | undefined;
  join: (name: string | undefined) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [error, setError] = useState<string>();
  const verdict = (value: string) =>
    joinSchema.shape.name.safeParse(value).error?.issues[0]?.message;
  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        const found = verdict(name);
        flushSync(() => {
          setError(found);
        });
        if (found) focusRefusal(event.currentTarget);
        else void join(joinSchema.shape.name.parse(name));
      }}
    >
      <Field
        label={t`Your name (optional)`}
        hint={t`The people on this list will see it.`}
        autoComplete="name"
        value={name}
        error={error}
        onChange={(value) => {
          setName(value);
          setError(shownError("change", value, error, verdict(value)));
        }}
        onBlur={() => {
          setError(shownError("leave", name, error, verdict(name)));
        }}
      />
      {refused && <FormError>{refused}</FormError>}
      <Button type="submit" variant="outline" busy={joining} disabled={!online}>
        {t`Join as a guest`}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t`A guest loses access after not opening Szop for 30 days.`}
      </p>
    </form>
  );
}
