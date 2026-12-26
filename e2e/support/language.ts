// Purpose: test helper: the app in a language other than English.
// Logic: reads the committed catalog of the language, gives the translation of
// an English text, and checks a page: no English text of the catalog, and no
// text cut or sticking out.
// Exports: `catalogOf`, for languages.spec.ts.

import { readFileSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect } from "./test.ts";

const quoted = /"(?:[^"\\]|\\.)*"(?:\n"(?:[^"\\]|\\.)*")*/.source;
const entry = new RegExp(
  `^(?:msgctxt (${quoted})\\n)?msgid (${quoted})\\nmsgstr (${quoted})`,
  "gm",
);
const text = (source = '""') =>
  source
    .split("\n")
    .map((line) => JSON.parse(line) as string)
    .join("");

export function catalogOf(language: "pl" | "uk") {
  const file = new URL(
    `../../apps/web/src/locales/${language}.po`,
    import.meta.url,
  );
  const entries = [...readFileSync(file, "utf8").matchAll(entry)].map(
    ([, context, id, translated]) => ({
      context: text(context),
      id: text(id),
      translated: text(translated),
    }),
  );

  // The translation of an English text, its {names} filled in.
  const say = (
    id: string,
    values: Record<string, string> = {},
    context = "",
  ) => {
    const found = entries.find((e) => e.id === id && e.context === context);
    if (!found) throw new Error(`No such text in the catalog: ${id}`);
    return found.translated.replace(/\{(\w+)\}/g, (_, name: string) => {
      const value = values[name];
      if (value === undefined) throw new Error(`"${id}" needs ${name}`);
      return value;
    });
  };

  // The English texts as patterns: a {name} stands for anything. A text with
  // a plural or a tag is left out, since the page draws it in pieces.
  const english = entries
    .filter(
      ({ id, translated }) =>
        id !== translated &&
        !/, plural,|<\d/.test(id) &&
        /[a-z]{2}/i.test(id.replace(/\{\w+\}/g, "")),
    )
    .map(({ id }) =>
      id
        .split(/\{\w+\}/)
        .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
        .join(".+"),
    );

  const expectTranslated = async (page: Page, screen: string) => {
    const problems = await page.evaluate((patterns) => {
      const isEnglish = new RegExp(`^(?:${patterns.join("|")})$`);
      const visible = (element: Element) =>
        element.checkVisibility({ visibilityProperty: true });
      const found: string[] = [];
      for (const element of document.querySelectorAll("body *")) {
        if (!visible(element) || element.closest("svg, script, style")) {
          continue;
        }
        const own = [...element.childNodes]
          .filter((node) => node.nodeType === Node.TEXT_NODE)
          .map((node) => node.textContent ?? "");
        const named = ["aria-label", "placeholder", "title"].map(
          (name) => element.getAttribute(name) ?? "",
        );
        for (const each of [...own, own.join(""), ...named]) {
          if (isEnglish.test(each.trim())) found.push(`English: ${each}`);
        }
        const { display, overflowX } = getComputedStyle(element);
        if (
          own.join("").trim() !== "" &&
          display !== "inline" &&
          overflowX !== "auto" &&
          overflowX !== "scroll" &&
          element.clientWidth > 1 &&
          element.scrollWidth > element.clientWidth + 1
        ) {
          found.push(`cut or sticking out: ${own.join("")}`);
        }
      }
      const root = document.documentElement;
      if (root.scrollWidth > root.clientWidth) {
        found.push("the page scrolls sideways");
      }
      return [...new Set(found)];
    }, english);
    expect(problems, screen).toEqual([]);
  };

  return { say, expectTranslated };
}
