// What is tested: reading the default catalog (seed.ts): the rules and error
// messages on small examples, then the real seed.yaml.
//
// Cases:
// - parseSeed:
//   - turns a valid file into the flat catalog
//   - reads no and off as strings
//   - refuses a category name used twice in another case, anywhere in the tree
//   - refuses a product name used twice in another case
//   - refuses an unknown unit, naming the product and the unit
//   - refuses a unit listed twice
//   - UNT-1: reads a unit's step into thousandths
//   - UNT-1: refuses as a step: nothing, 0, a fraction of a
//     thousandth and more than the largest quantity
//   - refuses nesting deeper than 5 levels
//   - refuses as a category name: an empty or blank one, 101 characters, a
//     number, null and nothing
//   - names the entry for a bad product name
//   - refuses an unknown key
//   - refuses a duplicate YAML key
//   - reports the line of a YAML syntax error
//   - refuses more categories, products and units than the limits
// - parseSeed icons:
//   - CAT-5.1: refuses a top-level category with no icon and an icon outside
//     the set; takes a subcategory with and without one, keyed by ID and kept
//     off the rows
// - parseSeed messages and ids:
//   - names the entry and the rule for: a file that is not a map, a blank name,
//     a null entry, a bad name in a subcategory, unknown keys and a missing key
//   - starts the path of a limit error at the list or the categories
//   - accepts exactly the limit of units
//   - LNG-4.1: names the entry without a name in Polish or Ukrainian
//   - LNG-4.1: refuses a name used twice in another language than English
//   - LNG-4.1: takes one name twice when it is in two languages
//   - computes version 5 UUIDs as RFC 9562 does
//   - gives every entry a UUIDv5 and the same one on every parse
//   - takes the ID from the trimmed, lower-cased name, per kind
//   - leaves an entry's ID unchanged when another is added before it
//   - points parentId, categoryId and unitId at the IDs of the entries they
//     name
//   - compares names in lower case, so names that differ only in upper case are
//     different
// - the real seed file:
//   - CAT-5.1: gives every top-level category its starting icon
//   - passes every rule in each language
//   - LNG-4.1: has every name in the three languages, under the same ID
//   - stays within the quotas and logs how much of them it uses
//   - has 18 to 22 top-level categories and 300 to 500 products
//   - keeps known IDs
//   - UNT-1: holds each unit with its step, under the ID it always had
//   - holds Dairy & eggs > Milk > Plant-based > Oat milk

import { catalogSchema, languages } from "@szop/shared";
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import {
  catalogIn,
  loadSeed,
  parseSeed as parseSeedFile,
  seedLimits,
  uuidv5,
} from "./seed.ts";

// Gives every entry of a small file its English name in the other languages
// too, so that a test writes them only when it is about them. A top-level
// category written as a block gets an icon the same way.
const translated = (text: string) =>
  text
    .replace(
      /\{ name: ("[^"]*"|[^,}]+?)(?=,| \})/g,
      "{ name: $1, pl: $1, uk: $1",
    )
    .replace(/^( *)- name: (.*)$/gm, "$1- name: $2\n$1  pl: $2\n$1  uk: $2")
    .replace(/^ {2}- name: .*$/gm, "$&\n    icon: label");
const parseSeed = (text: string) => parseSeedFile(translated(text));

const valid = `
units: [{ name: pcs, step: 1 }, { name: kg, step: 1 }, { name: g, step: 1 }, { name: l, step: 1 }, { name: ml, step: 1 }, { name: pack, step: 1 }]

categories:
  - name: Dairy & eggs
    products:
      - { name: Eggs, unit: pcs }
    subcategories:
      - name: Milk
        products:
          - { name: Milk, unit: l }
          - { name: Lactose-free milk, unit: l }
          - { name: Butter }
        subcategories:
          - name: Plant-based
            products:
              - { name: Oat milk, unit: l }
  - name: Bakery
`;

// The value, or a failed test when there is none.
function must<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("expected a value");
  return value;
}

// A file with one category holding the given YAML lines.
function withCategory(lines: string): string {
  return `units: [{ name: pcs, step: 1 }, { name: l, step: 1 }]\ncategories:\n  - name: Dairy & eggs\n${lines}`;
}

