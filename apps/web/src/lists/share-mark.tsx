// Purpose: what a shared list's row says about the sharing: the mark, and the
// line under the list's name.
// Logic: a list is shared when it is another's, or mine with somebody on it or
// an open link. The mark is a button of its own beside the row's link, with the
// number of people on a list of mine.
// Exports:
// - `isShared`: whether a list has a mark and a line, also for the filter.
// - `ShareMark`: the button that opens the window of people.
// - `ShareLine`: "Shared by me" or "Shared with me", and the arrow.

import { ArrowLeft, ArrowRight, Users } from "lucide-react";
import { plural, t } from "@lingui/core/macro";
import type { List } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { useOnline } from "../shell/use-online.ts";

export const isShared = (list: List) =>
  list.role !== "owner" || list.members.length > 0 || list.openLinks;

export function ShareMark({
  list,
  onOpen,
}: {
  list: List;
  onOpen: () => void;
}) {
  const mine = list.role === "owner";
  const people = mine ? list.members.length : 0;
  const name = list.name;
  const online = useOnline();
  return (
    <Button
      variant="ghost"
      size="icon"
      // As wide as its number needs; above the row's link.
      className="relative w-auto min-w-12 gap-1 px-1 text-sm font-bold"
      aria-label={
        !mine
          ? t`${{ name }}: shared with me`
          : people === 0
            ? t`${{ name }}: shared by me`
            : t`${{ name }}: shared by me with ${plural(people, {
                one: "# person",
                other: "# people",
              })}`
      }
      // As "Share" in the row's menu: the owner's window changes things.
      disabled={mine && !online}
      onClick={onOpen}
    >
      <Users aria-hidden="true" />
      {people > 0 && people}
    </Button>
  );
}

export function ShareLine({ list }: { list: List }) {
  const mine = list.role === "owner";
  const Arrow = mine ? ArrowRight : ArrowLeft;
  return (
    <>
      {mine ? t`Shared by me` : t`Shared with me`}
      <Arrow
        aria-hidden="true"
        strokeWidth={3.5}
        className={`ml-1 inline size-3.5 align-middle ${mine ? "text-primary" : "text-shared-with-me"}`}
      />
    </>
  );
}
