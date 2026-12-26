// Purpose: the Save as template dialog of a list's ⋮ menu.
// Logic: asks for the template's name, filled in from the list's and wholly
// selected, and sends the copy with an ID made once, so a second try cannot
// make a second template. A taken name shows under the field; any other
// refusal in the red box. It stays open after a failure and cannot be closed
// while it sends. Offline, Save is disabled.
// Exports: `SaveTemplateDialog`, for the list page.

import { useEffect, useRef, useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { uuidv7 } from "@szop/shared";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { notSaved, refusalText, ApiRequestError } from "../api/client.ts";
import { useOnline } from "../shell/use-online.ts";
import { useCreateTemplate } from "../templates/use-templates.ts";

function SaveForm({
  listId,
  listName,
  itemCount,
  onOpenChange,
  input,
}: {
  listId: string;
  listName: string;
  itemCount: number;
  onOpenChange: (open: boolean) => void;
  input: React.RefObject<HTMLInputElement | null>;
}) {
  const [name, setName] = useState(listName);
  const create = useCreateTemplate();
  const online = useOnline();
  // Made on the first Save and kept, so a retry sends the same ID.
  const id = useRef<string>(undefined);
  useEffect(() => {
    input.current?.select();
  }, [input]);

  const error = create.error;
  const taken = error instanceof ApiRequestError && error.code === "name_taken";
  const other =
    error && !taken
      ? (refusalText(error, t`Not saved. Try again in a few minutes.`) ??
        (notSaved(error)
          ? t`Not saved. Check your connection and try again.`
          : error.message))
      : undefined;

  return (
    <form
      className="mt-4 flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (name.trim() === "" || create.isPending) return;
        id.current ??= uuidv7();
        create.mutate(
          { id: id.current, name, sourceListId: listId },
          {
            onSuccess: () => {
              onOpenChange(false);
            },
          },
        );
      }}
    >
      <FormField
        label={t`Template name`}
        htmlFor="template-name"
        error={taken ? error.message : undefined}
        hint={plural(itemCount, {
          one: "# item, without its checked state, and the list's categories order.",
          other:
            "# items, without their checked state, and the list's categories order.",
        })}
      >
        <input
          ref={input}
          id="template-name"
          value={name}
          maxLength={100}
          readOnly={create.isPending}
          aria-invalid={taken ? true : undefined}
          aria-describedby={taken ? "template-name-error" : undefined}
          autoComplete="off"
          className={fieldControl}
          onChange={(event) => {
            setName(event.target.value);
          }}
        />
      </FormField>
      {other && <FormError>{other}</FormError>}
      <ActionRow
        cancel={
          <Button
            type="button"
            variant="outline"
            disabled={create.isPending}
            onClick={() => {
              onOpenChange(false);
            }}
          >
            {t`Cancel`}
          </Button>
        }
        primary={
          <Button
            type="submit"
            busy={create.isPending}
            disabled={!online || name.trim() === ""}
          >
            {t`Save`}
          </Button>
        }
      />
    </form>
  );
}

export function SaveTemplateDialog({
  listId,
  listName,
  itemCount,
  open,
  onOpenChange,
}: {
  listId: string;
  listName: string;
  itemCount: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <FormWindow
      open={open}
      onOpenChange={onOpenChange}
      title={t`Save as template`}
      initialFocus={() => input.current}
      finalFocus={() => true}
      picking={false}
    >
      <SaveForm
        listId={listId}
        listName={listName}
        itemCount={itemCount}
        onOpenChange={onOpenChange}
        input={input}
      />
    </FormWindow>
  );
}
