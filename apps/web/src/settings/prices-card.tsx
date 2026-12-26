// Purpose: the "Prices" card of the settings page: the currency prices are
// shown in.
// Logic: waits for the catalog behind a skeleton, so it never shows one
// currency and then another; says so when the catalog cannot be loaded. A
// choice is saved at once.
// Exports: `PricesCard`, for the settings page.

import { t } from "@lingui/core/macro";
import { currencies, type CurrencyCode } from "@szop/shared";
import { useCatalog } from "../catalog/use-catalog.ts";
import { useSaveCurrency } from "../catalog/use-currency.ts";
import { currencyName, formatPrice } from "../i18n/format.ts";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { LoadError } from "@/components/ui/load-error.tsx";
import { Section } from "@/components/ui/section.tsx";
import { SectionSkeleton, Skeleton } from "@/components/ui/skeleton.tsx";
import { useOnline } from "../shell/use-online.ts";

export function PricesCard() {
  const online = useOnline();
  const catalog = useCatalog();
  const save = useSaveCurrency();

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
      <FormField
        label={t`Currency`}
        htmlFor="settings-currency"
        hint={t`Changes the currency shown, not the numbers: ${{ from: formatPrice(250, "EUR") }} becomes ${{ to: formatPrice(250, "PLN") }}.`}
      >
        <select
          id="settings-currency"
          value={catalog.data.currency}
          disabled={!online}
          onChange={(event) => {
            // The options are the list's codes.
            save.mutate(event.target.value as CurrencyCode);
          }}
          className={fieldControl}
        >
          {currencies.map(({ code, prefix, suffix }) => (
            <option key={code} value={code}>
              {code} - {currencyName(code)} ({(prefix + suffix).trim()})
            </option>
          ))}
        </select>
      </FormField>
    </Section>
  );
}
