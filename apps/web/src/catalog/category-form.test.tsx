// What is tested: the Add category and Edit category form, drawn alone over a
// catalog already in the cache, with the categories API's answers replaced.
//
// Cases:
// - CategoryForm:
//   - CAT-1.1: Add category opens with the focus in Name and Parent at Top
//     level, and a top-level category is sent with its name trimmed
//   - CAT-1.1: a parent given to the form fills Parent, and the category is
//     created under it
//   - CAT-1.3: Edit category sends only what changed, a new parent from the
//     picker included
//   - CAT-1.3: a rename sends the name alone
//   - CAT-1.3: the picker offers Top level first and greys the category and
//     its subcategories as This category
//   - CAT-1.4: the server's inside_itself shows under Parent
//   - CAT-1.7: a name taken under the parent is refused under Name before
//     sending, in any letter case, at the top level and below
//   - CAT-1.7: a move to a parent that has the name is refused under Parent
//     as soon as it is picked
//   - CAT-1.7: the server's name_taken shows under Name
//   - LIM-1.5: a parent at depth 5 is refused under Parent before sending
//   - LIM-1.5: a move that would pass 5 levels is refused under Parent as soon
//     as it is picked
//   - LIM-1.5: the quota's message stands in a box above Save
//   - shows the connection message offline and keeps what was typed
//   - an empty name is refused before sending
//   - LIM-2.2: a 101-character name is refused before sending
//   - CAT-3.1: Delete category is beside Save only when editing, and asks the
//     page for the delete
//   - CAT-3.1: Delete category is off offline
//   - OP-177: while an error blocks Save it is aria-disabled, and a click
//     moves the focus to the field with the error
//   - CAT-5.2: a picked icon returns to the form and only Save sends it
//   - CAT-5.2: a new category is created with the icon picked for it
//   - CAT-5.2: Default sends icon null
//   - CAT-5.2: the hint of Default names the parent, the starting icon or the
//     neutral one
//   - CAT-5.2: a new parent changes the default icon that is shown
//   - CAT-5.2: Back and Esc leave the icon as it was, and the focus returns
//     to Icon
//   - CAT-5.2: the grid opens on the chosen icon, and Enter and Space pick
//   - CAT-5.8: each choice of the grid has a name

import {
  onlineManager,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  categoryIconGroups,
  type CatalogCategory,
  type CatalogResponse,
} from "@szop/shared";
import { desktopQuery } from "../shell/use-media-query.ts";
import { smallCatalog } from "../test/catalog.ts";
import { stubMatchMedia } from "../test/match-media.ts";
import { server } from "../test/server.ts";
import { CategoryForm } from "./category-form.tsx";

function setup(
  props: Partial<Parameters<typeof CategoryForm>[0]> = {},
  catalog: CatalogResponse = smallCatalog,
) {
  const client = new QueryClient();
  client.setQueryData(["catalog"], catalog);
  const onSaved = vi.fn();
  const onOpenChange = vi.fn();
  const onDelete = vi.fn();
  render(
    <QueryClientProvider client={client}>
      <CategoryForm
        onSaved={onSaved}
        onOpenChange={onOpenChange}
        onDelete={onDelete}
        {...props}
      />
    </QueryClientProvider>,
  );
  return { onSaved, onOpenChange, onDelete };
}

const cat = (id: string) =>
  smallCatalog.categories.find((c) => c.id === id) as CatalogCategory;
const parentField = () => screen.getByRole("button", { name: /^Parent/ });
const save = () => screen.getByRole("button", { name: "Save" });

function serveCreate() {
  const sent: Record<string, unknown>[] = [];
  server.use(
    http.post("/api/catalog/categories", async ({ request }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push(body);
      return HttpResponse.json({ ...body, position: 9 }, { status: 201 });
    }),
  );
  return sent;
}

function servePatch() {
  const sent: Record<string, unknown>[] = [];
  server.use(
    http.patch("/api/catalog/categories/:id", async ({ request, params }) => {
      const body = (await request.json()) as Record<string, unknown>;
      sent.push(body);
      return HttpResponse.json({ ...cat(String(params.id)), ...body });
    }),
  );
  return sent;
}

