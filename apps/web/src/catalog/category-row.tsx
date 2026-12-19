// Purpose: a category's row in the category mode.
// Logic: a handle, the name (wrapping), the count pill and, when the
// category has subcategories, a button on the row that opens or closes it; a
// category with none has no chevron and nothing to open. The handle and the
// row's menu are not wired yet.
// Exports: `CategoryRow`, for the catalog tree.

import { ChevronDown, ChevronRight, GripVertical } from "lucide-react";
import { cn } from "@/lib/utils.ts";
import { pluralize, type CatalogNode } from "./tree.ts";

export function CategoryRow({
  node,
  isOpen,
  panelId,
  indent,
  onToggle,
}: {
  node: CatalogNode;
  isOpen: boolean;
  panelId: string;
  // The level's indent class.
  indent: string | undefined;
  onToggle: () => void;
}) {
  const { category, depth } = node;
  const hasChildren = node.children.length > 0;
  const content = (
    <>
      <GripVertical
        aria-hidden="true"
        className="size-5 shrink-0 text-muted-foreground"
      />
      {hasChildren ? (
        isOpen ? (
          <ChevronDown
            aria-hidden="true"
            className="size-5 shrink-0 text-link"
          />
        ) : (
          <ChevronRight
            aria-hidden="true"
            className="size-5 shrink-0 text-link"
          />
        )
      ) : (
        <span aria-hidden="true" className="size-5 shrink-0" />
      )}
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
    "flex w-full items-center gap-2 pr-4 text-left",
    depth === 0 ? "min-h-14 rounded-surface" : "min-h-13 bg-muted",
    depth > 0 && "border-t border-border",
    indent,
  );
  if (!hasChildren) {
    return (
      <div
        aria-label={`${category.name}, ${pluralize(node.productCount, "product", "products")}`}
        role="group"
        className={row}
      >
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      aria-controls={isOpen ? panelId : undefined}
      aria-label={`${category.name}, ${pluralize(node.productCount, "product", "products")}`}
      onClick={onToggle}
      className={cn(
        row,
        "outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
      )}
    >
      {content}
    </button>
  );
}
