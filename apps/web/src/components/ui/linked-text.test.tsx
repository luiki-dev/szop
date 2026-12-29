// What is tested: LinkedText, a person's text with its links.
//
// Cases:
// - LinkedText:
//   - LST-7.2: a web address opens in a new tab with noopener noreferrer, and
//     the rest stays text

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LinkedText } from "./linked-text.tsx";

describe("LinkedText", () => {
  it("LST-7.2: a web address opens in a new tab with noopener noreferrer, and the rest stays text", () => {
    const { container } = render(
      <LinkedText text="Order at https://example.com/a today" />,
    );
    const link = screen.getByRole("link", { name: "https://example.com/a" });
    expect(link).toHaveAttribute("href", "https://example.com/a");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(container.textContent).toBe("Order at https://example.com/a today");
  });
});
