// What is tested: SelectionBar, the bar of the selection's actions.
//
// Cases:
// - APR-2.4: lays the actions reversed for Right, as given for Left
// - APR-2.4: follows a change of Handedness at once
// - runs an action's click, and not a disabled one's
// - marks a destructive action with red text, not a filled button
// - stacks each action's icon over its label in a flat bar

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Archive, Trash2 } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { storeHandedness } from "../../shell/handedness.ts";
import { SelectionBar } from "./selection-bar.tsx";

afterEach(() => {
  storeHandedness("right");
});

const actions = (onClick = vi.fn()) => [
  { label: "Archive", icon: Archive, onClick },
  { label: "Delete", icon: Trash2, onClick: vi.fn(), destructive: true },
];
const names = () => screen.getAllByRole("button").map((b) => b.textContent);

describe("SelectionBar", () => {
  it("APR-2.4: lays the actions reversed for Right, as given for Left", () => {
    const { rerender } = render(<SelectionBar actions={actions()} />);
    expect(names()).toEqual(["Delete", "Archive"]);

    storeHandedness("left");
    rerender(<SelectionBar actions={actions()} />);
    expect(names()).toEqual(["Archive", "Delete"]);
  });

  it("APR-2.4: follows a change of Handedness at once", () => {
    render(<SelectionBar actions={actions()} />);
    expect(names()).toEqual(["Delete", "Archive"]);
    act(() => {
      storeHandedness("left");
    });
    expect(names()).toEqual(["Archive", "Delete"]);
  });

  it("runs an action's click, and not a disabled one's", async () => {
    const onClick = vi.fn();
    const off = vi.fn();
    render(
      <SelectionBar
        actions={[
          { label: "Archive", icon: Archive, onClick },
          { label: "Delete", icon: Trash2, onClick: off, disabled: true },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Archive" }));
    await userEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onClick).toHaveBeenCalledOnce();
    expect(off).not.toHaveBeenCalled();
  });

  it("marks a destructive action with red text, not a filled button", () => {
    render(<SelectionBar actions={actions()} />);
    const del = screen.getByRole("button", { name: "Delete" });
    expect(del).toHaveClass("text-destructive-text");
    expect(del).not.toHaveClass("bg-destructive");
  });

  it("stacks each action's icon over its label in a flat bar", () => {
    render(<SelectionBar actions={actions()} />);
    const archive = screen.getByRole("button", { name: "Archive" });
    expect(archive).toHaveClass("flex-col", "flex-1");
    expect(archive.firstElementChild?.tagName.toLowerCase()).toBe("svg");
    expect(archive).not.toHaveClass("border");
  });
});
