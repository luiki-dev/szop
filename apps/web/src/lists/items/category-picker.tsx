// Purpose: picks an item's category from the catalog's tree.
// Logic: the search, which categories are open (those above the current one, or
// above a match), each category's icon, and the choice. It is a sheet on a
// phone and fills the edit dialog on a desktop. As a parent's picker
// (`topLevel`) it offers Top level first and greys the categories it is told
// to as "This category".
// Exports: `CategoryPicker`, for edit-item.tsx.

import { ArrowLeft, ChevronDown, ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { t } from "@lingui/core/macro";
import type {
  Catalog,
  CatalogCategory,
  CategoryIcon as Icon,
} from "@szop/shared";
import { CategoryIcon } from "@/components/ui/category-icon.tsx";
import { iconAt, iconsOf } from "../../catalog/category-icon.ts";
import { Highlighted } from "../../catalog/catalog-tree.tsx";
import { searchTree, type SearchNode } from "../../catalog/search.ts";
import { buildCatalogTree, type CatalogNode } from "../../catalog/tree.ts";
import { Button } from "@/components/ui/button.tsx";
import { Sheet, SheetContent } from "@/components/ui/sheet.tsx";
import { cn } from "@/lib/utils.ts";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";

// 20 px per level, as classes: the CSP blocks a style attribute.
const indent = ["pl-0", "pl-5", "pl-10", "pl-15", "pl-20", "pl-25"] as const;

interface Row {
  category: CatalogCategory;
  children: Row[];
}

const fromNode = (node: CatalogNode): Row => ({
  category: node.category,
  children: node.children.map(fromNode),
});
// A matching category with no match inside keeps its whole contents.
const fromSearch = (found: SearchNode): Row =>
  found.matched && found.children.length === 0
    ? fromNode(found.node)
    : {
        category: found.node.category,
        children: found.children.map(fromSearch),
      };

function Radio({
  checked,
  onPick,
  disabled = false,
  icon,
  children,
}: {
  checked: boolean;
  onPick: () => void;
  disabled?: boolean;
  // None for "No category" and "Top level".
  icon?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={disabled}
      onClick={onPick}
      className="flex min-h-13 min-w-0 flex-1 items-center gap-2 pressable pr-4 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset disabled:opacity-50"
    >
      {icon}
      <span
        className={cn(
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "min-w-0 flex-1 py-2 wrap-break-word",
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          checked && "font-bold text-primary",
        )}
      >
        {children}
      </span>
      {disabled ? (
        <span className="shrink-0 text-sm text-muted-foreground">
          {t`This category`}
        </span>
      ) : (
        <span
          aria-hidden="true"
          className="flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-muted-foreground"
        >
          {checked && <span className="size-3 rounded-full bg-primary" />}
        </span>
      )}
    </button>
  );
}

function RowItem({
  row,
  depth,
  value,
  open,
  onToggle,
  onPick,
  query,
  disabledIds,
  icons,
}: {
  icons: ReadonlyMap<string, Icon>;
  row: Row;
  depth: number;
  value: string | null;
  open: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onPick: (id: string | null) => void;
  query: string;
  disabledIds: ReadonlySet<string> | undefined;
}) {
  const { category } = row;
  const isOpen = open.has(category.id);
  const Chevron = isOpen ? ChevronDown : ChevronRight;
  // Stryker disable next-line ConditionalExpression: the open set holds only categories that have subcategories (browse: ancestors; search: paths to matches; by hand: the chevron)
  // Stryker disable next-line EqualityOperator: same: a category in the open set has subcategories
  const showChildren = isOpen && row.children.length > 0;
  return (
    <li>
      <div
        className={cn(
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          "flex border-t border-border first:border-t-0",
          // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
          depth > 0 && "bg-muted",
          indent[Math.min(depth, indent.length - 1)],
        )}
      >
        {row.children.length > 0 ? (
          <button
            type="button"
            aria-expanded={isOpen}
            aria-label={t`${{ name: category.name }}, subcategories`}
            onClick={() => {
              onToggle(category.id);
            }}
            className="flex h-13 w-11 shrink-0 items-center justify-center outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <Chevron aria-hidden="true" className="size-5 text-link" />
          </button>
        ) : (
          <span className="w-11 shrink-0" />
        )}
        <Radio
          icon={<CategoryIcon {...iconAt(icons, category.id)} />}
          checked={value === category.id}
          disabled={disabledIds?.has(category.id) ?? false}
          onPick={() => {
            onPick(category.id);
          }}
        >
          <Highlighted text={category.name} query={query} />
        </Radio>
      </div>
      {showChildren && (
        <ul>
          {row.children.map((child) => (
            <RowItem
              key={child.category.id}
              row={child}
              depth={depth + 1}
              value={value}
              open={open}
              onToggle={onToggle}
              onPick={onPick}
              query={query}
              disabledIds={disabledIds}
              icons={icons}
            />
          ))}
        </ul>
      )}
    </li>
  );
}

// The category tree as a radio group: the chevron opens a category's
// subcategories, the rest of the row picks it. A second Drawer over the edit
// sheet on a phone; on a desktop it takes the dialog's place, with ← back.
export function CategoryPicker({
  catalog,
  value,
  onPick,
  onBack,
  topLevel = false,
  disabledIds,
}: {
  catalog: Pick<Catalog, "categories" | "units">;
  value: string | null;
  onPick: (categoryId: string | null) => void;
  onBack: () => void;
  // The picker of a parent: "Top level" instead of "No category", and the
  // title "Parent".
  topLevel?: boolean;
  // Categories that cannot be picked.
  disabledIds?: ReadonlySet<string>;
}) {
  const title = topLevel ? t`Parent` : t`Category`;
  const desktop = useMediaQuery(desktopQuery);
  const tree = useMemo(
    // Stryker disable next-line ArrayDeclaration: the picker reads categories only, so any products give the same tree
    () => buildCatalogTree({ ...catalog, products: [] }),
    [catalog],
  );
  const icons = iconsOf(catalog.categories);
  const [text, setText] = useState("");
  const query = text;
  const result = useMemo(() => searchTree(tree, query), [tree, query]);
  const rows = result ? result.nodes.map(fromSearch) : tree.map(fromNode);

  // Browsing opens the current category's ancestors; a search opens the paths
  // to its matches until the user toggles by hand.
  const [browseOpen, setBrowseOpen] = useState<ReadonlySet<string>>(() => {
    const ids = new Set<string>();
    let at = catalog.categories.find((c) => c.id === value);
    while (at?.parentId) {
      ids.add(at.parentId);
      const parentId = at.parentId;
      at = catalog.categories.find((c) => c.id === parentId);
    }
    return ids;
  });
  const [searchOpen, setSearchOpen] = useState<ReadonlySet<string> | null>(
    null,
  );
  const open = result ? (searchOpen ?? result.open) : browseOpen;
  function toggle(id: string) {
    const flip = (set: ReadonlySet<string>) => {
      const next = new Set(set);
      if (!next.delete(id)) next.add(id);
      return next;
    };
    if (result) setSearchOpen(flip(open));
    else setBrowseOpen(flip);
  }

  const content = (
    <>
      {/* On a phone the sheet draws the title and ✕. */}
      {desktop && (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t`Back`}
            data-shortcut="back"
            onClick={onBack}
          >
            <ArrowLeft aria-hidden="true" />
          </Button>
          <h2 className="flex-1 text-lg font-bold">{title}</h2>
        </div>
      )}
      <input
        type="search"
        aria-label={t`Search categories`}
        placeholder={t`Search categories`}
        autoComplete="off"
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setSearchOpen(null);
        }}
        className="mt-3 min-h-12 w-full rounded-control border-2 border-input bg-card px-3 outline-none focus:ring-3 focus:ring-ring"
      />
      {/* Only the list scrolls, its thin bar inside the border (#417). */}
      <div
        role="radiogroup"
        aria-label={title}
        className="mt-3 flex min-h-0 flex-col"
      >
        <ul className="scrollbar-slim overflow-y-auto rounded-surface border border-border bg-card">
          <li className="flex border-b border-border">
            <span className="w-11 shrink-0" />
            <Radio
              checked={value === null}
              onPick={() => {
                onPick(null);
              }}
            >
              {topLevel ? t`Top level` : <em>{t`No category`}</em>}
            </Radio>
          </li>
          {rows.map((row) => (
            <RowItem
              key={row.category.id}
              row={row}
              depth={0}
              value={value}
              open={open}
              onToggle={toggle}
              onPick={onPick}
              query={query}
              disabledIds={disabledIds}
              icons={icons}
            />
          ))}
        </ul>
      </div>
    </>
  );

  if (desktop) return <div className="flex h-full flex-col">{content}</div>;
  return (
    <Sheet
      open
      onOpenChange={(next) => {
        // Stryker disable next-line ConditionalExpression: the sheet is always open, so it only ever asks to close and `true` behaves as `!next`
        if (!next) onBack();
      }}
    >
      <SheetContent title={title} side="bottom" className="h-sheet-tall">
        {content}
      </SheetContent>
    </Sheet>
  );
}
