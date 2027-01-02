// Purpose: the database schema: every table of the app.
// Logic: only definitions, but they carry rules too: a row can refer only to
// rows of its own workspace, and the limits of names, quantities and prices are
// checked by the database.
// Exports: the tables `workspaces`, `categoryOrders`, `lists`, `listMembers`,
// `listLinks`, `contacts`, `units`, `categories`, `categoryOrderPositions`,
// `products`, `listItems`, `templates`, `templateItems` and, from
// auth-schema.ts, Better Auth's. The repositories query them and drizzle-kit
// generates the migrations from them.

// The Drizzle schema: every table the API stores, which `pnpm db:generate`
// turns into migrations in ../../drizzle/. Conventions: ADR 0057, decision 14.
import type { CategoryIcon, CurrencyCode } from "@szop/shared";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./auth-schema.ts";

export * from "./auth-schema.ts";

// A user's own space, created on the first write (lazily, not at sign-in).
export const workspaces = pgTable(
  "workspaces",
  {
    id: uuid("id")
      .default(sql`uuidv7()`)
      .primaryKey(),
    userId: uuid("user_id").notNull(),
    // The list of codes is Zod's; the check holds only the shape, so a new
    // currency needs no migration.
    currency: text("currency").$type<CurrencyCode>().default("EUR").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    unique("workspaces_user_id_key").on(table.userId),
    foreignKey({
      name: "workspaces_user_id_fkey",
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete("cascade"),
    check("workspaces_currency_check", sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ],
);

// A saved categories order. `id` has no default: the browser creates it.
export const categoryOrders = pgTable(
  "category_orders",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "category_orders_pkey",
      columns: [table.workspaceId, table.id],
    }),
    foreignKey({
      name: "category_orders_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    uniqueIndex("category_orders_workspace_id_name_key").on(
      table.workspaceId,
      sql`lower(${table.name})`,
    ),
    check(
      "category_orders_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 100`,
    ),
  ],
);

// `id` has no default: the browser creates it, so a retried request repeats it.
// The reference to a saved order nulls only `category_order_id` on delete, by
// a hand edit of the migration.
export const lists = pgTable(
  "lists",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    name: text("name").notNull(),
    sortByCategory: boolean("sort_by_category").default(true).notNull(),
    archivedAt: timestamp("archived_at", { withTimezone: true }),
    // The template's name at the copy.
    templateName: text("template_name"),
    categoryOrderId: uuid("category_order_id"),
    // The default serves only the version before the column, which still runs
    // during a deploy; the queries always name the currency.
    currency: text("currency").$type<CurrencyCode>().default("EUR").notNull(),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({ name: "lists_pkey", columns: [table.workspaceId, table.id] }),
    foreignKey({
      name: "lists_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "lists_workspace_id_category_order_id_fkey",
      columns: [table.workspaceId, table.categoryOrderId],
      foreignColumns: [categoryOrders.workspaceId, categoryOrders.id],
    }).onDelete("set null"),
    index("lists_workspace_id_created_at_idx").on(
      table.workspaceId,
      table.createdAt.desc(),
    ),
    check(
      "lists_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 100`,
    ),
    check(
      "lists_template_name_check",
      sql`char_length(${table.templateName}) BETWEEN 1 AND 100`,
    ),
    check("lists_currency_check", sql`${table.currency} ~ '^[A-Z]{3}$'`),
    check("lists_note_check", sql`char_length(${table.note}) <= 2000`),
  ],
);

