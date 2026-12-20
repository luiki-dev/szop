// What is tested: FormField's optional label, and FieldRow.
//
// Cases:
// - FormField:
//   - APP-6.1: an optional field's accessible name ends with "(optional)"
//   - APP-6.1: a field that is not optional keeps its plain name
// - FieldRow:
//   - APP-6.1: holds its fields in one grid row that lines the labels up

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FieldRow, FormField } from "./form-field.tsx";

describe("FormField", () => {
  it("APP-6.1: an optional field's accessible name ends with (optional)", () => {
    render(
      <FormField label="Note" htmlFor="n" optional>
        <input id="n" />
      </FormField>,
    );

    expect(
      screen.getByRole("textbox", { name: "Note (optional)" }),
    ).toBeInTheDocument();
  });

  it("APP-6.1: a field that is not optional keeps its plain name", () => {
    render(
      <FormField label="Name" htmlFor="n">
        <input id="n" />
      </FormField>,
    );

    expect(screen.getByRole("textbox", { name: "Name" })).toBeInTheDocument();
  });
});

describe("FieldRow", () => {
  it("APP-6.1: holds its fields in one grid row that lines the labels up", () => {
    render(
      <FieldRow>
        <FormField label="A" htmlFor="a">
          <input id="a" />
        </FormField>
        <FormField label="B" htmlFor="b">
          <input id="b" />
        </FormField>
      </FieldRow>,
    );

    const row = screen.getByLabelText("A").parentElement?.parentElement;
    expect(row).toHaveClass("grid");
    expect(row).toContainElement(screen.getByLabelText("B"));
  });
});
