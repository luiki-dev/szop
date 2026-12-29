// Purpose: the "Prices" card of the settings page: the currency of the catalog
// and of new lists.
// Logic: waits for the catalog behind a skeleton, so it never shows one
// currency and then another; says so when the catalog cannot be loaded. A
// choice is saved at once; it then offers, until "Not now", to give the same
// currency to my unarchived lists that have another one.
// Exports: `PricesCard`, for the settings page.

import { plural, t } from "@lingui/core/macro";
import type { CurrencyCode } from "@szop/shared";
import { Check } from "lucide-react";
import { useId, useState } from "react";
import { useCatalog } from "../catalog/use-catalog.ts";
import { useSaveCurrency } from "../catalog/use-currency.ts";
import { formatPrice } from "../i18n/format.ts";
import { CurrencySelect } from "../lists/currency-dialog.tsx";
import { useLists, useSetListsCurrency } from "../lists/use-lists.ts";
import { Button } from "@/components/ui/button.tsx";
import { InfoLine } from "@/components/ui/info-line.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { FormField } from "@/components/ui/form-field.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Section } from "@/components/ui/section.tsx";
import { SectionSkeleton, Skeleton } from "@/components/ui/skeleton.tsx";
import { useOnline } from "../shell/use-online.ts";

// The offer to give my lists the currency just chosen.
function ListsOffer({
  currency,
  change,
  onClose,
}: {
  currency: CurrencyCode;
  change: ReturnType<typeof useSetListsCurrency>;
  onClose: () => void;
}) {
  const online = useOnline();
  const titleId = useId();
  const lists = useLists();
  const count =
    lists.data?.filter(
      (list) =>
        list.role === "owner" &&
        list.archivedAt === null &&
        list.currency !== currency,
    ).length ?? 0;
  if (count === 0) return null;
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="mt-1 flex flex-col items-start gap-3 border-t pt-4"
    >
      <div>
        <p id={titleId} className="mb-1 text-sm font-semibold">
          {t`Change your lists' currency too?`}
        </p>
        <p className="text-xs text-muted-foreground">
          {plural(count, {
            one: "# of your lists has another currency. The amounts won't be converted.",
            other:
              "# of your lists have another currency. The amounts won't be converted.",
          })}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button
          variant="outline"
          busy={change.isPending}
          disabled={!online}
          onClick={() => {
            change.mutate(currency, {
              // The button goes: keep the focus in the card.
              onSuccess: () =>
                document.getElementById("settings-currency")?.focus(),
            });
          }}
        >
          {plural(count, {
            one: "Change in # list",
            other: "Change in # lists",
          })}
        </Button>
        <TextAction onClick={onClose}>{t`Not now`}</TextAction>
      </div>
    </div>
  );
}

export function PricesCard() {
  const online = useOnline();
  const catalog = useCatalog();
  const save = useSaveCurrency();
  // The currency picked on this visit: the offer to change the lists too.
  const [chosen, setChosen] = useState<CurrencyCode>();
  const change = useSetListsCurrency();

  if (catalog.isError && !catalog.data)
    return (
      <LoadError
        title={t`The prices' currency could not be loaded.`}
        message={catalog.error.message}
        onRetry={() => void catalog.refetch()}
      />
    );
  if (!catalog.data)
    return (
      <Skeleton loading>
        <SectionSkeleton />
      </Skeleton>
    );
  return (
    <Section title={t`Prices`}>
      <div>
        <FormField
          label={t`Currency`}
          htmlFor="settings-currency"
          hint={`${t`For the catalog and new lists.`} ${t`Changes the currency shown, not the amounts: ${{ from: formatPrice(250, "EUR") }} becomes ${{ to: formatPrice(250, "PLN") }}.`}`}
        >
          <CurrencySelect
            id="settings-currency"
            value={catalog.data.currency}
            disabled={!online}
            onChange={(currency) => {
              save.mutate(currency);
              setChosen(currency);
              change.reset();
            }}
          />
        </FormField>
        {/* Here before its text, so a screen reader says the text. */}
        <div role="status">
          {change.data !== undefined && (
            <div className="mt-3 border-t pt-4">
              <InfoLine icon={<Check />}>
                {plural(change.data, {
                  one: "Changed the currency in # list.",
                  other: "Changed the currency in # lists.",
                })}
              </InfoLine>
            </div>
          )}
        </div>
      </div>
      {chosen === catalog.data.currency && change.data === undefined && (
        <ListsOffer
          currency={catalog.data.currency}
          change={change}
          onClose={() => {
            setChosen(undefined);
            document.getElementById("settings-currency")?.focus();
          }}
        />
      )}
    </Section>
  );
}
