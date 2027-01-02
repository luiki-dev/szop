// Purpose: what the sample command writes into an account, in every language.
// Logic: none; only data. A starting product is named by its English name in
// seed.yaml, which its ID comes from; a user's own product by its key here.
// Quantities are in thousandths and prices in the currency's smallest unit.
// Exports: `sample` (the account's own categories, products, lists and
// templates), `friend` (the second person and their list), and the types
// `Text` and `SampleItem`, all used by fill.ts and its test.

import type { CategoryIcon, Language } from "@szop/shared";

export type Text = Record<Language, string>;

export type SampleItem = (
  { product: string; own?: never } | { own: OwnProduct; product?: never }
) & {
  quantity?: number;
  price?: number;
  note?: Text;
  bought?: true;
};

interface OwnCategory {
  name: Text;
  parent?: string;
  icon?: CategoryIcon;
}

// A parent stands before its child.
const categories = {
  party: {
    name: { en: "Party", pl: "Impreza", uk: "Вечірка" },
    icon: "candle",
  },
  decorations: {
    name: { en: "Decorations", pl: "Dekoracje", uk: "Прикраси" },
    parent: "party",
  },
  balcony: {
    name: { en: "Balcony garden", pl: "Ogródek na balkonie", uk: "Балкон" },
  },
} satisfies Record<string, OwnCategory>;

const products = {
  balloons: {
    name: { en: "Balloons", pl: "Balony", uk: "Повітряні кульки" },
    category: "decorations",
    unit: "pack",
  },
  garlands: {
    name: { en: "Paper garland", pl: "Girlanda z papieru", uk: "Гірлянда" },
    category: "decorations",
    unit: "pcs",
  },
  cups: {
    name: { en: "Paper cups", pl: "Kubki papierowe", uk: "Паперові стакани" },
    category: "party",
    unit: "pack",
  },
  napkins: {
    name: {
      en: "Party napkins",
      pl: "Serwetki imprezowe",
      uk: "Святкові серветки",
    },
    category: "party",
    unit: "pack",
  },
  soil: {
    name: { en: "Compost", pl: "Ziemia uniwersalna", uk: "Компост" },
    category: "balcony",
    unit: "l",
  },
  seeds: {
    name: { en: "Herb seeds", pl: "Nasiona ziół", uk: "Насіння трав" },
    category: "balcony",
    unit: "pack",
  },
} satisfies Record<
  string,
  { name: Text; category: keyof typeof categories; unit: string }
>;

export type OwnProduct = keyof typeof products;

interface SampleList {
  name: Text;
  items: SampleItem[];
  // Ungrouped.
  plain?: true;
  archived?: true;
  note?: Text;
  // On the list the second person is on, as a shopper.
  shared?: true;
}

// In the order the app shows them.
const lists: SampleList[] = [
  {
    name: { en: "Weekly shopping", pl: "Zakupy na tydzień", uk: "На тиждень" },
    shared: true,
    items: [
      { product: "Apples", quantity: 1500, price: 499, bought: true },
      { product: "Tomatoes", quantity: 1000, price: 1299 },
      { product: "Rye bread", quantity: 1000, price: 650, bought: true },
      { product: "Eggs", price: 1199 },
      { product: "Butter", quantity: 2000, price: 799, bought: true },
      { product: "Gouda", quantity: 300000 },
      { product: "Still water", quantity: 6000, price: 249, bought: true },
      { product: "Ground coffee", price: 2999 },
    ],
  },
  {
    name: { en: "Dinner tonight", pl: "Dzisiejsza kolacja", uk: "Вечеря" },
    plain: true,
    items: [
      { product: "Spaghetti" },
      { product: "Chopped tomatoes", quantity: 2000 },
      { product: "Olive oil" },
      { product: "Chicken breast", quantity: 500 },
    ],
  },
  {
    name: {
      en: "Saturday breakfast",
      pl: "Sobotnie śniadanie",
      uk: "Суботній сніданок",
    },
    items: [
      { product: "Croissants", quantity: 4000, bought: true },
      { product: "Orange juice", bought: true },
      { product: "Strawberry jam", bought: true },
    ],
  },
  {
    name: { en: "Pharmacy", pl: "Apteka", uk: "Аптека" },
    items: [],
  },
  {
    name: { en: "Last picnic", pl: "Ostatni piknik", uk: "Минулий пікнік" },
    archived: true,
    items: [
      { product: "Lemonade", quantity: 2000, bought: true },
      { product: "Salted crisps", bought: true },
      { own: "cups", bought: true },
    ],
  },
  {
    name: { en: "Birthday party", pl: "Urodziny", uk: "День народження" },
    note: {
      en: "Guests come at 6 pm. Cake recipe: https://example.com/cake",
      pl: "Goście przychodzą o 18. Przepis na tort: https://example.com/cake",
      uk: "Гості прийдуть о 18:00. Рецепт торта: https://example.com/cake",
    },
    items: [
      {
        own: "balloons",
        quantity: 2000,
        price: 899,
        note: {
          en: "Like these: https://example.com/balloons",
          pl: "Takie: https://example.com/balloons",
          uk: "Такі: https://example.com/balloons",
        },
      },
      { own: "garlands", price: 1599 },
      { own: "napkins", price: 549 },
      { product: "Chocolate cake", price: 5900 },
      {
        product: "Prosecco",
        quantity: 2000,
        price: 3499,
        note: { en: "Dry", pl: "Wytrawne", uk: "Сухе" },
      },
    ],
  },
];

const templates: { name: Text; items: SampleItem[] }[] = [
  {
    name: { en: "Breakfast basics", pl: "Na śniadanie", uk: "На сніданок" },
    items: [
      { product: "Wheat rolls", quantity: 6000 },
      { product: "Butter" },
      { product: "Eggs" },
      { product: "Natural yoghurt", quantity: 4000 },
    ],
  },
  {
    name: { en: "Balcony in spring", pl: "Balkon na wiosnę", uk: "Весна" },
    items: [{ own: "soil", quantity: 20000 }, { own: "seeds" }],
  },
];

export const sample = { categories, products, lists, templates };

export const friend: { name: string; list: SampleList } = {
  name: "Kasia",
  list: {
    name: { en: "Barbecue", pl: "Grill u Kasi", uk: "Шашлики" },
    items: [
      { product: "Smoked sausage", quantity: 1000 },
      { product: "Burger buns", quantity: 8000, bought: true },
      { product: "Ketchup" },
      { product: "Lager", quantity: 6000 },
    ],
  },
};
