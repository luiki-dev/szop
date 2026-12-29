// Purpose: the window that writes a list's note.
// Logic: until I type, the text follows the note on the list (note-draft.ts).
// Save sends it with the note it was written from, and waits for the answer;
// unchanged text closes it without a request. When the note is another by now
// (409), the list is read again and the two versions are shown over this
// window; Esc there comes back with the text, and the next Save asks again.
// Any other failure stays in the window with its reason.
// Exports: `NoteDialog`, for the list page.

import { t } from "@lingui/core/macro";
import { listLimits } from "@szop/shared";
import { useState } from "react";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { cn } from "@/lib/utils.ts";
import { ApiRequestError, refusalText, withAdvice } from "../api/client.ts";
import { useOnline } from "../shell/use-online.ts";
import { useNoteDraft } from "./note-draft.ts";
import { TwoVersions } from "./two-versions.tsx";
import { useReadList, useSaveNote } from "./use-lists.ts";

function NoteForm({
  listId,
  note,
  onBusy,
  onClose,
}: {
  listId: string;
  note: string | null;
  // While a save is on its way nothing closes the window.
  onBusy: (busy: boolean) => void;
  onClose: () => void;
}) {
  const online = useOnline();
  const save = useSaveNote(listId);
  const read = useReadList(listId);
  const draft = useNoteDraft(note);
  const [theirs, setTheirs] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusyState] = useState(false);
  const setBusy = (next: boolean) => {
    setBusyState(next);
    onBusy(next);
  };

  const send = async (mine: string, from: string | null) => {
    const next = mine.trim() || null;
    setError(null);
    setBusy(true);
    try {
      try {
        await save.mutateAsync({ note: next, base: from });
      } catch (refused) {
        if (
          !(refused instanceof ApiRequestError) ||
          refused.code !== "note_changed"
        )
          throw refused;
        const list = await read();
        setTheirs(list.note ?? "");
        setBusy(false);
        return;
      }
    } catch (failed) {
      const reason = failed as Error;
      setError(
        refusalText(failed, t`Not saved. Try again in a few minutes.`) ??
          withAdvice(t`The note wasn't saved.`, reason),
      );
      setBusy(false);
      return;
    }
    onBusy(false);
    onClose();
  };

  const length = String(Array.from(draft.text).length);
  const max = String(listLimits.note);
  return (
    <div className="mt-3 flex flex-col gap-3">
      <FormField
        label={t`Note`}
        htmlFor="list-note"
        hint={t`${length} of ${max} characters`}
      >
        <textarea
          id="list-note"
          value={draft.text}
          maxLength={listLimits.note}
          rows={8}
          onChange={(event) => {
            draft.write(event.target.value);
          }}
          className={cn(fieldControl, "field-sizing-content py-2")}
        />
      </FormField>
      {error && theirs === null && <FormError key={error}>{error}</FormError>}
      <div className="mt-3">
        <ActionRow
          cancel={
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={onClose}
            >
              {t`Cancel`}
            </Button>
          }
          primary={
            <Button
              type="button"
              busy={busy && theirs === null}
              disabled={!online}
              onClick={() => {
                if (draft.changed) void send(draft.text, draft.base);
                else onClose();
              }}
            >
              {t`Save`}
            </Button>
          }
        />
      </div>
      {theirs !== null && (
        <TwoVersions
          theirs={theirs}
          mine={draft.text}
          maxLength={listLimits.note}
          busy={busy}
          error={error}
          onKeep={onClose}
          onSave={(mine) => {
            draft.write(mine);
            // Mine may have become the same as theirs meanwhile.
            void send(mine, theirs === "" ? null : theirs);
          }}
          onBack={(mine) => {
            draft.write(mine);
            setTheirs(null);
            setError(null);
          }}
        />
      )}
    </div>
  );
}

export function NoteDialog({
  listId,
  name,
  note,
  open,
  finalFocus,
  onClose,
}: {
  listId: string;
  // The list's, under the title.
  name: string;
  note: string | null;
  open: boolean;
  finalFocus: () => boolean;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <FormWindow
      open={open}
      onOpenChange={(next) => {
        if (!next && !busy) onClose();
      }}
      title={t`List note`}
      // At the text's end, where writing goes on; a browser puts it first.
      initialFocus={() => {
        const field = document.querySelector<HTMLTextAreaElement>("#list-note");
        field?.setSelectionRange(field.value.length, field.value.length);
        return field;
      }}
      finalFocus={finalFocus}
      picking={false}
    >
      {open && (
        <>
          <p className="truncate text-sm text-muted-foreground">{name}</p>
          <NoteForm
            listId={listId}
            note={note}
            onBusy={setBusy}
            onClose={onClose}
          />
        </>
      )}
    </FormWindow>
  );
}
