// Purpose: the settings kept on this device: the color scheme, Handedness and
// the keyboard shortcuts' switch.
// Logic: each control saves its own choice at once. The switch shows only on a
// device with a mouse or a touchpad (KEY-3.5).
// Exports: `DeviceCard`, for settings-page.tsx.

import { t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { Kbd } from "@/components/ui/kbd.tsx";
import { Section } from "@/components/ui/section.tsx";
import {
  storeShortcutsChoice,
  useShortcutsChoice,
} from "../keyboard/enabled.ts";
import { ColorSchemeControl } from "../shell/color-scheme-control.tsx";
import { HandednessControl } from "../shell/handedness-control.tsx";

export function DeviceCard() {
  const shortcuts = useShortcutsChoice();
  return (
    <Section title={t`This device`}>
      <ColorSchemeControl />
      <HandednessControl />
      <Checkbox
        checked={shortcuts === "on"}
        onCheckedChange={(on) => {
          storeShortcutsChoice(on ? "on" : "off");
        }}
        label={t`Keyboard shortcuts`}
        hint={
          <Trans>
            Single keys control Szop. Press <Kbd>?</Kbd> to see them all.
          </Trans>
        }
        className="hidden mouse:flex"
      />
    </Section>
  );
}
