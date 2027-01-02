// Purpose: draws the catalog's categories and products as nested lists.
// Logic: the indent of each level, the buttons that open and close a category
// and show its icon (none for a category with nothing in it, which is only
// a stop of the arrows),
// a product's price and unit (a button when it opens the product, or the
// caller's own row), the highlight of what the search matched and, when the
// caller counts selected products, a pill of them on each category; in the
// category mode, rows with no products, each level sortable by dragging.
// Which categories are open is the view's state.
// Exports:
// - `CatalogTree`: the tree, for the catalog view.
// - `indentOf`: the indent class of a level, for a caller's own product row.
// - `Highlighted`: a name with the matched part marked, here and in the
//   category picker.

import { products, selectedText } from "../i18n/counts.ts";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Fragment, type ReactNode } from "react";
import type {
  CatalogCategory,
  CatalogProduct,
  CategoryIcon as IconName,
  CurrencyCode,
} from "@szop/shared";
import { CategoryIcon } from "@/components/ui/category-icon.tsx";
import { CountPill } from "@/components/ui/drag.tsx";
import { cn } from "@/lib/utils.ts";
import { iconAt, iconsOf } from "./category-icon.ts";
import { CategoryRow, type CategoryActions } from "./category-row.tsx";
import { findMatch } from "./search.ts";
import { SortableItem, SortableLevel } from "./sortable-level.tsx";
import { priceLabel, type CatalogNode } from "./tree.ts";

// 20 px per level, as classes: the CSP blocks a style attribute, so a
// computed padding cannot be set inline. The spec allows five levels of
// categories, so products reach one more; a deeper one stays at the last.
const indent = ["pl-4", "pl-9", "pl-14", "pl-19", "pl-24", "pl-29"] as const;
export const indentOf = (level: number) =>
  indent[Math.min(level, indent.length - 1)];

interface TreeProps {
  nodes: readonly CatalogNode[];
  // IDs of the open categories, and the toggle of one.
  open: ReadonlySet<string>;
  onToggle: (id: string) => void;
  // Unit names by ID, for the unit shown at the right of a product.
  unitNames: ReadonlyMap<string, string>;
  currency: CurrencyCode;
  // The search query, whose match in each name is highlighted.
  highlight?: string;
  // How a product's row is drawn, with the level of its list; it brings its
  // own <li>, indented by indentOf. The tree's own row when missing.
  renderProduct?: (
    product: CatalogProduct,
    level: number,
    highlight: string | undefined,
  ) => ReactNode;
  // Makes the tree's own row a button that opens the product.
  onOpenProduct?: (
    product: CatalogProduct,
    opener: HTMLElement,
    keyboard: boolean,
  ) => void;
  // The product shaded for a moment after it was saved.
  flashId?: string | undefined;
  // How many of a category's products are picked (the browser's ticks): a
  // pill beside the count of a closed category, and the count in the button's
  // name; an open one shows its ticks.
  selectedIn?: (node: CatalogNode) => number;
  // The category mode: rows of CategoryRow, subcategories only.
  categoryMode?: boolean;
  // The category mode's row menu, and the category shaded after it was saved.
  categoryActions?: CategoryActions | undefined;
  flashCategoryId?: string | undefined;
}

// A tree node has its ancestors above it, so the nodes hold all that an icon
// is inherited from.
const categoriesIn = (nodes: readonly CatalogNode[]): CatalogCategory[] =>
  nodes.flatMap((node) => [node.category, ...categoriesIn(node.children)]);

export function Highlighted({ text, query }: { text: string; query?: string }) {
  const match = query === undefined ? null : findMatch(text, query);
  if (!match) return text;
  return (
    <>
      {text.slice(0, match[0])}
      <mark className="bg-accent text-accent-foreground">
        {text.slice(match[0], match[1])}
      </mark>
      {text.slice(match[1])}
    </>
  );
}

