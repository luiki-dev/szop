// What is tested: the card that is one of several on a page (section.tsx).
//
// Cases:
// - Section:
//   - is a region named by its title, with its content under the heading

import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Section } from "./section.tsx";

describe("Section", () => {
  it("is a region named by its title, with its content under the heading", () => {
    render(<Section title="This device">Content</Section>);

    const region = screen.getByRole("region", { name: "This device" });
    expect(
      within(region).getByRole("heading", { level: 2, name: "This device" }),
    ).toBeInTheDocument();
    expect(region).toHaveTextContent("Content");
  });
});
