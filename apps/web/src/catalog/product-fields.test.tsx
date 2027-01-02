// What is tested: the price and category fields of the item and product forms
// (product-fields.tsx).
//
// Cases:
// - PriceField:
//   - ITM-1.3: the currency's symbol stands before or after the number, outside
//     the input, and the label alone names the field
//   - a tap anywhere in the field's box, the symbol included, focuses the input
// - CategoryField:
//   - CAT-5.3: the category's icon stands before its name, and none without one

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { icons } from "../test/icons.ts";
import { smallCatalog } from "../test/catalog.ts";
import { CategoryField, PriceField } from "./product-fields.tsx";

const registration = {
  name: "price",
  onChange: vi.fn(),
  onBlur: vi.fn(),
  ref: vi.fn(),
};

describe("PriceField", () => {
  it.each([
    ["CHF", "CHF", "before"],
    ["EUR", "€", "before"],
    ["CZK", "Kč", "after"],
  ] as const)(
    "ITM-1.3: with %s, %s stands %s the number",
    (currency, symbol, side) => {
      render(
        <PriceField
          id="price"
          currency={currency}
          registration={registration}
          error={undefined}
        />,
      );
      const input = screen.getByRole("textbox", {
        name: "Price per unit (optional)",
      });
      const affix = screen.getByText(symbol);

      expect(affix).toHaveAttribute("aria-hidden", "true");
      // Beside the input in one row, so the number is never under it.
      expect(affix.parentElement).toBe(input.parentElement);
      expect(affix).not.toHaveClass("absolute");
      expect(
        side === "before"
          ? affix.nextElementSibling
          : affix.previousElementSibling,
      ).toBe(input);
    },
  );

  it("a tap anywhere in the field's box, the symbol included, focuses the input", async () => {
    render(
      <PriceField
        id="price"
        currency="EUR"
        registration={registration}
        error={undefined}
      />,
    );
    const input = screen.getByRole("textbox");
    const symbol = screen.getByText("€");

    await userEvent.click(symbol);
    expect(input).toHaveFocus();
    input.blur();
    // The box's own padding and the gap beside the symbol.
    await userEvent.click(symbol.parentElement as HTMLElement);
    expect(input).toHaveFocus();
  });
});

describe("CategoryField", () => {
  it("CAT-5.3: the category's icon stands before its name, and none without one", () => {
    const categories = smallCatalog.categories.map((one) =>
      one.id === "c1" ? { ...one, startingIcon: "egg" as const } : one,
    );
    const field = (id: string | null) => (
      <CategoryField
        id="category"
        categories={categories}
        category={categories.find((one) => one.id === id)}
        picking={false}
        onOpen={() => {}}
      />
    );
    const { rerender } = render(field("c2"));

    expect(icons(screen.getByRole("button", { name: /Milk$/ }))).toEqual([
      "egg",
    ]);

    rerender(field(null));

    expect(icons(screen.getByRole("button", { name: /No category$/ }))).toEqual(
      [],
    );
  });
});
