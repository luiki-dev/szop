// Purpose: a text a person wrote, with its web addresses as links.
// Logic: splits the text (splitLinks) and draws each address as a link that
// opens in a new tab, without telling the other page where it came from. A
// long address breaks anywhere, so it never widens the screen.
// Exports: `LinkedText`, for the list's note.

import { splitLinks } from "@szop/shared";

export function LinkedText({ text }: { text: string }) {
  return splitLinks(text).map((part, index) =>
    part.href === null ? (
      part.text
    ) : (
      <a
        key={index}
        href={part.href}
        target="_blank"
        rel="noopener noreferrer"
        className="rounded-inner font-semibold wrap-anywhere text-link underline outline-none focus-visible:ring-3 focus-visible:ring-ring"
      >
        {part.text}
      </a>
    ),
  );
}
