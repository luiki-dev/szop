// What is tested: the house button: its looks, its size and the busy state.
//
// Cases:
// - Button:
//   - styles each variant with its roles
//   - draws the outline's border on a link too
//   - is at least 48 px tall in every size
//   - a busy button keeps its label, shows a spinner and is aria-busy
//   - a busy button ignores clicks
//   - a busy button is not disabled
//   - a busy button's width is unchanged: the label stays, the spinner takes no
//     room
//   - a busy submit button does not submit its form
//   - OP-177: a blocked button is aria-disabled, looks disabled, keeps its
//     focus and its click

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, buttonVariants } from "./button.tsx";

// The Button shadcn/ui copied in, restyled to Szop's roles
// (visual-design.md, sections 2 and 3).
describe("Button", () => {
  it("styles each variant with its roles", () => {
    render(
      <>
        <Button>Primary</Button>
        <Button variant="outline">Outline</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="destructive">Delete</Button>
      </>,
    );

    const classes = (name: string) =>
      screen.getByRole("button", { name }).className.split(" ");
    expect(classes("Primary")).toEqual(
      expect.arrayContaining(["bg-primary", "text-primary-foreground"]),
    );
    expect(classes("Outline")).toEqual(
      expect.arrayContaining(["bg-card", "border-input"]),
    );
    expect(classes("Ghost")).toEqual(expect.arrayContaining(["text-link"]));
    expect(classes("Delete")).toEqual(
      expect.arrayContaining(["bg-destructive", "text-destructive-foreground"]),
    );
  });

  // A link takes the classes unmerged, so a transparent border in the base
  // would hide the outline's.
  it("draws the outline's border on a link too", () => {
    const classes = buttonVariants({ variant: "outline" }).split(" ");
    expect(classes).not.toContain("border-transparent");
    for (const variant of ["default", "ghost", "destructive"] as const)
      expect(buttonVariants({ variant }).split(" ")).toContain(
        "border-transparent",
      );
  });

  it("is at least 48 px tall in every size", () => {
    expect(buttonVariants({ size: "default" }).split(" ")).toContain(
      "min-h-12",
    );
    expect(buttonVariants({ size: "icon" }).split(" ")).toContain("size-12");
  });

  it("a busy button keeps its label, shows a spinner and is aria-busy", () => {
    render(<Button busy>Save</Button>);

    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
  });

  it("a busy button ignores clicks", async () => {
    const onClick = vi.fn();
    render(
      <Button busy onClick={onClick}>
        Save
      </Button>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it("a busy button is not disabled", () => {
    render(<Button busy>Save</Button>);

    const button = screen.getByRole("button", { name: "Save" });
    expect(button).not.toBeDisabled();
    button.focus();
    expect(button).toHaveFocus();
  });

  it("a busy button's width is unchanged: the label stays, the spinner takes no room", () => {
    render(
      <>
        <Button busy>Save</Button>
        <Button busy className="w-full">
          Wide
        </Button>
      </>,
    );

    // jsdom has no layout, so the guarantee is the classes. Intrinsic width:
    // the label is invisible but in the layout (and the name), the spinner
    // absolute over it. Full width (w-full): the label stays visible and the
    // spinner hangs before it in a zero-size slot.
    const narrow = screen.getByRole("button", { name: "Save" });
    expect(narrow.querySelector("[data-slot=button-label]")).toHaveClass(
      "contents",
      "[button:not(.w-full)>&]:invisible",
    );
    expect(narrow.querySelector("[data-slot=button-spinner]")).toHaveClass(
      "absolute",
      "inset-0",
      "[.w-full>&]:size-0",
    );
    expect(screen.getByRole("button", { name: "Wide" })).toHaveClass("w-full");
  });

  it("a busy submit button does not submit its form", async () => {
    const onSubmit = vi.fn((event: React.SyntheticEvent) => {
      event.preventDefault();
    });
    render(
      <form onSubmit={onSubmit}>
        <Button busy type="submit">
          Save
        </Button>
      </form>,
    );

    await userEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("OP-177: a blocked button is aria-disabled, looks disabled, keeps its focus and its click", async () => {
    const onClick = vi.fn();
    render(
      <Button blocked onClick={onClick}>
        Save
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).not.toBeDisabled();
    expect(button.className.split(" ")).toContain("aria-disabled:opacity-50");
    await userEvent.tab();
    expect(button).toHaveFocus();
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