function CategoryItem({
  node,
  open,
  onToggle,
  unitNames,
  currency,
  highlight,
  renderProduct,
  onOpenProduct,
  flashId,
  selectedIn,
  categoryMode,
  categoryActions,
  flashCategoryId,
  siblings,
  icons,
}: Omit<TreeProps, "nodes"> & {
  icons: ReadonlyMap<string, IconName>;
  node: CatalogNode;
  siblings: readonly CatalogNode[];
}) {
  const { category, depth } = node;
  const isOpen = open.has(category.id);
  const hasRows =
    (!categoryMode && node.products.length > 0) || node.children.length > 0;
  const panelId = `category-${category.id}`;
  const count = products(node.productCount);
  const selected = selectedIn?.(node) ?? 0;
  // The "No category" group is not a category.
  const icon = (
    <CategoryIcon
      {...iconAt(icons, category.id === "none" ? null : category.id)}
    />
  );

  const card = cn(depth === 0 && "overflow-hidden rounded-surface bg-card");
  const main = cn(
    // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
    "flex w-full items-center gap-2 pr-4 text-left outline-none",
    depth === 0 ? "min-h-14" : "min-h-13",
    indentOf(depth),
  );
  const chevron = !hasRows ? (
    <span aria-hidden="true" className="size-5 shrink-0" />
  ) : isOpen ? (
    <ChevronDown aria-hidden="true" className="size-5 shrink-0 text-link" />
  ) : (
    <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-link" />
  );
  const text = (
    <>
      {chevron}
      {icon}
      <span
        className={cn(
          "min-w-0 flex-1 py-2 font-semibold wrap-break-word",
          category.id === "none" && "italic",
        )}
      >
        <Highlighted text={category.name} query={highlight} />
      </span>
      {!isOpen && selected > 0 && (
        <span
          aria-hidden="true"
          className="shrink-0 rounded-full bg-primary px-2.5 py-0.5 text-sm font-semibold text-primary-foreground tabular-nums"
        >
          {selectedText(selected)}
        </span>
      )}
      <CountPill>{node.productCount}</CountPill>
    </>
  );
  const label = `${category.name}, ${count}${!isOpen && selected > 0 ? `, ${selectedText(selected)}` : ""}`;
  const row = (handle?: ReactNode) =>
    categoryMode ? (
      <CategoryRow
        node={node}
        isOpen={isOpen}
        panelId={panelId}
        indent={indentOf(depth)}
        onToggle={() => {
          onToggle(category.id);
        }}
        siblings={siblings}
        actions={categoryActions}
        flash={flashCategoryId === category.id}
        handle={handle}
        icon={icon}
      />
    ) : (
      <div
        data-row={category.id}
        className={cn(depth > 0 && "border-t border-border bg-muted")}
      >
        {hasRows ? (
          <button
            type="button"
            data-row-main
            aria-expanded={isOpen}
            aria-controls={isOpen ? panelId : undefined}
            aria-label={label}
            onClick={() => {
              onToggle(category.id);
            }}
            className={cn("pressable", main)}
          >
            {text}
          </button>
        ) : (
          // Nothing to open (APP-8.2), but the arrows still stop here.
          <div
            role="group"
            aria-label={label}
            tabIndex={-1}
            data-row-main
            className={cn("cursor-default", main)}
          >
            {text}
          </div>
        )}
      </div>
    );
  const item = (child: CatalogNode, siblings: readonly CatalogNode[]) => (
    <CategoryItem
      key={child.category.id}
      node={child}
      open={open}
      onToggle={onToggle}
      unitNames={unitNames}
      currency={currency}
      highlight={highlight}
      renderProduct={renderProduct}
      onOpenProduct={onOpenProduct}
      flashId={flashId}
      selectedIn={selectedIn}
      categoryMode={categoryMode}
      categoryActions={categoryActions}
      flashCategoryId={flashCategoryId}
      siblings={siblings}
      icons={icons}
    />
  );
  const children = node.children.map((child) => item(child, node.children));

  if (categoryMode) {
    return (
      <SortableItem node={node} className={card}>
        {(handle) => (
          <>
            {row(handle)}
            {isOpen && hasRows && (
              <SortableLevel
                parentId={category.id}
                parentName={category.name}
                nodes={node.children}
                indent={indentOf(depth + 1)}
                open={open}
                icons={icons}
              >
                {(shown) => (
                  <ul id={panelId}>
                    {shown.map((child) => item(child, shown))}
                  </ul>
                )}
              </SortableLevel>
            )}
          </>
        )}
      </SortableItem>
    );
  }
  return (
    <li data-rows={depth === 0 || undefined} className={card}>
      {row()}
      {isOpen && hasRows && (
        <ul id={panelId}>
          {node.products.map((product) => {
            if (renderProduct) {
              return (
                <Fragment key={product.id}>
                  {renderProduct(product, depth + 1, highlight)}
                </Fragment>
              );
            }
            const label = priceLabel(product, unitNames, currency);
            const row = cn(
              // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
              "flex min-h-12 w-full items-center gap-3 py-2 pr-4 text-left outline-none",
              onOpenProduct && "pressable",
              indentOf(depth + 1),
            );
            const content = (
              <>
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full bg-muted-foreground"
                />
                <span className="min-w-0 flex-1 wrap-break-word">
                  <Highlighted text={product.name} query={highlight} />
                </span>
                {label !== "" && (
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {label}
                  </span>
                )}
              </>
            );
            return (
              <li
                key={product.id}
                data-product-id={product.id}
                {...(onOpenProduct && { "data-row": product.id })}
                // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS
                className={cn(
                  "border-t border-border",
                  !onOpenProduct && row,
                  // The shade comes at once and fades out.
                  flashId === product.id
                    ? "bg-accent"
                    : "motion-safe:transition-shade motion-safe:duration-200",
                )}
              >
                {onOpenProduct ? (
                  <button
                    type="button"
                    data-row-main
                    // The spans would read as one word: "Milkl".
                    aria-label={
                      label === "" ? product.name : `${product.name}, ${label}`
                    }
                    className={row}
                    onClick={(event) => {
                      onOpenProduct(
                        product,
                        event.currentTarget,
                        event.detail === 0,
                      );
                    }}
                  >
                    {content}
                  </button>
                ) : (
                  content
                )}
              </li>
            );
          })}
          {children}
        </ul>
      )}
    </li>
  );
}

