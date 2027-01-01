// Purpose: one item's row in a card.
// Logic: writes the quantity and the line's total, starts the row's button
// with the caller's icon, puts the checkbox on the
// chosen side, and tells whether the item was opened from the keyboard. A note
// with a web address gives the row ↗, which opens it in a new tab; with more
// addresses, ↗ is a menu of them (LST-7.2). ↗ is marked `data-open-link`, for
// the row's Open link.
// Exports: `ItemRow` and `ItemLinks`, for item-cards.tsx.

import { t } from "@lingui/core/macro";
import { ExternalLink } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { useHandedness } from "../../shell/handedness.ts";
import {
  lineTotal,
  splitLinks,
  type CurrencyCode,
  type ListItem,
} from "@szop/shared";
import { formatPrice, formatQuantity } from "../../i18n/format.ts";

export function ItemLinks({ note }: { note: string | null }) {
  const trigger = useRef<HTMLButtonElement>(null);
  const links = splitLinks(note ?? "").flatMap((part) =>
    part.href ? [{ text: part.text, href: part.href }] : [],
  );
  const [first, second] = links;
  if (!first) return null;
  const icon = <ExternalLink aria-hidden="true" />;
  if (!second) {
    // A link with a button's look: a Button would call it a button.
    return (
      <a
        data-open-link
        aria-label={t`Open link`}
        href={first.href}
        target="_blank"
        rel="noopener noreferrer"
        className={buttonVariants({ variant: "ghost", size: "icon" })}
      >
        {icon}
      </a>
    );
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        ref={trigger}
        data-open-link
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={t`Open link`}
            className="shrink-0"
          />
        }
      >
        {icon}
      </DropdownMenuTrigger>
      {/* Back to the row, where the keys are; an archived row has ↗ only. */}
      <DropdownMenuContent
        finalFocus={() =>
          trigger.current
            ?.closest("li")
            ?.querySelector<HTMLElement>("[data-row-main]") ?? trigger.current
        }
      >
        {links.map((link, index) => (
          <DropdownMenuItem
            key={index}
            className="break-all"
            render={
              <a href={link.href} target="_blank" rel="noopener noreferrer" />
            }
          >
            {link.text}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// One item: the name, note, quantity and line total are a single button that
// opens the edit; the checkbox is its sibling, so it
// only checks.
export function ItemRow({
  item,
  unitName,
  currency,
  onEdit,
  checkbox,
  icon,
}: {
  item: ListItem;
  unitName: string | null;
  currency: CurrencyCode;
  // keyboard: opened by Enter or Space, whose click has no pointer (detail 0).
  onEdit: (keyboard: boolean, opener: HTMLElement) => void;
  checkbox?: ReactNode;
  // The category's picture, where no heading shows it.
  icon?: ReactNode;
}) {
  const left = useHandedness() === "left";
  const total = lineTotal(item);
  const quantity =
    item.quantity === null
      ? null
      : [formatQuantity(item.quantity), unitName].filter(Boolean).join(" ");
  return (
    <li
      data-row={item.id}
      className="flex min-h-14 items-center gap-2 border-t border-border px-1 first:border-t-0"
    >
      {left && checkbox}
      <button
        type="button"
        data-item-id={item.id}
        data-row-main
        onClick={(event) => {
          onEdit(event.detail === 0, event.currentTarget);
        }}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-control pressable px-3 py-2 text-left outline-none"
      >
        {icon}
        <span className="min-w-0 flex-1">
          <span className="block font-semibold break-words">{item.name}</span>
          {item.note && (
            <span className="line-clamp-1 text-sm text-muted-foreground">
              {item.note}
            </span>
          )}
        </span>
        <span className="flex shrink-0 flex-col items-end text-sm">
          {quantity && (
            <span className="text-muted-foreground">{quantity}</span>
          )}
          {total !== null && (
            <span className="font-bold">{formatPrice(total, currency)}</span>
          )}
        </span>
      </button>
      <ItemLinks note={item.note} />
      {!left && checkbox}
    </li>
  );
}
