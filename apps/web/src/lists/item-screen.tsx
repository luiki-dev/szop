// Purpose: the parts that the list's screen and the template's editor share.
// Logic: the pinned block at the bottom keeps the toasts just above itself; the
// backdrop dims the screen while the bar holds a phone's keyboard; the entries
// of the ⋮ menu are disabled offline; the removed item is counted, so its Undo
// toast is renewed when the same item goes twice; the tab's title follows the
// name. What only one of the two screens has stays in that screen.
// Exports: `BottomBlock`, `BarBackdrop`, the menu's `SortItem`,
// `OrderAndCurrencyItems`, `RenameItem` and `DeleteItem`, and the hooks
// `useRemoved` and `useScreenTitle`, for the list page and the template page.

import { Coins, ListOrdered, Pencil, Trash2 } from "lucide-react";
import {
  useCallback,
  useLayoutEffect,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { t } from "@lingui/core/macro";
import type { ListItem } from "@szop/shared";
import {
  DropdownMenuCheckboxItem,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu.tsx";
import { useOnline } from "../shell/use-online.ts";

// The bottom block's (add bar and haul) height goes to the toast region, so
// toasts sit just above it (#414).
function useToastOffset() {
  return useCallback(
    (block: HTMLElement | null) => {
      if (!block || typeof ResizeObserver === "undefined") return;
      const root = document.documentElement.style;
      const observer = new ResizeObserver(() => {
        root.setProperty("--toast-offset", `${String(block.offsetHeight)}px`);
      });
      observer.observe(block);
      return () => {
        observer.disconnect();
        root.removeProperty("--toast-offset");
      };
    },
    // Stryker disable next-line ArrayDeclaration: the callback uses nothing from the render, so a constant item gives the same stable callback
    [],
  );
}

// The add bar and the haul under it stay at the bottom of the column.
export function BottomBlock({ children }: { children: ReactNode }) {
  const block = useToastOffset();
  return (
    <div
      ref={block}
      data-bottom-block
      className="sticky bottom-0 z-raised -mx-4 mt-auto -mb-6 md:-mx-6"
    >
      {children}
    </div>
  );
}

// While the phone's keyboard is open for the add bar, the screen above the bar
// is dimmed: a tap there only blurs the field, which closes the keyboard, and a
// drag still scrolls the list (ITM-2.6). The add bar unfolds the haul after the
// click, so the click lands here too.
export function BarBackdrop({ shown }: { shown: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`fixed inset-0 z-page bg-backdrop motion-safe:transition-opacity motion-safe:duration-150 ${
        // Stryker disable next-line StringLiteral: the shown state has no class, so any other string only adds a name that jsdom applies no CSS to; the hidden one is tested
        shown ? "" : "pointer-events-none opacity-0"
      }`}
    />
  );
}

export function SortItem({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  const online = useOnline();
  return (
    <DropdownMenuCheckboxItem
      disabled={!online}
      checked={checked}
      // Only the value: a mutate given here would take the event as options.
      onCheckedChange={(next) => {
        onChange(next);
      }}
    >
      {t`Sort by category`}
    </DropdownMenuCheckboxItem>
  );
}

// `order` is the saved order's name, if the list or template has one.
export function OrderAndCurrencyItems({
  order,
  currency,
  onOrder,
  onCurrency,
}: {
  order: string | undefined;
  currency: string;
  onOrder: () => void;
  onCurrency: () => void;
}) {
  const online = useOnline();
  return (
    <>
      <DropdownMenuItem disabled={!online} shortcut="order" onClick={onOrder}>
        <ListOrdered aria-hidden="true" />
        <span className="flex flex-col">
          {t`Categories order`}
          <small className="font-normal text-muted-foreground">
            {order ?? t`Current order`}
          </small>
        </span>
      </DropdownMenuItem>
      <DropdownMenuItem disabled={!online} onClick={onCurrency}>
        <Coins aria-hidden="true" />
        <span className="flex flex-col">
          {t`Currency`}
          <small className="font-normal text-muted-foreground">
            {currency}
          </small>
        </span>
      </DropdownMenuItem>
    </>
  );
}

// Renaming is typing in the title's field, `input`.
export function RenameItem({
  after,
  input,
}: {
  after: (run: () => void) => () => void;
  input: RefObject<HTMLInputElement | null>;
}) {
  const online = useOnline();
  return (
    <DropdownMenuItem
      disabled={!online}
      shortcut="rename"
      onClick={after(() => {
        // Stryker disable next-line OptionalChaining: the ref is set while the field is mounted
        input.current?.focus();
        // Stryker disable next-line OptionalChaining: the ref is set while the field is mounted
        input.current?.select();
      })}
    >
      <Pencil aria-hidden="true" />
      {t`Rename`}
    </DropdownMenuItem>
  );
}

export function DeleteItem({ onDelete }: { onDelete: () => void }) {
  const online = useOnline();
  return (
    <DropdownMenuItem
      disabled={!online}
      className="text-destructive data-highlighted:text-destructive"
      shortcut="delete"
      onClick={onDelete}
    >
      <Trash2 aria-hidden="true" />
      {t`Delete`}
    </DropdownMenuItem>
  );
}

// The latest removed item holds the Undo toast; the count renews it when the
// same item goes twice.
export function useRemoved() {
  const [removed, setRemoved] = useState<{ item: ListItem; n: number } | null>(
    null,
  );
  return {
    removed,
    onRemoved: (item: ListItem) => {
      // Stryker disable next-line ArithmeticOperator: the count only has to differ from the last, and counting down does
      setRemoved((last) => ({ item, n: (last?.n ?? 0) + 1 }));
    },
    clearRemoved: () => {
      setRemoved(null);
    },
  };
}

// A layout effect, as in the shell: the title comes with the page.
export function useScreenTitle(name: string | undefined) {
  useLayoutEffect(() => {
    document.title = name ? `${name} · Szop` : "Szop";
  }, [name]);
}
