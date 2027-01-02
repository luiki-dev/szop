// What is tested: the picture of a category, and the files it is drawn from.
//
// Cases:
// - CategoryIcon:
//   - CAT-5.1: every name of the set has its file, and no file lacks a name
//   - CAT-5.8: draws the named picture as decoration
//   - CAT-5.1: a name not in the set draws the neutral icon
//   - CAT-5.5: muted draws it in greyscale

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { categoryIconGroups, type CategoryIcon as Name } from "@szop/shared";
import { CategoryIcon } from "./category-icon.tsx";

const draw = (icon: Name, muted = false) =>
  render(<CategoryIcon icon={icon} muted={muted} />).container.querySelector(
    "img",
  ) as HTMLImageElement;

describe("CategoryIcon", () => {
  it("CAT-5.1: every name of the set has its file, and no file lacks a name", () => {
    const files = Object.keys(
      import.meta.glob("../../catalog/icons/*.svg"),
    ).map((path) => path.split("/").at(-1));
    const names = categoryIconGroups
      .flatMap((group) => [...group.icons])
      .map((name) => `${name}.svg`);
    expect(files.sort()).toEqual(names.sort());
  });

  it("CAT-5.8: draws the named picture as decoration", () => {
    const img = draw("fish");
    expect(img.getAttribute("src")).toContain("fish.svg");
    expect(img).toHaveAttribute("alt", "");
    expect(img).not.toHaveClass("grayscale");
  });

  it("CAT-5.1: a name not in the set draws the neutral icon", () => {
    expect(draw("unicorn" as Name).getAttribute("src")).toContain("label.svg");
  });

  it("CAT-5.5: muted draws it in greyscale", () => {
    expect(draw("fish", true)).toHaveClass("grayscale");
  });
});
