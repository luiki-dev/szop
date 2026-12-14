// What is tested: the step of a unit and the increase by it (step.ts).
//
// Cases:
// - stepOf:
//   - is 1000 without a unit
//   - gives the step of the unit
//   - is 1000 for an unknown ID
// - increased:
//   - adds the step to a quantity
//   - doubles the step when there is no quantity

import { describe, expect, it } from "vitest";
import { increased, stepOf } from "./step.ts";

const units = [
  { id: "kg", name: "kg", step: 500 },
  { id: "pcs", name: "pcs", step: 1000 },
];

describe("stepOf", () => {
  it("is 1000 without a unit", () => {
    expect(stepOf(null, units)).toBe(1000);
  });
  it("gives the step of the unit", () => {
    expect(stepOf("kg", units)).toBe(500);
  });
  it("is 1000 for an unknown ID", () => {
    expect(stepOf("nope", units)).toBe(1000);
  });
});

describe("increased", () => {
  it("adds the step to a quantity", () => {
    expect(increased(300, 500)).toBe(800);
  });
  it("doubles the step when there is no quantity", () => {
    expect(increased(null, 100000)).toBe(200000);
  });
});
