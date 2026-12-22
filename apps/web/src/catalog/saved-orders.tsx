// Purpose: the Saved orders button of the category mode and its sheet: who uses
// each saved order, Load, and the saves, the rename and the delete.
// Logic: the sheet lists the orders with "Used by …"; Load puts one into the
// current order at once (the hook's toast offers Undo). Save as, Save over,
// Rename and Delete open their own window and the sheet closes for it, since
// two windows never stack. Save as asks only for a name; a taken name offers
// "Save over it instead" (which asks the Save over question), and at the
// quota's limit a message replaces the field. Save over and Delete say how
// many lists and templates change order. Offline, Load and every save are off.
// Exports: `SavedOrders`, for the category mode's tools row.

import { useEffect, useRef, useState } from "react";
import { Bookmark, MoreVertical } from "lucide-react";
import { categoryOrderLimits, uuidv7, type CategoryOrder } from "@szop/shared";
import { ActionRow } from "@/components/ui/action-row.tsx";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog.tsx";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { Sheet, SheetContent } from "@/components/ui/sheet.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { ApiRequestError, notSaved, refusalText } from "../api/client.ts";
import { useOnline } from "../shell/use-online.ts";
import { pluralize } from "./tree.ts";
import {
  useCategoryOrders,
  useDeleteOrder,
  useLoadOrder,
  useOverwriteOrder,
  useRenameOrder,
  useSaveOrder,
} from "./use-category-orders.ts";

type Dialog =
  | { kind: "saveAs" }
  | { kind: "over" | "delete" | "rename"; order: CategoryOrder };

// "2 lists and 1 template", or "" when nothing uses the order.
function users({ listCount, templateCount }: CategoryOrder) {
  return [
    listCount > 0 && pluralize(listCount, "list", "lists"),
    templateCount > 0 && pluralize(templateCount, "template", "templates"),
  ]
    .filter(Boolean)
    .join(" and ");
}

function usedBy(order: CategoryOrder) {
  const text = users(order).replace(" and ", ", ");
  return text === "" ? "Not used" : `Used by ${text}`;
}

// "2 lists and 1 template use it and will …"; a lone 1 uses it.
function consequence(order: CategoryOrder, what: string) {
  const text = users(order);
  if (text === "") return "Nothing uses it yet.";
  const verb =
    text.startsWith("1 ") && !text.includes(" and ") ? "uses" : "use";
  return `${text} ${verb} it and will ${what}.`;
}

function failure(error: Error | null, what: string) {
  if (!error) return undefined;
  return (
    refusalText(error, `${what} Try again in a few minutes.`) ??
    (notSaved(error)
      ? `${what} Check your connection and try again.`
      : error.message)
  );
}

// The name window of Save as and Rename.
function NameForm({
  initial,
  mutate,
  pending,
  error,
  order,
  onTaken,
  onOpenChange,
  input,
  limited,
}: {
  initial: string;
  mutate: (name: string, done: () => void) => void;
  pending: boolean;
  error: Error | null;
  order: CategoryOrder[];
  onTaken: (order: CategoryOrder) => void;
  onOpenChange: (open: boolean) => void;
  input: React.RefObject<HTMLInputElement | null>;
  limited: boolean;
}) {
  const [name, setName] = useState(initial);
  const online = useOnline();
  useEffect(() => {
    input.current?.select();
  }, [input]);
  const taken = error instanceof ApiRequestError && error.code === "name_taken";
  const same = order.find(
    (one) => one.name.toLowerCase() === name.trim().toLowerCase(),
  );
  const other = taken ? undefined : failure(error, "Not saved.");
  return (
    <form
      className="mt-4 flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (limited || name.trim() === "" || pending) return;
        mutate(name, () => {
          onOpenChange(false);
        });
      }}
    >
      {limited ? (
        <p className="font-semibold">
          {`You've reached the limit of ${String(categoryOrderLimits.perWorkspace)} saved orders. Delete some to make room.`}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <FormField
            label="Name"
            htmlFor="saved-order-name"
            error={taken ? error.message : undefined}
          >
            <input
              ref={input}
              id="saved-order-name"
              value={name}
              maxLength={categoryOrderLimits.name}
              readOnly={pending}
              aria-invalid={taken ? true : undefined}
              aria-describedby={taken ? "saved-order-name-error" : undefined}
              autoComplete="off"
              className={fieldControl}
              onChange={(event) => {
                setName(event.target.value);
              }}
            />
          </FormField>
          {taken && same && (
            <TextAction
              type="button"
              onClick={() => {
                onTaken(same);
              }}
            >
              Save over it instead
            </TextAction>
          )}
        </div>
      )}
      {other && <FormError>{other}</FormError>}
      <ActionRow
        cancel={
          <Button
            type="button"
            variant="outline"
            disabled={pending}
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Cancel
          </Button>
        }
        primary={
          <Button
            type="submit"
            busy={pending}
            disabled={!online || limited || name.trim() === ""}
          >
            Save
          </Button>
        }
      />
    </form>
  );
}

function SaveAsWindow({
  orders,
  onOpenChange,
  onTaken,
}: {
  orders: CategoryOrder[];
  onOpenChange: (open: boolean) => void;
  onTaken: (order: CategoryOrder) => void;
}) {
  const save = useSaveOrder();
  const input = useRef<HTMLInputElement>(null);
  // Made on the first Save and kept, so a retry sends the same ID.
  const id = useRef<string>(undefined);
  return (
    <FormWindow
      open
      onOpenChange={onOpenChange}
      title="Save current order as"
      initialFocus={() => input.current}
      finalFocus={() => true}
      picking={false}
    >
      <NameForm
        initial=""
        pending={save.isPending}
        error={save.error}
        order={orders}
        onTaken={onTaken}
        onOpenChange={onOpenChange}
        input={input}
        limited={orders.length >= categoryOrderLimits.perWorkspace}
        mutate={(name, done) => {
          id.current ??= uuidv7();
          save.mutate({ id: id.current, name }, { onSuccess: done });
        }}
      />
    </FormWindow>
  );
}

