// Purpose: the Units page at /units: the user's units, to add, change and
// delete.
// Logic: loads the catalog and lists its units alphabetically, each with its
// step and the number of catalog products that use it; a tap on a row opens
// the unit form, whose Delete unit opens the delete dialog, as the row's own
// action by the keyboard does. A unit saved is
// shaded for two seconds. Add unit (disabled offline) is drawn in the shell's
// title row on a desktop and in a bar at the bottom on a phone.
// Exports: `UnitsPage`, for the routes (its own chunk).

import { ChevronRight, Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { plural, t } from "@lingui/core/macro";
import { createPortal } from "react-dom";
import { type CatalogUnit } from "@szop/shared";
import { formatQuantity } from "../i18n/format.ts";
import { Button } from "@/components/ui/button.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Skeleton } from "@/components/ui/skeleton.tsx";
import { cn } from "@/lib/utils.ts";
import { CatalogSkeleton } from "../catalog/catalog-skeleton.tsx";
import { useCatalog } from "../catalog/use-catalog.ts";
import { BottomBar } from "../lists/list-screen.tsx";
import { useHeaderSlot } from "../shell/header-slot.ts";
import { desktopQuery, useMediaQuery } from "../shell/use-media-query.ts";
import { useRowActions } from "../keyboard/row-actions.tsx";
import { useOnline } from "../shell/use-online.ts";
import { DeleteUnitDialog } from "./delete-unit.tsx";
import { UnitForm } from "./unit-form.tsx";

type Opener = HTMLElement | null;

export function UnitsPage() {
  const query = useCatalog();
  const desktop = useMediaQuery(desktopQuery);
  const slot = useHeaderSlot();
  const online = useOnline();
  const [form, setForm] = useState<{ unit?: CatalogUnit; opener: Opener }>();
  const [deleting, setDeleting] = useState<{
    unit: CatalogUnit;
    opener: Opener;
  }>();
  const [flash, setFlash] = useState<string>();
  useEffect(() => {
    if (!flash) return;
    document
      .querySelector(`[data-unit-id="${flash}"]`)
      // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition -- jsdom has no scrollIntoView
      ?.scrollIntoView?.({ block: "center" });
    const timer = setTimeout(() => {
      setFlash(undefined);
    }, 2000);
    return () => {
      clearTimeout(timer);
    };
  }, [flash]);
  const products = query.data?.products;
  const counts = useMemo(() => {
    const byUnit = new Map<string, number>();
    for (const product of products ?? [])
      if (product.unitId)
        byUnit.set(product.unitId, (byUnit.get(product.unitId) ?? 0) + 1);
    return byUnit;
  }, [products]);

  useRowActions((rowId) => {
    const unit = query.data?.units.find((one) => one.id === rowId);
    return (
      unit && [
        {
          id: "delete",
          label: t`Delete unit`,
          icon: <Trash2 aria-hidden="true" />,
          off: !online,
          destructive: true,
          run: (opener) => {
            setDeleting({ unit, opener });
          },
        },
      ]
    );
  });

  if (query.isError && !query.data) {
    return (
      <LoadError
        title={t`The units could not be loaded.`}
        message={query.error.message}
        onRetry={() => {
          void query.refetch();
        }}
      />
    );
  }
  if (!query.data) {
    return (
      <Skeleton loading>
        <CatalogSkeleton />
      </Skeleton>
    );
  }

  const catalog = query.data;
  // The catalog keeps its units alphabetical: the server and the hooks do.
  const units = catalog.units;
  const add = (className?: string) => (
    <Button
      {...(className ? { className } : {})}
      disabled={!online}
      data-shortcut="create"
      onClick={(event) => {
        setForm({ opener: event.currentTarget });
      }}
    >
      <Plus aria-hidden="true" />
      {t`Add unit`}
    </Button>
  );

  return (
    <>
      {units.length === 0 ? (
        <p className="py-12 text-center text-xl font-semibold text-muted-foreground">
          {t`No units yet. Add the units you buy in, such as kg or pack.`}
        </p>
      ) : (
        <div className="flex min-w-0 flex-col divide-y divide-border overflow-hidden rounded-surface bg-card">
          <p className="flex min-h-14 items-center px-4 text-muted-foreground">
            {plural(units.length, { one: "# unit", other: "# units" })}
          </p>
          <ul className="flex min-w-0 flex-col divide-y divide-border">
            {units.map((unit) => (
              <li
                key={unit.id}
                data-unit-id={unit.id}
                data-row={unit.id}
                className={cn(
                  "min-w-0",
                  // The shade comes at once and fades out.
                  flash === unit.id
                    ? "bg-accent"
                    : "motion-safe:transition-shade motion-safe:duration-200",
                )}
              >
                <button
                  type="button"
                  data-row-main
                  className="flex min-h-14 w-full min-w-0 items-center justify-between gap-2 px-4 py-2 text-left outline-none focus-visible:ring-3 focus-visible:ring-ring focus-visible:ring-inset"
                  onClick={(event) => {
                    setForm({ unit, opener: event.currentTarget });
                  }}
                >
                  <span className="min-w-0 break-words">
                    <span className="block font-semibold">{unit.name}</span>
                    <small className="text-muted-foreground">
                      {t`step ${{ step: formatQuantity(unit.step) }} · ${plural(counts.get(unit.id) ?? 0, { one: "# product", other: "# products" })}`}
                    </small>
                  </span>
                  <ChevronRight
                    aria-hidden="true"
                    className="size-5 shrink-0 text-muted-foreground"
                  />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {desktop ? (
        slot && createPortal(add(), slot)
      ) : (
        <BottomBar>{add("w-full")}</BottomBar>
      )}
      {form && (
        <UnitForm
          {...(form.unit ? { unit: form.unit } : {})}
          opener={form.opener}
          onSaved={(unit) => {
            setFlash(unit.id);
          }}
          onDelete={() => {
            // The form closes for the dialog: two windows never stack.
            if (form.unit)
              setDeleting({ unit: form.unit, opener: form.opener });
            setForm(undefined);
          }}
          onOpenChange={(next) => {
            if (!next) setForm(undefined);
          }}
        />
      )}
      {deleting && (
        <DeleteUnitDialog
          unit={deleting.unit}
          catalog={catalog}
          opener={deleting.opener}
          onOpenChange={(next) => {
            if (!next) setDeleting(undefined);
          }}
        />
      )}
    </>
  );
}
