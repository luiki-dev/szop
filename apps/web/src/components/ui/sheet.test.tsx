// What is tested: what a sheet draws for each side, and in the haul's colors.
//
// Cases:
// - Sheet:
//   - a bottom sheet shows its title and a close button
//   - a sheet is a side menu by default: a hidden title, a corner close button,
//     no handle
//   - a bottom sheet draws a handle and a visible title, with the close button
//     in the row
//   - a haul sheet takes the haul colors on its surface, handle and close
//     button

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Sheet, SheetContent } from "./sheet.tsx";

describe("Sheet", () => {
  it("a bottom sheet shows its title and a close button", () => {
    render(
      <Sheet open>
        <SheetContent title="Edit item" closeLabel="Close" side="bottom">
          body
        </SheetContent>
      </Sheet>,
    );
    expect(
      screen.getByRole("dialog", { name: "Edit item" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Edit item" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Close" })).toBeVisible();
  });

  const sheet = (props: {
    side?: "left" | "bottom";
    surface?: "card" | "haul";
  }) =>
    render(
      <Sheet open>
        <SheetContent title="Menu" {...props}>
          body
        </SheetContent>
      </Sheet>,
    );
  const popup = () => screen.getByRole("dialog", { name: "Menu" });
  const handle = () =>
    popup().querySelector(':scope > span[aria-hidden="true"]');

  it("a sheet is a side menu by default: a hidden title, a corner close button, no handle", () => {
    sheet({});
    expect(popup()).toHaveClass("inset-y-0", "bg-card");
    expect(popup()).not.toHaveClass("bg-haul");
    expect(screen.getByRole("heading", { name: "Menu" })).toHaveClass(
      "sr-only",
    );
    expect(screen.getByRole("button", { name: "Close" })).toHaveClass(
      "absolute",
    );
    expect(handle()).toBeNull();
  });

  it("a bottom sheet draws a handle and a visible title, with the close button in the row", () => {
    sheet({ side: "bottom" });
    expect(popup()).not.toHaveClass("inset-y-0");
    expect(popup()).toHaveClass("bottom-0", "bg-card");
    expect(handle()).toHaveClass("bg-border");
    expect(screen.getByRole("heading", { name: "Menu" })).not.toHaveClass(
      "sr-only",
    );
    const close = screen.getByRole("button", { name: "Close" });
    expect(close).toHaveClass("-mr-2");
    expect(close).not.toHaveClass("absolute");
    expect(close).not.toHaveClass("text-haul-foreground");
  });

  it("a haul sheet takes the haul colors on its surface, handle and close button", () => {
    sheet({ side: "bottom", surface: "haul" });
    expect(popup()).toHaveClass("bg-haul", "text-haul-foreground");
    expect(popup()).not.toHaveClass("bg-card");
    expect(handle()).toHaveClass("bg-haul-chip");
    expect(handle()).not.toHaveClass("bg-border");
    expect(screen.getByRole("button", { name: "Close" })).toHaveClass(
      "text-haul-foreground",
    );
  });
});