// The people a list is shared with; its owner has no row. The key keeps one
// list of an ID per person, since a list's ID is unique only in a workspace.
// `created_at` is when the person joined.
export const listMembers = pgTable(
  "list_members",
  {
    userId: uuid("user_id").notNull(),
    workspaceId: uuid("workspace_id").notNull(),
    listId: uuid("list_id").notNull(),
    role: text("role").$type<"shopper" | "editor">().notNull(),
    // The name a guest typed while joining.
    guestName: text("guest_name"),
    // The address the link was emailed to, when it was.
    invitedEmail: text("invited_email"),
    // The link the person came by; no reference, since the link may be gone.
    linkId: uuid("link_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "list_members_pkey",
      columns: [table.userId, table.listId],
    }),
    foreignKey({
      name: "list_members_user_id_fkey",
      columns: [table.userId],
      foreignColumns: [users.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "list_members_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "list_members_workspace_id_list_id_fkey",
      columns: [table.workspaceId, table.listId],
      foreignColumns: [lists.workspaceId, lists.id],
    }).onDelete("cascade"),
    index("list_members_workspace_id_list_id_idx").on(
      table.workspaceId,
      table.listId,
    ),
    check(
      "list_members_role_check",
      sql`${table.role} IN ('shopper', 'editor')`,
    ),
    check(
      "list_members_guest_name_check",
      sql`char_length(${table.guestName}) BETWEEN 1 AND 50`,
    ),
  ],
);

// The open links to a list: one to copy per role, and one per emailed address.
export const listLinks = pgTable(
  "list_links",
  {
    id: uuid("id")
      .default(sql`uuidv7()`)
      .primaryKey(),
    workspaceId: uuid("workspace_id").notNull(),
    listId: uuid("list_id").notNull(),
    role: text("role").$type<"shopper" | "editor">().notNull(),
    // Null for a link to copy.
    email: text("email"),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    foreignKey({
      name: "list_links_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "list_links_workspace_id_list_id_fkey",
      columns: [table.workspaceId, table.listId],
      foreignColumns: [lists.workspaceId, lists.id],
    }).onDelete("cascade"),
    // Deleting a list looks its links up; the partial indexes cannot serve it.
    index("list_links_workspace_id_list_id_idx").on(
      table.workspaceId,
      table.listId,
    ),
    uniqueIndex("list_links_workspace_id_list_id_role_key")
      .on(table.workspaceId, table.listId, table.role)
      .where(sql`${table.email} IS NULL`),
    uniqueIndex("list_links_workspace_id_list_id_email_key")
      .on(table.workspaceId, table.listId, table.email)
      .where(sql`${table.email} IS NOT NULL`),
    check("list_links_role_check", sql`${table.role} IN ('shopper', 'editor')`),
    check(
      "list_links_email_check",
      sql`${table.email} = lower(${table.email})`,
    ),
  ],
);

// The people a user shares lists with, whether or not they have an account.
export const contacts = pgTable(
  "contacts",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    email: text("email").notNull(),
    name: text("name"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "contacts_pkey",
      columns: [table.workspaceId, table.id],
    }),
    foreignKey({
      name: "contacts_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    unique("contacts_workspace_id_email_key").on(
      table.workspaceId,
      table.email,
    ),
    check("contacts_email_check", sql`${table.email} = lower(${table.email})`),
    check(
      "contacts_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 50`,
    ),
  ],
);

// The workspace's copy of the default data. Like `lists`, `id` has no default:
// the seed and, later, the browser create the IDs. ADR 0060, decision 3. The
// step is in thousandths of the unit, a product's price in cents per unit.
export const units = pgTable(
  "units",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    name: text("name").notNull(),
    step: integer("step").default(1000).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({ name: "units_pkey", columns: [table.workspaceId, table.id] }),
    foreignKey({
      name: "units_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    uniqueIndex("units_workspace_id_name_key").on(
      table.workspaceId,
      sql`lower(${table.name})`,
    ),
    check(
      "units_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 100`,
    ),
    check("units_step_check", sql`${table.step} BETWEEN 1 AND 9999000`),
  ],
);

