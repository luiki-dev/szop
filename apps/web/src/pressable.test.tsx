// What is tested: that what can be clicked says so. Each screen of
// test/screens.ts is opened with its data and its windows, and its rows are
// looked up; jsdom applies no CSS, so the tests look for the utility's class.
//
// Cases:
// - APP-8.1: every main control of a row, cart chip and row of a picker is, or
//   is in, a pressable element (one case per screen)

import { describe, expect, it } from "vitest";
import { screens } from "./test/screens.ts";

const rows = [
  // A category with nothing in it is a group: it does nothing (APP-8.2).
  '[data-row-main]:not([role="group"])',
  // The cart's chips, "+N more" included; its handle is no row.
  'section[aria-label="Cart"] button:not([data-shortcut])',
  // Pickers: categories, icons, suggestions, options of a window.
  '[role="radio"]',
  '[role="option"]',
  // Base UI's own radios have a hidden input beside them.
  'input[type="radio"]:not([aria-hidden])',
  'li > label input[type="checkbox"]',
  // A contact's shared lists and the menu's entries.
  '[role="dialog"] li a',
].join();

describe("APP-8.1: rows are highlighted", () => {
  it.each(screens)("$name", async ({ open }) => {
    await open();

    const bare = [...document.querySelectorAll(rows)].filter(
      (row) => !row.closest(".pressable, .pressable-dark"),
    );

    expect(bare.map((row) => row.outerHTML.slice(0, 120))).toEqual([]);
  });
});
