// Purpose: tells TypeScript what a .po catalog is after Lingui's Vite plugin
// has compiled it.
// Logic: none.
// Exports: the type of `messages` of every imported .po file.

declare module "*.po" {
  import type { Messages } from "@lingui/core";
  export const messages: Messages;
}