export const categories = pgTable(
  "categories",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    parentId: uuid("parent_id"),
    position: integer("position").notNull(),
    name: text("name").notNull(),
    // Only an icon the user chose. The list of names is Zod's.
    icon: text("icon").$type<CategoryIcon>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "categories_pkey",
      columns: [table.workspaceId, table.id],
    }),
    foreignKey({
      name: "categories_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "categories_workspace_id_parent_id_fkey",
      columns: [table.workspaceId, table.parentId],
      foreignColumns: [table.workspaceId, table.id],
    }).onDelete("cascade"),
    // The top level counts as one parent: a null would never be equal.
    uniqueIndex("categories_workspace_id_parent_id_name_key").on(
      table.workspaceId,
      sql`coalesce(${table.parentId}, '00000000-0000-0000-0000-000000000000'::uuid)`,
      sql`lower(${table.name})`,
    ),
    check(
      "categories_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 100`,
    ),
    check("categories_position_check", sql`${table.position} >= 0`),
    check("categories_icon_check", sql`${table.icon} ~ '^[a-z][a-z-]*$'`),
  ],
);

// A category's place in a saved order; it leaves the order with the category.
export const categoryOrderPositions = pgTable(
  "category_order_positions",
  {
    workspaceId: uuid("workspace_id").notNull(),
    orderId: uuid("order_id").notNull(),
    categoryId: uuid("category_id").notNull(),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "category_order_positions_pkey",
      columns: [table.workspaceId, table.orderId, table.categoryId],
    }),
    foreignKey({
      name: "category_order_positions_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "category_order_positions_workspace_id_order_id_fkey",
      columns: [table.workspaceId, table.orderId],
      foreignColumns: [categoryOrders.workspaceId, categoryOrders.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "category_order_positions_workspace_id_category_id_fkey",
      columns: [table.workspaceId, table.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }).onDelete("cascade"),
    check(
      "category_order_positions_position_check",
      sql`${table.position} >= 0`,
    ),
  ],
);

export const products = pgTable(
  "products",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    name: text("name").notNull(),
    categoryId: uuid("category_id"),
    unitId: uuid("unit_id"),
    price: integer("price"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "products_pkey",
      columns: [table.workspaceId, table.id],
    }),
    foreignKey({
      name: "products_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "products_workspace_id_category_id_fkey",
      columns: [table.workspaceId, table.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }).onDelete("set null"),
    foreignKey({
      name: "products_workspace_id_unit_id_fkey",
      columns: [table.workspaceId, table.unitId],
      foreignColumns: [units.workspaceId, units.id],
    }).onDelete("set null"),
    uniqueIndex("products_workspace_id_name_key").on(
      table.workspaceId,
      sql`lower(${table.name})`,
    ),
    check(
      "products_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 100`,
    ),
    check("products_price_check", sql`${table.price} BETWEEN 0 AND 9999999`),
  ],
);

// `id` has no default: the browser creates it (UUIDv7). The quantity is in
// thousandths of the unit, the price in cents per unit. The ranges live once in
// packages/shared and again here as checks. ADR 0071.
export const listItems = pgTable(
  "list_items",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    listId: uuid("list_id").notNull(),
    name: text("name").notNull(),
    quantity: integer("quantity"),
    unitId: uuid("unit_id"),
    // The unit's name, kept when the unit is deleted or an import finds none.
    unitLabel: text("unit_label"),
    price: integer("price"),
    categoryId: uuid("category_id"),
    note: text("note"),
    checkedAt: timestamp("checked_at", { withTimezone: true }),
    // Who last checked the item; kept when it is unchecked.
    checkedBy: uuid("checked_by"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "list_items_pkey",
      columns: [table.workspaceId, table.id],
    }),
    foreignKey({
      name: "list_items_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "list_items_workspace_id_list_id_fkey",
      columns: [table.workspaceId, table.listId],
      foreignColumns: [lists.workspaceId, lists.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "list_items_workspace_id_unit_id_fkey",
      columns: [table.workspaceId, table.unitId],
      foreignColumns: [units.workspaceId, units.id],
    }).onDelete("set null"),
    foreignKey({
      name: "list_items_workspace_id_category_id_fkey",
      columns: [table.workspaceId, table.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }).onDelete("set null"),
    foreignKey({
      name: "list_items_checked_by_fkey",
      columns: [table.checkedBy],
      foreignColumns: [users.id],
    }).onDelete("set null"),
    // Deleting a user looks up the items they checked.
    index("list_items_checked_by_idx").on(table.checkedBy),
    index("list_items_workspace_id_list_id_idx").on(
      table.workspaceId,
      table.listId,
    ),
    check(
      "list_items_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 100`,
    ),
    check(
      "list_items_unit_label_check",
      sql`char_length(${table.unitLabel}) BETWEEN 1 AND 100`,
    ),
    check("list_items_note_check", sql`char_length(${table.note}) <= 500`),
    check(
      "list_items_quantity_check",
      sql`${table.quantity} BETWEEN 1 AND 9999000`,
    ),
    check("list_items_price_check", sql`${table.price} BETWEEN 0 AND 9999999`),
  ],
);

