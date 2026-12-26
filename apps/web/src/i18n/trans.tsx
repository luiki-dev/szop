// Purpose: what the `<Trans>`, `<Plural>` and `<Select>` macros become.
// Logic: Lingui's component without its React context: app.tsx draws the whole
// application anew when the language changes, so nothing needs to listen.
// Exports: `Trans`, which lingui.config.ts names for the macros; no file
// imports it by hand.

import { i18n } from "@lingui/core";
import type { TransProps } from "@lingui/react";
import { TransNoContext } from "@lingui/react/server";

export function Trans(props: TransProps) {
  return <TransNoContext {...props} lingui={{ i18n }} />;
}
