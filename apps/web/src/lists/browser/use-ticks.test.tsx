// What is tested: the ticks of the catalog browser (use-ticks.ts), through a
// hook rendered on its own: the order of ticks, the ticks that fall away and
// the batch's IDs.
//
// Cases:
// - ticks keep the order of ticking, an untick and a new tick goes last
// - a product that left the catalog loses its tick
// - a product whose name is taken (on the list, or in the haul) loses its tick
//   and shows what took it, "On the list" first
// - clear drops every tick
// - the batch holds each product's name, category, unit and price
// - the same ticks send the same IDs, a changed tick makes new ones
// - the IDs grow in the order of ticking
// - key changes with the set of ticks and with nothing else

import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CatalogResponse } from "@szop/shared";
import { smallCatalog } from "../../test/catalog.ts";
import type { ListItem } from "@szop/shared";
import { bananas, milk } from "../../test/items.ts";
import { useTicks } from "./use-ticks.ts";

const catalog = smallCatalog as unknown as CatalogResponse;
const product = (id: string) => {
  const found = catalog.products.find((p) => p.id === id);
  if (!found) throw new Error(id);
  return found;
};
const names = (ticks: { ticked: { name: string }[] }) =>
  ticks.ticked.map((p) => p.name);

describe("useTicks", () => {
  it("keeps the order of ticking: an untick and a new tick goes last", () => {
    const { result } = renderHook(() => useTicks(catalog, []));
    act(() => {
      result.current.toggle(product("p8"));
      result.current.toggle(product("p9"));
    });
    expect(names(result.current)).toEqual(["Bread", "Croissant"]);
    act(() => {
      result.current.toggle(product("p8"));
    });
    act(() => {
      result.current.toggle(product("p8"));
    });
    expect(names(result.current)).toEqual(["Croissant", "Bread"]);
  });

  it("drops a tick when its product leaves the catalog", () => {
    const { result, rerender } = renderHook(
      ({ current }) => useTicks(current, []),
      { initialProps: { current: catalog } },
    );
    act(() => {
      result.current.toggle(product("p8"));
      result.current.toggle(product("p9"));
    });
    rerender({
      current: {
        ...catalog,
        products: catalog.products.filter((p) => p.id !== "p8"),
      },
    });
    expect(names(result.current)).toEqual(["Croissant"]);
  });

  it("drops a tick when its name is taken, and says by what", () => {
    const { result, rerender } = renderHook(
      ({ items }) => useTicks(catalog, items),
      { initialProps: { items: [] as ListItem[] } },
    );
    act(() => {
      result.current.toggle(product("p3"));
      result.current.toggle(product("p8"));
    });
    rerender({
      items: [
        { ...milk, name: " MILK " },
        { ...bananas, name: "Bread", checkedAt: "2026-10-30T12:00:00.000Z" },
        { ...bananas, name: "milk", checkedAt: "2026-10-30T12:00:00.000Z" },
      ],
    });
    expect(result.current.ticked).toEqual([]);
    expect(result.current.takenBy(product("p3"))).toBe("On the list");
    expect(result.current.takenBy(product("p8"))).toBe("In the haul");
    expect(result.current.takenBy(product("p9"))).toBeUndefined();
  });

  it("clear drops every tick", () => {
    const { result } = renderHook(() => useTicks(catalog, []));
    act(() => {
      result.current.toggle(product("p8"));
      result.current.toggle(product("p1"));
    });
    act(() => {
      result.current.clear();
    });
    expect(result.current.ticked).toEqual([]);
    expect(result.current.isTicked(product("p8"))).toBe(false);
  });

  it("the batch holds name, category, unit and price", () => {
    const priced = {
      ...catalog,
      products: catalog.products.map((p) =>
        p.id === "p3" ? { ...p, price: 129 } : p,
      ),
    };
    const { result } = renderHook(() => useTicks(priced, []));
    act(() => {
      result.current.toggle({ ...product("p3"), price: 129 });
    });
    expect(result.current.items()).toMatchObject([
      { name: "Milk", categoryId: "c2", unitId: "u2", price: 129 },
    ]);
  });

  it("the same ticks send the same IDs and a changed tick new ones, growing in the order of ticking", () => {
    const { result } = renderHook(() => useTicks(catalog, []));
    act(() => {
      result.current.toggle(product("p8"));
      result.current.toggle(product("p9"));
    });
    const first = result.current.items().map((item) => item.id);
    expect(result.current.items().map((item) => item.id)).toEqual(first);
    expect((first[0] ?? "") < (first[1] ?? "")).toBe(true);
    act(() => {
      result.current.toggle(product("p9"));
    });
    const second = result.current.items().map((item) => item.id);
    expect(second).toHaveLength(1);
    expect(first).not.toContain(second[0]);
  });

  it("key is the set of ticks in their order", () => {
    const { result } = renderHook(() => useTicks(catalog, []));
    expect(result.current.key).toBe("");
    act(() => {
      result.current.toggle(product("p8"));
      result.current.toggle(product("p9"));
    });
    expect(result.current.key).toBe("p8,p9");
  });
});
