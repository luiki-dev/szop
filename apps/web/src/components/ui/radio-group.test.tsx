// What is tested: the radio group with its labelled 48 px rows.
//
// Cases:
// - RadioGroup:
//   - is a named group of radios, the chosen one checked, a pick reported
//   - the group can start with none chosen

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RadioGroup } from "./radio-group.tsx";

describe("RadioGroup", () => {
  it("is a named group of radios, the chosen one checked, a pick reported", () => {
    const onValueChange = vi.fn();
    render(
      <RadioGroup
        label="Order"
        value="a"
        onValueChange={onValueChange}
        options={[
          { value: "a", label: "Current order" },
          { value: "b", label: "Lidl" },
        ]}
      />,
    );

    const group = screen.getByRole("radiogroup", { name: "Order" });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Current order" })).toBeChecked();
    expect(
      screen.getByRole("radio", { name: "Lidl" }).closest("label"),
    ).toHaveClass("min-h-12");
    fireEvent.click(screen.getByText("Lidl"));
    expect(onValueChange).toHaveBeenCalledWith("b");
  });

  it("the group can start with none chosen", () => {
    render(
      <RadioGroup
        label="Order"
        value={null}
        onValueChange={() => {}}
        options={[{ value: "b", label: "Lidl" }]}
      />,
    );

    const radio = screen.getByRole("radio", { name: "Lidl" });
    expect(radio).not.toBeChecked();
  });
});
