// Purpose: the Add product and Edit product form, in the form window.
// Logic: Add product opens with the focus in Name, and a Name left as it opened
// is not checked before Save. Checks the fields, saves a new product or only
// what changed (every field after a failed save; a create whose answer differs
// from the form is followed by a change), removes a product, shows the category
// picker, and says why a save was refused: a taken name under the name, any
// other refusal above Save, with what was typed kept. While a save is on its
// way nothing closes the window, so a refusal is always seen, and when it
// closes the focus goes back to a row or the page, with the ring only when the
// form was opened from the keyboard.
// Exports: `ProductForm`, for the catalog page and the add bar's Save to
// catalog; `refusal`, the text of a refused save, for the category form too.

import { zodResolver } from "@hookform/resolvers/zod";
import { t } from "@lingui/core/macro";
import { useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  createProductSchema,
  productLimits,
  uuidv7,
  type CatalogProduct,
  type CatalogResponse,
  type UpdateProduct,
} from "@szop/shared";
import { formatAmountInput } from "../i18n/format.ts";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { amount } from "@/lib/amount-schema.ts";
import { cn } from "@/lib/utils.ts";
import { ApiRequestError, notSaved, refusalText } from "../api/client.ts";
import { CategoryPicker } from "../lists/items/category-picker.tsx";
import { desktopQuery, useMediaQuery } from "../shell/use-media-query.ts";
import {
  CategoryField,
  NameField,
  PriceField,
  UnitField,
} from "./product-fields.tsx";
import { useCatalog } from "./use-catalog.ts";
import { useRemoveProduct, useSaveProduct } from "./use-products.ts";
import { useOnline } from "../shell/use-online.ts";

// The fields' text, as in the item form: unitId is "" for "No unit".
const productFormSchema = z.object({
  name: createProductSchema.shape.name,
  unitId: z.string().transform((id) => (id === "" ? null : id)),
  price: amount(2, productLimits.price.min, productLimits.price.max),
  categoryId: z.string().nullable(),
});
type FormValues = z.input<typeof productFormSchema>;
type Values = z.output<typeof productFormSchema>;

export function refusal(error: unknown): string {
  return (
    refusalText(error, t`Not saved. Try again in a few minutes.`) ??
    (error instanceof Error && notSaved(error)
      ? t`Not saved. Check your connection and try again.`
      : String(error instanceof Error ? error.message : error))
  );
}

