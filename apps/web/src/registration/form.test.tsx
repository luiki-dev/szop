// What is tested: the focus after a refused form; the pages' tests cover the
// forms that have a refusal.
//
// Cases:
// - focusRefusal:
//   - does nothing, and does not throw, on a form with no refusal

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
