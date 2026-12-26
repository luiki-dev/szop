// Purpose: the Templates page at /templates: one row per template.
// Logic: rows sort by name and show the item count and the saved order's name;
// a row opens the editor, its "New list" link opens New list with the template
// picked. Select (also by a long press on a touch screen) offers Delete, which
// asks first. Selecting lives in the history entry's state, as on the lists
// page. The page draws the New template button into the header's row on a
// desktop (always, a failed load included) and pins it at the bottom on a
// phone.
// Exports: `TemplatesPage`, for the route.

import { items, selectedText } from "../i18n/counts.ts";
import {
  ChevronRight,
  LoaderCircle,
  Pencil,
  Plus,
  SquareCheck,
  Trash2,
  X,
} from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router";
import { compareNames, type Template } from "@szop/shared";
import raccoon from "@/brand/raccoon.svg";
import { Button } from "@/components/ui/button.tsx";
import { Checkbox } from "@/components/ui/checkbox.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { inertLink, TextAction } from "@/components/ui/text-action.tsx";
import { cn } from "@/lib/utils.ts";
import { useRowActions, type RowAction } from "../keyboard/row-actions.tsx";
import { BottomBar, renaming } from "../lists/list-screen.tsx";
import {
  isSelecting,
  ListsSkeleton,
  SelectionActions,
} from "../lists/lists-page.tsx";
import { useLongPress } from "../lists/use-long-press.ts";
import { useHeaderSlot } from "../shell/header-slot.ts";
import {
  coarseQuery,
  desktopQuery,
  useMediaQuery,
} from "../shell/use-media-query.ts";
import { useOnline } from "../shell/use-online.ts";
import { usePendingTo } from "../shell/use-pending-to.ts";
import { DeleteTemplatesDialog } from "./delete-templates-dialog.tsx";
import { NewTemplateButton } from "./new-template.tsx";
import { useCategoryOrders } from "../catalog/use-category-orders.ts";
import { useTemplates } from "./use-templates.ts";

