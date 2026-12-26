// Purpose: the Categories order dialog: picks the saved order of one list, one
// template or several lists.
// Logic: radios for "Current order" and the saved orders by name, the pick
// that is in force marked (none, for lists that differ, and Apply waits for a
// pick). Apply sends one owner through its own update and many lists in one
// batch; many lists get the toast "Categories order set for N lists". The
// dialog stays open after a failure (the toast says it). After an Apply
// it closes when the sorted data is read again, or that read fails, and until
// then cannot be closed. Offline, Apply is disabled.
// Exports: `CategoriesOrderDialog`, for the list's and template's ⋮ menus and
// the lists page's selection.

import { useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { RadioGroup } from "@/components/ui/radio-group.tsx";
import {
  useAssignOrder,
  useCategoryOrders,
} from "../catalog/use-category-orders.ts";
import { showNotice } from "../shell/toasts.tsx";
import { useOnline } from "../shell/use-online.ts";

const current = "current";

function OrderForm({
  assign,
  owners,
  pick,
  onOpenChange,
  onApplied,
}: {
  assign: ReturnType<typeof useAssignOrder>;
  owners: string[];
  pick: string | null | undefined;
  onOpenChange: (open: boolean) => void;
  onApplied?: (() => void) | undefined;
}) {
  const orders = useCategoryOrders();
  const online = useOnline();
  const [chosen, setChosen] = useState<string | null | undefined>(pick);
  const value = chosen === undefined ? null : (chosen ?? current);

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="max-h-options overflow-y-auto">
        <RadioGroup
          label={t`Categories order`}
          value={value}
          disabled={assign.isPending}
          onValueChange={(next) => {
            setChosen(next === current ? null : next);
          }}
          options={[
            { value: current, label: t`Current order` },
            ...(orders.data ?? []).map((order) => ({
              value: order.id,
              label: order.name,
            })),
          ]}
        />
      </div>
      <ActionRow
        cancel={
          <Button
            type="button"
            variant="outline"
            disabled={assign.isPending}
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t`Cancel`}
          </Button>
        }
        primary={
          <Button
            busy={assign.isPending}
            disabled={!online || chosen === undefined}
            onClick={() => {
              assign.mutate(
                { owners, orderId: chosen ?? null },
                {
                  onSuccess: () => {
                    onOpenChange(false);
                    onApplied?.();
                    if (owners.length > 1)
                      showNotice(
                        plural(owners.length, {
                          one: "Categories order set for # list",
                          other: "Categories order set for # lists",
                        }),
                      );
                  },
                },
              );
            }}
          >
            {t`Apply`}
          </Button>
        }
      />
    </div>
  );
}

// `owners`: list IDs, or one `template/<id>` key. `pick`: the saved order's
// ID, null for the current order, undefined when the owners differ.
export function CategoriesOrderDialog({
  owners,
  pick,
  open,
  onOpenChange,
  onApplied,
}: {
  owners: string[];
  pick: string | null | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // After an Apply that the server took, for a selection to end.
  onApplied?: (() => void) | undefined;
}) {
  // Here and not in the form: the window's own ways to close wait for it too.
  const assign = useAssignOrder();
  return (
    <FormWindow
      open={open}
      onOpenChange={(next) => {
        if (next || !assign.isPending) onOpenChange(next);
      }}
      title={
        owners.length > 1
          ? plural(owners.length, {
              one: "Categories order for # list",
              other: "Categories order for # lists",
            })
          : t`Categories order`
      }
      finalFocus={() => true}
      picking={false}
    >
      {open && (
        <OrderForm
          assign={assign}
          owners={owners}
          pick={pick}
          onOpenChange={onOpenChange}
          onApplied={onApplied}
        />
      )}
    </FormWindow>
  );
}
