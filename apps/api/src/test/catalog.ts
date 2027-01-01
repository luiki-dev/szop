// Purpose: test data: a small valid catalog, in English and in three languages.
// Logic: none.
// Exports: `testCatalog`, passed to `buildApp` in the API tests instead of the
// real seed, and `testSeed`, the same with its Polish and Ukrainian names, for
// the tests about languages.

import type { Catalog } from "@szop/shared";
import type { Seed } from "../catalog/seed.ts";

// A small valid catalog for tests that pass one to buildApp: two categories
// (one inside the other), two products and one unit. The IDs are UUIDs, since
// the tables' columns are.
export const testCatalog: Catalog = {
  categories: [
    {
      id: "00000000-0000-5000-8000-000000000001",
      parentId: null,
      position: 0,
      name: "Dairy & eggs",
    },
    {
      id: "00000000-0000-5000-8000-000000000002",
      parentId: "00000000-0000-5000-8000-000000000001",
      position: 0,
      name: "Milk",
    },
  ],
  products: [
    {
      id: "00000000-0000-5000-8000-000000000003",
      name: "Oat milk",
      categoryId: "00000000-0000-5000-8000-000000000002",
      unitId: "00000000-0000-5000-8000-000000000004",
      price: null,
    },
    {
      id: "00000000-0000-5000-8000-000000000005",
      name: "Salt",
      categoryId: null,
      unitId: null,
      price: null,
    },
  ],
  units: [
    { id: "00000000-0000-5000-8000-000000000004", name: "l", step: 1000 },
  ],
};

const id = (n: number) => `00000000-0000-5000-8000-00000000000${String(n)}`;

export const testSeed: Seed = {
  ...testCatalog,
  icons: new Map([
    [id(1), "cheese-wedge"],
    [id(2), "glass-of-milk"],
  ]),
  names: new Map([
    [
      id(1),
      { en: "Dairy & eggs", pl: "Nabiał i jajka", uk: "Молочне та яйця" },
    ],
    [id(2), { en: "Milk", pl: "Mleko", uk: "Молоко" }],
    [id(3), { en: "Oat milk", pl: "Mleko owsiane", uk: "Вівсяне молоко" }],
    [id(5), { en: "Salt", pl: "Sól", uk: "Сіль" }],
    [id(4), { en: "l", pl: "l", uk: "л" }],
  ]),
};
