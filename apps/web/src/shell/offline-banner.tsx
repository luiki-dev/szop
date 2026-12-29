// Purpose: the banner at the top that says the connection is lost, the one
// visible reason why everything that changes data is off.
// Logic: shows its text while the app is offline, and gives its height to
// --banner-height, which index.css and the frame use to keep everything out
// from under it.
// Exports: `OfflineBanner`, drawn once beside the router (app.tsx).

import { Trans } from "@lingui/react/macro";
import { WifiOff } from "lucide-react";
import { useOnline } from "./use-online.ts";

// Measured, not a constant: the text wraps on a narrow phone and with a large
// font.
function followHeight(banner: HTMLElement | null) {
  if (!banner || typeof ResizeObserver === "undefined") return;
  const root = document.documentElement.style;
  const observer = new ResizeObserver(() => {
    root.setProperty("--banner-height", `${String(banner.offsetHeight)}px`);
  });
  observer.observe(banner);
  return () => {
    observer.disconnect();
    root.removeProperty("--banner-height");
  };
}

// The live region is always there, empty while online, so a screen reader
// says the text when it comes. Base UI leaves live regions readable behind an
// open window, and the layer is above the windows' own.
export function OfflineBanner() {
  const online = useOnline();
  return (
    <div
      ref={followHeight}
      aria-live="polite"
      className="fixed top-0 left-(--column-center) z-toast w-(--column-width) -translate-x-1/2"
    >
      {!online && (
        <p className="flex items-center gap-2 bg-warning px-4 py-2.5 text-sm text-warning-foreground lg:rounded-b-surface lg:px-6">
          <WifiOff aria-hidden="true" className="size-5 shrink-0" />
          <span>
            <Trans>
              <strong className="font-bold">No connection.</strong> Changes are
              off until it is back.
            </Trans>
          </span>
        </p>
      )}
    </div>
  );
}
