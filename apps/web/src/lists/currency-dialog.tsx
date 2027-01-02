// Purpose: the currency of one list or template: the window that picks it, and
// the select of the currencies, which the settings use too.
// Logic: the window starts at the currency in force; Save hands over the choice
// and closes at once, and the caller shows it and speaks of a failure.
// Offline, the select and Save are disabled.
// Exports: `CurrencyDialog`, for the list's and template's ⋮ menus, and
// `CurrencySelect`.

import { t } from "@lingui/core/macro";
import { currencies, type CurrencyCode } from "@szop/shared";
import { useState } from "react";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { currencyName, formatPrice } from "../i18n/format.ts";
import { useOnline } from "../shell/use-online.ts";

export function CurrencySelect({
  id,
  value,
  disabled,
  busy,
  onChange,
}: {
  id: string;
  value: CurrencyCode;
  disabled?: boolean;
  // Looks disabled but keeps the focus; the caller ignores its changes.
  busy?: boolean;
  onChange: (currency: CurrencyCode) => void;
}) {
  return (
    <select
      id={id}
      value={value}
      disabled={disabled}
      aria-disabled={busy || undefined}
      onChange={(event) => {
        // The options are the list's codes.
        onChange(event.target.value as CurrencyCode);
      }}
      className={fieldControl}
    >
      {currencies.map(({ code, prefix, suffix }) => (
        <option key={code} value={code}>
          {code} - {currencyName(code)} ({(prefix + suffix).trim()})
        </option>
      ))}
    </select>
  );
}

function CurrencyForm({
  value,
  onSave,
  onClose,
}: {
  value: CurrencyCode;
  onSave: (currency: CurrencyCode) => void;
  onClose: () => void;
}) {
  const online = useOnline();
  const [chosen, setChosen] = useState(value);
  return (
    <div className="mt-4 flex flex-col gap-4">
      <FormField
        label={t`Currency`}
        htmlFor="list-currency"
        hint={t`Changes the currency shown, not the amounts: ${{ from: formatPrice(250, "EUR") }} becomes ${{ to: formatPrice(250, "PLN") }}.`}
      >
        <CurrencySelect
          id="list-currency"
          value={chosen}
          disabled={!online}
          onChange={setChosen}
        />
      </FormField>
      <ActionRow
        cancel={
          <Button type="button" variant="outline" onClick={onClose}>
            {t`Cancel`}
          </Button>
        }
        primary={
          <Button
            disabled={!online}
            onClick={() => {
              if (chosen !== value) onSave(chosen);
              onClose();
            }}
          >
            {t`Save`}
          </Button>
        }
      />
    </div>
  );
}

export function CurrencyDialog({
  title,
  name,
  value,
  open,
  onSave,
  onClose,
}: {
  title: string;
  // The list's or template's, under the title.
  name: string;
  value: CurrencyCode;
  open: boolean;
  onSave: (currency: CurrencyCode) => void;
  onClose: () => void;
}) {
  return (
    <FormWindow
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
      title={title}
      finalFocus={() => true}
      picking={false}
    >
      {open && (
        <>
          <p className="truncate text-sm text-muted-foreground">{name}</p>
          <CurrencyForm value={value} onSave={onSave} onClose={onClose} />
        </>
      )}
    </FormWindow>
  );
}
