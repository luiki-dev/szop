// What is tested: the choice of a language from the browser's preferred ones.
// Cases: a region, the first one Szop has, none of them, and none at all.

import { expect, test } from "vitest";
import { matchLanguage } from "./languages.ts";

test.each([
  [["pl-PL", "en"], "pl"],
  [["de", "uk", "pl"], "uk"],
  [["UK-ua"], "uk"],
  [["de", "fr-FR"], "en"],
  [["plx"], "en"],
  [[], "en"],
])("LNG-1.2: the browser's %j gives %s", (preferred, language) => {
  expect(matchLanguage(preferred)).toBe(language);
});