// "42 items · order: Biedronka".
function metaLine(template: Template, orderName: string | undefined) {
  return [
    items(template.itemCount),
    orderName && t`order: ${{ name: orderName }}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

const row =
  "flex min-h-14 min-w-0 items-center px-4 font-semibold text-card-foreground outline-none";

function TemplateRow({
  template,
  meta,
  selecting,
  checked,
  coarse,
  onLongPress,
  onToggle,
}: {
  template: Template;
  meta: string;
  selecting: boolean;
  checked: boolean;
  coarse: boolean;
  onLongPress: () => void;
  onToggle: () => void;
}) {
  const press = useLongPress(onLongPress, { disabled: selecting });
  const busy = usePendingTo(`/templates/${template.id}`);
  const id = useId();
  const inert = useOnline() ? undefined : inertLink;
  return (
    <li
      data-row={template.id}
      className="min-w-0"
      {...(coarse ? press.handlers : {})}
      // The click that ends a long press must neither open nor toggle the row.
      onClickCapture={(event) => {
        if (!press.pressed()) return;
        event.preventDefault();
        event.stopPropagation();
      }}
    >
      {selecting ? (
        <Checkbox
          rowMain
          checked={checked}
          onCheckedChange={onToggle}
          label={<span className="block truncate">{template.name}</span>}
          hint={<span className="block truncate font-normal">{meta}</span>}
          className={cn(
            row,
            "min-h-14 gap-3 text-base has-checked:bg-hover has-focus-visible:ring-inset",
          )}
        />
      ) : (
        <div className="flex items-center">
          <Link
            to={`/templates/${template.id}`}
            data-row-main
            aria-busy={busy || undefined}
            aria-labelledby={`${id}-name`}
            aria-describedby={`${id}-meta`}
            className={cn(
              row,
              "flex-1 select-none no-callout focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset",
              busy && "bg-hover",
            )}
          >
            <span className="min-w-0 py-2">
              <span id={`${id}-name`} className="block truncate">
                {template.name}
              </span>
              <span
                id={`${id}-meta`}
                className="block truncate text-sm font-normal text-muted-foreground"
              >
                {meta}
              </span>
            </span>
          </Link>
          <TextAction
            to={`/lists/new?template=${template.id}`}
            aria-label={t`New list from ${{ name: template.name }}`}
            {...inert}
            className={cn("px-2", inert?.className)}
          >
            <Plus aria-hidden="true" className="mr-1 size-4" />
            {t`New list`}
          </TextAction>
          {busy ? (
            <LoaderCircle
              aria-hidden="true"
              className="mr-4 size-5 shrink-0 text-primary motion-safe:animate-spin"
            />
          ) : (
            <ChevronRight
              aria-hidden="true"
              className="mr-4 size-5 shrink-0 text-muted-foreground"
            />
          )}
        </div>
      )}
    </li>
  );
}

export function TemplatesPage() {
  const online = useOnline();
  const query = useTemplates();
  const orders = useCategoryOrders((query.data?.length ?? 0) > 0);
  const desktop = useMediaQuery(desktopQuery);
  const slot = useHeaderSlot();
  const coarse = useMediaQuery(coarseQuery);
  const navigate = useNavigate();
  const loc = useLocation();
  const selecting = isSelecting(loc.state);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [byLongPress, setByLongPress] = useState(false);
  const [confirming, setConfirming] = useState<Pick<Template, "id" | "name">[]>(
    [],
  );
  const [asking, setAsking] = useState(false);

  // One Back per selecting: a repeated Esc or a double tap must not leave the page.
  const stopped = useRef(false);
  const stop = () => {
    if (stopped.current) return;
    stopped.current = true;
    void navigate(-1);
  };
  useEffect(() => {
    stopped.current = false;
  }, [selecting]);
  // Whenever selecting ends, whichever way, what it held is cleared.
  const [wasSelecting, setWasSelecting] = useState(selecting);
  if (wasSelecting !== selecting) {
    setWasSelecting(selecting);
    if (!selecting) {
      setSelected(new Set());
      setByLongPress(false);
      setAsking(false);
    }
  }

  const templates = query.data
    ? [...query.data].sort((a, b) => compareNames(a.name, b.name))
    : undefined;
  const orderName = (template: Template) =>
    orders.data?.find((order) => order.id === template.categoryOrderId)?.name;
  const chosen = (templates ?? []).filter((one) => selected.has(one.id));
  const allChosen =
    templates !== undefined && chosen.length === templates.length;
  const start = (id?: string) => {
    void navigate(loc.pathname, { state: { selecting: true } });
    if (id) {
      setSelected(new Set([id]));
      setByLongPress(true);
    }
  };
  const askDelete = (these: Pick<Template, "id" | "name">[]) => {
    setConfirming(these);
    setAsking(true);
  };
  const toggle = (id: string) => {
    const next = new Set(chosen.map((one) => one.id));
    if (!next.delete(id)) next.add(id);
    setSelected(next);
    if (next.size === 0 && byLongPress) stop();
  };

  useRowActions((rowId) => {
    const row = templates?.find((one) => one.id === rowId);
    if (!row) return undefined;
    const select: RowAction = {
      id: "select",
      label: t`Select`,
      icon: <SquareCheck aria-hidden="true" />,
      run: () => {
        (selecting ? toggle : start)(rowId);
      },
    };
    // While selecting, D is the bar's Delete, for all that is selected.
    if (selecting) return [select];
    return [
      select,
      {
        id: "new-list",
        label: t`New list`,
        icon: <Plus aria-hidden="true" />,
        off: !online,
        run: () => {
          void navigate(`/lists/new?template=${rowId}`);
        },
      },
      {
        id: "rename",
        label: t`Rename`,
        icon: <Pencil aria-hidden="true" />,
        off: !online,
        run: () => {
          void navigate(`/templates/${rowId}`, { state: renaming });
        },
      },
      {
        id: "delete",
        label: t`Delete`,
        icon: <Trash2 aria-hidden="true" />,
        off: !online,
        destructive: true,
        apart: true,
        run: () => {
          askDelete([row]);
        },
      },
    ];
  });

  // Drawn by both returns below, at different places in them: the keys keep the
  // button, and with it an open window and its text, when one follows the other.
  const headerButton =
    desktop && slot && createPortal(<NewTemplateButton />, slot, "header");

  if (query.isLoadingError) {
    return (
      <>
        <LoadError
          title={t`The templates could not be loaded.`}
          message={query.error.message}
          onRetry={() => {
            void query.refetch();
          }}
        />
        {headerButton}
        {!desktop && (
          <BottomBar key="bottom">
            <NewTemplateButton className="w-full" />
          </BottomBar>
        )}
      </>
    );
  }

  return (
    <>
      {!templates ? (
        <Skeleton loading>
          <ListsSkeleton />
        </Skeleton>
      ) : templates.length === 0 ? (
        <div className="flex flex-col items-center gap-4 py-12 text-center">
          <img
            src={raccoon}
            alt=""
            width={120}
            height={120}
            className="opacity-55 grayscale"
          />
          <p className="text-xl font-semibold text-muted-foreground">
            {t`No templates yet`}
          </p>
          <p className="text-muted-foreground">
            {t`Make one here, or with Save as template on a list.`}
          </p>
        </div>
      ) : (
        <div className="flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-surface bg-card">
          {selecting ? (
            <div className="flex min-h-14 items-center gap-2 px-2">
              <Button
                key="cancel"
                variant="ghost"
                size="icon"
                aria-label={t`Stop selecting`}
                data-shortcut="back"
                onClick={stop}
              >
                <X aria-hidden="true" />
              </Button>
              <p aria-live="polite" className="min-w-0 flex-1 font-bold">
                {selectedText(chosen.length)}
              </p>
              <TextAction
                onClick={() => {
                  setSelected(
                    allChosen
                      ? new Set()
                      : new Set(templates.map((one) => one.id)),
                  );
                }}
              >
                {allChosen ? t`Deselect all` : t`Select all`}
              </TextAction>
            </div>
          ) : (
            <div className="flex min-h-14 items-center justify-between px-4">
              <p className="text-muted-foreground">
                {plural(templates.length, {
                  one: "# template",
                  other: "# templates",
                })}
              </p>
              <Button
                key="select"
                variant="outline"
                size="row"
                onClick={() => {
                  start();
                }}
              >
                {t`Select`}
              </Button>
            </div>
          )}
          <ul className="flex min-w-0 flex-col divide-y divide-border">
            {templates.map((template) => (
              <TemplateRow
                key={template.id}
                template={template}
                meta={metaLine(template, orderName(template))}
                selecting={selecting}
                checked={selected.has(template.id)}
                coarse={coarse}
                onLongPress={() => {
                  start(template.id);
                }}
                onToggle={() => {
                  toggle(template.id);
                }}
              />
            ))}
          </ul>
        </div>
      )}
      {selecting && (
        <SelectionActions
          actions={[
            {
              label: t`Delete`,
              icon: Trash2,
              destructive: true,
              shortcut: "delete",
              disabled: !online || chosen.length === 0,
              onClick: () => {
                askDelete(chosen);
              },
            },
          ]}
        />
      )}
      {headerButton}
      {!desktop && !selecting && (
        <BottomBar key="bottom">
          <NewTemplateButton className="w-full" />
        </BottomBar>
      )}
      <DeleteTemplatesDialog
        templates={confirming}
        open={asking}
        onOpenChange={setAsking}
        onDeleted={() => {
          // Asked from a row's own menu: there is no selecting to end.
          if (selecting) stop();
        }}
      />
    </>
  );
}
