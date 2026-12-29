// Purpose: the window that asks which of two versions of a note stays, after
// the note was changed while it was being written.
// Logic: shows the version on the list now, read only, beside the person's own,
// which they can still change.
// Exports: `TwoVersions`, for the list's note and an item's.

import { t } from "@lingui/core/macro";
import { useState } from "react";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { cn } from "@/lib/utils.ts";
import { useOnline } from "../shell/use-online.ts";

export function TwoVersions({
  theirs,
  mine,
  maxLength,
  busy,
  error,
  keepOff = false,
  onKeep,
  onSave,
  onBack,
}: {
  // The note as the list has it now; "" when it was deleted.
  theirs: string;
  mine: string;
  maxLength: number;
  busy: boolean;
  error?: string | null;
  // Keeping theirs would send something, so it waits for the connection too.
  keepOff?: boolean;
  onKeep: () => void;
  onSave: (mine: string) => void;
  // Esc and ✕: back to the window underneath, with the text as left here.
  onBack: (mine: string) => void;
}) {
  const online = useOnline();
  const [text, setText] = useState(mine);
  return (
    <FormWindow
      open
      onOpenChange={(next) => {
        if (!next && !busy) onBack(text);
      }}
      title={t`The note has two versions`}
      finalFocus={() => true}
      picking={false}
      wide
    >
      <div className="mt-2 flex flex-col gap-3">
        <p className="text-sm">
          {t`The list now has another version, saved in the meantime. Choose which one stays.`}
        </p>
        <div className="grid gap-3 lg:grid-cols-2">
          <div
            role="group"
            aria-labelledby="note-theirs"
            className="flex flex-col"
          >
            <p id="note-theirs" className="text-sm font-semibold">
              {t`On the list now`}
            </p>
            <p
              className={cn(
                "mt-1 flex-1 rounded-control bg-muted px-3 py-2 wrap-anywhere whitespace-pre-wrap",
                theirs === "" && "text-muted-foreground italic",
              )}
            >
              {theirs === "" ? t`The note was deleted.` : theirs}
            </p>
          </div>
          <FormField label={t`Your version`} htmlFor="note-mine">
            <textarea
              id="note-mine"
              value={text}
              maxLength={maxLength}
              rows={4}
              onChange={(event) => {
                setText(event.target.value);
              }}
              className={cn(fieldControl, "field-sizing-content py-2")}
            />
          </FormField>
        </div>
        {error && <FormError key={error}>{error}</FormError>}
        <div className="mt-3">
          <ActionRow
            cancel={
              <Button
                type="button"
                variant="outline"
                disabled={busy || (keepOff && !online)}
                onClick={onKeep}
              >
                {t`Keep the one on the list`}
              </Button>
            }
            primary={
              <Button
                type="button"
                busy={busy}
                disabled={!online}
                onClick={() => {
                  onSave(text);
                }}
              >
                {t`Save my version`}
              </Button>
            }
          />
        </div>
      </div>
    </FormWindow>
  );
}
