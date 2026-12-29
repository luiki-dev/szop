// What is tested: the list of the shortcuts and `keyOf`, the name of a press.
// Cases:
// - no two shortcuts share a key, but the two of Settings, which has no rows
//   and no cart
// - KEY-2.6: a letter is the one typed, or the one in the same place on a
//   keyboard without Latin letters (Latin, capital, Ukrainian, a Latin letter
//   that moved, the signs)

import { expect, it } from "vitest";
import { keyOf, shortcuts } from "./shortcuts.ts";

it("no two shortcuts share a key, but the two of Settings", () => {
  // The keys that move the focus are the listener's own.
  const keys = [
    ...["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"],
    ...["J", "K", "G", "Enter"],
    ...Object.values(shortcuts).map(({ key }) => key),
  ];
  // R also renames a row, and H also opens the cart.
  expect(keys.filter((key, at) => keys.indexOf(key) !== at)).toEqual([
    shortcuts.name.key,
    shortcuts.hand.key,
  ]);
});

it.each([
  ["n", "KeyN", false, "N"],
  ["N", "KeyN", false, "N"],
  ["M", "KeyM", true, "Shift+M"],
  // Ukrainian: т stands on N, ь on M.
  ["т", "KeyN", false, "N"],
  ["Ь", "KeyM", true, "Shift+M"],
  // A French keyboard types A on the key of Q.
  ["a", "KeyQ", false, "A"],
  // A letter of its own key, not one of the 26.
  ["ö", "Semicolon", false, "ö"],
  ["/", "Slash", false, "/"],
  ["?", "Slash", true, "?"],
  [".", "Slash", false, "/"],
  [",", "Slash", true, "?"],
  [".", "Period", false, "."],
  [" ", "Space", false, "Space"],
  ["ArrowRight", "ArrowRight", true, "Shift+ArrowRight"],
])(
  "KEY-2.6: a press that types %j on %s (Shift: %s) is %s",
  (key, code, shiftKey, name) => {
    expect(keyOf(new KeyboardEvent("keydown", { key, code, shiftKey }))).toBe(
      name,
    );
  },
);
