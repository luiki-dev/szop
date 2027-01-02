// Purpose: the rules of the account's forms, the same in the browser and on
// the server.
// Logic: checks the name, the email address and the length of a new password;
// a password that is only checked against the stored one needs just to be there
// and not over the limit, and the token of a reset link to be there without
// control characters. The forms other than the registration refuse extra
// fields.
// Exports: the forms' schemas with the type `Registration`,
// `displayNameSchema`, `emailSchema` (for invitations too),
// `newPasswordSchema` and `passwordLimits`.

import { z } from "zod";
import { currencySchema } from "./currencies.ts";
import { i18n } from "./messages.ts";
import { nameSchema } from "./names.ts";

// A display name: 1 to 50 characters after trimming, no control characters.
export const displayNameSchema = nameSchema(
  () => i18n._({ id: "Enter your name." }),
  50,
);

// In UTF-16 code units, as Better Auth counts them, so an emoji counts as 2.
export const passwordLimits = { min: 15, max: 128 } as const;

// Not z.string().min(): Zod counts code points, Better Auth code units.
export const newPasswordSchema = z
  .string()
  .refine((value) => value.length >= passwordLimits.min, {
    error: () =>
      i18n._({
        id: "Password is too short (at least {min} characters).",
        values: { min: passwordLimits.min },
      }),
  })
  .refine((value) => value.length <= passwordLimits.max, {
    error: () =>
      i18n._({
        id: "Password is too long (at most {max} characters).",
        values: { max: passwordLimits.max },
      }),
  });

const oldPassword = z.string().min(1).max(passwordLimits.max);

// An email address a person can have: the anonymous plugin's made-up ones end in
// placeholder.invalid. `format` is what a badly written one answers.
export const emailSchema = (format?: Parameters<typeof z.email>[0]) =>
  z
    .email(format)
    .refine((email) => !email.toLowerCase().endsWith(".placeholder.invalid"), {
      error: () => i18n._({ id: "Enter a valid email address." }),
    });

export const registrationSchema = z.object({
  name: displayNameSchema,
  email: emailSchema(),
  password: newPasswordSchema,
  keepGuestData: z.boolean().optional(),
  currency: currencySchema.optional(),
});

export type Registration = z.infer<typeof registrationSchema>;

export const forgotPasswordSchema = z.strictObject({ email: z.email() });

export const resetLinkSchema = z.strictObject({
  // PostgreSQL refuses the NUL character in a text.
  token: z.string().regex(/^\P{Cc}+$/u),
});

export const resetPasswordSchema = resetLinkSchema.extend({
  password: newPasswordSchema,
});

export const changePasswordSchema = z.strictObject({
  currentPassword: oldPassword,
  newPassword: newPasswordSchema,
});

export const deleteAccountSchema = z.strictObject({ password: oldPassword });

export const updateAccountSchema = z.strictObject({
  displayName: displayNameSchema,
});
