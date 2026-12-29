// Purpose: the window of a form: a bottom sheet on a phone, a centered dialog
// from `lg`.
// Logic: picks the sheet or the dialog by the screen. While a picker fills the
// dialog (`picking`) the title is for screen readers only, ✕ is left out and
// the height stays fixed. No field takes the focus on opening, so the phone's
// keyboard stays down, unless the form names one (`initialFocus`). Over another
// window it dims that one too. Closing, it leaves the focus on the page when
// what opened it cannot take it.
// Exports: `FormWindow`, for the Edit item and product forms and the change of
// the password.

import { Dialog } from "@base-ui/react/dialog";
import { t } from "@lingui/core/macro";
import { X } from "lucide-react";
import { useRef } from "react";
import { Button } from "@/components/ui/button.tsx";
import { FocusFallback } from "@/components/ui/focus-fallback.tsx";
import { Sheet, SheetContent } from "@/components/ui/sheet.tsx";
import { cn } from "@/lib/utils.ts";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";

export function FormWindow({
  open,
  onOpenChange,
  title,
  initialFocus,
  finalFocus,
  picking,
  wide = false,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  // The field that takes the focus on opening; without it none does.
  initialFocus?: (() => HTMLElement | null) | undefined;
  finalFocus: () => boolean;
  // A picker replaces the dialog's content on a desktop; the picker itself
  // is part of `children`, as it knows the catalog (components/ui/ holds no
  // feature code).
  picking: boolean;
  // As wide as the column, for a window that shows much.
  wide?: boolean;
  children: React.ReactNode;
}) {
  const desktop = useMediaQuery(desktopQuery);
  const popup = useRef<HTMLDivElement>(null);
  const hideEdit = desktop && picking;

  const close = <X aria-hidden="true" />;
  const closeButton = (
    <Button
      variant="ghost"
      size="icon"
      className="absolute top-2 right-2"
      aria-label={t`Close`}
    />
  );
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  const heading = "pr-12 text-lg font-bold";
  // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
  const titleClass = hideEdit ? "sr-only" : heading;
  const backdrop =
    // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
    "fixed inset-0 z-overlay bg-backdrop data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:transition-opacity motion-safe:duration-(--duration-fade)";
  if (desktop) {
    return (
      <Dialog.Root open={open} onOpenChange={onOpenChange}>
        <Dialog.Portal>
          {/* Also over another window (Base UI skips a nested one), or the two
              have no edge between them. */}
          <Dialog.Backdrop forceRender className={backdrop} />
          <Dialog.Popup
            // Without a named field the dialog itself, not its first field: the focus must leave the list
            // behind, or Tab walks through it first (#405).
            initialFocus={initialFocus ?? popup}
            finalFocus={finalFocus}
            ref={popup}
            // Base UI would stop the arrows here; the app's keyboard needs them.
            onKeyDown={(event) => {
              event.preventBaseUIHandler();
            }}
            className={cn(
              // Centered on the column beside the 16rem sidebar (#406).
              // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
              "fixed top-window left-(--column-center) z-overlay max-h-sheet-tall w-full -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-surface bg-card p-4 text-card-foreground shadow-lg outline-none data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:transition-opacity motion-safe:duration-(--duration-fade)",
              // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
              wide ? "max-w-(--column-width)" : "max-w-md",
              // The picker keeps one height while its results change (#406).
              // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
              hideEdit && "h-sheet-tall",
            )}
          >
            <Dialog.Title className={titleClass}>{title}</Dialog.Title>
            {!hideEdit && (
              <Dialog.Close render={closeButton}>{close}</Dialog.Close>
            )}
            {children}
            <FocusFallback />
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    );
  }
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={title}
        side="bottom"
        initialFocus={initialFocus ?? false}
        finalFocus={finalFocus}
      >
        {children}
        <FocusFallback />
      </SheetContent>
    </Sheet>
  );
}
