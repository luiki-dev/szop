// Purpose: the Add unit and Edit unit form, in the form window.
// Logic: Name (focused) and Step (starts at 1, read by `parseAmount`, so a
// point or a comma). A name another unit has, in any letter case, and a step
// that is 0 or not a number, or past the largest quantity (which names it), are
// refused under their field before sending, on leaving the field and again on
// Save; the server's name_taken shows under Name, and a quota or a lost
// connection in the box above Save, with what was typed kept. A new unit gets a
// fresh ID kept for a second try. An edit sends only what changed. While a save
// is on its way nothing closes the window. An edit offers Delete unit at the left
// of the buttons, off offline: it asks the page, which closes this form and
// opens the delete dialog.
// Exports: `UnitForm`, for the Units page.

import { useRef, useState } from "react";
import { t } from "@lingui/core/macro";
import {
  itemLimits,
  parseAmount,
  sameNameKey,
  unitLimits,
  uuidv7,
  type CatalogUnit,
  type UpdateUnit,
} from "@szop/shared";
import { formatAmountInput } from "../i18n/format.ts";
import { ActionRow } from "@/components/ui/action-row.tsx";
import { Button } from "@/components/ui/button.tsx";
import { FormError } from "@/components/ui/form-error.tsx";
import {
  FormField,
  fieldControl,
  noPasswordManager,
} from "@/components/ui/form-field.tsx";
import { FormWindow } from "@/components/ui/form-window.tsx";
import { TextAction } from "@/components/ui/text-action.tsx";
import { ApiRequestError } from "../api/client.ts";
import { refusal } from "../catalog/product-form.tsx";
import { useCatalog } from "../catalog/use-catalog.ts";
import { useOnline } from "../shell/use-online.ts";
import { useSaveUnit } from "../catalog/use-units.ts";

// The step in thousandths, or undefined when the text is no step.
function readStep(text: string) {
  const parsed = parseAmount(text, 3);
  return parsed.ok &&
    parsed.value !== null &&
    parsed.value > 0 &&
    parsed.value <= itemLimits.quantity.max
    ? parsed.value
    : undefined;
}

