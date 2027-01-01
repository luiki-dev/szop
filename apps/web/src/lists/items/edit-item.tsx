// Purpose: the form that edits an item, in the item's window.
// Logic: checks the fields, steps the quantity by the unit's step, counts the
// line's total, shows the category picker, offers "Update catalog price"
// (it writes the price and unit to the product of the same name, and its tick
// belongs to the one product it was given for), saves or removes the item. The
// product is one of my catalog's, also on somebody else's list: the unit goes to
// it by name, and on a list in another currency the box is off and says why.
// A field I changed keeps my text; the others follow the item as others change
// it (SYN-1.5). Save sends only the fields that differ from the item as it is
// now (SYN-2.1), and nothing when none does. A save without a unit or a note
// closes the window at once; one with either waits for the answer, Save busy
// and Cancel off. The form stays open when a unit or category deleted
// meanwhile refuses it (404), saying which at its field and, for a category,
// emptying it and reading the categories again (mine, or with the shared
// list); and when the note is another by now (409), showing the two versions
// over it (SYN-2.2). An item gone by then is told to the window. After any other
// failure of a save it waited for, the form keeps what was typed and a toast
// says why.
// Offline, Save and Remove item are disabled.
// Exports: `EditForm`, for item-window.tsx.

import { zodResolver } from "@hookform/resolvers/zod";
import { t } from "@lingui/core/macro";
import { useQueryClient } from "@tanstack/react-query";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import { flushSync } from "react-dom";
import { useForm, useWatch } from "react-hook-form";
import {
  itemLimits,
  lineTotal,
  parseAmount,
  stepOf,
  type Catalog,
  type CatalogResponse,
  type CurrencyCode,
  type ListWithItems,
  type ListItem,
  type UpdateItem,
} from "@szop/shared";
import {
  formatAmountInput,
  formatPrice,
  formatQuantity,
} from "../../i18n/format.ts";
import { ApiRequestError } from "../../api/client.ts";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import {
  FieldRow,
  FormField,
  fieldControl,
} from "@/components/ui/form-field.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import {
  CategoryField,
  labelOption,
  NameField,
  PriceField,
  UnitField,
} from "../../catalog/product-fields.tsx";
import { findProduct, useSaveProduct } from "../../catalog/use-products.ts";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";
import { showFailed, showNotSaved } from "../../shell/toasts.tsx";
import { useOnline } from "../../shell/use-online.ts";
import type { NoteDraft } from "../note-draft.ts";
import { TwoVersions } from "../two-versions.tsx";
import { useRemoveItem, useUpdateItem } from "../use-items.ts";
import { useReadList } from "../use-lists.ts";
import { CategoryPicker } from "./category-picker.tsx";
import {
  itemFormSchema,
  toFormValues,
  type ItemFormValues,
} from "./item-form.ts";
import { intoCatalog } from "./onto-list.ts";

// 48 px tall (NFR-2.3) inside the 48 px box: the negative margin lets the
// button cover the box's 2 px border.
const stepper =
  // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS; the 48 px height is checked in E2E "ITM-6.1: Quantity is as tall as the other fields (#413)"
  "-my-0.5 h-12 w-12 shrink-0 outline-none focus-visible:ring-3 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-40 inline-flex items-center justify-center";

// A value set by my own click: like one typed, another's does not replace it.
const mine = { shouldDirty: true };

const codeOf = (error: unknown) =>
  error instanceof ApiRequestError ? error.code : undefined;

// A save with a unit or a note can be refused for it, so the window waits for
// the answer; any other closes it at once.
const waits = (sent: UpdateItem) => Boolean(sent.unitId) || "note" in sent;

function withoutNote(sent: UpdateItem): UpdateItem {
  const rest = { ...sent };
  delete rest.note;
  delete rest.noteBase;
  return rest;
}

