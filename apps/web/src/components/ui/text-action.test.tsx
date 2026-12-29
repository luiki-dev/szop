// What is tested: the action that looks like a link, and the line below a card.
//
// Cases:
// - TextAction:
//   - TextAction is a link with to and a button without
//   - a busy TextAction shows a spinner, says aria-busy and ignores clicks
//   - a busy link does not navigate or call onClick
//   - a link that is not busy navigates, with or without onClick
//   - a button without onClick can be clicked
//   - a destructive TextAction is red, and a default one is a link color
// - CardFooterLine:
//   - ADR 0086, decision 7: a plain footer link goes to its page and is neither
//     busy nor disabled
//   - ADR 0086, decision 7: a disabled footer link is inert and says so
//   - ADR 0086, decision 7: a busy footer link shows a spinner and takes no
//     more clicks

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { describe, expect, it } from "vitest";
import { CardFooterLine, TextAction } from "./text-action.tsx";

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

  it("a busy TextAction shows a spinner, says aria-busy and ignores clicks", async () => {
    let clicks = 0;
    render(
      <TextAction
        busy
        onClick={() => {
          clicks++;
        }}
      >
        Send again
      </TextAction>,
    );
    const button = screen.getByRole("button", { name: "Send again" });

    await userEvent.click(button);

    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector("svg")).not.toBeNull();
    expect(clicks).toBe(0);
  });

  it("a busy link does not navigate or call onClick", async () => {
    let clicks = 0;
    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="/"
            element={
              <TextAction
                to="/next"
                busy
                onClick={() => {
                  clicks++;
                }}
              >
                Go
              </TextAction>
            }
          />
          <Route path="/next" element={<p>Next page</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole("link", { name: "Go" }));

    expect(screen.queryByText("Next page")).toBeNull();
    expect(clicks).toBe(0);
  });

  it("a link that is not busy navigates, with or without onClick", async () => {
    render(
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<TextAction to="/next">Go</TextAction>} />
          <Route path="/next" element={<p>Next page</p>} />
        </Routes>
      </MemoryRouter>,
    );

    await userEvent.click(screen.getByRole("link", { name: "Go" }));

    expect(screen.getByText("Next page")).toBeVisible();
  });

  it("a button without onClick can be clicked", async () => {
    // React reports a throwing handler to window, not to the test.
    const errors: unknown[] = [];
    const record = (event: ErrorEvent) => {
      event.preventDefault();
      errors.push(event.error);
    };
    window.addEventListener("error", record);
    render(<TextAction>Show</TextAction>);

    await userEvent.click(screen.getByRole("button", { name: "Show" }));

    window.removeEventListener("error", record);
    expect(errors).toEqual([]);
  });

  it("a destructive TextAction is red, and a default one is a link color", () => {
    render(
      <>
        <TextAction tone="destructive">Remove item</TextAction>
        <TextAction>Show</TextAction>
      </>,
    );
    expect(screen.getByRole("button", { name: "Remove item" })).toHaveClass(
      "text-destructive",
    );
    expect(screen.getByRole("button", { name: "Show" })).toHaveClass(
      "text-link",
    );
    expect(screen.getByRole("button", { name: "Show" })).not.toHaveClass(
      "text-destructive",
    );
  });
});

describe("CardFooterLine", () => {
  const footer = (props: { disabled?: boolean; busy?: boolean }) =>
    render(
      <MemoryRouter>
        <Routes>
          <Route
            path="/"
            element={
              <CardFooterLine question="No account?" to="/register" {...props}>
                Create account
              </CardFooterLine>
            }
          />
          <Route path="/register" element={<p>Register page</p>} />
        </Routes>
      </MemoryRouter>,
    );
  const link = () => screen.getByRole("link", { name: "Create account" });

  it("ADR 0086, decision 7: a plain footer link goes to its page and is neither busy nor disabled", async () => {
    footer({});
    expect(link()).not.toHaveAttribute("aria-busy");
    expect(link()).not.toHaveAttribute("aria-disabled");
    expect(link()).not.toHaveAttribute("tabindex");
    expect(link()).not.toHaveClass("pointer-events-none");
    expect(link().querySelector("svg")).toBeNull();
    await userEvent.click(link());
    expect(screen.getByText("Register page")).toBeInTheDocument();
  });

  it("ADR 0086, decision 7: a disabled footer link is inert and says so", async () => {
    footer({ disabled: true });
    expect(link()).toHaveAttribute("aria-disabled", "true");
    expect(link()).toHaveAttribute("tabindex", "-1");
    expect(link()).toHaveClass("pointer-events-none", "opacity-50");
    await userEvent.click(link(), { pointerEventsCheck: 0 });
    expect(screen.queryByText("Register page")).toBeNull();
  });

  it("ADR 0086, decision 7: a busy footer link shows a spinner and takes no more clicks", async () => {
    footer({ busy: true });
    expect(link()).toHaveAttribute("aria-busy", "true");
    expect(link().querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    await userEvent.click(link());
    expect(screen.queryByText("Register page")).toBeNull();
  });
});
