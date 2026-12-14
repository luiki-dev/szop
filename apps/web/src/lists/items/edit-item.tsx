// Purpose: the Edit item form, in the form window.
// Logic: checks the fields, shows the category picker, saves or removes the
// item, and decides where the focus goes after closing.
// Exports: `EditItem`, for the list page.

import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import {
  itemLimits,
  type Catalog,
  type CatalogUnit,
  type ListItem,
  type UpdateItem,
} from "@szop/shared";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import {
  ProductFields,
  Field,
  fieldControl,
} from "../../catalog/product-fields.tsx";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";
import { useRemoveItem, useUpdateItem } from "../use-items.ts";
import { CategoryPicker } from "./category-picker.tsx";
import {
  itemFormSchema,
  toFormValues,
  type ItemFormValues,
} from "./item-form.ts";

// "Edit item" (ITM-6): a bottom sheet on a phone, a centered dialog from `lg`.
// No field takes the focus on opening, so the phone's keyboard stays down.
export function EditItem({
  listId,
  item,
  open,
  opener,
  ringOnClose,
  onOpenChange,
  onRemoved,
  units,
  catalog,
}: {
  listId: string;
  item: ListItem;
  open: boolean;
  opener: HTMLElement;
  ringOnClose: boolean;
  onOpenChange: (open: boolean) => void;
  onRemoved: (item: ListItem) => void;
  units: CatalogUnit[];
  catalog: Catalog;
}) {
  const desktop = useMediaQuery(desktopQuery);
  // The picker replaces the dialog's content on a desktop, so the heading
  // and ✕ of the edit form give way to its own.
  const [picking, setPicking] = useState(false);
  const removed = useRef(false);
  const form = (
    <EditForm
      listId={listId}
      item={item}
      onOpenChange={onOpenChange}
      onRemoved={(item) => {
        removed.current = true;
        onRemoved(item);
      }}
      units={units}
      catalog={catalog}
      desktop={desktop}
      picking={picking}
      setPicking={setPicking}
    />
  );
  // The focus goes back to the item, with its ring only when the item was
  // opened from the keyboard (#415); browsers show it after a field had focus.
  const refocus = () => {
    // A category change may move the item to another card and Remove takes it
    // away, both once the list has been redrawn: look the row up again, and
    // with none left take the add bar after the keyboard (no phone keyboard to
    // raise), else the page, so a tap never opens one.
    const row = removed.current
      ? null
      : opener.isConnected
        ? opener
        : document.querySelector<HTMLElement>(`[data-item-id="${item.id}"]`);
    const target =
      row ??
      document.querySelector<HTMLElement>(
        ringOnClose ? "[data-add-bar]" : "main",
      );
    // The item may hold the focus already, and focusing it again would keep
    // its ring as it is.
    target?.blur();
    target?.focus({ focusVisible: ringOnClose });
  };
  const finalFocus = () => {
    refocus();
    // The list is drawn again after this: a row that held the focus is gone.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) refocus();
    });
    // Stryker disable next-line BooleanLiteral: `true` lets Base UI move the focus itself; whether the ring shows is the browser's focus-visible rule, which jsdom lacks (E2E "ITM-6.1: closing Edit item gives the focus back to the item, with a ring only when it was opened from the keyboard (#415)")
    return false;
  };

  return (
    <FormWindow
      open={open}
      onOpenChange={onOpenChange}
      title="Edit item"
      finalFocus={finalFocus}
      picking={picking}
    >
      {form}
    </FormWindow>
  );
}

function EditForm({
  listId,
  item,
  onOpenChange,
  onRemoved,
  units,
  catalog,
  desktop,
  picking,
  setPicking,
}: {
  listId: string;
  item: ListItem;
  onOpenChange: (open: boolean) => void;
  onRemoved: (item: ListItem) => void;
  units: CatalogUnit[];
  catalog: Catalog;
  desktop: boolean;
  picking: boolean;
  setPicking: (picking: boolean) => void;
}) {
  const update = useUpdateItem(listId, item.id);
  const remove = useRemoveItem(listId, item.id);
  const form = useForm<ItemFormValues, unknown, UpdateItem>({
    resolver: zodResolver(itemFormSchema),
    defaultValues: toFormValues(item),
    mode: "onBlur",
  });
  const { register, handleSubmit, setValue, control } = form;
  const categoryId = useWatch({ control, name: "categoryId" });

  return (
    <>
      <form
        noValidate
        className={cn(
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "mt-3 flex flex-col gap-3",
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          desktop && picking && "hidden",
        )}
        onSubmit={(event) => {
          void handleSubmit((values) => {
            update.mutate(values);
            onOpenChange(false);
          })(event);
        }}
      >
        <ProductFields
          form={form}
          units={units}
          catalog={catalog}
          picking={picking}
          setPicking={setPicking}
        />
        <Field label="Note" htmlFor="edit-note">
          <textarea
            id="edit-note"
            {...register("note")}
            maxLength={itemLimits.note}
            rows={2}
            // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
            className={cn(fieldControl, "field-sizing-content py-2")}
          />
        </Field>
        <div className="mt-3">
          <ActionRow
            primary={<Button type="submit">Save</Button>}
            cancel={
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Cancel
              </Button>
            }
            side={
              <TextAction
                tone="destructive"
                onClick={() => {
                  remove.mutate();
                  onRemoved(item);
                  onOpenChange(false);
                }}
              >
                Remove item
              </TextAction>
            }
          />
        </div>
      </form>
      {picking && (
        <CategoryPicker
          catalog={catalog}
          value={categoryId}
          onPick={(id) => {
            setValue("categoryId", id);
            setPicking(false);
          }}
          onBack={() => {
            setPicking(false);
          }}
        />
      )}
    </>
  );
}