// A list kept for reuse. `id` has no default: the browser creates it. The
// reference to a saved order is as on `lists`.
export const templates = pgTable(
  "templates",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    name: text("name").notNull(),
    sortByCategory: boolean("sort_by_category").default(true).notNull(),
    categoryOrderId: uuid("category_order_id"),
    // The default is there for the same reason as on `lists`.
    currency: text("currency").$type<CurrencyCode>().default("EUR").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "templates_pkey",
      columns: [table.workspaceId, table.id],
    }),
    foreignKey({
      name: "templates_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "templates_workspace_id_category_order_id_fkey",
      columns: [table.workspaceId, table.categoryOrderId],
      foreignColumns: [categoryOrders.workspaceId, categoryOrders.id],
    }).onDelete("set null"),
    uniqueIndex("templates_workspace_id_name_key").on(
      table.workspaceId,
      sql`lower(${table.name})`,
    ),
    check(
      "templates_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 100`,
    ),
    check("templates_currency_check", sql`${table.currency} ~ '^[A-Z]{3}$'`),
  ],
);

// A template's item: `list_items`' columns and checks without the check mark.
export const templateItems = pgTable(
  "template_items",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    templateId: uuid("template_id").notNull(),
    name: text("name").notNull(),
    quantity: integer("quantity"),
    unitId: uuid("unit_id"),
    unitLabel: text("unit_label"),
    price: integer("price"),
    categoryId: uuid("category_id"),
    note: text("note"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .$onUpdate(() => new Date())
      .notNull(),
  },
  (table) => [
    primaryKey({
      name: "template_items_pkey",
      columns: [table.workspaceId, table.id],
    }),
    foreignKey({
      name: "template_items_workspace_id_fkey",
      columns: [table.workspaceId],
      foreignColumns: [workspaces.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "template_items_workspace_id_template_id_fkey",
      columns: [table.workspaceId, table.templateId],
      foreignColumns: [templates.workspaceId, templates.id],
    }).onDelete("cascade"),
    foreignKey({
      name: "template_items_workspace_id_unit_id_fkey",
      columns: [table.workspaceId, table.unitId],
      foreignColumns: [units.workspaceId, units.id],
    }).onDelete("set null"),
    foreignKey({
      name: "template_items_workspace_id_category_id_fkey",
      columns: [table.workspaceId, table.categoryId],
      foreignColumns: [categories.workspaceId, categories.id],
    }).onDelete("set null"),
    index("template_items_workspace_id_template_id_idx").on(
      table.workspaceId,
      table.templateId,
    ),
    check(
      "template_items_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 100`,
    ),
    check(
      "template_items_unit_label_check",
      sql`char_length(${table.unitLabel}) BETWEEN 1 AND 100`,
    ),
    check("template_items_note_check", sql`char_length(${table.note}) <= 500`),
    check(
      "template_items_quantity_check",
      sql`${table.quantity} BETWEEN 1 AND 9999000`,
    ),
    check(
      "template_items_price_check",
      sql`${table.price} BETWEEN 0 AND 9999999`,
    ),
  ],
);
