// Purpose: the list's note, under its name.
// Logic: draws at most two lines, straight on the page. "Show all" is there
// only when the text is taller, measured again when the width or the note
// changes, and unfolds it in place; a link hidden by the fold unfolds it when
// it takes the focus. A note that can be written to has a pencil, off while
// offline.
// Exports: `ListNote`, for the list page.

import { t } from "@lingui/core/macro";
import { Pencil } from "lucide-react";
import { useLayoutEffect, useRef, useState, type FocusEvent } from "react";
import { Button } from "@/components/ui/button.tsx";
import { LinkedText } from "@/components/ui/linked-text.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { useOnline } from "../shell/use-online.ts";

export function ListNote({
  note,
  onEdit,
}: {
  note: string;
  // Absent where the note cannot be written to: an archived list.
  onEdit?: () => void;
}) {
  const online = useOnline();
  const text = useRef<HTMLParagraphElement>(null);
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);

  // Only the folded box can tell whether the text fits in it, so an unfolded
  // one is folded for the reading, before anything is drawn.
  useLayoutEffect(() => {
    const box = text.current;
    if (!box) return;
    const measure = () => {
      box.classList.add("line-clamp-2");
      setLong(box.scrollHeight > box.clientHeight + 1);
      box.classList.toggle("line-clamp-2", !open);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => {
      observer.disconnect();
    };
  }, [note, open]);

  const unfoldFor = (event: FocusEvent<HTMLParagraphElement>) => {
    const link = event.target as HTMLElement;
    const box = event.currentTarget;
    if (!open && link.offsetTop + link.offsetHeight > box.clientHeight + 1)
      setOpen(true);
  };

  return (
    <div className="mt-3 flex items-start gap-1 pb-1">
      <div className="min-w-0 flex-1">
        <p
          ref={text}
          onFocus={unfoldFor}
          // relative: a link's offsetTop is then counted from this box.
          className={cn(
            "relative text-sm wrap-anywhere whitespace-pre-wrap",
            !open && "line-clamp-2",
          )}
        >
          <LinkedText text={note} />
        </p>
        {long && (
          <TextAction
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {open ? t`Show less` : t`Show all`}
          </TextAction>
        )}
      </div>
      {onEdit && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t`Edit note`}
          disabled={!online}
          onClick={onEdit}
          // Out of the lines' way: the text keeps its place beside the button.
          className="-my-3 -mr-2 ml-1 shrink-0"
        >
          <Pencil aria-hidden="true" />
        </Button>
      )}
    </div>
  );
}
