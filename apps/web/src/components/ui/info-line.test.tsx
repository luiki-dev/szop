// What is tested: the note with an icon.
//
// Cases:
// - InfoLine shows its text and hides its icon from screen readers

import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { InfoLine } from "./info-line.tsx";

it("InfoLine shows its text and hides its icon from screen readers", () => {
  render(<InfoLine icon={<svg data-testid="icon" />}>Copy of «A»</InfoLine>);
  expect(screen.getByText("Copy of «A»")).toBeInTheDocument();
  expect(screen.getByTestId("icon").parentElement).toHaveAttribute(
    "aria-hidden",
    "true",
  );
});
