// Purpose: a category's row in the category mode.
// Logic: a handle, a button that opens or closes the category (when it has
// subcategories; one with none has no chevron and nothing to open) holding
// the category's icon, the name (wrapping) and the count pill, and, when the
// page gives it actions,
// the row's actions, for the ⋮ menu and the keyboard: Edit and Add subcategory
// open the category form, Delete opens the delete dialog, Move up and Move
// down send the level's new order (greyed at the ends). Each runs once the
// menu has closed and leaves the focus on ⋮ or, by the keyboard, on the row.
// Every item is off offline. The row is shaded while it is the one
// just saved. The drag handle comes from the level (a plain icon without
// one) and stands outside the button that opens the category.
// Exports: `CategoryRow`, for the catalog tree; `CategoryActions`, what the
// page does for a row.

import { products } from "../i18n/counts.ts";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { t } from "@lingui/core/macro";
import type { CatalogCategory } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { CountPill, DragGrip } from "@/components/ui/drag.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { cn } from "@/lib/utils.ts";
import { useRowActions, type RowAction } from "../keyboard/row-actions.tsx";
import { RowActionItems } from "../keyboard/row-menu.tsx";
import { useOnline } from "../shell/use-online.ts";
import { type CatalogNode } from "./tree.ts";
import { useReorderCategories } from "./use-categories.ts";

// `opener` is the ⋮ button or, by the keyboard, the row, where the focus returns to after the form.
export interface CategoryActions {
  onEdit: (category: CatalogCategory, opener: HTMLElement | null) => void;
  onAddSubcategory: (
    category: CatalogCategory,
    opener: HTMLElement | null,
  ) => void;
  onDelete: (category: CatalogCategory, opener: HTMLElement | null) => void;
}

export function CategoryRow({
  node,
  isOpen,
  panelId,
  indent,
  onToggle,
  siblings,
  actions,
  flash = false,
  handle: dragHandle,
  icon,
}: {
  node: CatalogNode;
  isOpen: boolean;
  panelId: string;
  // The level's indent class.
  indent: string | undefined;
  onToggle: () => void;
  // The category's level, in order, itself included.
  siblings: readonly CatalogNode[];
  actions?: CategoryActions | undefined;
  // The category just saved: shaded for a moment.
  flash?: boolean;
  // The level's drag handle.
  handle?: ReactNode;
  // The category's picture.
  icon?: ReactNode;
}) {
  const { category, depth } = node;
  const hasChildren = node.children.length > 0;
  const online = useOnline();
  const reorder = useReorderCategories(category.parentId);
  const index = siblings.findIndex((one) => one.category.id === category.id);
  const trigger = useRef<HTMLButtonElement>(null);
  // What the closed menu does next, and where a move puts the focus back (the
  // row changes place in the list).
  const chosen = useRef<RowAction | null>(null);
  const moved = useRef<HTMLElement | null>(null);
  useEffect(() => {
    moved.current?.focus();
    moved.current = null;
  }, [index]);
  const move = (by: -1 | 1, opener: HTMLElement) => {
    const ids = siblings.map((one) => one.category.id);
    ids.splice(index, 1);
    ids.splice(index + by, 0, category.id);
    moved.current = opener;
    reorder.mutate(ids, {
      // A move that left the row in its place does not take the focus later.
      onSettled: () => {
        moved.current = null;
      },
    });
  };
  const rowActions: RowAction[] = actions
    ? [
        {
          id: "rename",
          label: t`Edit`,
          icon: <Pencil aria-hidden="true" />,
          off: !online,
          run: (opener) => {
            actions.onEdit(category, opener);
          },
        },
        {
          id: "add-subcategory",
          label: t`Add subcategory`,
          icon: <Plus aria-hidden="true" />,
          off: !online,
          run: (opener) => {
            actions.onAddSubcategory(category, opener);
          },
        },
        {
          id: "move-up",
          label: t`Move up`,
          icon: <ArrowUp aria-hidden="true" />,
          off: !online || index === 0,
          apart: true,
          run: (opener) => {
            move(-1, opener);
          },
        },
        {
          id: "move-down",
          label: t`Move down`,
          icon: <ArrowDown aria-hidden="true" />,
          off: !online || index === siblings.length - 1,
          run: (opener) => {
            move(1, opener);
          },
        },
        {
          id: "delete",
          label: t`Delete`,
          icon: <Trash2 aria-hidden="true" />,
          off: !online,
          destructive: true,
          apart: true,
          run: (opener) => {
            actions.onDelete(category, opener);
          },
        },
      ]
    : [];
  useRowActions((rowId) => (rowId === category.id ? rowActions : undefined));
  const label = `${category.name}, ${products(node.productCount)}`;
  const handle = dragHandle ?? <DragGrip />;
  const chevron = hasChildren ? (
    isOpen ? (
      <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-link" />
    ) : (
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-link" />
    )
  ) : (
    <span aria-hidden="true" className="size-5 shrink-0" />
  );
  const text = (
    <>
      {icon}
      <span className="min-w-0 flex-1 py-2 font-semibold wrap-break-word">
        {category.name}
      </span>
      <CountPill>{node.productCount}</CountPill>
    </>
  );
  const row = cn(
    "flex w-full items-center gap-2 text-left",
    actions ? "pr-1" : "pr-4",
    depth === 0 ? "min-h-14" : "min-h-13 bg-muted",
    depth > 0 && "border-t border-border",
    indent,
    // The shade comes at once and fades out.
    flash
      ? "bg-accent"
      : "motion-safe:transition-shade motion-safe:duration-200",
  );
  const menu = actions && (
    <DropdownMenu
      onOpenChangeComplete={(open) => {
        if (open) return;
        if (trigger.current) chosen.current?.run(trigger.current);
        chosen.current = null;
      }}
    >
      <DropdownMenuTrigger
        render={
          <Button
            ref={trigger}
            variant="ghost"
            size="icon"
            aria-label={t`${{ name: category.name }} actions`}
            className="shrink-0"
          />
        }
      >
        <MoreVertical aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <RowActionItems
          actions={rowActions}
          opener={() => trigger.current}
          onChoose={(action) => {
            chosen.current = action;
          }}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const main =
    "flex min-h-13 min-w-0 flex-1 items-center gap-2 self-stretch text-left outline-none";
  return (
    <div data-category-id={category.id} data-row={category.id} className={row}>
      {handle}
      {hasChildren ? (
        <button
          type="button"
          aria-expanded={isOpen}
          aria-controls={isOpen ? panelId : undefined}
          aria-label={label}
          data-row-main
          onClick={onToggle}
          className={cn("pressable", main)}
        >
          {chevron}
          {text}
        </button>
      ) : (
        // Nothing to press, but the arrows stop here for the row's actions.
        <div
          role="group"
          aria-label={label}
          tabIndex={-1}
          data-row-main
          className={cn("cursor-default", main)}
        >
          {chevron}
          {text}
        </div>
      )}
      {menu}
    </div>
  );
}
