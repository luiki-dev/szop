// What is tested: ↑ and ↓ in the icon grid of the category window, on the real
// page with the app's keyboard. jsdom lays nothing out, so the places of the
// choices are given: "Default" on a row of its own, then three icons in a row.
//
// Cases:
// - IconGrid:
//   - CAT-5.2: ↑ and ↓ go to the nearest choice in the row above or below
//   - CAT-5.2: ← and → go one by one, and ↑ on the first row goes back by one
//   - CAT-5.2: an arrow with Ctrl, Alt or Command is left to the browser

import { fireEvent, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { desktopQuery } from "../shell/use-media-query.ts";
import { stubMatchMedia } from "../test/match-media.ts";
import { openCategoryMode, press } from "../test/screens.ts";

async function openGrid() {
  await openCategoryMode();
  await press("button", "Bakery actions");
  await press("menuitem", "Edit");
  await press("button", /^Icon/);
  const group = await screen.findByRole("radiogroup", { name: "Icon" });
  return within(group).getAllByRole("radio");
}

describe("IconGrid", () => {
  beforeEach(() => {
    stubMatchMedia({ [desktopQuery]: true });
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(
      function (this: Element) {
        const radios = [...document.querySelectorAll('[role="radio"]')];
        const at = radios.indexOf(this);
        // "Default" as wide as the three icons of a row.
        return at <= 0
          ? new DOMRect(0, 0, 150, 48)
          : new DOMRect(
              ((at - 1) % 3) * 50,
              (1 + Math.floor((at - 1) / 3)) * 50,
              48,
              48,
            );
      },
    );
  });

  it("CAT-5.2: ↑ and ↓ go to the nearest choice in the row above or below", async () => {
    const radios = await openGrid();
    const at = (i: number) => radios[i] as HTMLElement;
    at(2).focus();

    await userEvent.keyboard("{ArrowDown}");
    expect(at(5)).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    expect(at(8)).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}{ArrowUp}{ArrowUp}");
    expect(at(0)).toHaveFocus();
    // The middle of "Default" is over the second icon.
    await userEvent.keyboard("{ArrowDown}");
    expect(at(2)).toHaveFocus();
  });

  it("CAT-5.2: ← and → go one by one, and ↑ on the first row goes back by one", async () => {
    const radios = await openGrid();
    const at = (i: number) => radios[i] as HTMLElement;
    at(3).focus();

    await userEvent.keyboard("{ArrowRight}");
    expect(at(4)).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(at(2)).toHaveFocus();
    at(0).focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();
  });

  it("CAT-5.2: an arrow with Ctrl, Alt or Command is left to the browser", async () => {
    const radios = await openGrid();
    const at = radios[2] as HTMLElement;
    at.focus();

    for (const key of ["ctrlKey", "altKey", "metaKey"]) {
      expect(fireEvent.keyDown(at, { key: "ArrowDown", [key]: true })).toBe(
        true,
      );
      expect(at).toHaveFocus();
    }
  });
});