export function ProductForm({
  product,
  initialName = "",
  initialCategoryId = null,
  onSaved,
  onRemoved,
  onOpenChange,
  opener = null,
  ringOnClose = false,
}: {
  // The product to edit; missing for Add product.
  product?: CatalogProduct;
  initialName?: string;
  initialCategoryId?: string | null;
  onSaved: (product: CatalogProduct) => void;
  onRemoved?: (product: CatalogProduct) => void;
  onOpenChange: (open: boolean) => void;
  // What the user pressed to open the form, where the focus goes back to.
  opener?: HTMLElement | null;
  // The ring shows on the target only when the form was opened from the
  // keyboard (#415); browsers show it after a field had focus.
  ringOnClose?: boolean;
}) {
  const online = useOnline();
  const desktop = useMediaQuery(desktopQuery);
  const catalog = useCatalog().data as CatalogResponse;
  const save = useSaveProduct(product?.id);
  const remove = useRemoveProduct(product?.id);
  const [picking, setPicking] = useState(false);
  const [refused, setRefused] = useState<string>();
  // A second try after a lost answer sends the same ID, so it makes one product.
  const id = useRef(uuidv7());
  // Set by a failed save: the next one sends every field.
  const unsure = useRef(false);
  const savedId = useRef<string | undefined>(undefined);
  const removed = useRef(false);
  const form = useForm<FormValues, unknown, Values>({
    resolver: zodResolver(productFormSchema),
    defaultValues: {
      name: product?.name ?? initialName,
      unitId: product?.unitId ?? "",
      price: product?.price == null ? "" : formatAmountInput(product.price, 2),
      categoryId: product ? product.categoryId : initialCategoryId,
    },
    mode: "onBlur",
  });
  const { register, handleSubmit, setValue, setError, control, formState } =
    form;
  const { errors, dirtyFields } = formState;
  const nameField = register("name");
  const categoryId = useWatch({ control, name: "categoryId" });
  const category = catalog.categories.find((c) => c.id === categoryId);

  const send = async (values: Values) => {
    setRefused(undefined);
    try {
      // A repeated create answers what is stored, which may be an older try
      // than the form shows, so a difference is sent as a change.
      let answer = product;
      if (!product) {
        answer = await save.mutateAsync({
          create: { id: id.current, ...values },
        });
      }
      const base = answer as CatalogProduct;
      // On a create the answer is already what the server holds.
      const all = unsure.current && product !== undefined;
      const changes: UpdateProduct = {};
      if (all || values.name !== base.name) changes.name = values.name;
      if (all || values.categoryId !== base.categoryId)
        changes.categoryId = values.categoryId;
      if (all || values.unitId !== base.unitId) changes.unitId = values.unitId;
      if (all || values.price !== base.price) changes.price = values.price;
      if (Object.keys(changes).length > 0)
        answer = await save.mutateAsync({ id: base.id, changes });
      else if (product) {
        onOpenChange(false);
        return;
      }
      const saved = answer as CatalogProduct;
      savedId.current = saved.id;
      onSaved(saved);
      onOpenChange(false);
    } catch (error) {
      unsure.current = true;
      if (error instanceof ApiRequestError && error.code === "name_taken")
        setError("name", { type: "server", message: error.message });
      else setRefused(refusal(error));
    }
  };

  // The focus goes to the saved product's row, else the button or row that
  // opened the form while it is there, else the product's row; a removed
  // product leaves the page itself. The list is drawn again after the form
  // closes, so a row looked up too early is looked up once more.
  const refocus = () => {
    const rowOf = (rowId: string | undefined) =>
      rowId === undefined
        ? null
        : document.querySelector<HTMLElement>(
            `[data-product-id="${rowId}"] button`,
          );
    const target = removed.current
      ? null
      : (rowOf(savedId.current) ??
        (opener?.isConnected ? opener : null) ??
        rowOf(product?.id));
    const focused = target ?? document.querySelector<HTMLElement>("main");
    // It may hold the focus already, and focusing it again would keep its ring.
    focused?.blur();
    focused?.focus({ focusVisible: ringOnClose });
  };
  const finalFocus = () => {
    refocus();
    requestAnimationFrame(() => {
      const focused = document.activeElement;
      // React gives the focus back to a removed product's row while it is still drawn.
      if (focused === document.body || (removed.current && focused === opener))
        refocus();
    });
    return false;
  };

  return (
    <FormWindow
      open
      onOpenChange={(next) => {
        // Closing now would hide the refusal of a save still on its way.
        if (next || !save.isPending) onOpenChange(next);
      }}
      title={product ? t`Edit product` : t`Add product`}
      initialFocus={
        product ? undefined : () => document.getElementById("product-name")
      }
      finalFocus={finalFocus}
      picking={picking}
    >
      <form
        noValidate
        className={cn(
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "mt-3 flex flex-col gap-3",
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          desktop && picking && "hidden",
        )}
        onSubmit={(event) => {
          void handleSubmit(send)(event);
        }}
      >
        <NameField
          id="product-name"
          registration={{
            ...nameField,
            // Name has the focus from the start: an error on leaving it
            // untouched would move Cancel away from under the press.
            onBlur: (event) =>
              dirtyFields.name ? nameField.onBlur(event) : Promise.resolve(),
          }}
          error={errors.name?.message}
        />
        <CategoryField
          id="product-category"
          category={category}
          categories={catalog.categories}
          picking={picking}
          onOpen={() => {
            setPicking(true);
          }}
        />
        <div className="flex gap-3">
          <UnitField
            id="product-unit"
            registration={register("unitId")}
            units={catalog.units}
          />
          <PriceField
            id="product-price"
            currency={catalog.currency}
            registration={register("price")}
            error={errors.price?.message}
          />
        </div>
        <div className="mt-3 flex flex-col gap-3">
          {refused && <FormError>{refused}</FormError>}
          <ActionRow
            primary={
              <Button
                type="submit"
                busy={save.isPending}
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
                disabled={save.isPending}
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                {t`Cancel`}
              </Button>
            }
            side={
              product && (
                <TextAction
                  tone="destructive"
                  disabled={!online || save.isPending}
                  onClick={() => {
                    removed.current = true;
                    remove.mutate(product);
                    onRemoved?.(product);
                    onOpenChange(false);
                  }}
                >
                  {t`Remove product`}
                </TextAction>
              )
            }
          />
        </div>
      </form>
      {picking && (
        <CategoryPicker
          catalog={catalog}
          value={categoryId}
          onPick={(picked) => {
            setValue("categoryId", picked);
            setPicking(false);
          }}
          onBack={() => {
            setPicking(false);
          }}
        />
      )}
    </FormWindow>
  );
}
