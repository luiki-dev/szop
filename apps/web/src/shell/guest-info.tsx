// Purpose: the information for guests: an icon, and the panel it opens
// (ACC-7.3).
// Logic: not a dialog, it blocks nothing; ✕ gives the focus back to the icon.
// On a phone the icon stands in the title row and the panel under it; on a
// desktop both stand in the bottom right corner, above a list's add bar, and
// the page gets room to scroll clear of the open panel (index.css). Offline,
// Create account is off.
// Exports: `GuestInfo`, placed by app-shell.tsx.

import { Trans } from "@lingui/react/macro";
import { Info, X } from "lucide-react";
import { useId, useRef } from "react";
import { t } from "@lingui/core/macro";
import { Link } from "react-router";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import { inertLink, TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import type { GuestInfoState } from "./use-guest-info.ts";
import { useOnline } from "./use-online.ts";

export function GuestInfo({
  open,
  onOpenChange,
  desktop,
  listScreen,
}: GuestInfoState & { desktop?: boolean; listScreen?: boolean }) {
  const online = useOnline();
  const panelId = useId();
  const titleId = useId();
  const icon = useRef<HTMLButtonElement>(null);
  // A link inside the running text, so without the text action's own height.
  const inText = "min-h-0";
  const inert = online ? undefined : inertLink;

  return (
    <>
      <Button
        ref={icon}
        variant="ghost"
        size="icon"
        aria-label={t`About guest mode`}
        aria-expanded={open}
        aria-controls={panelId}
        data-guest-icon
        className={cn(
          "shrink-0 text-foreground aria-expanded:bg-accent",
          desktop && "fixed right-4 z-raised rounded-full bg-card shadow-lg",
          desktop && (listScreen ? "guest-corner" : "bottom-4"),
        )}
        onClick={() => {
          onOpenChange(!open);
        }}
      >
        <Info aria-hidden="true" />
      </Button>
      <div
        id={panelId}
        hidden={!open}
        className={
          desktop
            ? cn(
                "fixed right-4 z-raised w-80",
                listScreen ? "guest-corner-panel" : "bottom-18",
              )
            : // The header's full width, with the same sides as <main>.
              "-mx-2 grow basis-full"
        }
      >
        {open && (
          <div
            className={
              desktop ? undefined : "mx-auto max-w-column px-4 md:px-6"
            }
          >
            <section
              aria-labelledby={titleId}
              // index.css makes room for it under the page.
              data-guest-panel={desktop ? "" : undefined}
              className={cn(
                "flex flex-col gap-2 rounded-surface bg-card p-4 text-sm text-card-foreground",
                desktop && "guest-panel-fit shadow-lg",
              )}
            >
              <div className="flex items-start gap-2">
                <h2 id={titleId} className="flex-1 text-lg font-bold">
                  {t`You're using Szop as a guest`}
                </h2>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={t`Close`}
                  className="-mt-3 -mr-3 -mb-2 shrink-0"
                  onClick={() => {
                    onOpenChange(false);
                    icon.current?.focus();
                  }}
                >
                  <X aria-hidden="true" />
                </Button>
              </div>
              <p>
                {t`No account needed. Only this browser can open your lists: you won't see them on other devices, and clearing cookies cuts you off from them.`}
              </p>
              <p>
                <Trans>
                  If you don&apos;t open Szop for 30 days, everything you made
                  here is deleted. You can also delete it yourself in{" "}
                  <TextAction to="/settings" className={inText}>
                    Settings
                  </TextAction>
                  .
                </Trans>
              </p>
              <p>
                {t`Create an account to keep it all and use it on every device.`}
              </p>
              <Link
                to="/register"
                {...inert}
                className={cn(
                  buttonVariants({ variant: "outline" }),
                  "mt-1",
                  inert?.className,
                )}
              >
                {t`Create account`}
              </Link>
            </section>
          </div>
        )}
      </div>
    </>
  );
}
