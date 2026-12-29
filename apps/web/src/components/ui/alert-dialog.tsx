// Purpose: the parts of a confirmation dialog, built on Base UI.
// Logic: Escape does nothing while the dialog is `busy`; closing, it leaves the
// focus on the page when what opened it cannot take it; over a window it dims
// that too; the rest is styling.
// Exports: the dialog's parts (`AlertDialog` and the `AlertDialog…` pieces such
// as content, title and cancel). The dialogs that delete lists and discard a
// guest's lists are made of them.

import * as React from "react";
import { AlertDialog as AlertDialogPrimitive } from "@base-ui/react/alert-dialog";
import { cn } from "@/lib/utils.ts";

import { Button } from "@/components/ui/button.tsx";
import { FocusFallback } from "@/components/ui/focus-fallback.tsx";

// `busy`: the dialog waits for the server, so Escape does not close it (the
// controlled `open` stays as it is). A tap on the backdrop never closes an
// alert dialog: Base UI disables pointer dismissal for it, busy or not.
function AlertDialog({
  busy = false,
  onOpenChange,
  ...props
}: AlertDialogPrimitive.Root.Props & { busy?: boolean }) {
  return (
    <AlertDialogPrimitive.Root
      data-slot="alert-dialog"
      onOpenChange={(open, details) => {
        if (!busy) onOpenChange?.(open, details);
      }}
      {...props}
    />
  );
}

function AlertDialogPortal({ ...props }: AlertDialogPrimitive.Portal.Props) {
  return (
    <AlertDialogPrimitive.Portal data-slot="alert-dialog-portal" {...props} />
  );
}

function AlertDialogOverlay({
  className,
  ...props
}: AlertDialogPrimitive.Backdrop.Props) {
  return (
    <AlertDialogPrimitive.Backdrop
      // Also over a window (Base UI skips a nested one), or the question has no
      // edge against it.
      forceRender
      data-slot="alert-dialog-overlay"
      className={cn(
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        "fixed inset-0 isolate z-overlay bg-backdrop data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:transition-opacity motion-safe:duration-(--duration-fade)",
        className,
      )}
      {...props}
    />
  );
}

function AlertDialogContent({
  className,
  children,
  size = "default",
  ...props
}: AlertDialogPrimitive.Popup.Props & {
  size?: "default" | "sm";
}) {
  return (
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogPrimitive.Popup
        // Base UI would stop the arrows here; the app's keyboard needs them.
        onKeyDown={(event) => {
          event.preventBaseUIHandler();
        }}
        data-slot="alert-dialog-content"
        data-size={size}
        className={cn(
          // Centered on the column beside the 16rem sidebar (#406).
          "group/alert-dialog-content fixed top-window left-(--column-center) z-overlay grid w-full -translate-x-1/2 -translate-y-1/2 gap-4 rounded-surface bg-card p-4 text-card-foreground outline-none data-ending-style:opacity-0 data-starting-style:opacity-0 data-[size=default]:max-w-xs data-[size=sm]:max-w-xs motion-safe:transition-opacity motion-safe:duration-(--duration-fade) data-[size=default]:sm:max-w-sm",
          className,
        )}
        {...props}
      >
        {children}
        <FocusFallback />
      </AlertDialogPrimitive.Popup>
    </AlertDialogPortal>
  );
}

function AlertDialogHeader({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-header"
      // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
      className={cn("grid gap-1.5", className)}
      {...props}
    />
  );
}

function AlertDialogFooter({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-dialog-footer"
      className={cn(
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-surface border-t p-4 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    />
  );
}

function AlertDialogTitle({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return (
    <AlertDialogPrimitive.Title
      data-slot="alert-dialog-title"
      // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
      className={cn("text-lg font-bold", className)}
      {...props}
    />
  );
}

function AlertDialogDescription({
  className,
  ...props
}: React.ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      data-slot="alert-dialog-description"
      className={cn(
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        "text-sm text-balance text-muted-foreground md:text-pretty *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function AlertDialogCancel({
  className,
  variant = "outline",
  size,
  ...props
}: AlertDialogPrimitive.Close.Props &
  Pick<React.ComponentProps<typeof Button>, "variant" | "size">) {
  return (
    <AlertDialogPrimitive.Close
      data-slot="alert-dialog-cancel"
      className={cn(className)}
      render={<Button variant={variant} size={size} />}
      {...props}
    />
  );
}

export {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogOverlay,
  AlertDialogPortal,
  AlertDialogTitle,
};
