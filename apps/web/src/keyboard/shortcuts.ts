// Purpose: the one list of the app's keyboard shortcuts.
// Logic: each has its key, the section of the ? window it stands in and its
// label; one that opens a screen has the screen's path too. Turns a key press
// into the name the list uses: a letter is the Latin one the press typed, else
// the one in the same place of a Latin keyboard, so the shortcuts work on a
// Ukrainian layout too. Someone logged in has no shortcut to the login.
// Exports: `shortcuts` and `ShortcutId`, for the controls (data-shortcut), the
// rows' actions, the listener, the ? window and the labels; `shortcutsFor`, for
// the listener and the ? window; `keyOf`, for the listener.

import type { MessageDescriptor } from "@lingui/core";
import { msg } from "@lingui/core/macro";

export const shortcuts = {
  "go-lists": { key: "G L", section: "screens", label: msg`Lists`, to: "/" },
  "go-archive": {
    key: "G A",
    section: "screens",
    label: msg`Archive`,
    to: "/archive",
  },
  "go-catalog": {
    key: "G C",
    section: "screens",
    label: msg`Catalog`,
    to: "/catalog",
  },
  "go-units": {
    key: "G U",
    section: "screens",
    label: msg`Units`,
    to: "/units",
  },
  "go-templates": {
    key: "G T",
    section: "screens",
    label: msg`Templates`,
    to: "/templates",
  },
  "go-settings": {
    key: "G S",
    section: "screens",
    label: msg`Settings`,
    to: "/settings",
  },
  "go-login": {
    key: "G I",
    section: "screens",
    label: msg`Log in`,
    to: "/login",
  },

  "expand-all": {
    key: "Shift+ArrowRight",
    section: "moving",
    label: msg`Expand all`,
  },
  "collapse-all": {
    key: "Shift+ArrowLeft",
    section: "moving",
    label: msg`Collapse all`,
  },
  back: { key: "Escape", section: "moving", label: msg`Close or go back` },

  check: { key: "Space", section: "row", label: msg`To the cart, or back` },
  select: { key: "X", section: "row", label: msg`Select` },
  "row-menu": { key: "M", section: "row", label: msg`The row's menu` },
  delete: { key: "D", section: "row", label: msg`Delete` },
  undo: { key: "Z", section: "row", label: msg`Undo` },

  create: {
    key: "N",
    section: "screen",
    label: msg`New list, product or unit`,
  },
  add: { key: "A", section: "screen", label: msg`Add an item` },
  browse: { key: "C", section: "screen", label: msg`Add from the catalog` },
  cart: { key: "H", section: "screen", label: msg`Show the cart` },
  rename: { key: "R", section: "screen", label: msg`Rename` },
  "edit-categories": {
    key: "E",
    section: "screen",
    label: msg`Edit categories`,
  },
  search: { key: "/", section: "screen", label: msg`Search` },
  "screen-menu": {
    key: "Shift+M",
    section: "screen",
    label: msg`The screen's menu`,
  },

  labels: {
    key: "F",
    section: "help",
    label: msg`Show the shortcuts on the buttons`,
  },
  help: { key: "?", section: "help", label: msg`Show this window` },
} satisfies Record<
  string,
  {
    key: string;
    section: "screens" | "moving" | "row" | "screen" | "help";
    label: MessageDescriptor;
    to?: string;
  }
>;

export type ShortcutId = keyof typeof shortcuts;

export const shortcutsFor = (loggedIn: boolean) =>
  Object.values(shortcuts).filter(
    (one) => !(loggedIn && one === shortcuts["go-login"]),
  );

// The key's name in the list above: "N", "Shift+M", "/", "Space", "ArrowDown".
export function keyOf(event: KeyboardEvent): string {
  const shift = event.shiftKey ? "Shift+" : "";
  if (event.key === " ") return "Space";
  if (event.key.length > 1) return shift + event.key;
  if (/^[a-z]$/i.test(event.key)) return shift + event.key.toUpperCase();
  // Another alphabet's letter: the key's place decides.
  if (/^\p{L}$/u.test(event.key) && event.code.startsWith("Key"))
    return shift + event.code.slice(3);
  // On a Ukrainian layout the key of / and ? types a dot and a comma.
  if (event.code === "Slash" && /^[.,]$/.test(event.key))
    return event.shiftKey ? "?" : "/";
  return event.key;
}
