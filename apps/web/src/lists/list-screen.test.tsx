// What is tested: the title field of a list, alone.
//
// Cases:
// - BottomBar: sets --bar-offset to its height and clears it on leaving
// - TitleField:
//   - LST-1.2: with saveOnBlur, Enter leaves the field, and leaving saves
//   - LST-1.2: a name that comes while the field is left replaces what it shows

import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { act } from "react";
import { MemoryRouter } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { BottomBar } from "./list-screen.tsx";
import { TitleField } from "./list-parts.tsx";

const field = () => screen.getByRole("textbox", { name: "List name" });

describe("TitleField", () => {
  it("LST-1.2: with saveOnBlur, Enter leaves the field, and leaving saves", async () => {
    const onSave = vi.fn();
    render(
      <MemoryRouter>
        <TitleField
          initial="Party"
          saveOnBlur
          onSave={onSave}
          onCancel={vi.fn()}
        />
      </MemoryRouter>,
    );

    await userEvent.type(field(), " 2{Enter}");

    expect(field()).not.toHaveFocus();
    expect(onSave).toHaveBeenCalledExactlyOnceWith("Party 2");
  });

  it("LST-1.2: a name that comes while the field is left replaces what it shows", async () => {
    const onSave = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <TitleField
          initial="Party"
          saveOnBlur
          onSave={onSave}
          onCancel={vi.fn()}
        />
      </MemoryRouter>,
    );
    await userEvent.type(field(), " 2");
    await userEvent.tab();

    rerender(
      <MemoryRouter>
        <TitleField
          initial="PARTY 2"
          saveOnBlur
          onSave={onSave}
          onCancel={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(field()).toHaveValue("PARTY 2");
  });
});

describe("BottomBar", () => {
  it("APP-1.8: sets --bar-offset to the bar's height, and clears it on leaving", () => {
    const callbacks: (() => void)[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(callback: () => void) {
          callbacks.push(callback);
        }
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockReturnValue(76);
    render(<BottomBar>Go</BottomBar>);
    const style = document.documentElement.style;

    act(() => {
      callbacks.forEach((call) => {
        call();
      });
    });
    expect(style.getPropertyValue("--bar-offset")).toBe("76px");

    cleanup();
    expect(style.getPropertyValue("--bar-offset")).toBe("");
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });
});
