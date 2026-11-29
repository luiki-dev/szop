import { describe, expect, it } from "vitest";
import { focusRefusal } from "./form.tsx";

describe("focusRefusal", () => {
  it("does nothing, and does not throw, on a form with no refusal", () => {
    const form = document.createElement("form");
    form.innerHTML = '<input aria-invalid="false" />';

    expect(() => {
      focusRefusal(form);
    }).not.toThrow();
  });
});