const refuse = (status: number, code: string, message: string) =>
  http.post("/api/catalog/categories", () =>
    HttpResponse.json({ error: { code, message } }, { status }),
  );

// A chain of five levels: d1 at the top, d5 at the bottom.
const chain: CatalogResponse = {
  ...smallCatalog,
  categories: ["d1", "d2", "d3", "d4", "d5"].map((id, i) => ({
    id,
    parentId: i === 0 ? null : `d${String(i)}`,
    position: 0,
    name: id.toUpperCase(),
  })),
  products: [],
};

describe("CategoryForm", () => {
  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it("CAT-3.1: Delete category is beside Save only when editing, and asks the page for the delete", async () => {
    const { onDelete } = setup({ category: cat("c2") });
    await userEvent.click(
      screen.getByRole("button", { name: "Delete category" }),
    );
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("CAT-3.1: Add category has no Delete category", () => {
    setup();
    expect(
      screen.queryByRole("button", { name: "Delete category" }),
    ).not.toBeInTheDocument();
  });

  it("CAT-3.1: Delete category is off offline", () => {
    onlineManager.setOnline(false);
    setup({ category: cat("c2") });
    expect(
      screen.getByRole("button", { name: "Delete category" }),
    ).toBeDisabled();
  });

  it("CAT-1.1: Add category opens with the focus in Name and Parent at Top level, and a top-level category is sent with its name trimmed", async () => {
    const sent = serveCreate();
    const { onSaved, onOpenChange } = setup();
    expect(screen.getByRole("heading", { name: "Add category" })).toBeVisible();
    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveFocus();
    });
    expect(parentField()).toHaveTextContent("Top level");
    expect(
      screen.queryByRole("button", { name: /^Delete category/ }),
    ).not.toBeInTheDocument();

    await userEvent.type(screen.getByLabelText("Name"), "  Drinks ");
    await userEvent.click(save());

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(sent).toEqual([
      { id: expect.any(String) as string, name: "Drinks", parentId: null },
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("CAT-1.1: a parent given to the form fills Parent, and the category is created under it", async () => {
    const sent = serveCreate();
    setup({ parentId: "c1" });
    expect(parentField()).toHaveTextContent("Dairy & eggs");

    await userEvent.type(screen.getByLabelText("Name"), "Fish");
    await userEvent.click(save());

    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]).toMatchObject({ name: "Fish", parentId: "c1" });
  });

  it("CAT-1.3: Edit category sends only what changed, a new parent from the picker included", async () => {
    const sent = servePatch();
    const { onSaved } = setup({ category: cat("c4") });
    expect(
      screen.getByRole("heading", { name: "Edit category" }),
    ).toBeVisible();
    expect(screen.getByLabelText("Name")).toHaveValue("Cheese");
    expect(parentField()).toHaveTextContent("Dairy & eggs");

    await userEvent.click(parentField());
    await userEvent.click(screen.getByRole("radio", { name: "Bakery" }));
    expect(parentField()).toHaveTextContent("Bakery");
    await userEvent.click(save());

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(sent).toEqual([{ parentId: "c5" }]);
  });

  it("CAT-1.3: a rename sends the name alone", async () => {
    const sent = servePatch();
    const { onSaved } = setup({ category: cat("c4") });

    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "Cheeses");
    await userEvent.click(save());

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(sent).toEqual([{ name: "Cheeses" }]);
  });

  it("CAT-1.3: the picker offers Top level first and greys the category and its subcategories as This category", async () => {
    setup({ category: cat("c2") });

    await userEvent.click(parentField());

    const group = screen.getByRole("radiogroup", { name: "Parent" });
    expect(within(group).getAllByRole("radio")[0]).toHaveAccessibleName(
      "Top level",
    );
    expect(
      within(group).queryByRole("radio", { name: "No category" }),
    ).not.toBeInTheDocument();
    await userEvent.click(
      within(group).getByRole("button", {
        name: "Dairy & eggs, subcategories",
      }),
    );
    const milk = within(group).getByRole("radio", { name: /^Milk/ });
    expect(milk).toBeDisabled();
    expect(milk).toHaveTextContent("This category");
    await userEvent.click(
      within(group).getByRole("button", { name: "Milk, subcategories" }),
    );
    expect(
      within(group).getByRole("radio", { name: /^Plant-based/ }),
    ).toBeDisabled();
    expect(within(group).getAllByText("This category")).toHaveLength(2);
    expect(within(group).getByRole("radio", { name: "Cheese" })).toBeEnabled();
    // A disabled row picks nothing.
    await userEvent.click(milk);
    expect(screen.getByRole("radiogroup", { name: "Parent" })).toBeVisible();
  });

  it("CAT-1.4: the server's inside_itself shows under Parent", async () => {
    server.use(
      http.patch("/api/catalog/categories/:id", () =>
        HttpResponse.json(
          {
            error: {
              code: "inside_itself",
              message:
                "A category can't go inside itself or its subcategories.",
            },
          },
          { status: 409 },
        ),
      ),
    );
    const { onOpenChange } = setup({ category: cat("c4") });
    await userEvent.click(parentField());
    await userEvent.click(screen.getByRole("radio", { name: "Bakery" }));
    await userEvent.click(save());

    const message = await screen.findByText(
      "A category can't go inside itself or its subcategories.",
    );
    expect(parentField()).toHaveAccessibleDescription(message.textContent);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("CAT-1.7: a name taken under the parent is refused under Name before sending, in any letter case, at the top level and below", async () => {
    const sent = serveCreate();
    setup({ parentId: "c1" });

    await userEvent.type(screen.getByLabelText("Name"), "  milk");
    await userEvent.click(save());

    expect(
      await screen.findByText(
        "Dairy & eggs already has a category named Milk.",
      ),
    ).toBeVisible();
    expect(screen.getByLabelText("Name")).toBeInvalid();

    await userEvent.click(parentField());
    await userEvent.click(screen.getByRole("radio", { name: "Top level" }));
    await userEvent.clear(screen.getByLabelText("Name"));
    await userEvent.type(screen.getByLabelText("Name"), "BAKERY");
    await userEvent.click(save());
    expect(
      await screen.findByText(
        "There is already a top-level category named Bakery.",
      ),
    ).toBeVisible();
    expect(sent).toHaveLength(0);
  });

  it("CAT-1.7: a move to a parent that has the name is refused under Parent as soon as it is picked", async () => {
    const withTwin: CatalogResponse = {
      ...smallCatalog,
      categories: [
        ...smallCatalog.categories,
        { id: "c7", parentId: "c5", position: 0, name: "cheese" },
      ],
    };
    const sent = servePatch();
    setup({ category: cat("c4") }, withTwin);

    await userEvent.click(parentField());
    await userEvent.click(screen.getByRole("radio", { name: "Bakery" }));

    const message = await screen.findByText(
      "Bakery already has a category named cheese.",
    );
    expect(parentField()).toHaveAccessibleDescription(message.textContent);
    await userEvent.click(save());
    expect(sent).toHaveLength(0);
  });

  it("CAT-1.7: the server's name_taken shows under Name", async () => {
    server.use(
      refuse(
        409,
        "name_taken",
        "Dairy & eggs already has a category named Fish.",
      ),
    );
    const { onOpenChange } = setup({ parentId: "c1" });
    await userEvent.type(screen.getByLabelText("Name"), "Fish");
    await userEvent.click(save());

    const message = await screen.findByText(
      "Dairy & eggs already has a category named Fish.",
    );
    expect(screen.getByLabelText("Name")).toHaveAccessibleDescription(
      message.textContent,
    );
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("LIM-1.5: a parent at depth 5 is refused under Parent before sending", async () => {
    const sent = serveCreate();
    setup({ parentId: "d5" }, chain);
    await userEvent.type(screen.getByLabelText("Name"), "Six");
    await userEvent.click(save());

    const message = await screen.findByText(
      "Categories can be nested at most 5 levels deep.",
    );
    expect(parentField()).toHaveAccessibleDescription(message.textContent);
    expect(sent).toHaveLength(0);
  });

  it("LIM-1.5: a move that would pass 5 levels is refused under Parent as soon as it is picked", async () => {
    // Bakery (a leaf) goes under d5: 5 + 1 levels.
    setup(
      { category: cat("c5") },
      { ...chain, categories: [...chain.categories, cat("c5")] },
    );
    await userEvent.click(parentField());
    await userEvent.click(
      screen.getByRole("button", { name: "D1, subcategories" }),
    );
    for (const name of ["D2", "D3", "D4"])
      await userEvent.click(
        screen.getByRole("button", { name: `${name}, subcategories` }),
      );
    await userEvent.click(screen.getByRole("radio", { name: "D5" }));

    expect(
      await screen.findByText(
        "Categories can be nested at most 5 levels deep.",
      ),
    ).toBeVisible();
  });

  it("LIM-1.5: the quota's message stands in a box above Save", async () => {
    const text =
      "You've reached the limit of 300 categories. Remove some to make room.";
    server.use(refuse(409, "quota_exceeded", text));
    const { onOpenChange } = setup();
    await userEvent.type(screen.getByLabelText("Name"), "Party");
    await userEvent.click(save());

    const box = await screen.findByText(text);
    expect(box.compareDocumentPosition(save())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    expect(screen.getByLabelText("Name")).toHaveValue("Party");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("shows the connection message offline and keeps what was typed", async () => {
    server.use(
      http.post("/api/catalog/categories", () => HttpResponse.error()),
    );
    const { onOpenChange } = setup();
    await userEvent.type(screen.getByLabelText("Name"), "Party");
    await userEvent.click(save());

    expect(
      await screen.findByText(
        "Not saved. Check your connection and try again.",
      ),
    ).toBeVisible();
    expect(screen.getByLabelText("Name")).toHaveValue("Party");
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("an empty name is refused before sending", async () => {
    const sent = serveCreate();
    setup();
    await userEvent.click(save());

    expect(await screen.findByText("Enter a name.")).toBeVisible();
    expect(sent).toHaveLength(0);
  });
  it("LIM-2.2: a 101-character name is refused before sending", async () => {
    const sent = serveCreate();
    setup();
    // The field's maxLength stops typing at 100, not a pasted or filled text.
    fireEvent.change(screen.getByLabelText("Name"), {
      target: { value: "a".repeat(101) },
    });
    await userEvent.click(save());

    expect(await screen.findByText(/100/)).toBeVisible();
    expect(sent).toHaveLength(0);
  });

  it("OP-177: while an error blocks Save it is aria-disabled, and a click moves the focus to the field with the error", async () => {
    setup();
    await userEvent.click(save());
    await screen.findByText("Enter a name.");
    const blocked = screen.getByRole("button", { name: "Save" });
    expect(blocked).toHaveAttribute("aria-disabled", "true");

    await userEvent.click(blocked);
    expect(screen.getByLabelText(/^Name/)).toHaveFocus();
  });

  // Milk and the categories above it, with icons.
  const pictured: CatalogResponse = {
    ...smallCatalog,
    categories: smallCatalog.categories.map((c) =>
      c.id === "c1"
        ? { ...c, startingIcon: "cheese-wedge" as const }
        : c.id === "c5"
          ? { ...c, icon: "bread" as const }
          : c,
    ),
  };
  const one = (id: string) =>
    pictured.categories.find((c) => c.id === id) as CatalogCategory;
  const iconField = () => screen.getByRole("button", { name: /^Icon/ });
  const drawn = () => iconField().querySelector("img")?.getAttribute("src");
  const grid = () => screen.getByRole("radiogroup", { name: "Icon" });
  const choice = (name: string) => within(grid()).getByRole("radio", { name });

  it("CAT-5.2: a picked icon returns to the form and only Save sends it", async () => {
    const sent = servePatch();
    const { onSaved } = setup({ category: one("c4") }, pictured);
    expect(iconField()).toHaveTextContent("Default");

    await userEvent.click(iconField());
    await userEvent.click(choice("Fish"));

    expect(
      screen.queryByRole("radiogroup", { name: "Icon" }),
    ).not.toBeInTheDocument();
    expect(iconField()).toHaveTextContent("Chosen");
    expect(drawn()).toContain("fish.svg");
    expect(iconField()).toHaveFocus();
    expect(sent).toHaveLength(0);
    await userEvent.click(save());
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(sent).toEqual([{ icon: "fish" }]);
  });

  it("CAT-5.2: a new category is created with the icon picked for it", async () => {
    const sent = serveCreate();
    setup({}, pictured);
    await userEvent.type(screen.getByLabelText("Name"), "Party");
    await userEvent.click(iconField());
    await userEvent.click(choice("Star"));
    await userEvent.click(save());

    await waitFor(() => {
      expect(sent).toHaveLength(1);
    });
    expect(sent[0]).toMatchObject({ name: "Party", icon: "star" });
  });

  it("CAT-5.2: Default sends icon null", async () => {
    const sent = servePatch();
    setup({ category: one("c5") }, pictured);
    expect(iconField()).toHaveTextContent("Chosen");
    expect(drawn()).toContain("bread.svg");

    await userEvent.click(iconField());
    await userEvent.click(choice("Default"));
    expect(drawn()).toContain("label.svg");
    await userEvent.click(save());

    await waitFor(() => {
      expect(sent).toEqual([{ icon: null }]);
    });
  });

  it.each([
    ["c4", "Same as “Dairy & eggs”"],
    ["c1", "The starting icon of “Dairy & eggs”"],
    ["c5", "Neutral"],
  ])(
    "CAT-5.2: the hint of Default names the parent, the starting icon or the neutral one (%s)",
    async (id, hint) => {
      setup({ category: one(id) }, pictured);
      await userEvent.click(iconField());
      expect(choice("Default")).toHaveAccessibleDescription(hint);
    },
  );

  it("CAT-5.2: a new parent changes the default icon that is shown", async () => {
    setup({ parentId: "c1" }, pictured);
    expect(drawn()).toContain("cheese-wedge.svg");

    await userEvent.click(parentField());
    await userEvent.click(screen.getByRole("radio", { name: "Bakery" }));

    expect(drawn()).toContain("bread.svg");
    await userEvent.click(iconField());
    expect(choice("Default")).toHaveAccessibleDescription("Same as “Bakery”");
  });

  it.each([
    [
      "Back",
      () => userEvent.click(screen.getByRole("button", { name: "Back" })),
    ],
    ["Esc", () => userEvent.keyboard("{Escape}")],
  ])(
    "CAT-5.2: %s leaves the icon as it was, and the focus returns to Icon",
    async (name, leave) => {
      // A phone's sheet has ✕ and no Back.
      if (name === "Back") stubMatchMedia({ [desktopQuery]: true });
      const sent = servePatch();
      const { onOpenChange } = setup({ category: one("c5") }, pictured);
      await userEvent.click(iconField());
      await leave();

      await waitFor(() => {
        expect(
          screen.queryByRole("radiogroup", { name: "Icon" }),
        ).not.toBeInTheDocument();
      });
      expect(drawn()).toContain("bread.svg");
      await waitFor(() => {
        expect(iconField()).toHaveFocus();
      });
      expect(sent).toHaveLength(0);
      expect(onOpenChange).not.toHaveBeenCalled();
    },
  );

  it.each(["{Enter}", " "])(
    "CAT-5.2: the grid opens on the chosen icon, and Enter and Space pick (%s)",
    async (key) => {
      setup({ category: one("c5") }, pictured);
      await userEvent.click(iconField());
      await waitFor(() => {
        expect(choice("Bread")).toHaveFocus();
      });
      expect(choice("Bread")).toBeChecked();

      choice("Fish").focus();
      await userEvent.keyboard(key);
      expect(drawn()).toContain("fish.svg");
    },
  );

  it("CAT-5.8: each choice of the grid has a name", async () => {
    setup({}, pictured);
    await userEvent.click(iconField());

    const choices = within(grid()).getAllByRole("radio");
    // "Default" and the set.
    expect(choices).toHaveLength(
      1 + categoryIconGroups.flatMap((g) => g.icons).length,
    );
    for (const radio of choices) expect(radio).toHaveAccessibleName(/\S/);
    expect(new Set(choices.map((r) => r.getAttribute("aria-label"))).size).toBe(
      choices.length,
    );
    expect(
      within(grid())
        .getAllByRole("heading")
        .map((h) => h.textContent),
    ).toEqual([
      "Fruit, vegetables",
      "Food",
      "Drinks",
      "Home and health",
      "Neutral",
    ]);
  });
});
