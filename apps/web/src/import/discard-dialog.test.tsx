// What is tested: the dialog that confirms deleting the guest's lists, alone.
//
// Cases:
// - DiscardDialog:
//   - ACC-4.7: words one list in the singular
//   - ACC-4.7: words several lists in the plural
//   - ACC-4.7: words templates and own products, alone or mixed
//   - ACC-4.7: Esc closes it
//   - ACC-4.7: Esc does not close it while the request runs

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DiscardDialog } from "./discard-dialog.tsx";

function setup(
  lists: number,
  pending = false,
  templates = 0,
  products = false,
) {
  const onOpenChange = vi.fn();
  render(
    <DiscardDialog
      lists={lists}
      templates={templates}
      products={products}
      open
      pending={pending}
      onOpenChange={onOpenChange}
      onConfirm={vi.fn()}
    />,
  );
  return onOpenChange;
}

describe("DiscardDialog", () => {
  it("ACC-4.7: words one list in the singular", () => {
    setup(1);

    expect(
      screen.getByRole("alertdialog", { name: "Discard 1 list?" }),
    ).toHaveTextContent("It and its items are deleted for good.");
  });

  it("ACC-4.7: words several lists in the plural", () => {
    setup(3);

    expect(
      screen.getByRole("alertdialog", { name: "Discard 3 lists?" }),
    ).toHaveTextContent("They and their items are deleted for good.");
  });

  it.each([
    [0, 2, false, "Discard 2 templates?"],
    [0, 1, false, "Discard 1 template?"],
    [0, 0, true, "Discard your own products?"],
    [2, 1, false, "Discard 2 lists and 1 template?"],
    [2, 1, true, "Discard 2 lists, 1 template and your own products?"],
  ])(
    "ACC-4.7: words what is discarded: %i lists, %i templates, products %s",
    (lists, templates, products, title) => {
      setup(lists, false, templates, products);

      expect(
        screen.getByRole("alertdialog", { name: title }),
      ).toHaveTextContent("They and their items are deleted for good.");
    },
  );

  it("ACC-4.7: Esc closes it", async () => {
    const onOpenChange = setup(3);

    await userEvent.setup().keyboard("{Escape}");

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("ACC-4.7: Esc does not close it while the request runs", async () => {
    const onOpenChange = setup(3, true);

    await userEvent.setup().keyboard("{Escape}");

    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();
  });
});
