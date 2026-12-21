// Purpose: the page at /lists/new: an empty list's screen with a field for the
// name, optionally from a template or as a copy of a list.
// Logic: creates the list with an ID made once, so that a second try cannot
// make a second list. It marks the new list for the focus of its add field
// (created-list.ts). When the answer was lost, it looks for the list before it
// reports a failure, and it words the errors. `?from=<list>` makes a copy: the
// source's name is filled in and selected, a line says what is copied, and
// there is no template field. Otherwise "From template" shows when a template
// exists (`?template=<id>` picks one); a pick moves the focus to the name.
// Exports: `NewListPage`, for the routes.

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { listSchema, uuidv7 } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { FormField } from "@/components/ui/form-field.tsx";
import { EmptyList, ListHeader, TitleField } from "./list-screen.tsx";
import { notSaved, refusalText } from "../api/client.ts";
import { useCreateList, useList, useLists } from "./use-lists.ts";
import { useTemplates } from "../templates/use-templates.ts";
import { markCreated } from "./created-list.ts";

function setTitle() {
  document.title = "New list · Szop";
}

// /lists/new: the list's screen with an empty, focused name field. Enter
// creates the list; Esc or leaving empty-handed stores nothing.
const items = (n: number) => `${String(n)} ${n === 1 ? "item" : "items"}`;

export function NewListPage() {
  const navigate = useNavigate();
  const create = useCreateList();
  const [params] = useSearchParams();
  const fromParam = params.get("from") ?? "";
  const from = listSchema.shape.id.safeParse(fromParam).success
    ? fromParam
    : undefined;
  const source = useList(from ?? "", from !== undefined).data;
  const templates = useTemplates(from === undefined).data ?? [];
  const [picked, setPicked] = useState(params.get("template") ?? "");
  const template = templates.find((one) => one.id === picked);
  const nameField = useRef<HTMLInputElement>(null);
  // Set by a pick: only then the menu gives the focus to the name.
  const picking = useRef(false);
  // Made on the first Enter and kept, so a retry after a failure sends the
  // same ID and cannot make a second list.
  const id = useRef<string>(undefined);
  // The ID is made here, so a list that holds it can only come from a fetch
  // after the send: no freshness check is needed, unlike the delete's.
  const lists = useLists(create.isError);
  const applied =
    create.isError &&
    lists.data?.some((list) => list.id === create.variables.id) === true;

  // The answer was lost but the list exists: go on as after a success. The
  // mutation has settled here, so the shell's blocker does not hold this.
  useEffect(() => {
    if (applied) {
      markCreated(create.variables.id);
      void navigate(`/lists/${create.variables.id}`, { replace: true });
    }
  }, [applied, create.variables, navigate]);

  // Stryker disable next-line ArrayDeclaration: the dependency list of a run-once effect; a constant item behaves the same
  useEffect(setTitle, []);

  return (
    <>
      <h1 className="sr-only">New list</h1>
      <ListHeader
        field={
          <TitleField
            // The copy's name arrives after the first draw: a new field then.
            key={source?.name ?? ""}
            initial={source?.name ?? ""}
            inputRef={nameField}
            autoFocus
            {...(source ? { selectOnMount: true } : {})}
            create
            pending={create.isPending}
            {...(create.error
              ? {
                  error:
                    refusalText(
                      create.error,
                      "Not saved. Try again in a few minutes.",
                    ) ??
                    (notSaved(create.error)
                      ? "Not saved. Check your connection and create again."
                      : create.error.message),
                }
              : {})}
            onSave={(name) => {
              id.current ??= uuidv7();
              create.mutate(
                {
                  id: id.current,
                  name,
                  ...(from ? { sourceListId: from } : {}),
                  ...(template ? { templateId: template.id } : {}),
                },
                {
                  onSuccess: (list) => {
                    markCreated(list.id);
                    void navigate(`/lists/${list.id}`, { replace: true });
                  },
                },
              );
            }}
            onCancel={() => {
              void navigate("/");
            }}
          />
        }
      />
      {source && (
        <p className="mt-4 text-sm text-muted-foreground">
          {`Copy of «${source.name}»: ${items(source.itemCount)}, all unchecked, with its settings.`}
        </p>
      )}
      {templates.length > 0 && (
        <div className="mt-4">
          <FormField label="From template" optional htmlFor="from-template">
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    id="from-template"
                    variant="outline"
                    className="w-full justify-between"
                  />
                }
              >
                {template?.name ?? "None"}
                <ChevronDown aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                finalFocus={() => {
                  if (!picking.current) return true;
                  picking.current = false;
                  return nameField.current;
                }}
              >
                <DropdownMenuRadioGroup
                  value={picked}
                  onValueChange={(value: string) => {
                    picking.current = true;
                    setPicked(value);
                  }}
                >
                  <DropdownMenuRadioItem value="">None</DropdownMenuRadioItem>
                  {templates.map((one) => (
                    <DropdownMenuRadioItem key={one.id} value={one.id}>
                      {one.name}
                      <span className="text-muted-foreground">
                        {` · ${items(one.itemCount)}`}
                      </span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </FormField>
          {template && (
            <p className="mt-2 text-sm text-muted-foreground">
              {`«${template.name}»: ${items(template.itemCount)}`}
            </p>
          )}
        </div>
      )}
      <EmptyList />
    </>
  );
}
