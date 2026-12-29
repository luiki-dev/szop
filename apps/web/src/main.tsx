// Purpose: the browser's entry point, where the application starts.
// Logic: loads the Zod configuration, the font and the CSS, starts following
// the color scheme (the system's, and another tab's choice), the account's
// marker and the connection, loads the language's texts, and mounts the
// application in #root. Before the router is made, an invitation's token
// leaves the address (/join).
// Exports: nothing; index.html loads the file.

// Stryker disable all: wiring: mounts the app, no logic a test should check
import "./zod-config.ts";
// Gabarito, every subset: the browser downloads Latin Extended only when a
// character needs it (visual-design.md, Typography).
import "@fontsource-variable/gabarito";
import "./index.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { followAccountMarker } from "./api/account-marker.ts";
import { followConnection } from "./api/connection.ts";
import { App, createRouter } from "./app.tsx";
import { startLanguage } from "./i18n/language.ts";
import { followSystemColorScheme } from "./shell/color-scheme.ts";
import { readJoinAddress } from "./sharing/join-token.ts";

const root = document.getElementById("root");
if (!root) {
  throw new Error("index.html has no #root element");
}

// public/color-scheme.js applied the choice before the first paint; from
// here on the page follows the system setting while the choice is System, and
// a choice made in another tab.
followSystemColorScheme();
followAccountMarker();
followConnection();
// NFR-4.8: here, as the router's first loader asks the API before the page is
// there.
readJoinAddress();

// The router and the first render wait for the texts of the language, which come in a file of
// their own; English is in the bundle. Not a top-level await: that file may
// import this chunk, and the two would wait for each other.
void startLanguage().then(() => {
  const router = createRouter();
  createRoot(root).render(
    <StrictMode>
      <App router={router} />
    </StrictMode>,
  );
});
