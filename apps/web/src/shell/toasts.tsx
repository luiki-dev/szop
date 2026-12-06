import { Toast } from "@base-ui/react/toast";
import { TriangleAlert, X } from "lucide-react";
import { TextAction } from "@/components/ui/text-action.tsx";

// The one toast manager: hooks that are not components add toasts through it.
export const toastManager = Toast.createToastManager();

// How long a toast stays (ADR 0086), unless it is closed first; the provider
// applies it to every toast added without a timeout of its own.
export const toastTimeout = 10000;

const notSaved = "Check your connection and try again.";

// A failure: the destructive color and a warning icon, announced at once
// (APP-3.4). Base UI reads a high-priority toast out in a role="alert" copy.
export function showError(description: string): void {
  toastManager.add({
    type: "error",
    priority: "high",
    description,
  });
}

// A neutral message: the inverted colors, announced politely.
export function showNotice(description: string): void {
  toastManager.add({ description });
}

export function showNotSaved(name: string): void {
  showError(`${name} wasn't saved. ${notSaved}`);
}

// The sort setting has no item name.
export function showSortNotSaved(): void {
  showError(`Sorting wasn't saved. ${notSaved}`);
}

function ToastList() {
  const { toasts } = Toast.useToastManager();
  // A toast over the limit is kept, marked limited: it is not shown.
  return toasts
    .filter((toast) => !toast.limited)
    .map((toast) => (
      <Toast.Root
        key={toast.id}
        toast={toast}
        // Base UI hides a high-priority toast until focused (its alert copy is
        // the announcement), which would hide Close too.
        aria-hidden={false}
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
              render={<TextAction className="px-3 text-inherit" />}
            />
          )}
          <Toast.Close
            aria-label="Close"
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
// polite live region above the add bar and the haul, centered on the haul at
// 75% of its width on a phone and 60% from lg (#414); the list page sets
// --toast-offset, --haul-center and --haul-width. Else the content column is
// the anchor (#465): the window, less the 16rem sidebar from lg, up to 720px.
export function Toasts() {
  return (
    <Toast.Provider
      toastManager={toastManager}
      limit={1}
      timeout={toastTimeout}
    >
      <Toast.Viewport className="fixed bottom-[calc(var(--toast-offset,5.25rem)+0.75rem)] left-[var(--haul-center,50%)] z-50 w-[calc(var(--haul-width,min(100%,720px))*0.75)] -translate-x-1/2 lg:left-[var(--haul-center,calc(50%+8rem))] lg:w-[calc(var(--haul-width,min(100%-16rem,720px))*0.6)]">
        <ToastList />
      </Toast.Viewport>
    </Toast.Provider>
  );
}
