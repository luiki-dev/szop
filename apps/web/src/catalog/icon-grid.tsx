// Purpose: picks a category's icon.
// Logic: a radio group, "Default" with its hint first, then the set in its
// groups. It is a sheet on a phone and fills the category window on a desktop,
// as the picker of the parent does. It opens with the focus on the chosen one.
// ↑ and ↓ go to the nearest choice in the row above or below; ← and → are the
// app's own.
// Exports: `IconGrid`, for the category form.

import { i18n } from "@lingui/core";
import { t } from "@lingui/core/macro";
import { ArrowLeft } from "lucide-react";
import { useEffect, useRef, type KeyboardEvent } from "react";
import {
  categoryIconGroups,
  type CategoryIcon as IconName,
} from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { CategoryIcon } from "@/components/ui/category-icon.tsx";
import { Sheet, SheetContent } from "@/components/ui/sheet.tsx";
import { desktopQuery, useMediaQuery } from "../shell/use-media-query.ts";
import { iconNames } from "./icon-names.ts";

const choice =
  "cursor-pointer rounded-control border-2 outline-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring aria-checked:border-primary aria-checked:bg-hover";

// The nearest choice, by its middle, in the next row above or below.
function upOrDown(event: KeyboardEvent<HTMLElement>) {
  // The browser's own shortcuts.
  if (event.ctrlKey || event.altKey || event.metaKey) return;
  const down = event.key === "ArrowDown";
  if (!down && event.key !== "ArrowUp") return;
  const from = (event.target as Element).getBoundingClientRect();
  const beyond = [
    ...event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]'),
  ]
    .map((element) => ({ element, box: element.getBoundingClientRect() }))
    .filter(({ box }) => (down ? box.top > from.top : box.top < from.top));
  // Past the first and the last row the app's arrows go on.
  if (beyond.length === 0) return;
  const row = (down ? Math.min : Math.max)(...beyond.map((one) => one.box.top));
  const off = (box: DOMRect) =>
    Math.abs(box.left + box.width / 2 - from.left - from.width / 2);
  beyond
    .filter((one) => one.box.top === row)
    .sort((a, b) => off(a.box) - off(b.box))[0]
    ?.element.focus();
  event.preventDefault();
  event.stopPropagation();
}

export function IconGrid({
  value,
  defaultIcon,
  defaultHint,
  onPick,
  onBack,
}: {
  // The chosen icon; null is "Default".
  value: IconName | null;
  defaultIcon: IconName;
  defaultHint: string;
  onPick: (icon: IconName | null) => void;
  onBack: () => void;
}) {
  const desktop = useMediaQuery(desktopQuery);
  const group = useRef<HTMLDivElement>(null);
  const chosen = () =>
    group.current?.querySelector<HTMLElement>('[aria-checked="true"]') ?? null;
  // On a phone the sheet gives the focus.
  useEffect(() => {
    if (desktop) chosen()?.focus();
  }, [desktop]);

  const title = t`Choose an icon`;
  const groups: Record<(typeof categoryIconGroups)[number]["id"], string> = {
    produce: t`Fruit, vegetables`,
    food: t`Food`,
    drinks: t`Drinks`,
    home: t`Home and health`,
    neutral: t`Neutral`,
  };
  const radio = (icon: IconName | null) => ({
    type: "button" as const,
    role: "radio",
    "aria-checked": value === icon,
    onClick: () => {
      onPick(icon);
    },
  });

  const content = (
    <>
      {/* On a phone the sheet draws the title and ✕. */}
      {desktop && (
        <div className="flex items-center gap-2 pr-12">
          <Button
            variant="ghost"
            size="icon"
            aria-label={t`Back`}
            data-shortcut="back"
            onClick={onBack}
          >
            <ArrowLeft aria-hidden="true" />
          </Button>
          <h2 className="flex-1 text-lg font-bold">{title}</h2>
        </div>
      )}
      <div
        ref={group}
        role="radiogroup"
        aria-label={t`Icon`}
        data-own-rows
        onKeyDown={upOrDown}
        className="mt-3 min-h-0 scrollbar-slim overflow-y-auto p-1"
      >
        <button
          {...radio(null)}
          aria-labelledby="icon-default"
          aria-describedby="icon-default-hint"
          className={`${choice} flex min-h-14 w-full items-center gap-3 border-input px-3 py-1 text-left`}
        >
          <CategoryIcon icon={defaultIcon} size={32} />
          <span className="min-w-0">
            <span id="icon-default" className="block font-semibold">
              {t`Default`}
            </span>
            <span
              id="icon-default-hint"
              className="block text-sm text-muted-foreground"
            >
              {defaultHint}
            </span>
          </span>
        </button>
        {categoryIconGroups.map((group) => (
          <div key={group.id}>
            <h3 className="mt-3 mb-1 text-sm font-semibold text-muted-foreground">
              {groups[group.id]}
            </h3>
            <div className="grid-icons">
              {group.icons.map((icon) => (
                <button
                  key={icon}
                  {...radio(icon)}
                  aria-label={i18n._(iconNames[icon])}
                  className={`${choice} flex h-12 items-center justify-center border-transparent`}
                >
                  <CategoryIcon icon={icon} size={32} />
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );

  if (desktop) return <div className="flex h-full flex-col">{content}</div>;
  return (
    <Sheet
      open
      onOpenChange={(next) => {
        // Stryker disable next-line ConditionalExpression: the sheet is always open, so it only ever asks to close and `true` behaves as `!next`
        if (!next) onBack();
      }}
    >
      <SheetContent
        title={title}
        side="bottom"
        initialFocus={chosen}
        className="h-sheet-tall"
      >
        {content}
      </SheetContent>
    </Sheet>
  );
}
