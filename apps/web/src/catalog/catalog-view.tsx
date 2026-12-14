// Purpose: the catalog as a browsable tree: search, counts, expand and collapse.
// Logic: builds the tree, keeps which categories are open (separately while
// searching) and the search text in the history entry's memory, so Back finds
// them again, and handles the search's Escape and clear button.
// Exports: `CatalogView`, for the catalog page and the add-items browser.

import { ChevronsDownUp, ChevronsUpDown, Search, X } from "lucide-react";
import { useMemo, useRef, type ReactNode } from "react";
import type { CatalogProduct, CatalogResponse } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { useEntryState } from "../shell/use-entry-state.ts";
import { CatalogTree } from "./catalog-tree.tsx";
import { searchTree, type SearchNode } from "./search.ts";
import {
  allCategoryIds,
  buildCatalogTree,
  pluralize,
  type CatalogNode,
} from "./tree.ts";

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

interface ViewProps {
  catalog: CatalogResponse;
  // How a product's row is drawn, with the level of its list; the tree's own
  // row when missing.
  renderProduct?: (product: CatalogProduct, level: number) => ReactNode;
  // Shown at the right of the counts, before Expand all.
  aside?: ReactNode;
}

// Which categories are open lives in the history entry's memory
// (useEntryState), as sorted-by-use arrays, since it keeps JSON.
export function CatalogView({ catalog, renderProduct, aside }: ViewProps) {
  const nodes = useMemo(() => buildCatalogTree(catalog), [catalog]);
  const unitNames = useMemo(
    () => new Map(catalog.units.map((unit) => [unit.id, unit.name])),
    [catalog],
  );
  // Closing a category leaves its children in the set, so opening it again
  // restores what was open inside.
  const [openIds, setOpenIds] = useEntryState<string[]>("open", []);
  const open = useMemo(() => new Set(openIds), [openIds]);

  const [text, setText] = useEntryState("search", "");
  const input = useRef<HTMLInputElement>(null);
  const trimmed = text.trim();
  const result = useMemo(() => searchTree(nodes, trimmed), [nodes, trimmed]);
  // The search keeps its own open set, set by hand only until the text
  // changes (changeText): every change, clearing included, starts again from
  // the paths to the matches. The browsing set is not touched while searching.
  const [toggledIds, setToggledIds] = useEntryState<string[] | null>(
    "search-open",
    null,
  );
  const searchOpen = useMemo(
    () => result && (toggledIds ? new Set(toggledIds) : result.open),
    [result, toggledIds],
  );
  const shown = useMemo(() => result?.nodes.map(displayNode), [result]);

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
          aria-label="Search the catalog"
          placeholder="Search the catalog"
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
            aria-label="Clear search"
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
            ? pluralize(result.productCount, "product", "products")
            : `${pluralize(
                nodes.filter((node) => node.category.id !== "none").length,
                "category",
                "categories",
              )} · ${pluralize(catalog.products.length, "product", "products")}`}
        </p>
        <div className="flex items-center gap-2">
          {aside}
          {!result && (
            <>
              <Button
                variant="outline"
                aria-label="Expand all"
                title="Expand all"
                onClick={() => {
                  setOpenIds([...allCategoryIds(nodes)]);
                }}
              >
                <ChevronsUpDown aria-hidden="true" />
                <span className="hidden lg:inline">Expand all</span>
              </Button>
              <Button
                variant="outline"
                aria-label="Collapse all"
                title="Collapse all"
                onClick={() => {
                  setOpenIds([]);
                }}
              >
                <ChevronsDownUp aria-hidden="true" />
                <span className="hidden lg:inline">Collapse all</span>
              </Button>
            </>
          )}
        </div>
      </div>
      {shown?.length === 0 ? (
        <section className="rounded-surface bg-card p-4 text-card-foreground">
          {`No products match "${trimmed}"`}
        </section>
      ) : (
        <CatalogTree
          nodes={shown ?? nodes}
          open={searchOpen ?? open}
          onToggle={toggle}
          unitNames={unitNames}
          highlight={result ? trimmed : undefined}
          renderProduct={renderProduct}
        />
      )}
    </div>
  );
}
