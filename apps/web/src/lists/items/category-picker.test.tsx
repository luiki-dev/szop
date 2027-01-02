// What is tested: the category picker, on a phone and on a desktop.
//
// Cases:
// - CategoryPicker:
//   - ITM-6.1: on a phone it is a sheet with a Close button, on a desktop it
//     fills the dialog with a Back button
//   - ITM-6.1: on a desktop it is no sheet of its own
//   - ITM-6.1: No category comes first, and picking it clears the category
//   - ITM-6.1: the chevron opens subcategories without picking, the rest of the
//     row picks
//   - ITM-6.1: the current category is checked and its ancestors are open
//   - ITM-6.1: a category without subcategories has no chevron, the same left
//     offset
//   - ITM-6.1: searching keeps the matches with their ancestors, highlighted,
//     with Polish folding
//   - ITM-6.1: a matching category with nothing matching inside keeps all its
//     contents
//   - ITM-6.1: the chosen row is bold with a dot, the others are plain
//   - ITM-6.1: No category is the checked one when the item has none
//   - ITM-6.1: each level is indented one step more, from the top level out to
//     the deepest
//   - ITM-6.1: in a search, the chevron closes a path and a new search opens
//     its paths again
//   - ITM-6.1: spaces around a search are ignored, and spaces alone are no
//     search
//   - ITM-6.1: the picker follows a catalog that changes while it is open
//   - ITM-6.1: closing the phone's sheet goes back, and only closing does
//   - ITM-6.1: a matching category with matching subcategories shows only those
//   - CAT-1.3: with topLevel, Top level comes first and is the checked one for
//     no parent, and the group is named Parent
//   - CAT-1.3: disabledIds greys those categories as This category, and
//     picking one does nothing

import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Catalog } from "@szop/shared";
import { smallCatalog } from "../../test/catalog.ts";
import { stubMatchMedia } from "../../test/match-media.ts";
import { desktopQuery } from "../../shell/use-media-query.ts";
import { icons } from "../../test/icons.ts";
import { CategoryPicker } from "./category-picker.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

function setup(
  value: string | null = null,
  catalog: Catalog = smallCatalog,
  desktop = true,
) {
  stubMatchMedia({ [desktopQuery]: desktop });
  const onPick = vi.fn();
  const onBack = vi.fn();
  render(
    <CategoryPicker
      catalog={catalog}
      value={value}
      onPick={onPick}
      onBack={onBack}
    />,
  );
  return { onPick, onBack };
}

const radio = (name: string) => screen.getByRole("radio", { name });

