// Purpose: a category's row in the category mode.
// Logic: a handle, a button that opens or closes the category (when it has
// subcategories; one with none has no chevron and nothing to open) holding
// the name (wrapping) and the count pill, and, when the page gives it actions,
// the ⋮ menu: Edit and Add subcategory open the category form once the menu
// has closed, Delete opens the delete dialog the same way, Move up and Move
// down send the level's new order and leave the focus on ⋮ (greyed at the
// ends). Every item is off offline. The row is shaded while it is the one
// just saved. The drag handle comes from the level (a plain icon without
// one) and stands outside the button that opens the category.
// Exports: `CategoryRow`, for the catalog tree; `CategoryActions`, what the
// page does for a row.

import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronRight,
  GripVertical,
  MoreVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import type { CatalogCategory } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { cn } from "@/lib/utils.ts";
import { useOnline } from "../shell/use-online.ts";
import { pluralize, type CatalogNode } from "./tree.ts";
import { useReorderCategories } from "./use-categories.ts";

// `opener` is the ⋮ button, where the focus returns to after the form.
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
}) {
  const { category, depth } = node;
  const hasChildren = node.children.length > 0;
  const online = useOnline();
  const reorder = useReorderCategories(category.parentId);
  const index = siblings.findIndex((one) => one.category.id === category.id);
  const trigger = useRef<HTMLButtonElement>(null);
  // What the closed menu does next, and whether a move is waiting to put the
  // focus back on ⋮ (the row changes place in the list).
  const pending = useRef<(() => void) | null>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) {
      moved.current = false;
      trigger.current?.focus();
    }
  }, [index]);
  const move = (by: -1 | 1) => {
    const ids = siblings.map((one) => one.category.id);
    ids.splice(index, 1);
    ids.splice(index + by, 0, category.id);
    moved.current = true;
    reorder.mutate(ids);
  };
  const label = `${category.name}, ${pluralize(node.productCount, "product", "products")}`;
  const handle = dragHandle ?? (
    <GripVertical
      aria-hidden="true"
      className="size-5 shrink-0 text-muted-foreground"
    />
  );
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
      <span className="min-w-0 flex-1 py-2 font-semibold wrap-break-word">
        {category.name}
      </span>
      <span
        aria-hidden="true"
        className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 text-sm font-semibold text-accent-foreground tabular-nums"
      >
        {node.productCount}
      </span>
    </>
  );
  const row = cn(
    "flex w-full items-center gap-2 text-left",
    actions ? "pr-1" : "pr-4",
    depth === 0 ? "min-h-14 rounded-surface" : "min-h-13 bg-muted",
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
        const next = pending.current;
        pending.current = null;
        // Taken here, so a move that left the row in its place does not
        // carry over to the next change of place.
        const wasMoved = moved.current;
        moved.current = false;
        if (next) next();
        else if (wasMoved) trigger.current?.focus();
      }}
    >
      <DropdownMenuTrigger
        render={
          <Button
            ref={trigger}
            variant="ghost"
            size="icon"
            aria-label={`${category.name} actions`}
            className="shrink-0"
          />
        }
      >
        <MoreVertical aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem
          disabled={!online}
          onClick={() => {
            pending.current = () => {
              actions.onEdit(category, trigger.current);
            };
          }}
        >
          <Pencil aria-hidden="true" />
          Edit
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!online}
          onClick={() => {
            pending.current = () => {
              actions.onAddSubcategory(category, trigger.current);
            };
          }}
        >
          <Plus aria-hidden="true" />
          Add subcategory
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={!online || index === 0}
          onClick={() => {
            move(-1);
          }}
        >
          <ArrowUp aria-hidden="true" />
          Move up
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={!online || index === siblings.length - 1}
          onClick={() => {
            move(1);
          }}
        >
          <ArrowDown aria-hidden="true" />
          Move down
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={!online}
          onClick={() => {
            pending.current = () => {
              actions.onDelete(category, trigger.current);
            };
          }}
        >
          <Trash2 aria-hidden="true" />
          Delete
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
  if (!hasChildren) {
    return (
      <div
        aria-label={label}
        role="group"
        data-category-id={category.id}
        className={row}
      >
        {handle}
        {chevron}
        {text}
        {menu}
      </div>
    );
  }
  return (
    <div data-category-id={category.id} className={row}>
      {handle}
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={isOpen ? panelId : undefined}
        aria-label={label}
        onClick={onToggle}
        className="flex min-h-13 min-w-0 flex-1 items-center gap-2 self-stretch text-left outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
      >
        {chevron}
        {text}
      </button>
      {menu}
    </div>
  );
}
