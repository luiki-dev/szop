// What is tested: counts and the user's own names inside Polish and Ukrainian
// texts.
// Cases:
// - LNG-2.4: a count's word in the form each language has for that number
// - LNG-2.4: the same word inside a sentence, in the form the sentence needs
// - LNG-2.5: a name the user gave stands in a sentence as it was written

import { plural, t } from "@lingui/core/macro";
import { afterEach, expect, test } from "vitest";
import type { Language } from "@szop/shared";
import { items, lists } from "./counts.ts";
import { switchLanguage } from "./language.ts";

afterEach(async () => {
  await switchLanguage("en");
});

test.each<[Language, string[]]>([
  ["en", ["0 items", "1 item", "2 items", "5 items", "21 items", "22 items"]],
  [
    "pl",
    [
      "0 pozycji",
      "1 pozycja",
      "2 pozycje",
      "5 pozycji",
      "21 pozycji",
      "22 pozycje",
    ],
  ],
  [
    "uk",
    [
      "0 позицій",
      "1 позиція",
      "2 позиції",
      "5 позицій",
      "21 позиція",
      "22 позиції",
    ],
  ],
])("LNG-2.4: counts of items in %s", async (language, texts) => {
  await switchLanguage(language);
  expect([0, 1, 2, 5, 21, 22].map(items)).toEqual(texts);
});

test("LNG-2.4: inside a sentence the word takes the form the sentence needs", async () => {
  await switchLanguage("pl");
  const discarded = (count: number) =>
    plural(count, { one: "# list discarded", other: "# lists discarded" });
  expect(lists(1)).toBe("1 lista");
  expect([1, 2, 5].map(discarded)).toEqual([
    "Odrzucono 1 listę",
    "Odrzucono 2 listy",
    "Odrzucono 5 list",
  ]);
});

test.each<[Language, string]>([
  ["pl", "Usunąć listę „Biedronka”?"],
  ["uk", "Видалити список «Biedronka»?"],
])(
  "LNG-2.5: a list's name in %s is as it was written",
  async (language, text) => {
    await switchLanguage(language);
    expect(t`Delete list "${{ name: "Biedronka" }}"?`).toBe(text);
  },
);