export function UnitForm({
  unit,
  onSaved,
  onOpenChange,
  onDelete,
  opener = null,
}: {
  // The unit to edit; missing for Add unit.
  unit?: CatalogUnit;
  onSaved: (unit: CatalogUnit) => void;
  onOpenChange: (open: boolean) => void;
  // Asks to delete the unit being edited; the page closes this form and
  // opens the delete dialog.
  onDelete: () => void;
  // What the user pressed to open the form, where the focus goes back to.
  opener?: HTMLElement | null;
}) {
  const units = useCatalog().data?.units ?? [];
  const save = useSaveUnit();
  const online = useOnline();
  // A second try after a lost answer sends the same ID, so it makes one unit.
  const id = useRef(uuidv7());
  const [name, setName] = useState(unit?.name ?? "");
  const [step, setStep] = useState(
    unit ? formatAmountInput(unit.step, 3) : "1",
  );
  const [errors, setErrors] = useState<{
    name?: string | undefined;
    step?: string | undefined;
  }>({});
  const [refused, setRefused] = useState<string>();

  const nameError = (text: string) => {
    const trimmed = text.trim();
    if (trimmed === "") return t`Enter a name.`;
    const twin = units.find(
      (one) =>
        one.id !== unit?.id && sameNameKey(one.name) === sameNameKey(trimmed),
    );
    return twin
      ? t`A unit named ${{ name: twin.name }} already exists.`
      : undefined;
  };
  const stepError = (text: string) => {
    if (readStep(text) !== undefined) return undefined;
    const parsed = parseAmount(text, 3);
    return parsed.ok && parsed.value !== null && parsed.value > 0
      ? t`Enter a step of at most ${{ most: formatAmountInput(itemLimits.quantity.max, 3) }}.`
      : t`Enter a step above 0, such as 0.5.`;
  };
  const show = (field: "name" | "step", message: string | undefined) => {
    setErrors((previous) => ({ ...previous, [field]: message }));
  };

  const send = async () => {
    setRefused(undefined);
    const nameMessage = nameError(name);
    const stepMessageNow = stepError(step);
    setErrors({ name: nameMessage, step: stepMessageNow });
    const value = readStep(step);
    if (nameMessage || value === undefined) {
      // The first field with an error takes the focus, as the other forms'.
      document.getElementById(nameMessage ? "unit-name" : "unit-step")?.focus();
      return;
    }
    const trimmed = name.trim();
    try {
      let answer = unit;
      if (!unit) {
        answer = await save.mutateAsync({
          create: { id: id.current, name: trimmed, step: value },
        });
      } else {
        const changes: UpdateUnit = {};
        if (trimmed !== unit.name) changes.name = trimmed;
        if (value !== unit.step) changes.step = value;
        if (Object.keys(changes).length === 0) {
          onOpenChange(false);
          return;
        }
        answer = await save.mutateAsync({ id: unit.id, changes });
      }
      onSaved(answer);
      onOpenChange(false);
    } catch (error) {
      if (error instanceof ApiRequestError && error.code === "name_taken")
        show("name", error.message);
      else setRefused(refusal(error));
    }
  };

  // The focus goes back to what opened the form while it is there, else the
  // page. The list is drawn again after the form closes, so it is tried again.
  const refocus = () => {
    const target =
      (opener?.isConnected ? opener : null) ??
      document.querySelector<HTMLElement>("main");
    target?.focus();
  };
  const finalFocus = () => {
    refocus();
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) refocus();
    });
    return false;
  };

  return (
    <FormWindow
      open
      onOpenChange={(next) => {
        // Closing now would hide the refusal of a save still on its way.
        if (next || !save.isPending) onOpenChange(next);
      }}
      title={unit ? t`Edit unit` : t`Add unit`}
      initialFocus={() => document.getElementById("unit-name")}
      finalFocus={finalFocus}
      picking={false}
    >
      <form
        noValidate
        className="mt-3 flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <FormField label={t`Name`} htmlFor="unit-name" error={errors.name}>
          <input
            id="unit-name"
            {...noPasswordManager}
            value={name}
            maxLength={unitLimits.name}
            autoComplete="off"
            aria-required="true"
            aria-invalid={!!errors.name}
            aria-describedby={errors.name ? "unit-name-error" : undefined}
            className={fieldControl}
            onChange={(event) => {
              setName(event.target.value);
            }}
            // Name has the focus from the start: an error on leaving it
            // untouched would move Cancel away from under the press.
            onBlur={() => {
              if (name !== (unit?.name ?? "")) show("name", nameError(name));
            }}
          />
        </FormField>
        <FormField
          label={t`Step`}
          htmlFor="unit-step"
          error={errors.step}
          hint={t`− and + change a quantity by this much.`}
        >
          <input
            id="unit-step"
            value={step}
            inputMode="decimal"
            autoComplete="off"
            aria-required="true"
            aria-invalid={!!errors.step}
            aria-describedby={errors.step ? "unit-step-error" : undefined}
            className={fieldControl}
            onChange={(event) => {
              setStep(event.target.value);
            }}
            onBlur={() => {
              if (step !== (unit ? formatAmountInput(unit.step, 3) : "1"))
                show("step", stepError(step));
            }}
          />
        </FormField>
        <div className="mt-3 flex flex-col gap-3">
          {refused && <FormError>{refused}</FormError>}
          <ActionRow
            side={
              unit && (
                <TextAction
                  tone="destructive"
                  disabled={!online || save.isPending}
                  onClick={onDelete}
                >
                  {t`Delete unit`}
                </TextAction>
              )
            }
            primary={
              <Button
                type="submit"
                busy={save.isPending}
                disabled={!online}
                blocked={!!(errors.name || errors.step)}
              >
                {t`Save`}
              </Button>
            }
            cancel={
              <Button
                type="button"
                variant="outline"
                disabled={save.isPending}
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                {t`Cancel`}
              </Button>
            }
          />
        </div>
      </form>
    </FormWindow>
  );
}
