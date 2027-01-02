// Purpose: the Add category and Edit category form, in the form window.
// Logic: Name (focused), Parent (Top level by default, or the category "Add
// subcategory" came from) and Icon, which shows the chosen picture or the
// default one of the chosen parent, and opens the grid in the window. The rules
// of the category tree are checked before sending, under Name or Parent (a name
// taken goes under Parent when the move alone causes it), as soon as a parent
// is picked and again on Save; the server's refusals of the same rules show in
// the same places, and a quota or a lost connection in the box above Save, with
// what was typed kept. A new category is created at the end of its level; an
// edit sends only what changed. While a save is on its way nothing closes the
// window. An edit offers Delete category at the left of the buttons, off
// offline: it asks the page, which closes this form and opens the delete
// dialog.
// Exports: `CategoryForm`, for the catalog page's category mode.

import { i18n } from "@lingui/core";
import { zodResolver } from "@hookform/resolvers/zod";
import { msg, t } from "@lingui/core/macro";
import { useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import {
  createCategorySchema,
  categoryIconSchema,
  createRefusal,
  moveRefusal,
  sameNameKey,
  subtreeOf,
  uuidv7,
  type CatalogCategory,
  type CatalogResponse,
  type CategoryIcon as IconName,
  type UpdateCategory,
} from "@szop/shared";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { CategoryIcon } from "@/components/ui/category-icon.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { ApiRequestError } from "../api/client.ts";
import { CategoryPicker } from "../lists/items/category-picker.tsx";
import { desktopQuery, useMediaQuery } from "../shell/use-media-query.ts";
import { useOnline } from "../shell/use-online.ts";
import { defaultIconOf } from "./category-icon.ts";
import { IconGrid } from "./icon-grid.tsx";
import { CategoryField, NameField, PickerField } from "./product-fields.tsx";
import { refusal } from "./product-form.tsx";
import { useSaveCategory } from "./use-categories.ts";
import { useCatalog } from "./use-catalog.ts";

type FormValues = {
  name: string;
  parentId: string | null;
  // The icon the user chose; null is the default.
  icon: IconName | null;
};

const messages = {
  inside_itself: msg`A category can't go inside itself or its subcategories.`,
  too_deep: msg`Categories can be nested at most 5 levels deep.`,
} as const;

// The refusal of a taken name, with the stored name of the category in the way.
function nameTaken(
  categories: readonly CatalogCategory[],
  parentId: string | null,
  name: string,
  own: string | undefined,
) {
  const twin = categories.find(
    (c) =>
      c.id !== own &&
      c.parentId === parentId &&
      sameNameKey(c.name) === sameNameKey(name),
  );
  const parent = categories.find((c) => c.id === parentId);
  return parent
    ? t`${{ parent: parent.name }} already has a category named ${{ name: twin?.name ?? name }}.`
    : t`There is already a top-level category named ${{ name: twin?.name ?? name }}.`;
}

// The field a taken name is shown under: a move that keeps the name is refused
// under Parent.
const takenField = (category: CatalogCategory | undefined, name: string) =>
  category && sameNameKey(category.name) === sameNameKey(name)
    ? "parentId"
    : "name";

export function CategoryForm({
  category,
  parentId = null,
  onSaved,
  onOpenChange,
  onDelete,
  opener = null,
}: {
  // The category to edit; missing for Add category and Add subcategory.
  category?: CatalogCategory;
  // The parent a new category starts with.
  parentId?: string | null;
  onSaved: (category: CatalogCategory) => void;
  onOpenChange: (open: boolean) => void;
  // Asks to delete the category being edited; the page closes this form and
  // opens the delete dialog.
  onDelete: () => void;
  // What the user pressed to open the form, where the focus goes back to.
  opener?: HTMLElement | null;
}) {
  const desktop = useMediaQuery(desktopQuery);
  const catalog = useCatalog().data as CatalogResponse;
  const { categories } = catalog;
  const save = useSaveCategory();
  const online = useOnline();
  const [picking, setPicking] = useState<"parent" | "icon" | null>(null);
  const [refused, setRefused] = useState<string>();
  // A second try after a lost answer sends the same ID, so it makes one category.
  const id = useRef(uuidv7());
  const start = category ? category.parentId : parentId;

  const schema = useMemo(
    () =>
      z
        .object({
          name: createCategorySchema.shape.name,
          parentId: z.string().nullable(),
          icon: categoryIconSchema.nullable(),
        })
        .superRefine((values, ctx) => {
          const why = category
            ? moveRefusal(category.id, values.parentId, values.name, categories)
            : createRefusal(values.parentId, values.name, categories);
          if (!why) return;
          ctx.addIssue({
            code: "custom",
            path: [
              why === "name_taken"
                ? takenField(category, values.name)
                : "parentId",
            ],
            message:
              why === "name_taken"
                ? nameTaken(
                    categories,
                    values.parentId,
                    values.name,
                    category?.id,
                  )
                : i18n._(messages[why]),
          });
        }),
    [categories, category],
  );
  const form = useForm<FormValues, unknown, z.output<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: category?.name ?? "",
      parentId: start,
      icon: category?.icon ?? null,
    },
    mode: "onBlur",
  });
  const { register, handleSubmit, setValue, setError, trigger, control } = form;
  const { errors, dirtyFields } = form.formState;
  const name = register("name");
  const chosen = useWatch({ control, name: "parentId" });
  const parent = categories.find((c) => c.id === chosen);
  const icon = useWatch({ control, name: "icon" });
  const startingIcon = category?.startingIcon;
  const defaultIcon = defaultIconOf(
    { parentId: chosen, startingIcon },
    categories,
  );
  const defaultHint =
    category && startingIcon
      ? t`The starting icon of “${{ name: category.name }}”`
      : parent
        ? t`Same as “${{ parent: parent.name }}”`
        : t`Neutral`;

  const send = async (values: FormValues) => {
    setRefused(undefined);
    try {
      let answer = category;
      if (!category) {
        const { icon: chosenIcon, ...rest } = values;
        answer = await save.mutateAsync({
          create: {
            id: id.current,
            ...rest,
            ...(chosenIcon && { icon: chosenIcon }),
          },
        });
      } else {
        const changes: UpdateCategory = {};
        if (values.name !== category.name) changes.name = values.name;
        if (values.parentId !== category.parentId)
          changes.parentId = values.parentId;
        if (values.icon !== (category.icon ?? null)) changes.icon = values.icon;
        if (Object.keys(changes).length > 0)
          answer = await save.mutateAsync({ id: category.id, changes });
        else {
          onOpenChange(false);
          return;
        }
      }
      onSaved(answer);
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === "name_taken")
        setError(takenField(category, values.name), {
          type: "server",
          message: error.message,
        });
      else if (
        error instanceof ApiRequestError &&
        (error.code === "too_deep" || error.code === "inside_itself")
      )
        setError("parentId", { type: "server", message: error.message });
      else setRefused(refusal(error));
    }
  };

  // The focus goes back to what opened the form while it is there, else the
  // page. The list is drawn again after the form closes, so it is tried again.
  const refocus = () => {
    const target =
      (opener?.isConnected ? opener : null) ??
      document.querySelector<HTMLElement>("main");
    target?.focus();
  };
  const finalFocus = () => {
    refocus();
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) refocus();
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
      title={category ? t`Edit category` : t`Add category`}
      initialFocus={() => document.getElementById("category-name")}
      finalFocus={finalFocus}
      picking={picking !== null}
      // Twelve icons in a row need the width of the column.
      wide={picking === "icon"}
    >
      <form
        noValidate
        className={cn(
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "mt-3 flex flex-col gap-3",
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          desktop && picking !== null && "hidden",
        )}
        onSubmit={(event) => {
          void handleSubmit(send)(event);
        }}
      >
        <NameField
          id="category-name"
          registration={{
            ...name,
            // Name has the focus from the start: an error on leaving it
            // untouched would move Cancel away from under the press.
            onBlur: (event) =>
              dirtyFields.name ? name.onBlur(event) : Promise.resolve(),
          }}
          error={errors.name?.message}
        />
        <CategoryField
          id="category-parent"
          label={t`Parent`}
          empty={t`Top level`}
          optional={false}
          category={parent}
          categories={categories}
          picking={picking === "parent"}
          error={errors.parentId?.message}
          onOpen={() => {
            setPicking("parent");
          }}
        />
        <PickerField
          id="category-icon"
          label={t`Icon`}
          picking={picking === "icon"}
          onOpen={() => {
            setPicking("icon");
          }}
        >
          <span className="flex items-center gap-2">
            <CategoryIcon icon={icon ?? defaultIcon} />
            {icon ? t`Chosen` : t`Default`}
          </span>
        </PickerField>
        <div className="mt-3 flex flex-col gap-3">
          {refused && <FormError>{refused}</FormError>}
          <ActionRow
            side={
              category && (
                <TextAction
                  tone="destructive"
                  disabled={!online || save.isPending}
                  onClick={onDelete}
                >
                  {t`Delete category`}
                </TextAction>
              )
            }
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
          />
        </div>
      </form>
      {picking === "icon" && (
        <IconGrid
          value={icon}
          defaultIcon={defaultIcon}
          defaultHint={defaultHint}
          onPick={(picked) => {
            setValue("icon", picked);
            setPicking(null);
          }}
          onBack={() => {
            setPicking(null);
          }}
        />
      )}
      {picking === "parent" && (
        <CategoryPicker
          catalog={catalog}
          value={chosen}
          topLevel
          disabledIds={category && subtreeOf(category.id, categories)}
          onPick={(picked) => {
            setValue("parentId", picked);
            setPicking(null);
            // The name is checked with the parent once it has something.
            void trigger(
              form.getValues("name") ? ["parentId", "name"] : "parentId",
            );
          }}
          onBack={() => {
            setPicking(null);
          }}
        />
      )}
    </FormWindow>
  );
}
