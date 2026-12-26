// Purpose: the New template button and the dialog that asks for its name.
// Logic: creates the template with an ID made once, so a second try cannot make
// a second template, and opens its editor at once. A taken name shows under
// the field; any other refusal in the red box. The dialog stays open after a
// failure and cannot be closed while it sends. Offline, the button and Create
// are disabled.
// Exports: `NewTemplateButton`, for the Templates page and its header.

import { Plus } from "lucide-react";
import { useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import { useNavigate } from "react-router";
import { uuidv7 } from "@szop/shared";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { ApiRequestError, notSaved, refusalText } from "../api/client.ts";
import { useOnline } from "../shell/use-online.ts";
import { useCreateTemplate } from "./use-templates.ts";

function NewTemplateForm({
  onOpenChange,
  input,
}: {
  onOpenChange: (open: boolean) => void;
  input: React.RefObject<HTMLInputElement | null>;
}) {
  const [name, setName] = useState("");
  const create = useCreateTemplate(false);
  const online = useOnline();
  const navigate = useNavigate();
  // Made on the first Create and kept, so a retry sends the same ID.
  const id = useRef<string>(undefined);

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
        const made = id.current;
        create.mutate(
          { id: made, name },
          {
            onSuccess: () => {
              onOpenChange(false);
              void navigate(`/templates/${made}`);
            },
          },
        );
      }}
    >
      <FormField
        label={t`Template name`}
        htmlFor="new-template-name"
        error={taken ? error.message : undefined}
      >
        <input
          ref={input}
          id="new-template-name"
          value={name}
          maxLength={100}
          readOnly={create.isPending}
          aria-invalid={taken ? true : undefined}
          aria-describedby={taken ? "new-template-name-error" : undefined}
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
            {t`Create`}
          </Button>
        }
      />
    </form>
  );
}

export function NewTemplateButton({ className }: { className?: string }) {
  const online = useOnline();
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button
        className={className}
        data-shortcut="create"
        disabled={!online}
        onClick={() => {
          setOpen(true);
        }}
      >
        <Plus aria-hidden="true" />
        {t`New template`}
      </Button>
      <FormWindow
        open={open}
        onOpenChange={setOpen}
        title={t`New template`}
        initialFocus={() => input.current}
        finalFocus={() => true}
        picking={false}
      >
        <NewTemplateForm onOpenChange={setOpen} input={input} />
      </FormWindow>
    </>
  );
}
