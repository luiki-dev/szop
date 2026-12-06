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
});