describe("CategoryPicker", () => {
  it('CAT-5.3: a category has its icon before the name, "No category" none', () => {
    setup(null, {
      ...smallCatalog,
      categories: smallCatalog.categories.map((one) =>
        one.id === "c5" ? { ...one, startingIcon: "bread" as const } : one,
      ),
    });

    expect(icons(radio("Bakery"))).toEqual(["bread"]);
    expect(radio("Bakery").firstElementChild?.tagName).toBe("IMG");
    expect(icons(radio("No category"))).toEqual([]);
  });

  it("ITM-6.1: on a phone it is a sheet with a Close button, on a desktop it fills the dialog with a Back button", () => {
    setup(null, smallCatalog, false);
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });

  it("ITM-6.1: on a desktop it is no sheet of its own", () => {
    setup();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("button", { name: "Back" })).toBeInTheDocument();
  });

  it("ITM-6.1: No category comes first, and picking it clears the category", async () => {
    const { onPick } = setup("c5");
    expect(screen.getAllByRole("radio")[0]).toHaveAccessibleName("No category");
    await userEvent.click(radio("No category"));
    expect(onPick).toHaveBeenCalledWith(null);
  });

  it("ITM-6.1: the chevron opens subcategories without picking, the rest of the row picks", async () => {
    const { onPick } = setup();
    expect(screen.queryByRole("radio", { name: "Milk" })).toBeNull();

    const chevron = screen.getByRole("button", {
      name: "Dairy & eggs, subcategories",
    });
    await userEvent.click(chevron);
    expect(chevron).toHaveAttribute("aria-expanded", "true");
    expect(onPick).not.toHaveBeenCalled();
    await userEvent.click(chevron);
    expect(screen.queryByRole("radio", { name: "Milk" })).toBeNull();

    await userEvent.click(chevron);
    await userEvent.click(radio("Milk"));
    expect(onPick).toHaveBeenCalledWith("c2");
  });

  it("ITM-6.1: the current category is checked and its ancestors are open", () => {
    setup("c3");
    expect(radio("Plant-based")).toHaveAttribute("aria-checked", "true");
    expect(radio("Milk")).toHaveAttribute("aria-checked", "false");
    expect(
      screen.getByRole("radiogroup", { name: "Category" }),
    ).toBeInTheDocument();
  });

  it("ITM-6.1: a category without subcategories has no chevron, the same left offset", () => {
    setup();
    const row = (name: string) => radio(name).parentElement as HTMLElement;
    expect(
      within(row("Empty shelf")).queryByRole("button", { name: /sub/ }),
    ).toBeNull();
    expect(row("Empty shelf").firstElementChild?.className).toContain("w-11");
    expect(row("Bakery").firstElementChild?.className).toContain("w-11");
  });

  it("ITM-6.1: searching keeps the matches with their ancestors, highlighted, with Polish folding", async () => {
    const catalog: Catalog = {
      ...smallCatalog,
      categories: [
        ...smallCatalog.categories,
        { id: "c7", parentId: "c5", position: 0, name: "Żywność" },
      ],
    };
    setup(null, catalog);
    await userEvent.type(screen.getByLabelText("Search categories"), "zywnosc");
    expect(radio("Bakery")).toBeInTheDocument();
    expect(radio("Żywność")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Empty shelf" })).toBeNull();

    await userEvent.clear(screen.getByLabelText("Search categories"));
    await userEvent.type(screen.getByLabelText("Search categories"), "chee");
    expect(screen.getByText("Chee").tagName).toBe("MARK");
    expect(radio("Dairy & eggs")).toBeInTheDocument();
  });

  it("ITM-6.1: a matching category with nothing matching inside keeps all its contents", async () => {
    setup();
    await userEvent.type(screen.getByLabelText("Search categories"), "milk");

    // Milk matches by itself; its subcategory does not, and is still there.
    expect(radio("Milk")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Cheese" })).toBeNull();
    await userEvent.click(
      screen.getByRole("button", { name: "Milk, subcategories" }),
    );
    expect(radio("Plant-based")).toBeInTheDocument();
  });

  it("ITM-6.1: the chosen row is bold with a dot, the others are plain", () => {
    setup("c5");
    const bakery = radio("Bakery");
    expect(bakery.children[1]).toHaveClass("font-bold");
    expect(bakery.lastElementChild?.children).toHaveLength(1);
    const other = radio("Empty shelf");
    expect(other.children[1]).not.toHaveClass("font-bold");
    expect(other.lastElementChild?.children).toHaveLength(0);
    expect(radio("No category").lastElementChild?.children).toHaveLength(0);
  });

  it("ITM-6.1: No category is the checked one when the item has none", () => {
    setup(null);
    expect(radio("No category")).toHaveAttribute("aria-checked", "true");
    expect(radio("Bakery")).toHaveAttribute("aria-checked", "false");
  });

  it("ITM-6.1: each level is indented one step more, from the top level out to the deepest", () => {
    const chain = Array.from({ length: 8 }, (_, level) => ({
      id: `d${String(level)}`,
      parentId: level === 0 ? null : `d${String(level - 1)}`,
      position: 0,
      name: `Level ${String(level)}`,
    }));
    setup("d7", { ...smallCatalog, categories: chain });
    const indentOf = (level: number) =>
      radio(`Level ${String(level)}`).parentElement;
    expect(indentOf(0)).toHaveClass("pl-0");
    expect(indentOf(0)).not.toHaveClass("bg-muted");
    expect(indentOf(1)).toHaveClass("pl-5", "bg-muted");
    expect(indentOf(2)).toHaveClass("pl-10", "bg-muted");
    expect(indentOf(5)).toHaveClass("pl-25");
    // No deeper step exists: the rest stay at the last one.
    expect(indentOf(6)).toHaveClass("pl-25");
    expect(indentOf(7)).toHaveClass("pl-25");
  });

  it("ITM-6.1: in a search, the chevron closes a path and a new search opens its paths again", async () => {
    setup();
    const search = screen.getByLabelText("Search categories");
    await userEvent.type(search, "plant");
    expect(radio("Plant-based")).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Milk, subcategories" }),
    );
    expect(screen.queryByRole("radio", { name: "Plant-based" })).toBeNull();

    await userEvent.type(search, "-");
    expect(radio("Plant-based")).toBeInTheDocument();
  });

  it("ITM-6.1: spaces around a search are ignored, and spaces alone are no search", async () => {
    setup();
    const search = screen.getByLabelText("Search categories");
    await userEvent.type(search, "   ");
    expect(radio("Empty shelf")).toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, "milk  ");
    expect(screen.getByText("Milk").tagName).toBe("MARK");
  });

  it("ITM-6.1: the picker follows a catalog that changes while it is open", () => {
    stubMatchMedia({ [desktopQuery]: true });
    const view = (catalog: Catalog) => (
      <CategoryPicker
        catalog={catalog}
        value={null}
        onPick={vi.fn()}
        onBack={vi.fn()}
      />
    );
    const { rerender } = render(view(smallCatalog));
    expect(screen.queryByRole("radio", { name: "Frozen" })).toBeNull();

    rerender(
      view({
        ...smallCatalog,
        categories: [
          ...smallCatalog.categories,
          { id: "c9", parentId: null, position: 3, name: "Frozen" },
        ],
      }),
    );

    expect(radio("Frozen")).toBeInTheDocument();
  });

  it("ITM-6.1: closing the phone's sheet goes back, and only closing does", async () => {
    const { onBack } = setup(null, smallCatalog, false);
    expect(onBack).not.toHaveBeenCalled();

    await userEvent.keyboard("{Escape}");

    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("ITM-6.1: a matching category with matching subcategories shows only those", async () => {
    const catalog: Catalog = {
      ...smallCatalog,
      categories: [
        { id: "k1", parentId: null, position: 0, name: "Cheese board" },
        { id: "k2", parentId: "k1", position: 0, name: "Brie cheese" },
        { id: "k3", parentId: "k1", position: 1, name: "Crackers" },
      ],
    };
    setup(null, catalog);
    await userEvent.type(screen.getByLabelText("Search categories"), "cheese");

    expect(radio("Cheese board")).toBeInTheDocument();
    expect(radio("Brie cheese")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "Crackers" })).toBeNull();
  });

  it("CAT-1.3: with topLevel, Top level comes first and is the checked one for no parent, and the group is named Parent", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    const onPick = vi.fn();
    render(
      <CategoryPicker
        catalog={smallCatalog}
        value={null}
        onPick={onPick}
        onBack={vi.fn()}
        topLevel
      />,
    );

    expect(screen.getAllByRole("radio")[0]).toHaveAccessibleName("Top level");
    expect(radio("Top level")).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radiogroup", { name: "Parent" })).toBeVisible();
    expect(screen.queryByRole("radio", { name: "No category" })).toBeNull();
    await userEvent.click(radio("Top level"));
    expect(onPick).toHaveBeenCalledWith(null);
  });

  it("CAT-1.3: disabledIds greys those categories as This category, and picking one does nothing", async () => {
    stubMatchMedia({ [desktopQuery]: true });
    const onPick = vi.fn();
    render(
      <CategoryPicker
        catalog={smallCatalog}
        value="c1"
        onPick={onPick}
        onBack={vi.fn()}
        topLevel
        disabledIds={new Set(["c5"])}
      />,
    );

    const bakery = screen.getByRole("radio", { name: /^Bakery/ });
    expect(bakery).toBeDisabled();
    expect(bakery).toHaveTextContent("This category");
    expect(radio("Dairy & eggs")).toBeEnabled();
    await userEvent.click(bakery);
    expect(onPick).not.toHaveBeenCalled();
  });
});
