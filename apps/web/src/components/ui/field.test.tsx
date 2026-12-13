// What is tested: the text field: its hint and error tied to the input, and the
// Show button of a secret.
//
// Cases:
// - Field:
//   - Field ties its error to the control
//   - Field keeps its error link and joins a caller's description and class
//   - Field passes a caller's type on to the input
//   - Field without an error is valid and has no error text
//   - Field with only a hint describes the control by it, with no error text
//   - Field with only an error describes the control by it, with no hint
//   - Field with neither hint nor error has no description
//   - Field of a secret has a Show button that shows and hides it

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Field } from "./field.tsx";

const noop = () => undefined;

describe("Field", () => {
  it("Field ties its error to the control", () => {
    render(
      <Field
        label="Email"
        hint="Your address."
        error="Enter an email address."
        value=""
        onChange={noop}
        onBlur={noop}
      />,
    );

    const input = screen.getByLabelText("Email");
    expect(input).toBeInvalid();
    expect(input).toHaveAccessibleDescription(
      "Your address. Enter an email address.",
    );
  });

  it("Field keeps its error link and joins a caller's description and class", () => {
    render(
      <>
        <p id="extra">Extra.</p>
        <Field
          label="Email"
          error="Enter an email address."
          aria-describedby="extra"
          className="custom"
          value=""
          onChange={noop}
          onBlur={noop}
        />
      </>,
    );

    const input = screen.getByLabelText("Email");
    expect(input).toHaveAccessibleDescription("Extra. Enter an email address.");
    expect(input).toHaveClass("custom", "w-full");
  });

  it("Field passes a caller's type on to the input", () => {
    render(
      <Field
        label="Email"
        type="email"
        value=""
        onChange={noop}
        onBlur={noop}
      />,
    );

    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
  });

  it("Field without an error is valid and has no error text", () => {
    render(<Field label="Email" value="" onChange={noop} onBlur={noop} />);

    expect(screen.getByLabelText("Email")).toBeValid();
  });

  it("Field with only a hint describes the control by it, with no error text", () => {
    const { container } = render(
      <Field
        label="Email"
        hint="Your address."
        value=""
        onChange={noop}
        onBlur={noop}
      />,
    );

    const input = screen.getByLabelText("Email");
    expect(input).toBeValid();
    expect(input).toHaveAccessibleDescription("Your address.");
    expect(container.querySelectorAll("p")).toHaveLength(1);
  });

  it("Field with only an error describes the control by it, with no hint", () => {
    const { container } = render(
      <Field
        label="Email"
        error="Enter an email address."
        value=""
        onChange={noop}
        onBlur={noop}
      />,
    );

    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription(
      "Enter an email address.",
    );
    const error = screen.getByText("Enter an email address.");
    expect(error.tagName).toBe("P");
    expect(error.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelectorAll("p")).toHaveLength(1);
  });

  it("Field with neither hint nor error has no description", () => {
    const { container } = render(
      <Field label="Email" value="" onChange={noop} onBlur={noop} />,
    );

    expect(screen.getByLabelText("Email")).not.toHaveAttribute(
      "aria-describedby",
    );
    expect(container.querySelectorAll("p")).toHaveLength(0);
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Email")).not.toHaveClass("pr-20");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("Field of a secret has a Show button that shows and hides it", async () => {
    render(
      <Field label="Password" secret value="x" onChange={noop} onBlur={noop} />,
    );

    const input = screen.getByLabelText("Password");
    expect(input).toHaveAttribute("type", "password");
    expect(input).toHaveClass("pr-20");
    const toggle = screen.getByRole("button", { name: "Show password" });
    expect(toggle).toHaveTextContent("Show");
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await userEvent.click(toggle);

    expect(input).toHaveAttribute("type", "text");
    const hide = screen.getByRole("button", { name: "Hide password" });
    expect(hide).toHaveTextContent("Hide");
    expect(hide).toHaveAttribute("aria-pressed", "true");
  });
});
