// Purpose: the catalog as a browsable tree: search, counts, expand and
// collapse.
// Logic: builds the tree, keeps which categories are open (separately while
// searching) and the search text in the history entry's memory, so Back finds
// them again, handles the search's Escape and clear button, opens the
// categories of a product just saved (and clears a search that would hide
// it) and shades it for a moment, each time it is saved. A caller that
// selects products passes the count in each category and in all, which the
// tree and the counts line show. In the category mode it draws a
// CategoryMode instead, with its own open set, the row menu's actions and the
// category just saved, opened to and shaded; its tools row holds the Saved
// orders button.
// Exports: `CatalogView`, for the catalog page and the add-items browser.

import { products, selectedText } from "../i18n/counts.ts";
import { ChevronsDownUp, ChevronsUpDown, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { plural, t } from "@lingui/core/macro";
import type {
  CatalogCategory,
  CatalogProduct,
  CatalogResponse,
} from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { useEntryState } from "../shell/use-entry-state.ts";
import { CatalogTree } from "./catalog-tree.tsx";
import type { CategoryActions } from "./category-row.tsx";
import { SavedOrders } from "./saved-orders.tsx";
import { searchTree, type SearchNode } from "./search.ts";
import { allCategoryIds, buildCatalogTree, type CatalogNode } from "./tree.ts";
import { useOnline } from "../shell/use-online.ts";

// What the tree shows for a search node: only the matches inside it, with the
// count of what is shown. A matching category with no match inside shows its
// whole contents, which only matters once the user opens it.
function displayNode(found: SearchNode): CatalogNode {
  if (found.matched && found.products.length + found.children.length === 0) {
    return found.node;
  }
  return {
    ...found.node,
    products: found.products,
    children: found.children.map(displayNode),
    productCount: found.shownCount,
  };
}

function containsProduct(nodes: CatalogNode[], id: string): boolean {
  return nodes.some(
    (node) =>
      node.products.some((product) => product.id === id) ||
      containsProduct(node.children, id),
  );
}

function ExpandCollapse({
  onExpand,
  onCollapse,
}: {
  onExpand: () => void;
  onCollapse: () => void;
}) {
  return (
    <>
      <Button
        variant="outline"
        data-shortcut="expand-all"
        aria-label={t`Expand all`}
        title={t`Expand all`}
        onClick={onExpand}
      >
        <ChevronsUpDown aria-hidden="true" />
        <span className="hidden lg:inline">{t`Expand all`}</span>
      </Button>
      <Button
        variant="outline"
        data-shortcut="collapse-all"
        aria-label={t`Collapse all`}
        title={t`Collapse all`}
        onClick={onCollapse}
      >
        <ChevronsDownUp aria-hidden="true" />
        <span className="hidden lg:inline">{t`Collapse all`}</span>
      </Button>
    </>
  );
}

const noUnits: ReadonlyMap<string, string> = new Map();

// The category mode's body: the tools row and the categories alone. It keeps
// its own open set, from the catalog's at the start, so leaving the mode finds
// the catalog's open categories and search as they were.
function CategoryMode({
  nodes,
  initialOpen,
  catalog,
  actions,
  revealed,
}: {
  nodes: CatalogNode[];
  initialOpen: string[];
  catalog: CatalogResponse;
  actions: CategoryActions | undefined;
  revealed: CatalogCategory | undefined;
}) {
  const [openIds, setOpenIds] = useState(initialOpen);
  const open = useMemo(() => new Set(openIds), [openIds]);
  // A category just saved: its parents open, the page scrolls to it and it is
  // shaded for two seconds (the product flash's pattern, below).
  const [flash, setFlash] = useState<{ id: string }>();
  const [seen, setSeen] = useState(revealed);
  if (revealed !== seen) {
    setSeen(revealed);
    if (revealed) {
      const parents = new Map(
        catalog.categories.map((one) => [one.id, one.parentId]),
      );
      const ids: string[] = [];
      for (
        let at = parents.get(revealed.id) ?? null;
        at !== null;
        at = parents.get(at) ?? null
      )
        ids.push(at);
      setOpenIds((previous) => [...new Set([...previous, ...ids])]);
      setFlash({ id: revealed.id });
    }
  }
  useEffect(() => {
    if (!flash) return;
    const row = document.querySelector(`[data-category-id="${flash.id}"]`);
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- jsdom has no scrollIntoView
    row?.scrollIntoView?.({ block: "center" });
    const timer = setTimeout(() => {
      setFlash(undefined);
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [flash]);
  const categories = useMemo(
    () => nodes.filter((node) => node.category.id !== "none"),
    [nodes],
  );
  return (
    <div className="flex flex-col gap-3">
      {categories.length === 0 ? (
        <section className="flex flex-col gap-1 rounded-surface bg-card p-4 text-card-foreground">
          <p className="font-semibold">{t`No categories yet`}</p>
          <p className="text-muted-foreground">
            {t`Create categories in the order you walk through your store, and your lists will follow it.`}
          </p>
        </section>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2">
            <SavedOrders />
            <div className="flex items-center gap-2">
              <ExpandCollapse
                onExpand={() => {
                  setOpenIds([...allCategoryIds(categories)]);
                }}
                onCollapse={() => {
                  setOpenIds([]);
                }}
              />
            </div>
          </div>
          <CatalogTree
            nodes={categories}
            open={open}
            onToggle={(id) => {
              setOpenIds((previous) => {
                const next = new Set(previous);
                if (!next.delete(id)) next.add(id);
                return [...next];
              });
            }}
            unitNames={noUnits}
            currency={catalog.currency}
            categoryMode
            categoryActions={actions}
            flashCategoryId={flash?.id}
          />
        </>
      )}
    </div>
  );
}

interface ViewProps {
  // The category mode instead of the browsing view.
  categoryMode?: boolean;
  catalog: CatalogResponse;
  // How a product's row is drawn, with the level of its list; the tree's own
  // row when missing.
  renderProduct?: (
    product: CatalogProduct,
    level: number,
    highlight: string | undefined,
  ) => ReactNode;
  // Shown at the right of the counts, before Expand all.
  aside?: ReactNode;
  // Opens a product from its row (the tree's own row).
  onOpenProduct?: (
    product: CatalogProduct,
    opener: HTMLElement,
    keyboard: boolean,
  ) => void;
  // Offers "Add <search text>" when nothing matches the search.
  onAddNamed?: (name: string, opener: HTMLElement, keyboard: boolean) => void;
  // A product just saved: its categories open, the page scrolls to it and it
  // is shaded for about two seconds.
  revealed?: CatalogProduct | undefined;
  // The browser's ticks: how many of a category's products are picked, and
  // the total, which the counts line adds ("· 5 selected").
  selectedIn?: (node: CatalogNode) => number;
  selectedCount?: number;
  // The category mode's row menu, and the category just saved: its parents
  // open, the page scrolls to it and it is shaded for about two seconds.
  categoryActions?: CategoryActions;
  revealedCategory?: CatalogCategory | undefined;
}

// The shapes of what the page remembers.
const isText = (value: unknown): value is string => typeof value === "string";
const isIds = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isText);
const isIdsOrNull = (value: unknown): value is string[] | null =>
  value === null || isIds(value);

// Which categories are open lives in the history entry's memory
// (useEntryState), as plain arrays, since it keeps JSON.
export function CatalogView({
  categoryMode = false,
  catalog,
  renderProduct,
  aside,
  onOpenProduct,
  onAddNamed,
  revealed,
  selectedIn,
  selectedCount = 0,
  categoryActions,
  revealedCategory,
}: ViewProps) {
  const online = useOnline();
  const nodes = useMemo(() => buildCatalogTree(catalog), [catalog]);
  const unitNames = useMemo(
    () => new Map(catalog.units.map((unit) => [unit.id, unit.name])),
    [catalog],
  );
  // Closing a category leaves its children in the set, so opening it again
  // restores what was open inside.
  const [openIds, setOpenIds] = useEntryState<string[]>("open", [], isIds);
  const open = useMemo(() => new Set(openIds), [openIds]);

  const [text, setText] = useEntryState("search", "", isText);
  const input = useRef<HTMLInputElement>(null);
  const trimmed = text.trim();
  const result = useMemo(() => searchTree(nodes, trimmed), [nodes, trimmed]);
  // The search keeps its own open set, set by hand only until the text
  // changes (changeText): every change, clearing included, starts again from
  // the paths to the matches. The browsing set is not touched while searching.
  const [toggledIds, setToggledIds] = useEntryState<string[] | null>(
    "search-open",
    null,
    isIdsOrNull,
  );
  const searchOpen = useMemo(
    () => result && (toggledIds ? new Set(toggledIds) : result.open),
    [result, toggledIds],
  );
  const shown = useMemo(() => result?.nodes.map(displayNode), [result]);

  // A product just saved opens its categories and is shaded for two seconds;
  // set while drawing, as useEntryState does, since it answers a new prop. The
  // flash is an object, so saving the same product again starts it again.
  const [flash, setFlash] = useState<{ id: string }>();
  const [seen, setSeen] = useState(revealed);
  if (revealed !== seen) {
    setSeen(revealed);
    if (revealed) {
      const parents = new Map(
        catalog.categories.map((one) => [one.id, one.parentId]),
      );
      const ids: string[] = [];
      for (
        let at: string | null = revealed.categoryId ?? "none";
        at !== null;
        at = parents.get(at) ?? null
      )
        ids.push(at);
      setOpenIds((previous) => [...new Set([...previous, ...ids])]);
      // A search that does not show the product is cleared, or nothing would
      // say it was saved; one that shows it keeps its text, with the
      // product's categories open in it.
      if (shown && !containsProduct(shown, revealed.id)) {
        setText("");
        setToggledIds(null);
      } else if (searchOpen) {
        setToggledIds([...new Set([...searchOpen, ...ids])]);
      }
      setFlash({ id: revealed.id });
    }
  }
  const flashId = flash?.id;
  useEffect(() => {
    if (!flash) return;
    // The row exists once the categories are open.
    const row = document.querySelector(`[data-product-id="${flash.id}"]`);
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- jsdom has no scrollIntoView
    row?.scrollIntoView?.({ block: "center" });
    const timer = setTimeout(() => {
      setFlash(undefined);
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [flash]);

  function changeText(value: string) {
    setText(value);
    setToggledIds(null);
  }

  function toggle(id: string) {
    const flip = (previous: ReadonlySet<string>) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return [...next];
    };
    if (searchOpen) {
      setToggledIds(flip(searchOpen));
    } else {
      setOpenIds((previous) => flip(new Set(previous)));
    }
  }

  if (categoryMode)
    return (
      <CategoryMode
        nodes={nodes}
        initialOpen={openIds}
        catalog={catalog}
        actions={categoryActions}
        revealed={revealedCategory}
      />
    );

  return (
    <div className="flex flex-col gap-3">
      <div role="search" className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          ref={input}
          type="search"
          name="search"
          data-shortcut="search"
          aria-label={t`Search the catalog`}
          placeholder={t`Search the catalog`}
          value={text}
          onChange={(event) => {
            changeText(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Escape" && text !== "") {
              event.preventDefault();
              changeText("");
            }
          }}
          className="no-search-cancel min-h-12 w-full rounded-surface border border-input bg-card py-2 pr-12 pl-11 text-card-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-3 focus-visible:ring-ring"
        />
        {text !== "" && (
          <button
            type="button"
            aria-label={t`Clear search`}
            onClick={() => {
              changeText("");
              // Stryker disable next-line OptionalChaining: the ref is set while the clear button, which is rendered with the input, exists
              input.current?.focus();
            }}
            className="absolute top-1/2 right-0 flex size-12 -translate-y-1/2 items-center justify-center rounded-surface text-muted-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <p role="status" className="tabular-nums">
          {result
            ? products(result.productCount)
            : selectedCount > 0
              ? null
              : `${plural(
                  nodes.filter((node) => node.category.id !== "none").length,
                  { one: "# category", other: "# categories" },
                )} · ${products(catalog.products.length)}`}
          {selectedCount > 0 &&
            `${result ? " · " : ""}${selectedText(selectedCount)}`}
        </p>
        <div className="flex items-center gap-2">
          {aside}
          {!result && (
            <ExpandCollapse
              onExpand={() => {
                setOpenIds([...allCategoryIds(nodes)]);
              }}
              onCollapse={() => {
                setOpenIds([]);
              }}
            />
          )}
        </div>
      </div>
      {shown?.length === 0 ? (
        <section className="rounded-surface bg-card p-4 text-card-foreground">
          <div className="flex flex-col items-start gap-3">
            <p>{t`No products match "${trimmed}"`}</p>
            {onAddNamed && (
              <Button
                variant="outline"
                disabled={!online}
                onClick={(event) => {
                  onAddNamed(trimmed, event.currentTarget, event.detail === 0);
                }}
              >
                <Plus aria-hidden="true" />
                {t`Add "${trimmed}"`}
              </Button>
            )}
          </div>
        </section>
      ) : (
        <CatalogTree
          nodes={shown ?? nodes}
          open={searchOpen ?? open}
          onToggle={toggle}
          unitNames={unitNames}
          currency={catalog.currency}
          highlight={result ? trimmed : undefined}
          renderProduct={renderProduct}
          onOpenProduct={onOpenProduct}
          flashId={flashId}
          selectedIn={selectedIn}
        />
      )}
    </div>
  );
}
