// What is tested: the checkbox with its label.
//
// Cases:
// - Checkbox:
//   - Checkbox is a checkbox with its label and a 48 px row
//   - the text at the end is read with the label, and the square can follow
//   - a busy box keeps the focus and ignores its change

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./checkbox.tsx";

describe("Checkbox", () => {
  it("Checkbox is a checkbox with its label and a 48 px row", () => {
    const onCheckedChange = vi.fn();
    render(
      <Checkbox
        checked={false}
        onCheckedChange={onCheckedChange}
        label="Keep"
        hint="Move them in."
      />,
    );

    const box = screen.getByRole("checkbox", { name: /Keep/ });
    expect(box).toHaveAccessibleDescription("Move them in.");
    expect(box.closest("label")).toHaveClass("min-h-12");
    fireEvent.click(screen.getByText("Keep"));
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it("reads the text at the end with the label, and can put the square last", () => {
    render(
      <Checkbox
        checked
        onCheckedChange={() => {}}
        label="Milk"
        end="€1.29 / l"
        boxLast
      />,
    );

    const box = screen.getByRole("checkbox");
    expect(box).toHaveAccessibleName("Milk €1.29 / l");
    const label = box.closest("label");
    expect(label?.firstElementChild).not.toContainElement(box);
    // The mark shows through the checked input: it is hidden until then.
    const mark = label?.querySelector("svg.lucide-check");
    expect(box).toBeChecked();
    expect(box).toHaveClass("peer");
    expect(mark).toHaveClass("opacity-0", "peer-checked:opacity-100");
  });

  it("a busy box keeps the focus and ignores its change", () => {
    const onCheckedChange = vi.fn();
    render(
      <Checkbox
        checked={false}
        onCheckedChange={onCheckedChange}
        label="Keep"
        busy
      />,
    );

    const box = screen.getByRole("checkbox");
    box.focus();
    fireEvent.click(box);
    expect(box).toHaveAttribute("aria-disabled", "true");
    expect(box).toHaveFocus();
    expect(onCheckedChange).not.toHaveBeenCalled();
  });
});
