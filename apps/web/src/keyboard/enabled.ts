// Purpose: the setting that turns the keyboard shortcuts off on this device
// (KEY-3.3).
// Logic: none of its own (stored-choice.ts); they are on at first.
// Exports: `useShortcutsChoice` and `storeShortcutsChoice`, for the listener,
// the menus' entries and the switch in Settings.

import { storedChoice } from "../shell/stored-choice.ts";

export const { store: storeShortcutsChoice, useChoice: useShortcutsChoice } =
  storedChoice("szop-keyboard-shortcuts", "on", "off");
