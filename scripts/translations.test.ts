// What is tested: the committed Polish and Ukrainian texts of both apps,
// against the English ones they translate.
// Run with: pnpm test --project scripts
//
// Cases, for each app and language:
// - LNG-2.4: every plural has the language's own forms
// - LNG-2.5: every text keeps the English one's values and tags

import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) =>
  readFileSync(new URL(`../${path}.po`, import.meta.url), "utf8");

// A .po string: one or more quoted lines.
const quoted = /"(?:[^"\\]|\\.)*"(?:\n"(?:[^"\\]|\\.)*")*/.source;
const entry = new RegExp(`^msgid (${quoted})\\nmsgstr (${quoted})`, "gm");
const text = (source = "") =>
  source
    .split("\n")
    .map((line) => JSON.parse(line) as string)
    .join("");

// [English, translated], without the header, whose msgid is empty.
const texts = (path: string) =>
  [...read(path).matchAll(entry)]
    .map(([, id, translated]) => [text(id), text(translated)] as const)
    .filter(([id]) => id !== "");

// The names in {name} and {name, plural, …}, and the numbers of <0> and </0>.
const values = (source: string) =>
  [...new Set(source.match(/\{\w+(?=[,}])|<\/?\d+\/?>/g))].sort();

const plurals = (source: string) =>
  source
    .split(/\{\w+, plural,/)
    .slice(1)
    .map((branches) =>
      [...branches.matchAll(/ (\w+|=\d) \{/g)].map((m) => m[1]),
    );

describe.each(["apps/web/src/locales", "apps/api/src/i18n/locales"])(
  "%s",
  (folder) => {
    describe.each(["pl", "uk"])("%s", (language) => {
      const all = texts(`${folder}/${language}`);

      it("LNG-2.4: every plural has the language's own forms", () => {
        const forms = new Intl.PluralRules(language).resolvedOptions()
          .pluralCategories;
        const wrong = all.filter(([, translated]) =>
          plurals(translated).some(
            (branches) => !forms.every((form) => branches.includes(form)),
          ),
        );
        expect(all.length).toBeGreaterThan(50);
        expect(wrong).toEqual([]);
      });

      it("LNG-2.5: every text keeps the English one's values and tags", () => {
        const wrong = all.filter(
          ([english, translated]) =>
            values(english).join() !== values(translated).join(),
        );
        expect(wrong).toEqual([]);
      });
    });
  },
);
