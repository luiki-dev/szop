// Purpose: the setting for the color scheme, on the Settings page.
// Logic: System, Light or Dark, saved and applied at once.
// Exports: `ColorSchemeControl`, for device-card.tsx.

import { i18n } from "@lingui/core";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { useId } from "react";
import { useColorScheme, type ColorScheme } from "./color-scheme.ts";

const options: {
  value: ColorScheme;
  label: MessageDescriptor;
  icon: LucideIcon;
}[] = [
  { value: "system", label: msg`System`, icon: Monitor },
  { value: "light", label: msg`Light`, icon: Sun },
  { value: "dark", label: msg`Dark`, icon: Moon },
];

// The color scheme (APR-1; ADR 0049): three
// options always in view, one tap to switch. Base UI's radio group gives
// the radiogroup and radio roles and moves between them with the arrow keys.
export function ColorSchemeControl() {
  const labelId = useId();
  const [choice, setChoice] = useColorScheme();

  return (
    <div className="flex flex-col gap-1">
      <p id={labelId} className="text-sm font-semibold">
        {t`Color scheme`}
      </p>
      <RadioGroup
        aria-labelledby={labelId}
        data-shortcut="colors"
        value={choice}
        onValueChange={setChoice}
        className="grid grid-cols-3 gap-1 rounded-control border border-border p-1"
      >
        {options.map(({ value, label, icon: Icon }) => (
          <Radio.Root
            key={value}
            value={value}
            className="flex min-h-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-inner text-xs font-semibold outline-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring data-checked:bg-accent data-checked:text-accent-foreground"
          >
            <Icon aria-hidden="true" className="size-4" />
            {i18n._(label)}
          </Radio.Root>
        ))}
      </RadioGroup>
    </div>
  );
}
