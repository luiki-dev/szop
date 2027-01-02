// Purpose: the Drizzle definitions of Better Auth's four tables, adapted to
// Szop's conventions.
// Logic: none; only columns, keys and indexes.
// Exports: `users`, `sessions`, `accounts`, `verifications`. schema.ts
// re-exports them, and the rest of the API imports them from there.

// Stryker disable all: Better Auth's tables, checked by schema.test.ts
// Generated once by Better Auth's CLI (`pnpm dlx @better-auth/cli generate
// --config src/auth/cli.ts`), then edited by hand to Szop's table conventions
// (ADR 0057, decision 14); from here on this file is ours. After upgrading
// better-auth, generate into a scratch file and compare its columns with
// these; copy over only what a new version added. The relations the CLI also
// writes are left out: nothing uses them.
import type { CurrencyCode, Language } from "@szop/shared";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

const id = () =>
  uuid("id")
    .default(sql`uuidv7()`)
    .primaryKey();
const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .$onUpdate(() => new Date())
    .notNull();
const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    isAnonymous: boolean("is_anonymous").default(false),
    registeredByGuest: uuid("registered_by_guest"),
    keepGuestData: boolean("keep_guest_data").default(false).notNull(),
    convertedAt: timestamptz("converted_at"),
    // Null for a user from before the languages. The list is Zod's; the check
    // holds only the shape, so a new language needs no migration.
    language: text("language").$type<Language>(),
    // What registration chose; null: none.
    currency: text("currency").$type<CurrencyCode>(),
  },
  (table) => [
    unique("users_email_key").on(table.email),
    check("users_currency_check", sql`${table.currency} ~ '^[A-Z]{3}$'`),
    index("users_registered_by_guest_idx").on(table.registeredByGuest),
    foreignKey({
      name: "users_registered_by_guest_fkey",
      columns: [table.registeredByGuest],
      foreignColumns: [table.id],
    }).onDelete("set null"),
    check("users_language_check", sql`${table.language} ~ '^[a-z]{2}$'`),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    expiresAt: timestamptz("expires_at").notNull(),
    token: text("token").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: uuid("user_id").notNull(),
    guestUserId: uuid("guest_user_id"),
  },
  (table) => [
    unique("sessions_token_key").on(table.token),
    foreignKey({
      name: "sessions_user_id_fkey",
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete("cascade"),
    index("sessions_user_id_idx").on(table.userId),
    foreignKey({
      name: "sessions_guest_user_id_fkey",
      columns: [table.guestUserId],
      foreignColumns: [users.id],
    }).onDelete("set null"),
    index("sessions_guest_user_id_idx").on(table.guestUserId),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: uuid("user_id").notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: timestamptz("access_token_expires_at"),
    refreshTokenExpiresAt: timestamptz("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    foreignKey({
      name: "accounts_user_id_fkey",
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete("cascade"),
    index("accounts_user_id_idx").on(table.userId),
  ],
);

export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index("verifications_identifier_idx").on(table.identifier)],
);
