// Purpose: the next color scheme, for the shortcut T (APR-1).
// Logic: goes System, the opposite of what the system shows, the same as it,
// System again, so the first press always changes the screen. A toast names the
// choice and takes the place of the one before it.
// Exports: `nextColorScheme`, for the keyboard's listener.

import { t } from "@lingui/core/macro";
import {
  applyColorScheme,
  darkQuery,
  readColorScheme,
  storeColorScheme,
} from "./color-scheme.ts";
import { showNotice } from "./toasts.tsx";

export function nextColorScheme(): void {
  const [same, opposite] = matchMedia(darkQuery).matches
    ? (["dark", "light"] as const)
    : (["light", "dark"] as const);
  const now = readColorScheme();
  const next = now === "system" ? opposite : now === opposite ? same : "system";
  storeColorScheme(next);
  applyColorScheme(next);
  showNotice(
    {
      system: t`Color scheme: as the system`,
      light: t`Color scheme: light`,
      dark: t`Color scheme: dark`,
    }[next],
    "colors",
  );
}
