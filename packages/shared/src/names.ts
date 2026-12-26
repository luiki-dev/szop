// Purpose: the common rules of names: lists, items, categories and users.
// Logic: sorts by the Polish alphabet with numbers by value, refuses empty
// names and invisible characters, and tells when two names count as the same.
// Exports: `compareNames`, `sameNameKey` and `nameSchema` (the base of the name
// checks in the other files of this folder).

import { z } from "zod";
import { i18n } from "./messages.ts";

// Names sort by Polish rules, numbers by value (PH-15a spec, decision 13;
// ORD-2 in docs/requirements/ORD-list-display-and-ordering.md): "śmietana"
// falls between "ser" and "tofu", and "Pack 2" before "Pack 10". Case does not
// decide the order: with the default sensitivity "milk" and "Milk" sort next
// to each other, lowercase first, so the result stays deterministic.
const collator = new Intl.Collator("pl", { numeric: true });

export function compareNames(a: string, b: string): number {
  return collator.compare(a, b);
}

// A name: trimmed, NFC-normalized, 1 to 100 Unicode code points (not UTF-16
// units, so one emoji counts once), without control characters. The message
// for an empty name differs per entity.
export const nameSchema = (emptyMessage: () => string, max = 100) =>
  z
    .string()
    .transform((value) => value.trim().normalize("NFC"))
    .refine((value) => Array.from(value).length >= 1, {
      error: emptyMessage,
    })
    .refine((value) => Array.from(value).length <= max, {
      error: () =>
        i18n._({
          id: "Name is too long (at most {max} characters)",
          values: { max },
        }),
    })
    // Control and format characters, except the joiner and the tag characters
    // that build emoji sequences (ZWJ families, flags of regions).
    .refine(
      (value) => !/(?![\u200D\u{E0020}-\u{E007F}])[\p{Cc}\p{Cf}]/u.test(value),
      {
        error: () => i18n._({ id: "Name can't contain control characters" }),
      },
    );

// Two names are "the same" when they differ only in outer spaces, case or
// Unicode form (ACC-4.3, ADR 0083, decision 3).
export function sameNameKey(name: string): string {
  return name.trim().normalize("NFC").toLowerCase();
}
