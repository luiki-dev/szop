// Purpose: the one sheet, a panel that slides in: the menu from the left, the
// rest from the bottom. Built on Base UI's Drawer.
// Logic: picks by the side what the sheet has: the handle, a visible title and
// where the close button stands, and the colors of the haul. A bottom sheet can
// be swiped down.
// Exports: `Sheet`, `SheetTrigger` and `SheetContent`, for the shell's menu,
// the item editor, the category picker and the haul.

import { Drawer as SheetPrimitive } from "@base-ui/react/drawer";
import { t } from "@lingui/core/macro";
import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";

// The one sheet (ADR 0086, g3-overlays): the menu from the left and the item
// overlays (editor, category picker, haul) from the bottom, on Base UI's
// Drawer, which is a Dialog that also swipes down. It traps focus, closes on
// Esc and on the backdrop, and returns focus to its trigger. A bottom sheet
// draws the handle, then the title at the left and ✕ at the right, at the
// column's center and width. It slides only when the system allows motion.
function Sheet(props: SheetPrimitive.Root.Props) {
  return <SheetPrimitive.Root data-slot="sheet" {...props} />;
}

function SheetTrigger(props: SheetPrimitive.Trigger.Props) {
  return <SheetPrimitive.Trigger data-slot="sheet-trigger" {...props} />;
}

function SheetContent({
  className,
  children,
  title,
  closeLabel = t`Close`,
  side,
  surface,
  ...props
}: Omit<SheetPrimitive.Popup.Props, "title"> & {
  title: string;
  closeLabel?: string;
  side?: "left" | "bottom";
  surface?: "card" | "haul";
}) {
  const bottom = side === "bottom";
  const haul = surface === "haul";
  const popup = (
    <SheetPrimitive.Popup
      // Base UI would stop the arrows here; the app's keyboard needs them.
      onKeyDown={(event) => {
        event.preventBaseUIHandler();
      }}
      data-slot="sheet-content"
      className={cn(
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        "fixed z-overlay flex flex-col text-card-foreground shadow-lg outline-none motion-safe:duration-(--duration-fade)",
        bottom
          ? // transform, not translate: Base UI's inline transform while swiping
            // replaces it rather than doubling it (#404), so the centering is a
            // negative margin, not a translate.
            "bottom-0 left-(--column-center) ml-[calc(var(--column-width)/-2)] max-h-sheet-tall w-(--column-width) [transform:translateY(var(--drawer-swipe-movement-y))] rounded-t-sheet p-4 data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)] motion-safe:transition-[transform]"
          : "top-(--banner-height) bottom-0 left-0 border-r border-border data-ending-style:-translate-x-full data-starting-style:-translate-x-full motion-safe:transition-[translate] motion-safe:ease-out",
        haul ? "bg-haul text-haul-foreground" : "bg-card",
        className,
      )}
      {...props}
    >
      {bottom && (
        <span
          aria-hidden="true"
          className={cn(
            // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
            "mx-auto mb-3 block h-1 w-10 shrink-0 rounded-full",
            haul ? "bg-haul-chip" : "bg-border",
          )}
        />
      )}
      <div className="flex shrink-0 items-center gap-2">
        <SheetPrimitive.Title
          data-slot="sheet-title"
          className={cn("flex-1 text-lg font-bold", !bottom && "sr-only")}
        >
          {title}
        </SheetPrimitive.Title>
        <SheetPrimitive.Close
          data-slot="sheet-close"
          render={
            <Button
              variant="ghost"
              size="icon"
              className={cn(
                bottom ? "-mr-2" : "absolute top-2 right-2",
                haul &&
                  "text-haul-foreground hover:bg-haul-chip focus-visible:ring-haul-accent data-focused:ring-haul-accent",
              )}
            />
          }
        >
          <XIcon aria-hidden="true" />
          <span className="sr-only">{closeLabel}</span>
        </SheetPrimitive.Close>
      </div>
      <div
        className={cn(
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "flex min-h-0 flex-1 flex-col overflow-y-auto",
          // The scroll area clips what is outside it: it takes the sheet's own
          // space at the sides and a part of it below, so that a focus ring and
          // a row as wide as the sheet fit.
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          bottom && "-mx-4 -mb-2 px-4 pb-2",
        )}
      >
        {children}
      </div>
    </SheetPrimitive.Popup>
  );
  return (
    <SheetPrimitive.Portal data-slot="sheet-portal">
      {/* Always drawn, even for a sheet over another (Base UI skips a nested
          one): each level dims everything below it once more (g3). */}
      <SheetPrimitive.Backdrop
        forceRender
        data-slot="sheet-overlay"
        className="fixed inset-0 z-overlay bg-backdrop data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:transition-opacity motion-safe:duration-(--duration-fade)"
      />
      {/* Without the viewport, Base UI handles no swipe (#404). */}
      {bottom ? (
        <SheetPrimitive.Viewport>{popup}</SheetPrimitive.Viewport>
      ) : (
        popup
      )}
    </SheetPrimitive.Portal>
  );
}

export { Sheet, SheetContent, SheetTrigger };