// The categories as nested lists, each opened by a disclosure button (the
// pattern, not an ARIA tree: the arrows are the whole app's, KEY-1.5). Top-level
// categories are cards; below them a tinted band sets category rows apart
// from product rows.
export function CatalogTree({
  nodes,
  open,
  onToggle,
  unitNames,
  currency,
  highlight,
  renderProduct,
  onOpenProduct,
  flashId,
  selectedIn,
  categoryMode,
  categoryActions,
  flashCategoryId,
}: TreeProps) {
  const icons = iconsOf(
    categoriesIn(nodes).filter((category) => category.id !== "none"),
  );
  const list = (level: readonly CatalogNode[]) => (
    <ul className="flex flex-col gap-3">
      {level.map((node) => (
        <CategoryItem
          key={node.category.id}
          node={node}
          open={open}
          onToggle={onToggle}
          unitNames={unitNames}
          currency={currency}
          highlight={highlight}
          renderProduct={renderProduct}
          onOpenProduct={onOpenProduct}
          flashId={flashId}
          selectedIn={selectedIn}
          categoryMode={categoryMode}
          categoryActions={categoryActions}
          flashCategoryId={flashCategoryId}
          siblings={level}
          icons={icons}
        />
      ))}
    </ul>
  );
  return categoryMode ? (
    <SortableLevel
      parentId={null}
      parentName={null}
      nodes={nodes}
      indent={indentOf(0)}
      open={open}
      icons={icons}
    >
      {list}
    </SortableLevel>
  ) : (
    list(nodes)
  );
}
