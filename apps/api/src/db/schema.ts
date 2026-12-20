// Purpose: the database schema: every table of the app.
// Logic: only definitions, but they carry rules too: a row can refer only to
// rows of its own workspace, and the limits of names, quantities and prices are
// checked by the database.
// Exports: the tables `workspaces`, `lists`, `units`, `categories`, `products`,
// `listItems` and, from auth-schema.ts, Better Auth's. The repositories query
// them and drizzle-kit generates the migrations from them.

// The Drizzle schema: every table the API stores, which `pnpm db:generate`
// turns into migrations in ../../drizzle/. Conventions: ADR 0057, decision 14.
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
  ],
);

// `id` has no default: the browser creates it, so a retried request repeats it.
export const lists = pgTable(
  "lists",
  {
    workspaceId: uuid("workspace_id").notNull(),
    id: uuid("id").notNull(),
    name: text("name").notNull(),
    sortByCategory: boolean("sort_by_category").default(true).notNull(),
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
    index("lists_workspace_id_created_at_idx").on(
      table.workspaceId,
      table.createdAt.desc(),
    ),
    check(
      "lists_name_check",
      sql`char_length(${table.name}) BETWEEN 1 AND 100`,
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
