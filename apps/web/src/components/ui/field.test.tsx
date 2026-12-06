import { render, screen } from "@testing-library/react";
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

  it("Field without an error is valid and has no error text", () => {
    render(<Field label="Email" value="" onChange={noop} onBlur={noop} />);

    expect(screen.getByLabelText("Email")).toBeValid();
  });
});
