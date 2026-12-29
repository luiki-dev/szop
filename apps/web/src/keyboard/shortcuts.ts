// Purpose: the one list of the app's keyboard shortcuts.
// Logic: each has its key, the section of the ? window it stands in ("here":
// under the row or under the screen, whichever has it) and its label; one that
// opens a screen has the screen's path too. Turns a key press
// into the name the list uses: a letter is the Latin one the press typed, else
// the one in the same place of a Latin keyboard, so the shortcuts work on a
// Ukrainian layout too. A key can stand twice, for things no screen has both
// of. Someone logged in has no shortcut to the login.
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
  "go-contacts": {
    key: "G K",
    section: "screens",
    label: msg`Contacts`,
    to: "/contacts",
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
  undo: { key: "Z", section: "moving", label: msg`Undo` },
  colors: {
    key: "T",
    section: "moving",
    label: msg`Change the color scheme`,
  },

  check: { key: "Space", section: "here", label: msg`To the cart, or back` },
  select: { key: "X", section: "here", label: msg`Select` },
  "row-menu": { key: "M", section: "here", label: msg`The row's menu` },
  archive: {
    key: "V",
    section: "here",
    label: msg`To the archive, or back`,
  },
  order: { key: "O", section: "here", label: msg`Categories order` },
  delete: { key: "D", section: "here", label: msg`Delete` },

  create: {
    key: "N",
    section: "here",
    label: msg`New list, product, unit or contact`,
  },
  add: { key: "A", section: "here", label: msg`Add items` },
  browse: { key: "C", section: "here", label: msg`Add from the catalog` },
  cart: { key: "H", section: "here", label: msg`Show the cart` },
  rename: { key: "R", section: "here", label: msg`Rename` },
  "edit-categories": {
    key: "E",
    section: "here",
    label: msg`Edit categories`,
  },
  search: { key: "/", section: "here", label: msg`Search` },
  "screen-menu": {
    key: "Shift+M",
    section: "here",
    label: msg`The screen's menu`,
  },

  "list-note": { key: "Shift+N", section: "here", label: msg`List note` },
  share: { key: "S", section: "here", label: msg`Share` },
  "open-link": { key: "L", section: "here", label: msg`Open link` },

  // Settings' own. R and H do something else on the screens with a list.
  name: { key: "R", section: "here", label: msg`Your name` },
  password: { key: "P", section: "here", label: msg`Change password` },
  hand: { key: "H", section: "here", label: msg`Change the hand` },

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
    section: "screens" | "moving" | "here" | "help";
    label: MessageDescriptor;
    to?: string;
  }
>;

export type ShortcutId = keyof typeof shortcuts;

export const shortcutsFor = (loggedIn: boolean) =>
  Object.entries(shortcuts)
    .map(([id, shortcut]) => ({ id, ...shortcut }))
    .filter(({ id }) => id !== (loggedIn ? "go-login" : "go-contacts"));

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
