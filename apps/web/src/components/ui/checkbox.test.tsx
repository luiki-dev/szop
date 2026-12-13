// What is tested: the checkbox with its label.
//
// Cases:
// - Checkbox:
//   - Checkbox is a checkbox with its label and a 48 px row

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
});
