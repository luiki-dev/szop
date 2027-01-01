// Purpose: the icons a category can have, between the API and the browser.
// Logic: the names of the set in the groups and the order of the grid, and the
// schema that takes only one of them. The database checks only their shape.
// Exports: `categoryIconGroups`, `categoryIconSchema`, `CategoryIcon` and
// `neutralIcon`, shown when a category and its parents have none.

import { z } from "zod";

export const categoryIconGroups = [
  {
    id: "produce",
    icons: [
      "red-apple",
      "green-apple",
      "pear",
      "tangerine",
      "lemon",
      "banana",
      "grapes",
      "strawberry",
      "cherries",
      "pineapple",
      "coconut",
      "avocado",
      "tomato",
      "carrot",
      "potato",
      "cucumber",
      "leafy-green",
      "broccoli",
      "onion",
      "garlic",
      "bell-pepper",
      "brown-mushroom",
      "ear-of-corn",
      "beans",
    ],
  },
  {
    id: "food",
    icons: [
      "bread",
      "croissant",
      "pretzel",
      "cheese-wedge",
      "egg",
      "butter",
      "glass-of-milk",
      "cut-of-meat",
      "poultry-leg",
      "bacon",
      "fish",
      "shrimp",
      "bento-box",
      "pizza",
      "sheaf-of-rice",
      "spaghetti",
      "cooked-rice",
      "canned-food",
      "salt",
      "honey-pot",
      "pancakes",
      "chocolate-bar",
      "candy",
      "cookie",
      "ice-cream",
      "snowflake",
    ],
  },
  {
    id: "drinks",
    icons: [
      "cup-with-straw",
      "beverage-box",
      "hot-beverage",
      "teapot",
      "beer-mug",
      "wine-glass",
    ],
  },
  {
    id: "home",
    icons: [
      "baby-bottle",
      "teddy-bear",
      "lotion-bottle",
      "soap",
      "toothbrush",
      "pill",
      "broom",
      "sponge",
      "roll-of-paper",
      "basket",
      "house",
      "light-bulb",
      "hammer-and-wrench",
      "candle",
      "potted-plant",
      "dog",
      "cat",
      "bouquet",
    ],
  },
  {
    id: "neutral",
    icons: [
      "label",
      "package",
      "shopping-bags",
      "shopping-cart",
      "star",
      "wrapped-gift",
      "pushpin",
      "sparkles",
      "red-heart",
      "blue-circle",
      "orange-circle",
      "purple-circle",
    ],
  },
] as const;

export const categoryIconSchema = z.enum(
  categoryIconGroups.flatMap((group) => [...group.icons]),
);

export type CategoryIcon = z.infer<typeof categoryIconSchema>;

export const neutralIcon: CategoryIcon = "label";
