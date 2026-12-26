// Purpose: the setting for the user's handedness: it puts an item's checkbox
// on the left or on the right, and orders the selection bar's actions.
// Logic: none of its own (stored-choice.ts). The stored key keeps its old
// name, so a choice saved before the rename still applies.
// Exports: `useHandedness` and `storeHandedness` (used by the rows, the haul,
// the selection bar and the setting's control), `readHandedness` and the
// storage key `handednessKey` (for the tests), and the type `Handedness`.

import { storedChoice } from "./stored-choice.ts";

// Which hand the user holds the phone with (APR-2): Right, the default, or
// Left, kept on the device like the color scheme. Components follow it
// through useHandedness, so a change in the settings re-lays every row at once.

export type Handedness = "left" | "right";

export const handednessKey = "szop-checkbox-side";

export const {
  read: readHandedness,
  store: storeHandedness,
  useChoice: useHandedness,
} = storedChoice(handednessKey, "right", "left");
