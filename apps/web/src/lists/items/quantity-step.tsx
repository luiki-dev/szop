// Purpose: the add bar's second step after an add: how much of it.
// Logic: saves the number once, on Done or on leaving the step; an empty field
// saves nothing, and what is not a number shows the edit form's message.
// Switching to another app or window is not leaving.
// Offline nothing is saved and the text stays.
// Exports: `QuantityStep` and `PickedItem`, the item it asks about, for the add
// bar.

import { t } from "@lingui/core/macro";
import { useId, useRef, useState } from "react";
import type { ListItem } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { FormField } from "@/components/ui/form-field.tsx";
import { useOnline } from "../../shell/use-online.ts";
import { useUpdateItem } from "../use-items.ts";
import { endsComposition } from "./ends-composition.ts";
import { itemFormSchema } from "./item-form.ts";

export type PickedItem = Pick<ListItem, "id" | "name" | "unitId">;

// The second step after an add: the item is already on the list, and its
// quantity is a later change of it, sent after the add (one mutation scope per list).
export function QuantityStep({
  listId,
  item,
  unitName,
  onFocusChange,
  onDone,
}: {
  listId: string;
  item: PickedItem;
  unitName: string | undefined;
  onFocusChange: (focused: boolean) => void;
  onDone: () => void;
}) {
  const id = useId();
  const online = useOnline();
  const [text, setText] = useState("");
  const [error, setError] = useState<string>();
  const update = useUpdateItem(listId, item.id);
  // Leaving saves at once, but the step stays until the tap ends: an answer
  // given again in between is not sent again.
  const sent = useRef<number>(undefined);
  const save = (quantity: number | null) => {
    if (quantity === null || quantity === sent.current) return;
    sent.current = quantity;
    update.mutate({ quantity });
  };
  const described = [unitName && `${id}-unit`, error && `${id}-error`]
    .filter(Boolean)
    .join(" ");
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        const quantity = itemFormSchema.shape.quantity.safeParse(text);
        if (!quantity.success) {
          // Stryker disable next-line OptionalChaining: a failed parse always has an issue
          setError(quantity.error.issues[0]?.message);
          return;
        }
        save(quantity.data);
        onDone();
      }}
      onFocus={() => {
        onFocusChange(true);
      }}
      onBlur={(event) => {
        // Another app or window took the focus (ITM-2.9): the field gets it
        // back with its text.
        if (!document.hasFocus()) return;
        // From the field to Done and back is not leaving.
        if (event.currentTarget.contains(event.relatedTarget)) return;
        const quantity = itemFormSchema.shape.quantity.safeParse(text);
        // The gate no `disabled` can stop.
        if (online && quantity.success) save(quantity.data);
        onFocusChange(false);
      }}
    >
      <FormField
        label={t`Quantity of ${{ name: item.name }} (optional)`}
        htmlFor={id}
        error={error}
      >
        <div className="flex gap-2">
          <div className="flex h-12 min-w-0 flex-1 items-center rounded-control border-2 border-input bg-card focus-within:ring-3 focus-within:ring-ring has-aria-invalid:border-destructive">
            <input
              id={id}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setError(undefined);
              }}
              onKeyDown={(event) => {
                if (endsComposition(event)) event.preventDefault();
              }}
              autoFocus
              inputMode="decimal"
              autoComplete="off"
              aria-invalid={!!error}
              aria-describedby={described || undefined}
              className="h-full min-w-0 flex-1 bg-transparent px-3 outline-none"
            />
            {unitName && (
              <span
                id={`${id}-unit`}
                className="max-w-1/2 truncate pr-3 text-muted-foreground"
              >
                {unitName}
              </span>
            )}
          </div>
          <Button
            type="submit"
            disabled={!online}
            className="h-12 px-5"
            onMouseDown={(event) => {
              event.preventDefault();
            }}
          >
            {t`Done`}
          </Button>
        </div>
      </FormField>
    </form>
  );
}
