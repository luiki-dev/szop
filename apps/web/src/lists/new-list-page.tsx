// Purpose: the page at /lists/new: a form with the list's name, optionally
// from a template or as a copy of a list.
// Logic: creates the list with an ID made once, so that a second try cannot
// make a second list. It marks the new list for the focus of its add field
// (created-list.ts). When the answer was lost, it looks for the list before it
// reports a failure, and it words the errors. `?from=<list>` makes a copy: the
// source's name is filled in once it arrives (unless typed over) and selected,
// an info line says what is copied, and there is no template field; a source
// that is not there shows the missing-list card. Otherwise "From template"
// shows when a template exists (`?template=<id>` picks one), with its items
// and categories order named under it; a pick moves the focus to Name.
// Offline, Create list is disabled.
// Exports: `NewListPage`, for the routes.

import { items } from "../i18n/counts.ts";
import { ChevronDown, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { useNavigate, useSearchParams } from "react-router";
import { listNameSchema, listSchema, uuidv7 } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.tsx";
import { useOnline } from "../shell/use-online.ts";
import { FormError } from "@/components/ui/form-error.tsx";
import {
  FormField,
  fieldControl,
  noPasswordManager,
} from "@/components/ui/form-field.tsx";
import { InfoLine } from "@/components/ui/info-line.tsx";
import { BottomBar, ListHeader } from "./list-screen.tsx";
import { ApiRequestError, notSaved, refusalText } from "../api/client.ts";
import { useCreateList, useList, useLists } from "./use-lists.ts";
import { NotFound } from "../not-found/not-found.tsx";
import { desktopQuery, useMediaQuery } from "../shell/use-media-query.ts";
import { useCategoryOrders } from "../catalog/use-category-orders.ts";
import { useTemplates } from "../templates/use-templates.ts";
import { markCreated } from "./created-list.ts";

function setTitle() {
  document.title = `${t`New list`} · Szop`;
}

// /lists/new: Name, then From template (or the copy line for a duplicate),
// then Create list: pinned at the bottom on a phone, under the fields on a
// desktop. Enter creates the list; Esc or leaving empty-handed stores nothing.
export function NewListPage() {
  const navigate = useNavigate();
  const online = useOnline();
  const create = useCreateList();
  const desktop = useMediaQuery(desktopQuery);
  const [params] = useSearchParams();
  const fromParam = params.get("from") ?? "";
  const fromValid = listSchema.shape.id.safeParse(fromParam).success;
  const from = fromValid ? fromParam : undefined;
  const sourceQuery = useList(from ?? "", from !== undefined);
  const source = sourceQuery.data;
  const templates = useTemplates(fromParam === "").data ?? [];
  const orders = useCategoryOrders(fromParam === "" && templates.length > 0);
  const orderName = (orderId: string | null) =>
    orderId === null
      ? undefined
      : orders.data?.find((order) => order.id === orderId)?.name;
  const [picked, setPicked] = useState(params.get("template") ?? "");
  const template = templates.find((one) => one.id === picked);
  // Undefined until the person types: then the copy's name shows, once it
  // arrives, without a new field that would lose what was typed.
  const [typed, setTyped] = useState<string>();
  const name = typed ?? source?.name ?? "";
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

  // The copy's name is selected when it arrives, so typing replaces it.
  const sourceName = source?.name;
  useEffect(() => {
    if (sourceName !== undefined && typed === undefined) {
      nameField.current?.select();
    }
  }, [sourceName, typed]);

  // An address that is not a list ID never reaches the API (as on a list's page).
  const missing =
    (fromParam !== "" && !fromValid) ||
    (sourceQuery.error instanceof ApiRequestError &&
      sourceQuery.error.status === 404);
  if (missing) {
    return (
      <>
        <h1 className="sr-only">{t`New list`}</h1>
        <ListHeader field={null} />
        <div className="mt-4">
          <NotFound message={t`This list doesn't exist or was deleted.`} />
        </div>
      </>
    );
  }

  const parsed = listNameSchema.safeParse(name);
  // The reason Create list is disabled shows as soon as it is typed.
  const live =
    name.trim() !== "" && !parsed.success
      ? // Stryker disable next-line OptionalChaining: a failed parse has at least one issue
        parsed.error.issues[0]?.message
      : undefined;
  const error = create.error
    ? (refusalText(create.error, t`Not saved. Try again in a few minutes.`) ??
      (notSaved(create.error)
        ? t`Not saved. Check your connection and create again.`
        : create.error.message))
    : undefined;

  function submit() {
    if (create.isPending || !parsed.success) return;
    id.current ??= uuidv7();
    create.mutate(
      {
        id: id.current,
        name: parsed.data,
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
  }

  const button = (
    <Button
      type="submit"
      form="new-list"
      disabled={!online || !parsed.success}
      busy={create.isPending}
      // Stryker disable next-line StringLiteral: Tailwind class name: jsdom applies no CSS, so no test can tell the change apart
      className={desktop ? "self-start" : "w-full"}
    >
      {t`Create list`}
    </Button>
  );
  const pickOrder = template && orderName(template.categoryOrderId);
  const pickHint =
    template &&
    [
      plural(template.itemCount, {
        one: "# item, unchecked",
        other: "# items, unchecked",
      }),
      ...(pickOrder ? [t`Categories order: ${pickOrder}`] : []),
    ].join(" · ");

  return (
    <>
      <h1 className="sr-only">{t`New list`}</h1>
      <ListHeader
        field={
          <p
            aria-hidden="true"
            className="flex h-12 items-center px-2 text-xl font-extrabold"
          >
            {t`New list`}
          </p>
        }
      />
      <form
        id="new-list"
        noValidate
        className="mt-4 flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <FormField label={t`Name`} htmlFor="list-name" error={live}>
          <input
            ref={nameField}
            id="list-name"
            value={name}
            autoFocus
            readOnly={create.isPending}
            maxLength={100}
            placeholder={t`List name`}
            aria-invalid={live ? true : undefined}
            aria-describedby={
              live ? "list-name-error" : error ? "new-list-error" : undefined
            }
            className={fieldControl}
            {...noPasswordManager}
            onChange={(event) => {
              setTyped(event.target.value);
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !create.isPending) {
                void navigate("/");
              }
            }}
          />
        </FormField>
        {source && (
          <InfoLine icon={<Copy />}>
            {t`Copy of «${{ name: source.name }}»: ${plural(source.itemCount, { one: "# item", other: "# items" })}, all unchecked, with its settings.`}
          </InfoLine>
        )}
        {templates.length > 0 && (
          <FormField
            label={t`From template`}
            optional
            htmlFor="from-template"
            {...(pickHint ? { hint: pickHint } : {})}
          >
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
                {template?.name ?? t`None`}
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
                  <DropdownMenuRadioItem value="">{t`None`}</DropdownMenuRadioItem>
                  {templates.map((one) => (
                    <DropdownMenuRadioItem key={one.id} value={one.id}>
                      {one.name}
                      <span className="text-muted-foreground">
                        {[
                          "",
                          items(one.itemCount),
                          orderName(one.categoryOrderId),
                        ]
                          .filter((part) => part !== undefined)
                          .join(" · ")}
                      </span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          </FormField>
        )}
        {error && (
          <FormError id="new-list-error" focus={false}>
            {error}
          </FormError>
        )}
        {desktop && button}
      </form>
      {!desktop && <BottomBar>{button}</BottomBar>}
    </>
  );
}
