// Purpose: the Catalog page at /catalog: the default catalog, to read only.
// Logic: builds the tree, keeps which categories are open (separately while
// searching), and handles the search, Expand all and Collapse all, the loading
// state and a failed load.
// Exports: `CatalogPage` and `CatalogSkeleton`, its loading state; both for the
// routes.

import { ChevronsDownUp, ChevronsUpDown, Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { CatalogTree } from "./catalog-tree.tsx";
import { searchTree, type SearchNode } from "./search.ts";
import {
  allCategoryIds,
  buildCatalogTree,
  pluralize,
  type CatalogNode,
} from "./tree.ts";
import { useCatalog } from "./use-catalog.ts";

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

export function CatalogSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      {[0, 1, 2, 3, 4].map((card) => (
        <div
          key={card}
          data-testid="skeleton-card"
          className="h-14 rounded-surface bg-card motion-safe:animate-pulse"
        />
      ))}
    </div>
  );
}

// The Catalog page at /catalog: Szop's default catalog, read-only. The shell
// gives it its title. Which categories are open lives here and is not kept
// across visits.
export function CatalogPage() {
  const query = useCatalog();
  const catalog = query.data;
  const nodes = useMemo(
    // Stryker disable next-line ArrayDeclaration: the tree is read only once the catalog has loaded
    () => (catalog ? buildCatalogTree(catalog) : []),
    [catalog],
  );
  const unitNames = useMemo(
    () => new Map(catalog?.units.map((unit) => [unit.id, unit.name])),
    [catalog],
  );
  // Closing a category leaves its children in the set, so opening it again
  // restores what was open inside.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const trimmed = text.trim();
  const result = useMemo(() => searchTree(nodes, trimmed), [nodes, trimmed]);
  // The search keeps its own open set, set by hand only until the text
  // changes (changeText): every change, clearing included, starts again from
  // the paths to the matches. The browsing set is not touched while searching.
  const [searchToggled, setSearchToggled] =
    useState<ReadonlySet<string> | null>(null);
  const searchOpen = result && (searchToggled ?? result.open);
  const shown = useMemo(() => result?.nodes.map(displayNode), [result]);

  function changeText(value: string) {
    setText(value);
    setSearchToggled(null);
  }

  function toggle(id: string) {
    const flip = (previous: ReadonlySet<string>) => {
      const next = new Set(previous);
      if (!next.delete(id)) next.add(id);
      return next;
    };
    if (searchOpen) {
      setSearchToggled(flip(searchOpen));
    } else {
      setOpen(flip);
    }
  }

  if (query.isError) {
    return (
      <LoadError
        title="The catalog could not be loaded."
        message={query.error.message}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {catalog ? (
        <>
          <div role="search" className="relative">
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3 size-5 -translate-y-1/2 text-muted-foreground"
            />
            <input
              ref={input}
              type="search"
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
                : `${pluralize(nodes.length, "category", "categories")} · ${pluralize(catalog.products.length, "product", "products")}`}
            </p>
            {!result && (
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  aria-label="Expand all"
                  title="Expand all"
                  onClick={() => {
                    setOpen(allCategoryIds(nodes));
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
                    setOpen(new Set());
                  }}
                >
                  <ChevronsDownUp aria-hidden="true" />
                  <span className="hidden lg:inline">Collapse all</span>
                </Button>
              </div>
            )}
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
            />
          )}
        </>
      ) : (
        <Skeleton loading>
          <CatalogSkeleton />
        </Skeleton>
      )}
    </div>
  );
}
