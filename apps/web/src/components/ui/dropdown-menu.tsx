// Purpose: the parts of a menu of actions, built on Base UI.
// Logic: only styling; an item with a check or a dot closes the menu on a
// click, as a plain one does. An item with a shortcut shows its key where
// there is a mouse, so probably a keyboard.
// Exports: the menu's parts (`DropdownMenu` and the `DropdownMenu…` pieces).
// The menu of a list's screen is made of them.

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils.ts";
import { useShortcutsChoice } from "../../keyboard/enabled.ts";
import { shortcuts, type ShortcutId } from "../../keyboard/shortcuts.ts";
import { Kbd } from "./kbd.tsx";

// Copied in by shadcn/ui (style base-nova) and kept to what Szop uses: a
// menu of actions on Base UI's Menu, which handles the arrow keys, Esc and
// returning focus to its trigger. It fades only when the system allows
// motion (visual-design.md, section 5).
function DropdownMenu(props: MenuPrimitive.Root.Props) {
  return <MenuPrimitive.Root data-slot="dropdown-menu" {...props} />;
}

function DropdownMenuTrigger(props: MenuPrimitive.Trigger.Props) {
  return <MenuPrimitive.Trigger data-slot="dropdown-menu-trigger" {...props} />;
}

function DropdownMenuContent({
  align = "end",
  side = "bottom",
  sideOffset = 4,
  anchor,
  keepMounted = false,
  className,
  ...props
}: MenuPrimitive.Popup.Props &
  Pick<
    MenuPrimitive.Positioner.Props,
    "align" | "side" | "sideOffset" | "anchor"
  > &
  Pick<MenuPrimitive.Portal.Props, "keepMounted">) {
  return (
    <MenuPrimitive.Portal keepMounted={keepMounted}>
      <MenuPrimitive.Positioner
        className="isolate z-overlay outline-none"
        align={align}
        side={side}
        sideOffset={sideOffset}
        anchor={anchor}
      >
        <MenuPrimitive.Popup
          data-slot="dropdown-menu-content"
          className={cn(
            "min-w-32 rounded-surface bg-card p-1 text-card-foreground shadow-md ring-1 ring-foreground/10 outline-none data-ending-style:opacity-0 data-starting-style:opacity-0 motion-safe:transition-opacity motion-safe:duration-(--duration-fade)",
            className,
          )}
          {...props}
        />
      </MenuPrimitive.Positioner>
    </MenuPrimitive.Portal>
  );
}

function DropdownMenuItem({
  className,
  shortcut,
  children,
  ...props
}: MenuPrimitive.Item.Props & { shortcut?: ShortcutId }) {
  const key = shortcut && shortcuts[shortcut].key;
  // Space chooses the entry the focus is on, whichever it is.
  const on = useShortcutsChoice() === "on";
  const letter =
    on && (key?.length === 1 || key?.startsWith("Shift+")) ? key : undefined;
  return (
    <MenuPrimitive.Item
      data-slot="dropdown-menu-item"
      data-shortcut={shortcut}
      aria-keyshortcuts={letter}
      className={cn(
        "flex min-h-12 cursor-default items-center gap-2 rounded-control px-3 text-sm font-semibold outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    >
      {children}
      {letter && (
        <Kbd aria-hidden="true" className="ml-auto hidden mouse:inline-block">
          {letter}
        </Kbd>
      )}
    </MenuPrimitive.Item>
  );
}

function DropdownMenuCheckboxItem({
  className,
  children,
  ...props
}: MenuPrimitive.CheckboxItem.Props) {
  return (
    <MenuPrimitive.CheckboxItem
      data-slot="dropdown-menu-checkbox-item"
      closeOnClick
      className={cn(
        "flex min-h-12 cursor-default items-center gap-2 rounded-control px-3 text-sm font-semibold outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    >
      {/* The ✓ takes its space when off, so the labels line up. */}
      <span className="flex size-4 shrink-0 items-center justify-center">
        <MenuPrimitive.CheckboxItemIndicator>
          <Check aria-hidden="true" />
        </MenuPrimitive.CheckboxItemIndicator>
      </span>
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

function DropdownMenuGroup(props: MenuPrimitive.Group.Props) {
  return <MenuPrimitive.Group data-slot="dropdown-menu-group" {...props} />;
}

function DropdownMenuLabel({
  className,
  ...props
}: MenuPrimitive.GroupLabel.Props) {
  return (
    <MenuPrimitive.GroupLabel
      data-slot="dropdown-menu-label"
      className={cn(
        "px-3 py-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase",
        className,
      )}
      {...props}
    />
  );
}

function DropdownMenuRadioGroup(props: MenuPrimitive.RadioGroup.Props) {
  return (
    <MenuPrimitive.RadioGroup
      data-slot="dropdown-menu-radio-group"
      {...props}
    />
  );
}

function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: MenuPrimitive.RadioItem.Props) {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      closeOnClick
      className={cn(
        "flex min-h-12 cursor-default items-center gap-2 rounded-control px-3 text-sm font-semibold outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    >
      {/* The ✓ takes its space when off, so the labels line up. */}
      <span className="flex size-4 shrink-0 items-center justify-center">
        <MenuPrimitive.RadioItemIndicator>
          <Check aria-hidden="true" />
        </MenuPrimitive.RadioItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

function DropdownMenuSeparator({
  className,
  ...props
}: MenuPrimitive.Separator.Props) {
  return (
    <MenuPrimitive.Separator
      data-slot="dropdown-menu-separator"
      className={cn("my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuSeparator,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
};
