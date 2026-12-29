// Purpose: what a shopper, who may only write its note, has in the item's
// window.
// Logic: the item's facts stand as text and the note is a field.
// Save sends the note with the text it was written from, and nothing when it
// did not change; the window waits for the answer. A note changed meanwhile
// (409) shows the two versions (SYN-2.2); an item removed meanwhile is told to
// the window; after any other failure the window keeps the text and a toast says
// why. Offline, Save is disabled.
// Exports: `ItemNote`, for item-window.tsx.

import { t } from "@lingui/core/macro";
import { useState } from "react";
import {
  itemLimits,
  lineTotal,
  unitText,
  type Catalog,
  type CurrencyCode,
  type ListItem,
} from "@szop/shared";
import { ApiRequestError } from "../../api/client.ts";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { cn } from "@/lib/utils.ts";
import { formatPrice, formatQuantity } from "../../i18n/format.ts";
import { showNotSaved } from "../../shell/toasts.tsx";
import { useOnline } from "../../shell/use-online.ts";
import type { NoteDraft } from "../note-draft.ts";
import { TwoVersions } from "../two-versions.tsx";
import { useUpdateItem } from "../use-items.ts";
import { useReadList } from "../use-lists.ts";

const codeOf = (error: unknown) =>
  error instanceof ApiRequestError ? error.code : undefined;

export function ItemNote({
  listId,
  item,
  note,
  waiting,
  setWaiting,
  onGone,
  onClose,
  catalog,
  currency,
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
  catalog: Pick<Catalog, "categories" | "units">;
  currency: CurrencyCode;
}) {
  // The note on the list now, when it refused mine.
  const [theirs, setTheirs] = useState<string | null>(null);
  const online = useOnline();
  const update = useUpdateItem(listId, item.id, (error) =>
    ["note_changed", "not_found"].includes(codeOf(error) ?? ""),
  );
  const readList = useReadList(listId);

  const send = async (text: string, noteBase: string | null) => {
    setWaiting(true);
    try {
      await update.mutateAsync({ note: text.trim() || null, noteBase });
    } catch (error: unknown) {
      setWaiting(false);
      setTheirs(null);
      if (codeOf(error) === "note_changed") {
        try {
          const list = await readList();
          const now = list.items.find((one) => one.id === item.id);
          if (now) setTheirs(now.note ?? "");
          else onGone();
        } catch (failed) {
          showNotSaved(item.name, failed);
        }
      } else if (codeOf(error) === "not_found") {
        onGone();
      }
      return;
    }
    onClose();
  };

  const unitNames = new Map(catalog.units.map((unit) => [unit.id, unit.name]));
  const total = lineTotal(item);
  const facts = [
    item.quantity !== null &&
      [formatQuantity(item.quantity), unitText(item, unitNames)]
        .filter(Boolean)
        .join(" "),
    total !== null && formatPrice(total, currency),
    catalog.categories.find((category) => category.id === item.categoryId)
      ?.name,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <form
        className="mt-1 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (note.changed) void send(note.text, note.base);
          else onClose();
        }}
      >
        {facts && <p className="text-sm text-muted-foreground">{facts}</p>}
        <FormField label={t`Note`} htmlFor="item-note" optional>
          <textarea
            id="item-note"
            value={note.text}
            maxLength={itemLimits.note}
            rows={2}
            onChange={(event) => {
              note.write(event.target.value);
            }}
            className={cn(fieldControl, "field-sizing-content py-2")}
          />
        </FormField>
        <div className="mt-3">
          <ActionRow
            primary={
              <Button type="submit" busy={waiting} disabled={!online}>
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
          />
        </div>
      </form>
      {theirs !== null && (
        <TwoVersions
          theirs={theirs}
          mine={note.text.trim()}
          maxLength={itemLimits.note}
          busy={waiting}
          onKeep={onClose}
          onSave={(mine) => {
            note.write(mine);
            void send(mine, theirs || null);
          }}
          onBack={(mine) => {
            note.write(mine);
            setTheirs(null);
          }}
        />
      )}
    </>
  );
}
