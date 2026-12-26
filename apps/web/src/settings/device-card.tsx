// Purpose: the settings kept on this device: the color scheme and Handedness.
// Logic: none; each control saves its own choice at once.
// Exports: `DeviceCard`, for settings-page.tsx.

import { t } from "@lingui/core/macro";
import { Section } from "@/components/ui/section.tsx";
import { ColorSchemeControl } from "../shell/color-scheme-control.tsx";
import { HandednessControl } from "../shell/handedness-control.tsx";

export function DeviceCard() {
  return (
    <Section title={t`This device`}>
      <ColorSchemeControl />
      <HandednessControl />
    </Section>
  );
}
