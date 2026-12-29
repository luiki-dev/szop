// Purpose: the Server line at the bottom of the menu, and its dialog.
// Logic: turns the health check's answer into one state (ok, problem, down or
// checking…; a device that is offline is down) and, in the dialog, into the
// details: the API, the database, Redis, the version and the schema version.
// Exports: `ApiStatus`, for menu.tsx.

import { Info } from "lucide-react";
import { useState } from "react";
import { t } from "@lingui/core/macro";
import { Button } from "@/components/ui/button.tsx";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { cn } from "@/lib/utils.ts";
import { useHealth } from "./use-health.ts";
import { useOnline } from "./use-online.ts";

type Query = ReturnType<typeof useHealth>;

// Decoration: the words carry the state, the dot only repeats it.
function stateOf(query: Query, online: boolean): { text: string; dot: string } {
  // Offline, the check is paused and would show "checking…" for ever.
  if (!online) return { text: t`Server: down`, dot: "bg-destructive" };
  if (query.isPending)
    return { text: t`Server: checking…`, dot: "bg-muted-foreground" };
  if (query.isError) return { text: t`Server: down`, dot: "bg-destructive" };
  // An "ok" answer means the database and Redis are up too.
  return query.data.status === "ok"
    ? { text: t`Server: ok`, dot: "bg-primary" }
    : { text: t`Server: problem`, dot: "bg-status-warning" };
}

function Row({ name, children }: { name: string; children: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{name}</dt>
      <dd className="font-semibold tabular-nums">{children}</dd>
    </div>
  );
}

function Details({ query, online }: { query: Query; online: boolean }) {
  if (!online) return <Row name="API">{t`can't be reached`}</Row>;
  if (query.isPending) return <Row name="API">{t`checking…`}</Row>;
  if (query.isError) return <Row name="API">{t`can't be reached`}</Row>;
  const { status, database, redis, version, commit } = query.data;
  return (
    <>
      <Row name="API">{status === "ok" ? t`ok` : t`reachable`}</Row>
      <Row name={t`Database`}>{database.status === "up" ? t`up` : t`down`}</Row>
      <Row name={t`Redis`}>{redis.status === "up" ? t`up` : t`down`}</Row>
      <Row name={t`Version`}>
        {commit === "unknown" ? version : `${version} · ${commit.slice(0, 7)}`}
      </Row>
      {database.status === "up" && (
        <Row name={t`Schema version`}>{database.schemaVersion}</Row>
      )}
    </>
  );
}

// The server's state at the bottom of the menu: one line, a dot and a word,
// that opens the details. It asks when the menu is mounted: on a phone each
// time the drawer opens, on a desktop once per page load.
export function ApiStatus() {
  const query = useHealth();
  const [open, setOpen] = useState(false);
  const online = useOnline();
  const { text, dot } = stateOf(query, online);

  return (
    <>
      {/* Polite live region: a change of state is announced. */}
      <div aria-live="polite">
        <Button
          variant="ghost"
          onClick={() => {
            setOpen(true);
          }}
          className="w-full justify-start px-3 text-sm text-foreground"
        >
          <span
            aria-hidden="true"
            // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
            className={cn("size-2 rounded-full", dot)}
          />
          {text}
          <Info aria-hidden="true" className="ml-auto" />
        </Button>
      </div>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t`Server`}</AlertDialogTitle>
          </AlertDialogHeader>
          <dl className="grid gap-2 text-sm">
            <Details query={query} online={online} />
          </dl>
          <AlertDialogFooter>
            <AlertDialogCancel variant="default">OK</AlertDialogCancel>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
