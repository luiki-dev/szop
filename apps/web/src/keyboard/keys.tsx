// Purpose: a shortcut's keys, drawn as on a keyboard.
// Logic: turns a name of the list ("G L", "Shift+ArrowRight") into one key
// after another, the arrows as signs.
// Exports: `Keys`, for the ? window and the labels of F.

import { t } from "@lingui/core/macro";
import { Kbd } from "@/components/ui/kbd.tsx";

const signs: Partial<Record<string, string>> = {
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  // eslint-disable-next-line lingui/no-unlocalized-strings -- the key's name in every language
  Escape: "Esc",
};

export function Keys({
  name,
  className,
}: {
  name: string;
  className?: string;
}) {
  return name.split(/[ +]/).map((key) => (
    <Kbd key={key} className={className}>
      {key === "Space"
        ? t({ context: "the key", message: "Space" })
        : (signs[key] ?? key)}
    </Kbd>
  ));
}
