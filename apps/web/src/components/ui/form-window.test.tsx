// What is tested: the fade of the form window, on a phone and on a desktop.
//
// Cases:
// - FormWindow:
//   - OP-176: the sheet and the dialog fade with the fade token, and only
//     under motion-safe, so reduced motion sets no transition

import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubMatchMedia } from "../../test/match-media.ts";
import { desktopQuery } from "../../shell/use-media-query.ts";
import { FormWindow } from "./form-window.tsx";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("FormWindow", () => {
  it.each([
    ["a phone", false],
    ["a desktop", true],
  ])(
    "OP-176: on %s it fades with the token, only under motion-safe",
    (_, desktop) => {
      stubMatchMedia({ [desktopQuery]: desktop });
      render(
        <FormWindow
          open
          onOpenChange={() => undefined}
          title="Edit item"
          finalFocus={() => true}
          picking={false}
        >
          body
        </FormWindow>,
      );

      const popup = screen.getByRole("dialog", { name: "Edit item" });
      const backdrop = document.querySelector(
        '[data-slot="sheet-overlay"], [class*="bg-backdrop"]',
      );
      for (const element of [popup, backdrop]) {
        const classes = (element?.className ?? "").split(" ");
        expect(classes).toContain("motion-safe:duration-(--duration-fade)");
        const motion = classes.filter((name) =>
          /transition|duration/.test(name),
        );
        expect(motion.every((name) => name.startsWith("motion-safe:"))).toBe(
          true,
        );
      }
    },
  );
});
