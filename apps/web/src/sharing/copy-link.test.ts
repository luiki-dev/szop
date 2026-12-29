// What is tested: copying a link that is still being made.
//
// Cases:
// - SHR-2.1: the clipboard gets the link as text
// - SHR-2.1: a refused write and a missing clipboard answer "refused"
// - a link that could not be made is the failure, not a refused copy

import { afterEach, describe, expect, it, vi } from "vitest";
import { copyLink } from "./copy-link.tsx";

// jsdom has neither; the fake keeps what was written.
function clipboard(write: (items: Item[]) => Promise<void>) {
  vi.stubGlobal("ClipboardItem", Item);
  vi.stubGlobal("navigator", { clipboard: { write } });
}

class Item {
  readonly data: Record<string, Promise<Blob>>;
  constructor(data: Record<string, Promise<Blob>>) {
    this.data = data;
  }
}

const textOf = async (items: Item[]) =>
  (await items[0]?.data["text/plain"])?.text() ?? "";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("copyLink", () => {
  it("SHR-2.1: writes the link as text", async () => {
    let written = "";
    clipboard(async (items) => {
      written = await textOf(items);
    });
    await expect(copyLink(Promise.resolve("https://x/j/1"))).resolves.toBe(
      "copied",
    );
    expect(written).toBe("https://x/j/1");
  });

  it("SHR-2.1: a refused write and no clipboard answer refused", async () => {
    clipboard(() => Promise.reject(new Error("NotAllowedError")));
    await expect(copyLink(Promise.resolve("u"))).resolves.toBe("refused");
    vi.stubGlobal("navigator", {});
    await expect(copyLink(Promise.resolve("u"))).resolves.toBe("refused");
  });

  it("fails as the link does", async () => {
    clipboard(async (items) => {
      await textOf(items);
    });
    await expect(copyLink(Promise.reject(new Error("503")))).rejects.toThrow(
      "503",
    );
  });
});