// "Edit item" (ITM-6), in item-window.tsx.
export function EditForm({
  listId,
  item,
  note,
  waiting,
  setWaiting,
  onGone,
  onClose,
  onRemoved,
  catalog,
  own,
  currency,
  picking,
  setPicking,
}: {
  listId: string;
  // As it is on the list now.
  item: ListItem;
  note: NoteDraft;
  waiting: boolean;
  setWaiting: (waiting: boolean) => void;
  // A refused save found the item removed.
  onGone: () => void;
  onClose: () => void;
  onRemoved: () => void;
  catalog: Pick<Catalog, "categories" | "units">;
  own: CatalogResponse | undefined;
  currency: CurrencyCode;
  picking: boolean;
  setPicking: (picking: boolean) => void;
}) {
  const { units } = catalog;
  const desktop = useMediaQuery(desktopQuery);
  const online = useOnline();
  // What the window says itself, when a save keeps it open.
  const update = useUpdateItem(
    listId,
    item.id,
    (error, sent) =>
      waits(sent) &&
      (["note_changed", "not_found"].includes(codeOf(error) ?? "") ||
        (Boolean(sent.unitId) &&
          ["unit_not_found", "category_not_found"].includes(
            codeOf(error) ?? "",
          ))),
  );
  const readList = useReadList(listId);
  // What the refused save sent, and the note on the list now.
  const [conflict, setConflict] = useState<{
    theirs: string;
    sent: UpdateItem;
    values: UpdateItem;
  } | null>(null);
  const queryClient = useQueryClient();
  // The name of the unit a save found deleted; the item keeps it as its label.
  const [deletedUnit, setDeletedUnit] = useState<string | null>(null);
  const [categoryDeleted, setCategoryDeleted] = useState(false);
  const remove = useRemoveItem(listId, item.id);
  const form = useForm<ItemFormValues, unknown, UpdateItem>({
    resolver: zodResolver(itemFormSchema),
    // The item as it is now, in the fields I did not change (SYN-1.5).
    values: toFormValues(item),
    resetOptions: {
      keepDirtyValues: true,
      keepErrors: true,
      keepIsSubmitted: true,
      keepTouched: true,
    },
    mode: "onBlur",
  });
  const { register, handleSubmit, setValue, control, formState } = form;
  const { errors } = formState;
  const [nameText, quantityText, unitId, priceText, categoryId] = useWatch({
    control,
    name: ["name", "quantity", "unitId", "price", "categoryId"],
  });
  const [tickedId, setTickedId] = useState<string | null>(null);
  const category = catalog.categories.find((c) => c.id === categoryId);

  const quantity = parseAmount(quantityText, 3);
  const price = parseAmount(priceText, 2);
  const current = quantity.ok ? quantity.value : undefined;
  // The unit picked: none for "No unit" and for the kept label.
  const pickedUnit = unitId === "" || unitId === labelOption ? null : unitId;
  const unitStep = stepOf(pickedUnit, units);
  const canIncrease =
    current !== undefined &&
    (current ?? 0) + unitStep <= itemLimits.quantity.max;
  // An empty (null) or unreadable (undefined) quantity has nothing to lower.
  const canDecrease = current !== undefined && (current ?? 0) - unitStep > 0;
  const step = (by: number) => {
    setValue("quantity", formatAmountInput((current ?? 0) + by, 3), mine);
  };
  // My catalog's product the name in the form stands for, and what Save would
  // write to it. Compared as numbers: 1.5 and 1.50 are the same; an unreadable
  // price counts as no change, and nothing crosses currencies.
  const product = own && findProduct(own, nameText);
  const saveProduct = useSaveProduct(product?.id);
  const sameCurrency = own?.currency === currency;
  // A unit of the list as mine of the same name, or none.
  const myUnit = (id: string | null) =>
    own
      ? intoCatalog({ categoryId: null, unitId: id, price: null }, own, {
          catalog: { categories: catalog.categories, units },
          currency,
        }).unitId
      : null;
  const newUnit = myUnit(pickedUnit);
  const differs =
    product !== undefined &&
    sameCurrency &&
    price.ok &&
    (price.value !== product.price || newUnit !== product.unitId);
  // Back to the catalog's values, or another product: the box unticks.
  if (tickedId !== null && !(differs && product.id === tickedId))
    setTickedId(null);
  const ticked = tickedId !== null;
  // The box's line, both sides in my units.
  const unitName = (id: string | null) =>
    own?.units.find((u) => u.id === id)?.name;
  const priceLine = (cents: number | null, id: string | null) => {
    const name = unitName(id);
    const text = cents === null ? t`no price` : formatPrice(cents, currency);
    return name === undefined ? text : `${text} / ${name}`;
  };
  // Empty (a no-break space) without both numbers: "1.00 = 1.00" says nothing.
  const total =
    quantity.ok && quantity.value !== null && price.ok && price.value !== null
      ? `${formatQuantity(quantity.value)} × ${formatPrice(price.value, currency)} = ${formatPrice(
          // A price that is there always has a total; the fallback only satisfies the type.
          lineTotal({ price: price.value, quantity: quantity.value }) ??
            price.value,
          currency,
        )}`
      : "\u00a0";

  // A shared list brings its owner's categories; mine are my catalog's.
  const readCategories = () => {
    const theirs = queryClient.getQueryData<Partial<ListWithItems>>([
      "lists",
      listId,
    ])?.catalog;
    void queryClient.invalidateQueries({
      queryKey: theirs ? ["lists", listId] : ["catalog"],
    });
  };
  // The catalog price goes only once the item's own save has succeeded.
  const saveCatalogPrice = (values: UpdateItem) => {
    if (!ticked || !differs) return;
    // mutateAsync, not mutate's onError: the form is closed by then and
    // TanStack Query would not call it.
    saveProduct
      .mutateAsync({
        id: product.id,
        changes: {
          price: values.price,
          // No key for the kept label, as for the item.
          unitId:
            values.unitId === undefined ? undefined : myUnit(values.unitId),
        },
      })
      .catch((error: unknown) => {
        showFailed(
          t`${{ name: product.name }}'s catalog price wasn't saved.`,
          error,
        );
      });
  };
  const close = (values: UpdateItem) => {
    saveCatalogPrice(values);
    onClose();
  };

  // Sends the changes; `values` is the form, for the catalog's price.
  const send = async (sent: UpdateItem, values: UpdateItem) => {
    if (Object.keys(sent).length === 0) {
      close(values);
      return;
    }
    // Optimistic and silent: a failure speaks through the toast
    // (visual-design.md, Feedback).
    if (!waits(sent)) {
      const saved = update.mutateAsync(sent);
      onClose();
      saved.then(
        () => {
          saveCatalogPrice(values);
        },
        (error: unknown) => {
          if (codeOf(error) === "category_not_found") readCategories();
        },
      );
      return;
    }
    // One with either waits, Save busy: a unit or category deleted meanwhile
    // refuses it (404), another's note does too (409), and the form stays, as
    // it does after any failure. An item gone meanwhile turns the window into
    // one that says so, and a level lowered meanwhile leaves the note to the
    // shopper's.
    setWaiting(true);
    try {
      await update.mutateAsync(sent);
    } catch (error: unknown) {
      setWaiting(false);
      // One message at a time: the last refusal's.
      setCategoryDeleted(false);
      const code = codeOf(error);
      if (code === "note_changed") {
        try {
          const list = await readList();
          const now = list.items.find((one) => one.id === item.id);
          if (now) {
            setConflict({ theirs: now.note ?? "", sent, values });
            return;
          }
          onGone();
        } catch (failed) {
          setConflict(null);
          showNotSaved(item.name, failed);
        }
        return;
      }
      setConflict(null);
      if (code === "unit_not_found") {
        // The server keeps the deleted unit's name as the label.
        const name = units.find((unit) => unit.id === sent.unitId)?.name;
        // The label's option is drawn first, or the select could not take it.
        flushSync(() => {
          setDeletedUnit(name ?? "");
        });
        setValue("unitId", name ? labelOption : "", mine);
      } else if (code === "category_not_found") {
        setCategoryDeleted(true);
        setValue("categoryId", null, mine);
        readCategories();
      } else if (code === "not_found") {
        onGone();
      }
      return;
    }
    setWaiting(false);
    close(values);
  };

  const save = async (values: UpdateItem) => {
    // The kept label sends no unit: the key goes, or the optimistic item would
    // get an undefined unit.
    if (values.unitId === undefined) delete values.unitId;
    const before: Record<string, unknown> = itemFormSchema.parse(
      toFormValues(item),
    );
    const changes: UpdateItem = Object.fromEntries(
      Object.entries(values).filter(
        ([field, value]) => value !== before[field],
      ),
    );
    await send(
      note.changed
        ? { ...changes, note: note.text.trim() || null, noteBase: note.base }
        : changes,
      values,
    );
  };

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
          void handleSubmit(async (values) => {
            await save(values);
          })(event);
        }}
      >
        <NameField
          id="edit-name"
          registration={register("name")}
          error={errors.name?.message}
        />
        <FieldRow>
          <FormField
            label={t`Quantity`}
            htmlFor="edit-quantity"
            optional
            error={errors.quantity?.message}
          >
            <div className="flex rounded-control border-2 border-input bg-card focus-within:ring-3 focus-within:ring-ring">
              <button
                type="button"
                aria-label={t`Decrease quantity`}
                className={stepper}
                disabled={!canDecrease}
                onClick={() => {
                  step(-unitStep);
                }}
              >
                <Minus aria-hidden="true" />
              </button>
              <input
                id="edit-quantity"
                {...register("quantity")}
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={!!errors.quantity}
                aria-describedby={
                  errors.quantity ? "edit-quantity-error" : undefined
                }
                onKeyDown={(event) => {
                  const by = { ArrowUp: unitStep, ArrowDown: -unitStep }[
                    event.key
                  ];
                  if (by === undefined) return;
                  event.preventDefault();
                  // Stryker disable next-line EqualityOperator: `by` is the step or its negative, never 0
                  if (by > 0 ? canIncrease : canDecrease) step(by);
                }}
                className="min-h-11 min-w-0 flex-1 border-x-2 border-input bg-transparent px-1 text-center outline-none aria-invalid:border-destructive"
              />
              <button
                type="button"
                aria-label={t`Increase quantity`}
                className={stepper}
                disabled={!canIncrease}
                onClick={() => {
                  step(unitStep);
                }}
              >
                <Plus aria-hidden="true" />
              </button>
            </div>
          </FormField>
          <UnitField
            id="edit-unit"
            registration={register("unitId", {
              onChange: () => {
                setDeletedUnit(null);
              },
            })}
            units={units}
            label={deletedUnit || item.unitLabel}
            error={
              deletedUnit !== null
                ? t`This unit was deleted. Pick another or save without one.`
                : undefined
            }
          />
        </FieldRow>
        <PriceField
          id="edit-price"
          currency={currency}
          registration={register("price")}
          error={errors.price?.message}
        >
          {/* The line is always there, empty or with the price's error in its
              place, so the form keeps its height. */}
          {!errors.price && (
            <p className="mt-1 text-sm text-muted-foreground">{total}</p>
          )}
        </PriceField>
        {product && (
          <Checkbox
            checked={ticked}
            onCheckedChange={(on) => {
              setTickedId(on ? product.id : null);
            }}
            disabled={!differs}
            label={t`Update catalog price`}
            hint={
              // A no-break space keeps the box two lines tall.
              !sameCurrency
                ? t`List currency different to the catalog`
                : !price.ok
                  ? "\u00a0"
                  : differs
                    ? `${priceLine(product.price, product.unitId)} → ${priceLine(price.value, newUnit)}`
                    : t`Same as in the catalog`
            }
          />
        )}
        <CategoryField
          id="edit-category"
          category={category}
          categories={catalog.categories}
          picking={picking}
          error={
            categoryDeleted
              ? t`This category was deleted. Pick another or save without one.`
              : undefined
          }
          onOpen={() => {
            setPicking(true);
          }}
        />
        <FormField label={t`Note`} htmlFor="edit-note" optional>
          <textarea
            id="edit-note"
            value={note.text}
            onChange={(event) => {
              note.write(event.target.value);
            }}
            maxLength={itemLimits.note}
            rows={2}
            // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
            className={cn(fieldControl, "field-sizing-content py-2")}
          />
        </FormField>
        <div className="mt-3">
          <ActionRow
            primary={
              <Button
                type="submit"
                busy={waiting}
                disabled={!online}
                blocked={Object.keys(errors).length > 0}
              >
                {t`Save`}
              </Button>
            }
            cancel={
              <Button
                type="button"
                variant="outline"
                disabled={waiting}
                onClick={onClose}
              >
                {t`Cancel`}
              </Button>
            }
            side={
              <TextAction
                tone="destructive"
                disabled={!online}
                onClick={() => {
                  remove.mutate();
                  onRemoved();
                  onClose();
                }}
              >
                {t`Remove item`}
              </TextAction>
            }
          />
        </div>
      </form>
      {conflict && (
        <TwoVersions
          theirs={conflict.theirs}
          mine={conflict.sent.note ?? ""}
          maxLength={itemLimits.note}
          busy={waiting}
          keepOff={Object.keys(withoutNote(conflict.sent)).length > 0}
          onKeep={() => {
            void send(withoutNote(conflict.sent), conflict.values);
          }}
          onSave={(text) => {
            note.write(text);
            void send(
              {
                ...conflict.sent,
                note: text.trim() || null,
                noteBase: conflict.theirs || null,
              },
              conflict.values,
            );
          }}
          onBack={(text) => {
            note.write(text);
            setConflict(null);
          }}
        />
      )}
      {picking && (
        <CategoryPicker
          catalog={catalog}
          value={categoryId}
          onPick={(id) => {
            setValue("categoryId", id, mine);
            setCategoryDeleted(false);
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
