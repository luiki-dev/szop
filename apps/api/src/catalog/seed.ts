// Purpose: turns seed.yaml, the default catalog written by hand, into the flat
// catalog that the API works with.
// Logic: checks the file (names, limits, units, steps, nesting), reports an
// error with the path to the bad entry, and gives every entry an ID computed
// from its English name, so that the IDs stay the same on every start and in
// every language. Every top-level category has an icon; icons are kept by ID
// and never copied into a workspace.
// Exports: `Seed` (the catalog in English with its names in every language),
// `loadSeed` (reads the real file; used by server.ts), `catalogIn` (the catalog
// in one language), `withStartingIcon` and `withStartingIcons` (the icon
// answered with one category or many), `startingNames` (whether a row still has
// a name of the seed), and the parts of `loadSeed`, for the tests.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import {
  categoryIconSchema,
  itemLimits,
  languages,
  type Catalog,
  type CategoryIcon,
  type Language,
} from "@szop/shared";
import { parseDocument } from "yaml";
import { z } from "zod";

// The default data (PH-15a spec, decisions 1 to 3; PH-16b, decision 2): a YAML
// file nested the way the store is, with no IDs in the file. Each entry's ID is
// a UUIDv5 of its trimmed, lower-cased English name in the namespace of its
// kind, so the IDs are the same on every start and fit the tables' uuid
// columns. It is parsed as YAML 1.2, where `no` and `off` stay strings, and
// checked at startup, so a bad edit is a failed deploy and not a broken page.

// Fixed, chosen once: changing one changes every ID of its kind.
export const seedNamespaces = {
  units: "7c1f0a52-3b6e-4d0a-9f5c-2e8a41b6d701",
  categories: "a94d3e18-5c27-4f6b-8e0d-91b7c3f2a802",
  products: "3e6b8d47-0f19-4a85-b2c6-d5e04a7193f3",
} as const;

