// Purpose: the add bar's offer to save a name the catalog lacks.
// Logic: the offer's text and its action, off while offline, and the product
// form it opens; a saved product's category, unit and price go to the item, if
// it is still on the list or in the haul.
// Exports: `SaveOffer` and `OfferForm`, for the add bar.

import { Trans } from "@lingui/react/macro";
import { t } from "@lingui/core/macro";
import { useQueryClient } from "@tanstack/react-query";
import type { CatalogResponse, ListWithItems, UpdateItem } from "@szop/shared";
import { TextAction } from "@/components/ui/text-action.tsx";
import { ProductForm } from "../../catalog/product-form.tsx";
import { useOnline } from "../../shell/use-online.ts";
import { useUpdateItem } from "../use-items.ts";
import { BarPanel } from "./bar-panel.tsx";
import { ontoList, type ListCatalog } from "./onto-list.ts";

// The offer to save the name just added (ITM-3.1). Like the question, the
// focus stays in the field, which the text is tied to with `textId`, and
// role="alert" announces it.
export function SaveOffer({
  name,
  textId,
  onSave,
  onClose,
}: {
  name: string;
  textId: string;
  onSave: (keyboard: boolean) => void;
  onClose: () => void;
}) {
  const online = useOnline();
  return (
    <BarPanel onClose={onClose}>
      <p id={textId} role="alert" className="inline">
        <Trans>
          <b>{name}</b> isn&apos;t in your catalog.
        </Trans>
      </p>{" "}
      <TextAction
        disabled={!online}
        onClick={(event) => {
          onSave(event.detail === 0);
        }}
      >
        {t`Save to catalog`}
      </TextAction>
    </BarPanel>
  );
}

// The product form over the page, for the offer. A saved product's category,
// unit and price, those filled in and as the list takes them, go to the item as
// one change, if it is still on the list or in the haul; what is empty leaves
// the item's own value alone. The item's name stays as typed.
export function OfferForm({
  listId,
  list,
  itemId,
  name,
  field,
  keyboard,
  onSaved,
  onClose,
}: {
  listId: string;
  list: ListCatalog;
  itemId: string;
  name: string;
  field: HTMLElement | null;
  keyboard: boolean;
  onSaved: () => void;
  onClose: () => void;
}) {
  const update = useUpdateItem(listId, itemId);
  const queryClient = useQueryClient();
  return (
    <ProductForm
      initialName={name}
      opener={field}
      ringOnClose={keyboard}
      onSaved={(product) => {
        onSaved();
        // From the cache at this moment: the bar may be gone by now.
        const items = queryClient.getQueryData<Partial<ListWithItems>>([
          "lists",
          listId,
        ])?.items;
        const own = queryClient.getQueryData<CatalogResponse>(["catalog"]);
        if (!own || !items?.some((item) => item.id === itemId)) return;
        const { categoryId, unitId, price } = ontoList(product, own, list);
        const changes: UpdateItem = {
          ...(categoryId !== null && { categoryId }),
          ...(unitId !== null && { unitId }),
          ...(price !== null && { price }),
        };
        if (Object.keys(changes).length > 0) update.mutate(changes);
      }}
      // It is mounted open, so the only change is its closing.
      onOpenChange={onClose}
    />
  );
}
