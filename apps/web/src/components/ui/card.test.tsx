// What is tested: the card, as a form and with a picture.
//
// Cases:
// - Card:
//   - Card with a picture puts it before the content
//   - Card as a form is a form that does not validate on its own
//   - Card as a div marks itself and takes no form attributes

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card } from "./card.tsx";

describe("Card", () => {
  it("Card with a picture puts it before the content", () => {
    render(
      <Card picture={{ src: "/x.svg", alt: "A drawing" }}>
        <h2>Heading</h2>
      </Card>,
    );

    const picture = screen.getByRole("img", { name: "A drawing" });
    const heading = screen.getByRole("heading", { name: "Heading" });
    expect(
      picture.compareDocumentPosition(heading) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("Card as a form is a form that does not validate on its own", () => {
    const { container } = render(<Card as="form">x</Card>);

    expect(container.querySelector("form")).toHaveAttribute("novalidate");
  });

  it("Card as a div marks itself and takes no form attributes", () => {
    const { container } = render(<Card>x</Card>);

    expect(container.firstElementChild).toHaveAttribute("data-card", "");
    expect(container.firstElementChild).not.toHaveAttribute("novalidate");
    const form = render(<Card as="form">x</Card>).container;
    expect(form.querySelector("form")).not.toHaveAttribute("data-card");
  });
});