// RFC 9562 version 5: SHA-1 of the namespace's bytes followed by the name.
export function uuidv5(name: string, namespace: string): string {
  const hash = createHash("sha1")
    .update(Buffer.from(namespace.replaceAll("-", ""), "hex"))
    .update(name)
    .digest();
  hash[6] = ((hash[6] ?? 0) & 0x0f) | 0x50;
  hash[8] = ((hash[8] ?? 0) & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
export const seedLimits = {
  categories: 300,
  depth: 5,
  products: 2000,
  units: 50,
  nameLength: 100,
} as const;

export type Names = Record<Language, string>;

// The catalog in English, each entry's names and each category's icon by its
// ID. Without `names` it has English only, as most tests need it.
export interface Seed extends Catalog {
  names?: ReadonlyMap<string, Names>;
  icons?: ReadonlyMap<string, CategoryIcon>;
}

const name = z.string().trim().min(1).max(seedLimits.nameLength);

// `name` is the English one.
const names = { name, pl: name, uk: name };
const namesOf = (entry: { name: string; pl: string; uk: string }): Names => ({
  en: entry.name,
  pl: entry.pl,
  uk: entry.uk,
});

// Written in units (0.5), kept in thousandths like a quantity (500).
const unitSchema = z.strictObject({
  ...names,
  step: z
    .number()
    .min(itemLimits.quantity.min / 1000)
    .max(itemLimits.quantity.max / 1000)
    .multipleOf(0.001)
    .transform((step) => Math.round(step * 1000)),
});
const productSchema = z.strictObject({ ...names, unit: name.optional() });
const categorySchema = z.strictObject({
  // Not `...names`: TypeScript cannot infer a recursive schema with a spread.
  name,
  pl: name,
  uk: name,
  icon: categoryIconSchema.optional(),
  products: z.array(productSchema).optional(),
  get subcategories() {
    return z.array(categorySchema).optional();
  },
});
const seedSchema = z.strictObject({
  units: z.array(unitSchema),
  categories: z.array(categorySchema),
});

type SeedCategory = z.infer<typeof categorySchema>;

const SEPARATOR = " › ";

// Turns a Zod issue path, made of keys and indices, into the entry's path by
// names: ["categories", 0, "subcategories", 1, "name"] becomes
// "categories › Dairy & eggs › Milk › name". An entry without a usable name
// shows as #position.
function entryPath(raw: unknown, path: PropertyKey[]): string {
  const parts: string[] = [];
  let node: unknown = raw;
  for (const key of path) {
    // Stryker disable next-line OptionalChaining: the path comes from a validation issue, so every step of it exists in the raw document
    node = (node as Record<PropertyKey, unknown> | undefined)?.[key];
    if (typeof key === "number") {
      const entryName = (node as { name?: unknown } | undefined)?.name;
      parts.push(
        typeof entryName === "string" && entryName.trim() !== ""
          ? entryName.trim()
          : `#${String(key + 1)}`,
      );
    } else if (key !== "subcategories" && key !== "products") {
      parts.push(String(key));
    }
  }
  return parts.join(SEPARATOR);
}

// Throws an Error naming the entry and the rule that the seed breaks.
export function parseSeed(text: string): Seed {
  // Stryker disable next-line ObjectLiteral: the options only state the YAML library's defaults (version 1.2, unique keys)
  const doc = parseDocument(text, { version: "1.2", uniqueKeys: true });
  // The message of a YAML error carries its line and column.
  if (doc.errors.length > 0) {
    const yamlError = doc.errors[0];
    // Stryker disable next-line OptionalChaining: `errors[0]` exists, the length is checked above, so `yamlError` is defined
    // Stryker disable next-line StringLiteral: `errors[0]` exists, the length is checked above, so the fallback is unreachable
    throw new Error(yamlError?.message ?? "invalid YAML");
  }

  const raw: unknown = doc.toJS();
  const parsed = seedSchema.safeParse(raw);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    // Stryker disable next-line OptionalChaining: a failed parse has at least one issue, so `issue` is defined
    // Stryker disable next-line ArrayDeclaration: a failed parse has at least one issue, so the fallback is unreachable
    const where = entryPath(raw, issue?.path ?? []);
    const extra =
      // Stryker disable next-line OptionalChaining: a failed parse has at least one issue, so `issue` is defined
      issue?.code === "unrecognized_keys"
        ? ` (${issue.keys.map((k) => `"${k}"`).join(", ")})`
        : "";
    // Stryker disable next-line OptionalChaining: a failed parse has at least one issue, so `issue` is defined
    // Stryker disable next-line StringLiteral: a failed parse has at least one issue, so the fallback is unreachable
    const message = issue?.message ?? "invalid seed";
    throw new Error(`${where || "seed"}: ${message}${extra}`);
  }
  const seed = parsed.data;

  const allNames = new Map<string, Names>();
  const icons = new Map<string, CategoryIcon>();
  const catalog: Seed = {
    categories: [],
    products: [],
    units: [],
    names: allNames,
    icons,
  };
  const fail = (path: string[], rule: string): never => {
    throw new Error(`${path.join(SEPARATOR)}: ${rule}`);
  };
  const lower = (value: string) => value.toLocaleLowerCase("en");
  // Keeps the entry's names, unless another of its kind has one of them in the
  // same language.
  const claim = (
    used: Set<string>,
    path: string[],
    id: string,
    entry: Names,
  ): void => {
    for (const language of languages) {
      const key = `${language} ${lower(entry[language])}`;
      if (used.has(key))
        fail(path, `the name "${entry[language]}" is used twice`);
      used.add(key);
    }
    allNames.set(id, entry);
  };

  if (seed.units.length > seedLimits.units) {
    fail(["units"], `more than ${String(seedLimits.units)} units`);
  }
  const unitNames = new Set<string>();
  const unitIds = new Map<string, string>();
  for (const entry of seed.units) {
    const { name: unit, step } = entry;
    const id = uuidv5(lower(unit), seedNamespaces.units);
    claim(unitNames, ["units"], id, namesOf(entry));
    unitIds.set(lower(unit), id);
    catalog.units.push({ id, name: unit, step });
  }

  const categoryNames = new Set<string>();
  const productNames = new Set<string>();
  const walk = (
    categories: SeedCategory[],
    parentId: string | null,
    trail: string[],
  ): void => {
    categories.forEach((category, position) => {
      const path = [...trail, category.name];
      if (path.length - 1 > seedLimits.depth) {
        fail(path, `nested deeper than ${String(seedLimits.depth)} levels`);
      }
      const id = uuidv5(lower(category.name), seedNamespaces.categories);
      claim(categoryNames, path, id, namesOf(category));
      if (catalog.categories.length >= seedLimits.categories) {
        fail(path, `more than ${String(seedLimits.categories)} categories`);
      }
      catalog.categories.push({ id, parentId, position, name: category.name });
      if (category.icon) icons.set(id, category.icon);
      else if (parentId === null) {
        fail(path, "a top-level category needs an icon");
      }

      for (const product of category.products ?? []) {
        const productPath = [...path, product.name];
        const productId = uuidv5(lower(product.name), seedNamespaces.products);
        claim(productNames, productPath, productId, namesOf(product));
        if (catalog.products.length >= seedLimits.products) {
          fail(
            productPath,
            `more than ${String(seedLimits.products)} products`,
          );
        }
        let unitId: string | null = null;
        if (product.unit !== undefined) {
          unitId = unitIds.get(lower(product.unit)) ?? null;
          if (unitId === null) {
            fail(productPath, `the unit "${product.unit}" is not in units`);
          }
        }
        catalog.products.push({
          id: productId,
          name: product.name,
          categoryId: id,
          unitId,
          price: null,
        });
      }
      walk(category.subcategories ?? [], id, path);
    });
  };
  walk(seed.categories, null, ["categories"]);
  return catalog;
}

export function loadSeed(): Seed {
  try {
    return parseSeed(
      readFileSync(new URL("./seed.yaml", import.meta.url), "utf8"),
    );
  } catch (error) {
    // server.ts prints this message for any startup failure, so name the file.
    throw new Error(`seed.yaml: ${(error as Error).message}`, { cause: error });
  }
}

export function catalogIn(
  { names: byId, ...catalog }: Seed,
  language: Language,
): Catalog {
  const named = <Row extends { id: string; name: string }>(rows: Row[]) =>
    rows.map((row) => ({
      ...row,
      name: byId?.get(row.id)?.[language] ?? row.name,
    }));
  return {
    units: named(catalog.units),
    categories: named(catalog.categories),
    products: named(catalog.products),
  };
}

// A category with the icon it came with, whatever its name or place now.
export function withStartingIcon<Row extends { id: string }>(
  seed: Seed,
  row: Row,
) {
  return { ...row, startingIcon: seed.icons?.get(row.id) };
}

export const withStartingIcons = <Row extends { id: string }>(
  seed: Seed,
  categories: readonly Row[],
) => categories.map((row) => withStartingIcon(seed, row));

// The names of a row that came with the catalog and still has one of them, in
// whatever language; null for a renamed row and for one the user added.
export function startingNames(
  seed: Seed,
  row: { id: string; name: string },
): Names | null {
  const entry = seed.names?.get(row.id);
  return entry && Object.values(entry).includes(row.name) ? entry : null;
}
