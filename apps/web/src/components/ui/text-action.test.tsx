import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { TextAction } from "./text-action.tsx";

describe("TextAction", () => {
  it("TextAction is a link with to and a button without", () => {
    render(
      <MemoryRouter>
        <TextAction to="/login">Log in</TextAction>
        <TextAction>Show</TextAction>
      </MemoryRouter>,
    );
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute(
      "href",
      "/login",
    );
    expect(screen.getByRole("button", { name: "Show" })).toHaveAttribute(
      "type",
      "button",
    );
  });

  it("a destructive TextAction is red", () => {
    render(<TextAction tone="destructive">Remove item</TextAction>);
    expect(screen.getByRole("button")).toHaveClass("text-destructive");
  });
});
