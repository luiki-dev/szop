// Purpose: what shows when a page's code could not be loaded or a page broke.
// Logic: a message and a button that reloads the app, which fetches the chunk
// again (a new deploy or a dropped connection is the usual cause). It has the
// connection checked, since the browser loads a page's code by itself. Offline
// the message says to wait for the connection, and the button is off.
// Exports: `RouteError`, the error element of the routes inside the shell.

import { useEffect } from "react";
import { t } from "@lingui/core/macro";
import { Button } from "@/components/ui/button.tsx";
import { checkConnection } from "../api/connection.ts";
import { useOnline } from "./use-online.ts";

export function RouteError() {
  const online = useOnline();
  // Stryker disable next-line ArrayDeclaration: any constant list runs it once
  useEffect(checkConnection, []);
  return (
    <section
      role="alert"
      className="flex flex-col items-center gap-3 pt-8 text-center"
    >
      <h2 className="text-lg font-bold">{t`This page could not be loaded`}</h2>
      <p className="text-muted-foreground">
        {online
          ? t`Check your connection and try again.`
          : t`It can be loaded when the connection is back.`}
      </p>
      <Button
        className="mt-3 w-full max-w-100"
        disabled={!online}
        onClick={() => {
          window.location.reload();
        }}
      >
        {t`Reload`}
      </Button>
    </section>
  );
}
