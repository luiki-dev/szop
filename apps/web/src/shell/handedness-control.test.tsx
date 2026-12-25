// What is tested: the Handedness setting, Left or Right, and the
// picture of a row beside it.
//
// Cases:
// - HandednessControl:
//   - APR-2.1: offers Left and Right, with Right chosen by default
//   - APR-2.3: stores Left when chosen and starts from it
//   - bug #284: follows another tab: its choice, a cleared storage, not another
//     key
//   - bug #284: another tab's choice replaces one the storage refused
//   - APR-2: the row picture puts its circle at the side the checkboxes take

import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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

  it("bug #284: follows another tab: its choice, a cleared storage, not another key", () => {
    render(<HandednessControl />);
    const otherTab = (key: string | null) => {
      act(() => {
        window.dispatchEvent(new StorageEvent("storage", { key }));
      });
    };
    const left = screen.getByRole("radio", { name: "Left" });

    localStorage.setItem(handednessKey, "left");
    otherTab("something-else");
    expect(left).not.toBeChecked();
    otherTab(handednessKey);
    expect(left).toBeChecked();

    localStorage.clear();
    otherTab(null);
    expect(screen.getByRole("radio", { name: "Right" })).toBeChecked();
  });

  it("bug #284: another tab's choice replaces one the storage refused", () => {
    const setItem = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("full");
      });
    render(<HandednessControl />);
    fireEvent.click(screen.getByRole("radio", { name: "Left" }));
    setItem.mockRestore();

    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: handednessKey }));
    });

    expect(screen.getByRole("radio", { name: "Right" })).toBeChecked();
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
