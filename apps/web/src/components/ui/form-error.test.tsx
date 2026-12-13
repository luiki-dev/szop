// What is tested: the red error box and its focus.
//
// Cases:
// - FormError is an alert and takes focus
// - FormError with focus off keeps the focus where it is and carries its id

import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { FormError } from "./form-error.tsx";

it("FormError is an alert and takes focus", () => {
  render(<FormError>Wrong email or password.</FormError>);
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("Wrong email or password.");
  expect(alert).toHaveFocus();
});

it("FormError with focus off keeps the focus where it is and carries its id", () => {
  render(
    <>
      <input aria-label="Name" autoFocus />
      <FormError id="why" focus={false}>
        Limit reached.
      </FormError>
    </>,
  );
  expect(screen.getByRole("alert")).toHaveAttribute("id", "why");
  expect(screen.getByRole("textbox")).toHaveFocus();
});
