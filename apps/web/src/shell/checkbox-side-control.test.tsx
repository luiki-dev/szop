// What is tested: the setting for the checkboxes' side.
//
// Cases:
// - CheckboxSideControl:
//   - APR-2.1: offers Left and Right, with Right chosen by default
//   - APR-2.3: stores Left when chosen and starts from it
//   - APR-2: the row picture puts its circle at the side the checkboxes take

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { checkboxSideKey, storeCheckboxSide } from "./checkbox-side.ts";
import { CheckboxSideControl, RowPicture } from "./checkbox-side-control.tsx";

afterEach(() => {
  storeCheckboxSide("right");
});

describe("CheckboxSideControl", () => {
  it("APR-2.1: offers Left and Right, with Right chosen by default", () => {
    render(<CheckboxSideControl />);

    expect(
      screen.getByRole("radiogroup", { name: "Checkboxes" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Right" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Left" })).not.toBeChecked();
  });

  it("APR-2.3: stores Left when chosen and starts from it", () => {
    const { unmount } = render(<CheckboxSideControl />);
    fireEvent.click(screen.getByRole("radio", { name: "Left" }));
    expect(localStorage.getItem(checkboxSideKey)).toBe("left");
    unmount();

    render(<CheckboxSideControl />);
    expect(screen.getByRole("radio", { name: "Left" })).toBeChecked();
  });

  it("APR-2: the row picture puts its circle at the side the checkboxes take", () => {
    const { container, rerender } = render(<RowPicture side="right" />);
    const picture = () => container.firstElementChild;
    expect(picture()).toHaveClass("flex-row-reverse");
    expect(picture()?.children).toHaveLength(2);
    expect(picture()).toHaveAttribute("aria-hidden", "true");

    rerender(<RowPicture side="left" />);
    expect(picture()).not.toHaveClass("flex-row-reverse");
  });
});
