// Purpose: the application's toasts, the short messages at the bottom.
// Logic: one toast at a time, for 10 seconds; a failure is announced at once;
// when a limit refused the request, its own reason replaces the text about the
// connection. Offline, a toast's action is off, unless the toast's data says
// it only opens a page (`opens`).
// Exports: `Toasts`, the region app.tsx draws beside the router, and what shows
// a toast: `showError`, `showNotice`, `showFailed`, `showNotSaved`, and
// `toastManager` for a toast with its own content. The list hooks, the account
// box and several pages call them. `toastTimeout`, how long a toast stays, is
// used only here.

import { Toast } from "@base-ui/react/toast";
import { t } from "@lingui/core/macro";
import { TriangleAlert, X } from "lucide-react";
import { refusalText } from "../api/client.ts";
import { TextAction } from "@/components/ui/text-action.tsx";
import { useOnline } from "./use-online.ts";

// The one toast manager: hooks that are not components add toasts through it.
export const toastManager = Toast.createToastManager();

// How long a toast stays (ADR 0086), unless it is closed first; the provider
// applies it to every toast added without a timeout of its own.
export const toastTimeout = 10000;

// A failure: the destructive color and a warning icon, announced at once
// (APP-3.4). Base UI reads a high-priority toast out in a role="alert" copy.
export function showError(description: string): void {
  toastManager.add({
    type: "error",
    priority: "high",
    description,
  });
}

// A neutral message: the inverted colors, announced politely. One with an `id`
// takes the place of the one before it, which would come back once it is closed.
export function showNotice(description: string, id?: string): void {
  if (id) toastManager.close(id);
  toastManager.add({ description, ...(id && { id }) });
}

// What failed, as a whole sentence, and why: a limit or a quota says its own
// reason; any other failure, the connection.
export function showFailed(sentence: string, error?: unknown): void {
  // The 503 text is empty: that failure keeps today's text.
  const reason =
    refusalText(error, "") || t`Check your connection and try again.`;
  showError(`${sentence} ${reason}`);
}

// For a thing the user named.
export function showNotSaved(name: string, error?: unknown): void {
  showFailed(t`${name} wasn't saved.`, error);
}

function ToastList() {
  const online = useOnline();
  const { toasts } = Toast.useToastManager<{ opens?: boolean }>();
  // A toast over the limit is kept, marked limited: it is not shown.
  return toasts
    .filter((toast) => !toast.limited)
    .map((toast) => (
      <Toast.Root
        key={toast.id}
        toast={toast}
        className={`flex items-center justify-between gap-3 rounded-control px-4 py-1 text-sm shadow-lg ${
          toast.type === "error"
            ? "bg-destructive text-destructive-foreground"
            : "bg-foreground text-background"
        }`}
      >
        {toast.type === "error" && (
          <TriangleAlert aria-hidden="true" className="size-5.5 shrink-0" />
        )}
        <Toast.Description className="min-w-0 flex-1 py-2" />
        <div className="flex shrink-0 items-center">
          {toast.actionProps && (
            // The toast is inverted, so the action keeps the toast's own color.
            <Toast.Action
              render={
                <TextAction
                  {...(!toast.data?.opens && { "data-shortcut": "undo" })}
                  disabled={!online && !toast.data?.opens}
                  className="px-3 text-inherit"
                />
              }
            />
          )}
          <Toast.Close
            aria-label={t`Close`}
            // Base UI hides Close until the stack expands; with one toast it is the only way out.
            aria-hidden={false}
            className="flex size-12 cursor-pointer items-center justify-center rounded-control outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="size-5" />
          </Toast.Close>
        </div>
      </Toast.Root>
    ));
}

// One toast at a time: a new one replaces the shown one. The viewport is a
// polite live region above the add bar and the haul, centered on the content
// column (--column-center, --column-width) at 75% of its width on a phone and
// 60% from lg (#414, #465); the list page sets --toast-offset.
export function Toasts() {
  return (
    <Toast.Provider
      toastManager={toastManager}
      limit={1}
      timeout={toastTimeout}
    >
      <Toast.Viewport
        aria-label={t`Notifications`}
        data-toasts
        className="fixed toast-viewport left-(--column-center) z-toast -translate-x-1/2"
      >
        <ToastList />
      </Toast.Viewport>
    </Toast.Provider>
  );
}
