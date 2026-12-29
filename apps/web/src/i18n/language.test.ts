// What is tested: the app's language: where it comes from at the start, and
// what a change of it does.
// Cases: the stored language, the browser's, a broken stored value, a storage
// that throws, texts that do not load, two changes at once, and the page's
// `lang`.

import { afterEach, beforeEach, expect, test, vi } from "vitest";

const load = vi.hoisted(() => ({
  pl: vi.fn<() => Promise<void>>(),
}));
vi.mock("../locales/pl.po", async (original) => {
  await load.pl();
  return original();
});

const { currentLanguage, languageKey, startLanguage, switchLanguage } =
  await import("./language.ts");

beforeEach(() => {
  load.pl.mockResolvedValue();
  document.documentElement.lang = "en";
});

afterEach(() => {
  vi.restoreAllMocks();
});

const browserPrefers = (...tags: string[]) =>
  vi.spyOn(navigator, "languages", "get").mockReturnValue(tags);

test("LNG-1.2: without a choice, the browser's language is used, and LNG-1.5: the page declares it", async () => {
  browserPrefers("de", "uk-UA", "pl");
  await startLanguage();
  expect(currentLanguage()).toBe("uk");
  expect(document.documentElement.lang).toBe("uk");
});

test("LNG-1.3, LNG-1.8: the stored language wins over the browser's", async () => {
  browserPrefers("uk");
  await switchLanguage("en");
  expect(localStorage.getItem(languageKey)).toBe("en");
  await startLanguage();
  expect(currentLanguage()).toBe("en");
});

test("LNG-1.2: a stored value that is no language is ignored", async () => {
  localStorage.setItem(languageKey, "xx");
  browserPrefers("uk");
  await startLanguage();
  expect(currentLanguage()).toBe("uk");
});

test("LNG-1.1: a storage that throws does not stop a change or the start", async () => {
  vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
    throw new Error("blocked");
  });
  await switchLanguage("uk");
  expect(currentLanguage()).toBe("uk");
  browserPrefers("en");
  await startLanguage();
  expect(currentLanguage()).toBe("en");
});

test("LNG-1.1: texts that do not load leave the language as it was", async () => {
  await switchLanguage("uk");
  load.pl.mockRejectedValue(new Error("offline"));
  await expect(switchLanguage("pl")).rejects.toThrow();
  expect(currentLanguage()).toBe("uk");
  expect(document.documentElement.lang).toBe("uk");
  expect(localStorage.getItem(languageKey)).toBe("uk");
});

test("LNG-1.2: at the start, texts that do not load give English", async () => {
  vi.resetModules();
  load.pl.mockRejectedValue(new Error("offline"));
  const fresh = await import("./language.ts");
  localStorage.setItem(languageKey, "pl");
  await fresh.startLanguage();
  expect(fresh.currentLanguage()).toBe("en");
});

test("LNG-1.1: of two changes at once the later one wins", async () => {
  vi.resetModules();
  const arrived = Promise.withResolvers<undefined>();
  load.pl.mockReturnValue(arrived.promise);
  const fresh = await import("./language.ts");
  const slow = fresh.switchLanguage("pl");
  await fresh.switchLanguage("uk");
  arrived.resolve(undefined);
  await slow;
  expect(fresh.currentLanguage()).toBe("uk");
  expect(localStorage.getItem(languageKey)).toBe("uk");
});
