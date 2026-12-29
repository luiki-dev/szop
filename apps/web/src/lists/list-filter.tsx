// Purpose: the filter of Lists by sharing: its values, what each shows and the
// button that changes it.
// Logic: the choice is `?show=` in the address; no value or an unknown one is
// all. The menu loads with the first click, as a row's ⋮ does (NFR-3).
// Exports:
// - `Show`: the values.
// - `readShow`: the value in the address.
// - `showsList`: whether a value shows a list.
// - `useShowLabels`: the values' names, for the button and the menu.
// - `ListFilter`: the button and its menu.

import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { t } from "@lingui/core/macro";
import type { List } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { isShared } from "./share-mark.tsx";

export type Show = "all" | "mine" | "by-me" | "with-me";

export function readShow(search: string): Show {
  const show = new URLSearchParams(search).get("show");
  return show === "mine" || show === "by-me" || show === "with-me"
    ? show
    : "all";
}

export function showsList(show: Show, list: List) {
  if (show === "all") return true;
  if (show === "with-me") return list.role !== "owner";
  return list.role === "owner" && (show === "mine" || isShared(list));
}

export const useShowLabels = (): Record<Show, string> => ({
  all: t`All`,
  mine: t`Only mine`,
  "by-me": t`Shared by me`,
  "with-me": t({ context: "the filter", message: "Shared with me" }),
});

export function ListFilter({
  show,
  onChange,
}: {
  show: Show;
  onChange: (show: Show) => void;
}) {
  const [button, setButton] = useState<HTMLElement | null>(null);
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState<typeof import("./list-filter-menu.tsx")>();
  const label = useShowLabels()[show];
  return (
    <>
      <Button
        ref={setButton}
        variant="outline"
        size="row"
        data-filter
        aria-label={t`Show: ${{ name: label }}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          setOpen(true);
          void import("./list-filter-menu.tsx").then(setMenu, () => {
            setOpen(false);
          });
        }}
      >
        {label}
        <ChevronDown aria-hidden="true" />
      </Button>
      {menu && button && (
        <menu.ListFilterMenu
          button={button}
          show={show}
          open={open}
          onChange={onChange}
          onClose={() => {
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