describe("parseSeed", () => {
  it("turns a valid file into the flat catalog", () => {
    const catalog = parseSeed(valid);
    expect(catalogSchema.parse(catalog)).toMatchObject({
      categories: catalog.categories,
      products: catalog.products,
      units: catalog.units,
    });

    const byName = (name: string) =>
      must(catalog.categories.find((c) => c.name === name));
    const dairy = byName("Dairy & eggs");
    expect(dairy).toMatchObject({ parentId: null, position: 0 });
    expect(byName("Bakery")).toMatchObject({ parentId: null, position: 1 });
    expect(byName("Milk").parentId).toBe(dairy.id);
    expect(byName("Plant-based").parentId).toBe(byName("Milk").id);

    const litre = must(catalog.units.find((u) => u.name === "l"));
    const oat = must(catalog.products.find((p) => p.name === "Oat milk"));
    expect(oat.unitId).toBe(litre.id);
    expect(oat.categoryId).toBe(byName("Plant-based").id);
    expect(
      must(catalog.products.find((p) => p.name === "Butter")).unitId,
    ).toBeNull();

    for (const list of [catalog.categories, catalog.products, catalog.units]) {
      expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    }
  });

  it("reads no and off as strings", () => {
    const catalog = parseSeed(
      "units: [{ name: no, step: 1 }]\ncategories:\n  - name: off\n    products:\n      - { name: Tea, unit: no }\n",
    );
    expect(must(catalog.units[0]).name).toBe("no");
    expect(must(catalog.categories[0]).name).toBe("off");
  });

  it("refuses a category name used twice in another case, anywhere in the tree", () => {
    expect(() =>
      parseSeed(
        withCategory(
          "    subcategories:\n      - name: Milk\n        subcategories:\n          - name: MILK\n",
        ),
      ),
    ).toThrow(/Dairy & eggs › Milk › MILK: the name "MILK" is used twice/);
  });

  it("refuses a product name used twice in another case", () => {
    expect(() =>
      parseSeed(
        withCategory(
          "    products:\n      - { name: Eggs }\n      - { name: eggs }\n",
        ),
      ),
    ).toThrow(/Dairy & eggs › eggs: the name "eggs" is used twice/);
  });

  it("refuses an unknown unit, naming the product and the unit", () => {
    expect(() =>
      parseSeed(
        withCategory("    products:\n      - { name: Eggs, unit: dozen }\n"),
      ),
    ).toThrow(/Dairy & eggs › Eggs: the unit "dozen" is not in units/);
  });

  it("refuses a unit listed twice", () => {
    expect(() =>
      parseSeed(
        "units: [{ name: pcs, step: 1 }, { name: PCS, step: 1 }]\ncategories:\n  - name: A\n",
      ),
    ).toThrow(/units: the name "PCS" is used twice/);
  });

  it("UNT-1: reads a unit's step into thousandths", () => {
    const { units } = parseSeed(
      "units: [{ name: kg, step: 0.5 }, { name: g, step: 100 }]\ncategories: []\n",
    );
    expect(units.map(({ name, step }) => [name, step])).toEqual([
      ["kg", 500],
      ["g", 100000],
    ]);
  });

  it.each([
    ["nothing", "{ name: kg }"],
    ["0", "{ name: kg, step: 0 }"],
    ["a fraction of a thousandth", "{ name: kg, step: 0.0015 }"],
    ["more than the largest quantity", "{ name: kg, step: 10000 }"],
  ])("UNT-1: refuses %s as a unit's step", (_label, unit) => {
    expect(() => parseSeed(`units: [${unit}]\ncategories: []\n`)).toThrow(
      /^units › kg › step: /,
    );
  });

  it("refuses nesting deeper than 5 levels", () => {
    // Nested YAML in flow style, simpler than indentation.
    const nest = (n: number, level = 1): string =>
      level > n
        ? "[]"
        : `[{ name: L${String(level)}, icon: label, subcategories: ${nest(n, level + 1)} }]`;
    expect(() => parseSeed(`units: []\ncategories: ${nest(5)}`)).not.toThrow();
    expect(() => parseSeed(`units: []\ncategories: ${nest(6)}`)).toThrow(
      /L1 › L2 › L3 › L4 › L5 › L6: .*deeper than 5 levels/,
    );
  });

  it.each([
    ["an empty name", '"" ', /name: .*(too small|>=1)/i],
    ["a blank name", '"   "', /name: .*(too small|>=1)/i],
    ["a name of 101 characters", "a".repeat(101), /name: .*100/],
    ["a number", "2024", /name: .*string/i],
    ["null", "null", /name: .*string/i],
    ["nothing", "", /name: .*string/i],
  ])("refuses %s as a category name", (_label, value, message) => {
    expect(() =>
      parseSeed(`units: []\ncategories:\n  - name: ${value}\n`),
    ).toThrow(message);
  });

  it("names the entry for a bad product name", () => {
    expect(() =>
      parseSeed(withCategory("    products:\n      - { name: 7 }\n")),
    ).toThrow(/categories › Dairy & eggs › #1 › name/);
  });

  it("refuses an unknown key", () => {
    expect(() => parseSeed(withCategory("    colour: red\n"))).toThrow(
      /Dairy & eggs.*colour/,
    );
  });

  it("refuses a duplicate YAML key", () => {
    expect(() =>
      parseSeed(
        "units: [{ name: pcs, step: 1 }]\nunits: [{ name: kg, step: 1 }]\ncategories: []\n",
      ),
    ).toThrow(/line 2/i);
  });

  it("reports the line of a YAML syntax error", () => {
    expect(() =>
      parseSeed(
        "units: [{ name: pcs, step: 1 }]\ncategories:\n  - name: [unclosed\n",
      ),
    ).toThrow(/line \d+/i);
  });

  it("refuses more categories, products and units than the limits", () => {
    const many = (n: number, f: (i: number) => string) =>
      Array.from({ length: n }, (_, i) => f(i)).join(", ");
    expect(() =>
      parseSeed(
        `units: []\ncategories: [${many(seedLimits.categories + 1, (i) => `{ name: C${String(i)}, icon: label }`)}]`,
      ),
    ).toThrow(/more than 300 categories/);
    expect(() =>
      parseSeed(
        `units: []\ncategories: [{ name: A, icon: label, products: [${many(seedLimits.products + 1, (i) => `{ name: P${String(i)} }`)}] }]`,
      ),
    ).toThrow(/more than 2000 products/);
    expect(() =>
      parseSeed(
        `units: [${many(seedLimits.units + 1, (i) => `{ name: u${String(i)}, step: 1 }`)}]\ncategories: []`,
      ),
    ).toThrow(/more than 50 units/);
  });
});

describe("parseSeed icons", () => {
  const category = (more: string) =>
    `units: []\ncategories: [{ name: A, pl: A, uk: A${more} }]\n`;

  it("CAT-5.1: refuses a top-level category with no icon", () => {
    expect(() => parseSeedFile(category(""))).toThrow(
      "categories › A: a top-level category needs an icon",
    );
  });

  it("CAT-5.1: refuses an icon outside the set", () => {
    expect(() => parseSeedFile(category(", icon: unicorn"))).toThrow(
      "categories › A › icon: Invalid option",
    );
  });

  it("CAT-5.1: takes a subcategory with and without one, keyed by ID and kept off the rows", () => {
    const seed = parseSeedFile(
      category(
        ", icon: bread, subcategories: [{ name: B, pl: B, uk: B, icon: egg }, { name: C, pl: C, uk: C }]",
      ),
    );

    const idOf = (name: string) =>
      must(seed.categories.find((c) => c.name === name)).id;
    expect(seed.icons).toEqual(
      new Map([
        [idOf("A"), "bread"],
        [idOf("B"), "egg"],
      ]),
    );
    for (const row of catalogIn(seed, "en").categories) {
      expect(row).not.toHaveProperty("icon");
    }
    expect(catalogIn(seed, "en")).not.toHaveProperty("icons");
  });
});

describe("parseSeed messages and ids", () => {
  const messageFor = (text: string): string => {
    try {
      parseSeed(text);
    } catch (error) {
      return (error as Error).message;
    }
    throw new Error("expected parseSeed to throw");
  };

  it.each([
    [
      "a file that is not a map",
      "42",
      "seed: Invalid input: expected object, received number",
    ],
    [
      "a blank name",
      'units: []\ncategories:\n  - name: "   "\n',
      "categories › #1 › name: Too small: expected string to have >=1 characters",
    ],
    [
      "an entry that is null",
      "units: [{ name: pcs, step: 1 }]\ncategories: [null]\n",
      "categories › #1: Invalid input: expected object, received null",
    ],
    [
      "a bad name in a subcategory",
      "units: []\ncategories:\n  - name: A\n    subcategories:\n      - name: 7\n",
      "categories › A › #1 › name: Invalid input: expected string, received number",
    ],
    [
      "an unknown key, the entry shown trimmed",
      'units: []\ncategories:\n  - name: "  Dairy "\n    colour: red\n',
      'categories › Dairy: Unrecognized key: "colour" ("colour")',
    ],
    [
      "two unknown keys",
      "units: []\ncategories:\n  - name: A\n    colour: red\n    shade: x\n",
      'categories › A: Unrecognized keys: "colour", "shade" ("colour", "shade")',
    ],
    [
      "a missing key",
      "units: []\n",
      "categories: Invalid input: expected array, received undefined",
    ],
  ])("names the entry and the rule for %s", (_label, text, message) => {
    expect(messageFor(text)).toBe(message);
  });

  it("starts the path of a limit error at the list or the categories", () => {
    expect(
      messageFor(
        "units: [{ name: a, step: 1 }, { name: a, step: 1 }]\ncategories: []\n",
      ),
    ).toBe('units: the name "a" is used twice');
    expect(
      messageFor(
        "units: []\ncategories: [{ name: A, icon: label }, { name: a, icon: label }]\n",
      ),
    ).toBe('categories › a: the name "a" is used twice');
    expect(
      messageFor(
        `units: [${Array.from({ length: seedLimits.units + 1 }, (_, i) => `{ name: u${String(i)}, step: 1 }`).join(", ")}]\ncategories: []`,
      ),
    ).toBe("units: more than 50 units");
  });

  it("accepts exactly the limit of units", () => {
    const units = Array.from(
      { length: seedLimits.units },
      (_, i) => `{ name: u${String(i)}, step: 1 }`,
    );
    expect(
      parseSeed(`units: [${units.join(", ")}]\ncategories: []`).units,
    ).toHaveLength(seedLimits.units);
  });

  it.each([
    ["pl", "{ name: A, uk: A }"],
    ["uk", "{ name: A, pl: A }"],
  ])("LNG-4.1: names the entry without a name in %s", (language, category) => {
    expect(() =>
      parseSeedFile(`units: []\ncategories: [${category}]\n`),
    ).toThrow(
      `categories › A › ${language}: Invalid input: expected string, received undefined`,
    );
  });

  it("LNG-4.1: refuses a name used twice in another language than English", () => {
    const kg = "{ name: kg, pl: kg, uk: кг, step: 1 }";
    expect(() =>
      parseSeedFile(
        `units: [${kg}, { name: g, pl: KG, uk: г, step: 1 }]\ncategories: []\n`,
      ),
    ).toThrow('units: the name "KG" is used twice');
    expect(() =>
      parseSeedFile(
        "units: []\ncategories: [{ name: A, pl: A, uk: Я, icon: label }, { name: B, pl: B, uk: я, icon: label }]\n",
      ),
    ).toThrow('categories › B: the name "я" is used twice');
    expect(() =>
      parseSeedFile(
        "units: []\ncategories: [{ name: A, pl: A, uk: A, icon: label, products: [{ name: Ham, pl: Szynka, uk: Х }, { name: Gammon, pl: szynka, uk: У }] }]\n",
      ),
    ).toThrow('categories › A › Gammon: the name "szynka" is used twice');
  });

  it("LNG-4.1: takes one name twice when it is in two languages", () => {
    expect(() =>
      parseSeedFile(
        "units: []\ncategories: [{ name: A, pl: B, uk: C, icon: label }, { name: B, pl: A, uk: D, icon: label }]\n",
      ),
    ).not.toThrow();
  });

  it("computes version 5 UUIDs as RFC 9562 does", () => {
    expect(
      uuidv5("www.example.com", "6ba7b810-9dad-11d1-80b4-00c04fd430c8"),
    ).toBe("2ed6657d-e927-568b-95e1-2665a8aea6a2");
  });

  it("gives every entry a UUIDv5 and the same one on every parse", () => {
    const text = readFileSync(new URL("./seed.yaml", import.meta.url), "utf8");
    const catalog = parseSeedFile(text);
    const v5 =
      /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
    for (const list of [catalog.categories, catalog.products, catalog.units]) {
      for (const entry of list) expect(entry.id).toMatch(v5);
    }
    expect(parseSeedFile(text)).toEqual(catalog);
  });

  it("takes the ID from the trimmed, lower-cased name, per kind", () => {
    const idOf = (text: string) => must(parseSeed(text).products[0]).id;
    const product = (name: string) =>
      `units: []\ncategories:\n  - name: A\n    products:\n      - { name: "${name}" }\n`;
    expect(idOf(product("milk"))).toBe(idOf(product("Milk")));
    expect(idOf(product(" Milk "))).toBe(idOf(product("Milk")));
    const catalog = parseSeed(
      "units: []\ncategories:\n  - name: Milk\n    products:\n      - { name: Milk }\n",
    );
    expect(must(catalog.categories[0]).id).not.toBe(
      must(catalog.products[0]).id,
    );
  });

  it("leaves an entry's ID unchanged when another is added before it", () => {
    const before = parseSeed(
      "units: [{ name: kg, step: 1 }]\ncategories:\n  - name: B\n",
    );
    const after = parseSeed(
      "units: [{ name: pcs, step: 1 }, { name: kg, step: 1 }]\ncategories:\n  - name: A\n  - name: B\n",
    );
    expect(after.units.find((u) => u.name === "kg")).toEqual(before.units[0]);
    expect(after.categories.find((c) => c.name === "B")?.id).toBe(
      must(before.categories[0]).id,
    );
  });

  it("points parentId, categoryId and unitId at the IDs of the entries they name", () => {
    const catalog = parseSeed(valid);
    const id = (list: { id: string; name: string }[], name: string) =>
      must(list.find((x) => x.name === name)).id;
    expect(
      must(catalog.categories.find((c) => c.name === "Milk")).parentId,
    ).toBe(id(catalog.categories, "Dairy & eggs"));
    const oat = must(catalog.products.find((p) => p.name === "Oat milk"));
    expect(oat.categoryId).toBe(id(catalog.categories, "Plant-based"));
    expect(oat.unitId).toBe(id(catalog.units, "l"));
  });

  it("compares names in lower case, so names that differ only in upper case are different", () => {
    // "ß" and "SS" are the same in upper case and different in lower case.
    expect(() =>
      parseSeed(
        "units: [{ name: ß, step: 1 }, { name: SS, step: 1 }]\ncategories: []\n",
      ),
    ).not.toThrow();
  });
});

describe("the real seed file", () => {
  const catalog = loadSeed();

  it("CAT-5.1: gives every top-level category its starting icon", () => {
    expect(
      catalog.categories
        .filter((c) => c.parentId === null)
        .map((c) => catalog.icons?.get(c.id)),
    ).toEqual([
      "red-apple",
      "bread",
      "cheese-wedge",
      "cut-of-meat",
      "bacon",
      "fish",
      "bento-box",
      "snowflake",
      "sheaf-of-rice",
      "canned-food",
      "salt",
      "pancakes",
      "chocolate-bar",
      "cup-with-straw",
      "hot-beverage",
      "wine-glass",
      "baby-bottle",
      "lotion-bottle",
      "broom",
      "house",
      "dog",
    ]);
  });

  it.each(languages)("passes every rule in %s", (language) => {
    const named = catalogIn(catalog, language);
    expect(catalogSchema.parse(named)).toEqual(named);
  });

  it("LNG-4.1: has every name in the three languages, under the same ID", () => {
    const names = (id: string) =>
      languages.map(
        (language) =>
          catalogIn(catalog, language).products.find((p) => p.id === id)?.name,
      );
    expect(names("8ad28561-c512-5dee-9696-290b912a3c56")).toEqual([
      "Oat milk",
      "Mleko owsiane",
      "Вівсяне молоко",
    ]);
    expect(catalogIn(catalog, "pl").units.map((u) => u.name)).toEqual([
      "szt.",
      "kg",
      "g",
      "l",
      "ml",
      "opak.",
    ]);
  });

  it("stays within the quotas and logs how much of them it uses", () => {
    const parentOf = new Map(catalog.categories.map((c) => [c.id, c.parentId]));
    const depthOf = (id: string): number => {
      const parent = parentOf.get(id) ?? null;
      return parent === null ? 1 : 1 + depthOf(parent);
    };
    const deepest = Math.max(...catalog.categories.map((c) => depthOf(c.id)));
    expect(catalog.categories.length).toBeLessThanOrEqual(
      seedLimits.categories,
    );
    expect(deepest).toBeLessThanOrEqual(seedLimits.depth);
    expect(catalog.products.length).toBeLessThanOrEqual(seedLimits.products);
    expect(catalog.units.length).toBeLessThanOrEqual(seedLimits.units);
    const use = (n: number, max: number) => `${String(n)}/${String(max)}`;
    console.log(
      `seed quota use: categories ${use(catalog.categories.length, seedLimits.categories)}, products ${use(catalog.products.length, seedLimits.products)}, units ${use(catalog.units.length, seedLimits.units)}, deepest level ${use(deepest, seedLimits.depth)}`,
    );
  });

  it("has 18 to 22 top-level categories and 300 to 500 products", () => {
    const top = catalog.categories.filter((c) => c.parentId === null);
    expect(top.length).toBeGreaterThanOrEqual(18);
    expect(top.length).toBeLessThanOrEqual(22);
    expect(catalog.products.length).toBeGreaterThanOrEqual(300);
    expect(catalog.products.length).toBeLessThanOrEqual(500);
  });

  it("keeps known IDs", () => {
    const idOf = (list: { id: string; name: string }[], name: string) =>
      must(list.find((x) => x.name === name)).id;
    expect(idOf(catalog.categories, "Dairy & eggs")).toBe(
      "2c580789-cfd6-57e9-ac71-c82def957521",
    );
    expect(idOf(catalog.products, "Oat milk")).toBe(
      "8ad28561-c512-5dee-9696-290b912a3c56",
    );
  });

  it("UNT-1: holds each unit with its step, under the ID it always had", () => {
    expect(catalog.units).toEqual([
      { id: "6069ea93-202a-5281-9ec1-53cc06373993", name: "pcs", step: 1000 },
      { id: "f2087e91-0082-5bb6-bff7-acab6eb89e8c", name: "kg", step: 500 },
      { id: "2a659a57-37ea-5961-bed6-5171c2af66e6", name: "g", step: 100000 },
      { id: "e9e234da-3f6a-58ce-9abc-7aba05b173ee", name: "l", step: 1000 },
      { id: "99390f8e-3c07-56b0-8d8e-db84403d0448", name: "ml", step: 100000 },
      { id: "a4c8fb61-fb09-56d8-9f2a-76748e89fade", name: "pack", step: 1000 },
    ]);
  });

  it("holds Dairy & eggs > Milk > Plant-based > Oat milk", () => {
    const byId = new Map(catalog.categories.map((c) => [c.id, c]));
    const oat = must(catalog.products.find((p) => p.name === "Oat milk"));
    const path: string[] = [];
    for (
      let c = byId.get(oat.categoryId ?? "");
      c;
      c = c.parentId === null ? undefined : byId.get(c.parentId)
    ) {
      path.unshift(c.name);
    }
    expect(path).toEqual(["Dairy & eggs", "Milk", "Plant-based"]);
  });
});
