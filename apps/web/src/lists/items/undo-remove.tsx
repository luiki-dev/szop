// Purpose: the toast that says an item was removed and offers Undo.
// Logic: shows the toast when it appears and closes it when it goes; Undo
// creates the item again. It draws nothing itself.
// Exports: `UndoRemove`, for the list page and the template page.

import { useEffect } from "react";
import { t } from "@lingui/core/macro";
import type { ListItem } from "@szop/shared";
import { toastManager } from "../../shell/toasts.tsx";
import { useRestoreItem } from "../use-items.ts";

// "Removed Bananas" with Undo, for 10 seconds (APP-3.1). The page renders it
// with the removed item's key, so a second removal replaces the toast. Undo
// is a create in the list's one mutation scope: it is sent after the delete.
export function UndoRemove({
  listId,
  item,
}: {
  listId: string;
  item: ListItem;
}) {
  const { mutate } = useRestoreItem(listId, item.id);
  useEffect(
    () => {
      const id = toastManager.add({
        description: t`Removed ${{ name: item.name }}`,
        actionProps: {
          children: t`Undo`,
          onClick: () => {
            mutate(item);
            toastManager.close(id);
          },
        },
      });
      return () => {
        toastManager.close(id);
      };
    },
    // Stryker disable next-line ArrayDeclaration: the page draws this with a key per removed item, so the item never changes under one toast
    [item, mutate],
  );
  return null;
}
