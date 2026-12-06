import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { FormError } from "./form-error.tsx";

it("FormError is an alert and takes focus", () => {
  render(<FormError>Wrong email or password.</FormError>);
  const alert = screen.getByRole("alert");
  expect(alert).toHaveTextContent("Wrong email or password.");
  expect(alert).toHaveFocus();
});
