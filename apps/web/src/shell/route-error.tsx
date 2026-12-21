// Purpose: what shows when a page's code could not be loaded or a page broke.
// Logic: none: a message and a button that reloads the app, which fetches the
// chunk again (a new deploy or a dropped connection is the usual cause).
// Exports: `RouteError`, the error element of the routes inside the shell.

import { Button } from "@/components/ui/button.tsx";

export function RouteError() {
  return (
    <section
      role="alert"
      className="flex flex-col items-center gap-3 pt-8 text-center"
    >
      <h2 className="text-lg font-bold">This page could not be loaded</h2>
      <p className="text-muted-foreground">
        Check your connection and try again.
      </p>
      <Button
        className="mt-3 w-full max-w-100"
        onClick={() => {
          window.location.reload();
        }}
      >
        Reload
      </Button>
    </section>
  );
}
