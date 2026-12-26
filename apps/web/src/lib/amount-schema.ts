// Purpose: the rule for a number a form reads from a text field.
// Logic: reads the text with parseAmount (a decimal comma or point) and keeps
// it only when empty or inside the limits; one message for every bad number
// (ADR 0071).
// Exports: `amount`, for the Edit item and product forms.

import { t } from "@lingui/core/macro";
import { z } from "zod";
import { parseAmount } from "@szop/shared";

export const amount = (decimals: 2 | 3, min: number, max: number) =>
  z.string().transform((text, ctx) => {
    const parsed = parseAmount(text, decimals);
    if (
      parsed.ok &&
      (parsed.value === null || (parsed.value >= min && parsed.value <= max))
    )
      return parsed.value;
    ctx.addIssue({ code: "custom", message: t`Enter a number, such as 1.5.` });
    return z.NEVER;
  });
