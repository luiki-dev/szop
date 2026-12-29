// Purpose: all the rate limits and quotas in one place, with their default
// values.
// Logic: reads the LIMITS environment variable, a JSON object that replaces
// single limits (a rate limit needs both its fields), and refuses unknown names
// and bad numbers.
// Exports:
// - `defaultLimits`: the defaults, for the settings and the tests
// - `limitsSetting`: the Zod check that config.ts uses
// - `Limits`, `RateLimit`, `CounterName`: the types, for the limiter and the
//   routes

import {
  categoryLimits,
  categoryOrderLimits,
  itemLimits,
  productLimits,
  sharingLimits,
  templateLimits,
  unitLimits,
} from "@szop/shared";
import { z } from "zod";

const count = z.number().int().min(1);
const rateLimit = z.strictObject({ max: count, seconds: count });

const limitsSchema = z.strictObject({
  guestsPerIp: rateLimit,
  registrationsPerIp: rateLimit,
  registrationsPerEmail: rateLimit,
  resendsPerIp: rateLimit,
  resendsPerEmail: rateLimit,
  loginsPerIp: rateLimit,
  passwordFailuresPerEmail: rateLimit,
  // Every API request, per session or else per address.
  requests: rateLimit,
  // Every email the app sends, to anyone.
  emails: rateLimit,
  // Invitations by email: per account, and the whole app's.
  invitationsPerAccount: rateLimit,
  invitationEmails: rateLimit,
  // Quotas: per workspace (lists, templates, saved orders, products, categories, units) and
  // per list or template.
  lists: count,
  templates: count,
  categoryOrders: count,
  itemsPerList: count,
  products: count,
  categories: count,
  units: count,
  // Without the owner.
  peoplePerList: count,
  // Per workspace.
  contacts: count,
});

export type RateLimit = z.infer<typeof rateLimit>;
export type Limits = z.infer<typeof limitsSchema>;
export type CounterName = Exclude<
  keyof Limits,
  | "lists"
  | "templates"
  | "categoryOrders"
  | "itemsPerList"
  | "products"
  | "categories"
  | "units"
  | "emails"
  | "peoplePerList"
  | "contacts"
>;

const hour = 60 * 60;

export const defaultLimits: Limits = {
  guestsPerIp: { max: 10, seconds: hour },
  registrationsPerIp: { max: 5, seconds: hour },
  registrationsPerEmail: { max: 3, seconds: hour },
  resendsPerIp: { max: 5, seconds: hour },
  resendsPerEmail: { max: 3, seconds: hour },
  loginsPerIp: { max: 10, seconds: hour / 4 },
  passwordFailuresPerEmail: { max: 10, seconds: hour / 4 },
  requests: { max: 300, seconds: 60 },
  emails: { max: 150, seconds: 24 * hour },
  invitationsPerAccount: { max: 20, seconds: 24 * hour },
  // Under `emails`, so that room stays for registrations and resets.
  invitationEmails: { max: 100, seconds: 24 * hour },
  lists: 200,
  templates: templateLimits.perWorkspace,
  categoryOrders: categoryOrderLimits.perWorkspace,
  itemsPerList: itemLimits.perList,
  products: productLimits.perWorkspace,
  categories: categoryLimits.perWorkspace,
  units: unitLimits.perWorkspace,
  peoplePerList: sharingLimits.peoplePerList,
  contacts: 200,
};

// The LIMITS variable: JSON that replaces whole entries of the defaults.
export const limitsSetting = z
  .string()
  .transform((value, ctx): unknown => {
    try {
      return JSON.parse(value);
    } catch {
      ctx.addIssue({ code: "custom", message: "must be JSON" });
      return z.NEVER;
    }
  })
  .pipe(limitsSchema.partial())
  .transform((overrides): Limits => ({ ...defaultLimits, ...overrides }))
  .default(defaultLimits);
