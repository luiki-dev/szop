// Purpose: the menu of the filter of Lists, loaded with its first opening.
// Logic: one of the four values is checked; choosing closes the menu and the
// focus goes back to the button.
// Exports: `ListFilterMenu`, for list-filter.tsx.

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from "@/components/ui/dropdown-menu.tsx";
import { useShowLabels, type Show } from "./list-filter.tsx";

export function ListFilterMenu({
  button,
  show,
  open,
  onChange,
  onClose,
}: {
  button: HTMLElement;
  show: Show;
  open: boolean;
  onChange: (show: Show) => void;
  onClose: () => void;
}) {
  const labels = useShowLabels();
  return (
    <DropdownMenu
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DropdownMenuContent anchor={button} finalFocus={() => button}>
        <DropdownMenuRadioGroup
          value={show}
          onValueChange={(next) => {
            onChange(next as Show);
          }}
        >
          {(Object.keys(labels) as Show[]).map((value) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {labels[value]}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
