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
import { plural, t } from "@lingui/core/macro";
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
import {
  ApiRequestError,
  notSaved,
  refusalText,
  withAdvice,
} from "../api/client.ts";
import { useOnline } from "../shell/use-online.ts";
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

function usedBy({ listCount: lists, templateCount: templates }: CategoryOrder) {
  if (lists === 0 && templates === 0) return t`Not used`;
  if (templates === 0)
    return t`Used by ${plural(lists, { one: "# list", other: "# lists" })}`;
  if (lists === 0)
    return t`Used by ${plural(templates, { one: "# template", other: "# templates" })}`;
  return t`Used by ${plural(lists, { one: "# list", other: "# lists" })}, ${plural(templates, { one: "# template", other: "# templates" })}`;
}

// What happens to the lists and templates that use the order. Each case is a
// whole sentence, since a language may change every word of it.
function consequence(
  { listCount: lists, templateCount: templates }: CategoryOrder,
  kind: "over" | "delete",
) {
  if (lists === 0 && templates === 0) return t`Nothing uses it yet.`;
  if (templates === 0)
    return kind === "over"
      ? plural(lists, {
          one: "# list uses it and will change order now.",
          other: "# lists use it and will change order now.",
        })
      : plural(lists, {
          one: "# list uses it and will go back to the current order.",
          other: "# lists use it and will go back to the current order.",
        });
  if (lists === 0)
    return kind === "over"
      ? plural(templates, {
          one: "# template uses it and will change order now.",
          other: "# templates use it and will change order now.",
        })
      : plural(templates, {
          one: "# template uses it and will go back to the current order.",
          other: "# templates use it and will go back to the current order.",
        });
  return kind === "over"
    ? t`${plural(lists, { one: "# list", other: "# lists" })} and ${plural(templates, { one: "# template", other: "# templates" })} use it and will change order now.`
    : t`${plural(lists, { one: "# list", other: "# lists" })} and ${plural(templates, { one: "# template", other: "# templates" })} use it and will go back to the current order.`;
}

function failure(error: Error | null, what: string) {
  if (!error) return undefined;
  return (
    refusalText(error, `${what} ${t`Try again in a few minutes.`}`) ??
    (notSaved(error) ? withAdvice(what, error) : error.message)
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
  const other = taken ? undefined : failure(error, t`Not saved.`);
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
          {t`You've reached the limit of ${{ limit: categoryOrderLimits.perWorkspace }} saved orders. Delete some to make room.`}
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <FormField
            label={t`Name`}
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
              {t`Save over it instead`}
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
            {t`Cancel`}
          </Button>
        }
        primary={
          <Button
            type="submit"
            busy={pending}
            disabled={!online || limited || name.trim() === ""}
          >
            {t`Save`}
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
      title={t`Save current order as`}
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
      title={t`Rename`}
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
              ? t`Save over «${{ name: order.name }}»?`
              : t`Delete «${{ name: order.name }}»?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {consequence(order, kind)}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <ActionRow
          cancel={
            <AlertDialogCancel ref={cancel} disabled={run.isPending}>
              {t`Cancel`}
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
              {kind === "over" ? t`Save over` : t`Delete`}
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
        aria-label={t`Load ${{ name: order.name }}`}
        onClick={() => {
          load.mutate({ id: order.id, name: order.name });
        }}
      >
        {t`Load`}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={t`${{ name: order.name }} actions`}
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
            {t`Save current order over it`}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!online}
            onClick={() => {
              onDialog({ kind: "rename", order });
            }}
          >
            {t`Rename`}
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={!online}
            onClick={() => {
              onDialog({ kind: "delete", order });
            }}
          >
            {t`Delete`}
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
        {t`Saved orders`}
      </Button>
      <Sheet open={sheet} onOpenChange={setSheet}>
        <SheetContent side="bottom" title={t`Saved orders`}>
          <div className="mt-3 flex min-h-0 flex-col gap-3">
            <div className="max-h-options overflow-y-auto">
              {orders.length === 0 && (
                <p className="text-muted-foreground">
                  {t`No saved orders yet. Save the current order to reuse it.`}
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
              {t`Save current order as…`}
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
