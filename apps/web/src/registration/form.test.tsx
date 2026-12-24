// What is tested: the focus after a refused form and when a field's error
// shows; the pages' tests cover the forms that have a refusal.
//
// Cases:
// - focusRefusal:
//   - does nothing, and does not throw, on a form with no refusal
// - shownError:
//   - a cleared field loses its error; leaving an empty one changes nothing
//   - typing only takes a shown error back; leaving shows the verdict

import { describe, expect, it } from "vitest";
import { focusRefusal, shownError } from "./form.tsx";

describe("focusRefusal", () => {
  it("does nothing, and does not throw, on a form with no refusal", () => {
    const form = document.createElement("form");
    form.innerHTML = '<input aria-invalid="false" />';

    expect(() => {
      focusRefusal(form);
    }).not.toThrow();
  });
});

describe("shownError", () => {
  it("a cleared field loses its error; leaving an empty one changes nothing", () => {
    expect(shownError("change", "", "No.", "Enter it.")).toBeUndefined();
    expect(shownError("leave", "", "Enter it.", "Enter it.")).toBe("Enter it.");
    expect(shownError("leave", "", undefined, "Enter it.")).toBeUndefined();
  });

  it("typing only takes a shown error back; leaving shows the verdict", () => {
    expect(shownError("change", "a", undefined, "No.")).toBeUndefined();
    expect(shownError("change", "ab", "No.", undefined)).toBeUndefined();
    expect(shownError("leave", "a", undefined, "No.")).toBe("No.");
  });
});
