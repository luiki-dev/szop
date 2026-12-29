// Purpose: finds the web addresses in a note, to show them as links.
// Logic: an address starts with "http://", "https://" or "www." at the start of
// a word and ends at a white space, `<`, `>` or a quote; punctuation at its end
// is left out, except a ")" that closes a "(" of the address. "www." opens
// with https. Everything else is text, other schemes included.
// Exports: `splitLinks`, for the notes of lists and items.

// Not after a letter, digit or what joins it to a word, an address or a path.
const address = /(?<![\p{L}\p{N}_.@/-])(?:https?:\/\/|www\.)[^\s<>"]+/giu;
const trailing = new Set(".,;:!?…)]'’”“»");

// The parts in order; their texts joined are the note again.
export function splitLinks(
  text: string,
): { text: string; href: string | null }[] {
  const parts: { text: string; href: string | null }[] = [];
  let done = 0;
  const plain = (end: number) => {
    if (end > done) parts.push({ text: text.slice(done, end), href: null });
  };
  for (const match of text.matchAll(address)) {
    const [found] = match;
    let end = found.length;
    let unopened = found.split(")").length - found.split("(").length;
    while (trailing.has(found.charAt(end - 1))) {
      if (found.charAt(end - 1) === ")") {
        if (unopened <= 0) break;
        unopened -= 1;
      }
      end -= 1;
    }
    const url = found.slice(0, end);
    // The punctuation may have eaten all that followed the start.
    if (!/(?:https?:\/\/|www\.)./i.test(url)) continue;
    plain(match.index);
    const href = /^www\./i.test(url) ? `https://${url}` : url;
    parts.push({ text: url, href });
    done = match.index + url.length;
  }
  plain(text.length);
  return parts;
}
