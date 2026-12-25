// What is tested: the setting System, Light or Dark (color-scheme.ts).
//
// Cases:
// - readColorScheme:
//   - reads light, dark and system
//   - APR-1.2: is system when nothing is stored
//   - is system for a value it does not know
//   - APR-1.5: is system when the storage throws
// - storeColorScheme:
//   - stores dark
//   - removes the key for system
//   - does not throw when the storage throws
// - applyColorScheme:
//   - adds the class for dark and removes it for light
//   - follows the system for system
// - a change in another tab:
//   - APR-1.4: applies the choice another tab stored
//   - ignores an event for another key
//   - APR-1.2: follows the system again when the storage was cleared
//   - stops following other tabs once stopped
// - followSystemColorScheme:
//   - APR-1.2: follows the system while the choice is system, with nothing
//     rendered
//   - APR-1.3: keeps a stored light choice when the system turns dark
//   - keeps the session's choice when the storage throws and the system changes
//   - stops following once stopped
// - the constants:
//   - keep the choice under szop-color-scheme, which public/color-scheme.js
//     also reads
//   - ask the system for prefers-color-scheme: dark
//   - stops listening to the system once stopped

import { afterEach, describe, expect, it, vi } from "vitest";
import { stubMatchMedia } from "../test/match-media.ts";
import {
  applyColorScheme,
  darkQuery,
  followSystemColorScheme,
  readColorScheme,
  storageKey,
  storeColorScheme,
} from "./color-scheme.ts";

const html = document.documentElement;

afterEach(() => {
  vi.restoreAllMocks();
  // With the storage working again, this also forgets a session's choice.
  storeColorScheme("system");
  html.classList.remove("dark");
});

describe("readColorScheme", () => {
  it.each(["light", "dark", "system"] as const)("reads %s", (choice) => {
    localStorage.setItem(storageKey, choice);

    expect(readColorScheme()).toBe(choice);
  });

  it("APR-1.2: is system when nothing is stored", () => {
    expect(readColorScheme()).toBe("system");
  });

  it("is system for a value it does not know", () => {
    localStorage.setItem(storageKey, "blue");

    expect(readColorScheme()).toBe("system");
  });

  it("APR-1.5: is system when the storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(readColorScheme()).toBe("system");
  });
});

describe("storeColorScheme", () => {
  it("stores dark", () => {
    storeColorScheme("dark");

    expect(localStorage.getItem(storageKey)).toBe("dark");
  });

  it("removes the key for system", () => {
    localStorage.setItem(storageKey, "dark");

    storeColorScheme("system");

    expect(localStorage.getItem(storageKey)).toBeNull();
  });

  it("does not throw when the storage throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(() => {
      storeColorScheme("dark");
    }).not.toThrow();
  });
});

describe("applyColorScheme", () => {
  it("adds the class for dark and removes it for light", () => {
    applyColorScheme("dark");
    expect(html).toHaveClass("dark");

    applyColorScheme("light");
    expect(html).not.toHaveClass("dark");
  });

  it("follows the system for system", () => {
    stubMatchMedia({ [darkQuery]: true });

    applyColorScheme("system");

    expect(html).toHaveClass("dark");
  });
});

describe("followSystemColorScheme", () => {
  it("APR-1.2: follows the system while the choice is system, with nothing rendered", () => {
    const media = stubMatchMedia();
    const stop = followSystemColorScheme();

    media.set(darkQuery, true);
    expect(html).toHaveClass("dark");
    media.set(darkQuery, false);
    expect(html).not.toHaveClass("dark");

    stop();
  });

  it("APR-1.3: keeps a stored light choice when the system turns dark", () => {
    localStorage.setItem(storageKey, "light");
    const media = stubMatchMedia();
    const stop = followSystemColorScheme();

    media.set(darkQuery, true);

    expect(html).not.toHaveClass("dark");
    stop();
  });

  it("keeps the session's choice when the storage throws and the system changes", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    const media = stubMatchMedia({ [darkQuery]: true });
    const stop = followSystemColorScheme();
    storeColorScheme("dark");
    applyColorScheme("dark");

    media.set(darkQuery, false);

    expect(html).toHaveClass("dark");
    stop();
  });

  it("stops following once stopped", () => {
    const media = stubMatchMedia();
    const stop = followSystemColorScheme();

    stop();
    media.set(darkQuery, true);

    expect(html).not.toHaveClass("dark");
  });
});

describe("a change in another tab", () => {
  // What the browser sends the other tabs after a write; a null key is a
  // cleared storage.
  const otherTab = (key: string | null) =>
    window.dispatchEvent(new StorageEvent("storage", { key }));

  it("APR-1.4: applies the choice another tab stored", () => {
    const stop = followSystemColorScheme();

    localStorage.setItem(storageKey, "dark");
    otherTab(storageKey);

    expect(html).toHaveClass("dark");
    stop();
  });

  it("ignores an event for another key", () => {
    const stop = followSystemColorScheme();

    localStorage.setItem(storageKey, "dark");
    otherTab("something-else");

    expect(html).not.toHaveClass("dark");
    stop();
  });

  it("APR-1.2: follows the system again when the storage was cleared", () => {
    stubMatchMedia({ [darkQuery]: true });
    html.classList.remove("dark");
    const stop = followSystemColorScheme();

    otherTab(null);

    expect(html).toHaveClass("dark");
    stop();
  });

  it("stops following other tabs once stopped", () => {
    const stop = followSystemColorScheme();

    stop();
    localStorage.setItem(storageKey, "dark");
    otherTab(storageKey);

    expect(html).not.toHaveClass("dark");
  });
});

describe("the constants", () => {
  it("keep the choice under szop-color-scheme, which public/color-scheme.js also reads", () => {
    storeColorScheme("dark");

    expect(localStorage.getItem("szop-color-scheme")).toBe("dark");
  });

  it("ask the system for prefers-color-scheme: dark", () => {
    stubMatchMedia({ "(prefers-color-scheme: dark)": true });

    applyColorScheme("system");

    expect(html).toHaveClass("dark");
  });

  it("stops listening to the system once stopped", () => {
    const media = stubMatchMedia();
    const stop = followSystemColorScheme();
    expect(media.listenerCount(darkQuery)).toBe(1);

    stop();

    expect(media.listenerCount(darkQuery)).toBe(0);
  });
});