function RenameWindow({
  order,
  orders,
  onOpenChange,
}: {
  order: CategoryOrder;
  orders: CategoryOrder[];
  onOpenChange: (open: boolean) => void;
}) {
  const rename = useRenameOrder();
  const input = useRef<HTMLInputElement>(null);
  return (
    <FormWindow
      open
      onOpenChange={onOpenChange}
      title="Rename"
      initialFocus={() => input.current}
      finalFocus={() => true}
      picking={false}
    >
      <NameForm
        initial={order.name}
        pending={rename.isPending}
        error={rename.error}
        order={orders.filter((one) => one.id !== order.id)}
        onTaken={() => undefined}
        onOpenChange={onOpenChange}
        input={input}
        limited={false}
        mutate={(name, done) => {
          rename.mutate({ id: order.id, name }, { onSuccess: done });
        }}
      />
    </FormWindow>
  );
}

// The question before an order is overwritten or deleted; the hook's toast
// says a refusal, and the dialog stays open.
function AskWindow({
  order,
  kind,
  onOpenChange,
}: {
  order: CategoryOrder;
  kind: "over" | "delete";
  onOpenChange: (open: boolean) => void;
}) {
  const over = useOverwriteOrder();
  const remove = useDeleteOrder();
  const run = kind === "over" ? over : remove;
  const cancel = useRef<HTMLButtonElement>(null);
  const online = useOnline();
  return (
    <AlertDialog open busy={run.isPending} onOpenChange={onOpenChange}>
      <AlertDialogContent initialFocus={cancel}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {kind === "over"
              ? `Save over «${order.name}»?`
              : `Delete «${order.name}»?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {kind === "over"
              ? consequence(order, "change order now")
              : consequence(order, "go back to the current order")}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ActionRow
          cancel={
            <AlertDialogCancel ref={cancel} disabled={run.isPending}>
              Cancel
            </AlertDialogCancel>
          }
          primary={
            <Button
              variant={kind === "over" ? "default" : "destructive"}
              busy={run.isPending}
              disabled={!online}
              onClick={() => {
                const done = {
                  onSuccess: () => {
                    onOpenChange(false);
                  },
                };
                if (kind === "over") over.mutate(order.id, done);
                else remove.mutate(order.id, done);
              }}
            >
              {kind === "over" ? "Save over" : "Delete"}
            </Button>
          }
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}

function OrderRow({
  order,
  onDialog,
}: {
  order: CategoryOrder;
  onDialog: (dialog: Dialog) => void;
}) {
  const load = useLoadOrder();
  const online = useOnline();
  return (
    <div data-order={order.id} className="flex items-center gap-2 py-1">
      <span className="min-w-0 flex-1">
        <b className="block truncate">{order.name}</b>
        <small className="block text-muted-foreground">{usedBy(order)}</small>
      </span>
      <Button
        variant="outline"
        busy={load.isPending}
        disabled={!online}
        aria-label={`Load ${order.name}`}
        onClick={() => {
          load.mutate({ id: order.id, name: order.name });
        }}
      >
        Load
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`${order.name} actions`}
            />
          }
        >
          <MoreVertical aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem
            disabled={!online}
            onClick={() => {
              onDialog({ kind: "over", order });
            }}
          >
            Save current order over it
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!online}
            onClick={() => {
              onDialog({ kind: "rename", order });
            }}
          >
            Rename
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!online}
            onClick={() => {
              onDialog({ kind: "delete", order });
            }}
          >
            Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

export function SavedOrders() {
  const online = useOnline();
  const orders = useCategoryOrders().data ?? [];
  const [sheet, setSheet] = useState(false);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = (next: boolean) => {
    if (!next) setDialog(null);
  };
  const show = (next: Dialog) => {
    setSheet(false);
    setDialog(next);
  };
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setSheet(true);
        }}
      >
        <Bookmark aria-hidden="true" />
        Saved orders
      </Button>
      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent side="bottom" title="Saved orders">
          <div className="mt-3 flex min-h-0 flex-col gap-3">
            <div className="max-h-options overflow-y-auto">
              {orders.length === 0 && (
                <p className="text-muted-foreground">
                  No saved orders yet. Save the current order to reuse it.
                </p>
              )}
              {orders.map((order) => (
                <OrderRow key={order.id} order={order} onDialog={show} />
              ))}
            </div>
            <Button
              variant="outline"
              disabled={!online}
              onClick={() => {
                show({ kind: "saveAs" });
              }}
            >
              <Bookmark aria-hidden="true" />
              Save current order as…
            </Button>
          </div>
        </SheetContent>
      </Sheet>
      {dialog?.kind === "saveAs" && (
        <SaveAsWindow
          orders={orders}
          onOpenChange={close}
          onTaken={(order) => {
            setDialog({ kind: "over", order });
          }}
        />
      )}
      {dialog?.kind === "rename" && (
        <RenameWindow
          order={dialog.order}
          orders={orders}
          onOpenChange={close}
        />
      )}
      {(dialog?.kind === "over" || dialog?.kind === "delete") && (
        <AskWindow
          order={dialog.order}
          kind={dialog.kind}
          onOpenChange={close}
        />
      )}
    </>
  );
}
