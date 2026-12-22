// What is tested: the menu's Handedness setting, Left or Right, and the
// picture of a row beside it.
//
// Cases:
// - HandednessControl:
//   - APR-2.1: offers Left and Right, with Right chosen by default
//   - APR-2.3: stores Left when chosen and starts from it
//   - APR-2: the row picture puts its circle at the side the checkboxes take

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { handednessKey, storeHandedness } from "./handedness.ts";
import { HandednessControl, RowPicture } from "./handedness-control.tsx";

afterEach(() => {
  storeHandedness("right");
});

describe("HandednessControl", () => {
  it("APR-2.1: offers Left and Right, with Right chosen by default", () => {
    render(<HandednessControl />);

    expect(
      screen.getByRole("radiogroup", { name: "Handedness" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Right" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Left" })).not.toBeChecked();
  });

  it("APR-2.3: stores Left when chosen and starts from it", () => {
    const { unmount } = render(<HandednessControl />);
    fireEvent.click(screen.getByRole("radio", { name: "Left" }));
    expect(localStorage.getItem(handednessKey)).toBe("left");
    unmount();

    render(<HandednessControl />);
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
