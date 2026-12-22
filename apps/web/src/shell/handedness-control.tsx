// Purpose: the menu's Handedness setting, Left or Right.
// Logic: stores the choice.
// Exports:
// - `HandednessControl`: the setting, for menu.tsx.
// - `RowPicture`: the small picture of a row with its checkbox, for the tests.

import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { useId } from "react";
import { cn } from "@/lib/utils.ts";
import {
  storeHandedness,
  useHandedness,
  type Handedness,
} from "./handedness.ts";

// A small picture of a row: a circle (the checkbox) and a line (the name).
export function RowPicture({ side }: { side: Handedness }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        "flex h-4 w-10 items-center gap-1",
        side === "right" && "flex-row-reverse",
      )}
    >
      <span className="size-3 shrink-0 rounded-full border-2 border-current" />
      <span className="h-1 flex-1 rounded-full bg-current opacity-50" />
    </span>
  );
}

const options: { value: Handedness; label: string }[] = [
  { value: "left", label: "Left" },
  { value: "right", label: "Right" },
];

// Handedness under the color scheme (APR-2): the same radio group.
export function HandednessControl() {
  const labelId = useId();
  const side = useHandedness();

  return (
    <div className="flex flex-col gap-2">
      <p
        id={labelId}
        className="px-3 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
      >
        Handedness
      </p>
      <RadioGroup
        aria-labelledby={labelId}
        value={side}
        onValueChange={storeHandedness}
        className="grid grid-cols-2 gap-1 rounded-control border border-border p-1"
      >
        {options.map(({ value, label }) => (
          <Radio.Root
            key={value}
            value={value}
            className="flex min-h-12 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-inner text-xs font-semibold outline-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring data-checked:bg-accent data-checked:text-accent-foreground"
          >
            <RowPicture side={value} />
            {label}
          </Radio.Root>
        ))}
      </RadioGroup>
    </div>
  );
}
