// What is tested: how a note's text is cut into plain text and web addresses
// (links.ts).
//
// Cases:
// - splitLinks:
//   - LST-7.2, ITM-1.4: each kind of text gives its links, and the parts joined
//     give the note back; the values are a plain text, punctuation, brackets
//     and quotes of each language around an address, "www.", two links, what ends an address, and other
//     schemes and bare names that stay text

import { describe, expect, it } from "vitest";
import { splitLinks } from "./links.ts";

describe("splitLinks", () => {
  // Each link as [text, href].
  const cases: [string, [string, string][]][] = [
    ["", []],
    ["buy the ripe ones", []],
    ["https://a.pl/x.", [["https://a.pl/x", "https://a.pl/x"]]],
    ["(https://a.pl)", [["https://a.pl", "https://a.pl"]]],
    [
      "https://pl.wikipedia.org/wiki/Szop_(ssak)",
      [
        [
          "https://pl.wikipedia.org/wiki/Szop_(ssak)",
          "https://pl.wikipedia.org/wiki/Szop_(ssak)",
        ],
      ],
    ],
    [
      "(see https://a.pl/Szop_(ssak)).",
      [["https://a.pl/Szop_(ssak)", "https://a.pl/Szop_(ssak)"]],
    ],
    ["www.a.pl", [["www.a.pl", "https://www.a.pl"]]],
    ["https://www.a.pl", [["https://www.a.pl", "https://www.a.pl"]]],
    ["HTTPS://A.PL!", [["HTTPS://A.PL", "HTTPS://A.PL"]]],
    [
      "http://a.pl, and WWW.b.pl?",
      [
        ["http://a.pl", "http://a.pl"],
        ["WWW.b.pl", "https://WWW.b.pl"],
      ],
    ],
    [
      `<https://a.pl>"https://b.pl"\nhttps://c.pl\tok`,
      [
        ["https://a.pl", "https://a.pl"],
        ["https://b.pl", "https://b.pl"],
        ["https://c.pl", "https://c.pl"],
      ],
    ],
    [
      "„https://a.pl”, «https://b.pl», “https://c.pl.” ‘https://d.pl’ https://e.pl…",
      [
        ["https://a.pl", "https://a.pl"],
        ["https://b.pl", "https://b.pl"],
        ["https://c.pl", "https://c.pl"],
        ["https://d.pl", "https://d.pl"],
        ["https://e.pl", "https://e.pl"],
      ],
    ],
    ["javascript:alert(1)", []],
    ["ftp://a.pl and ftp://www.a.pl", []],
    ["a.pl", []],
    ["https://", []],
    ["https://. www.. www.", []],
    ["mywww.a.pl, xhttp://a.pl, jan@www.a.pl, ówww.a.pl", []],
  ];

  it.each(cases)("LST-7.2, ITM-1.4: %j", (note, links) => {
    const parts = splitLinks(note);
    expect(parts.map((part) => part.text).join("")).toBe(note);
    expect(
      parts.flatMap(({ text, href }) => (href === null ? [] : [[text, href]])),
    ).toEqual(links);
    expect(parts.every((part) => part.text !== "")).toBe(true);
  });
});
