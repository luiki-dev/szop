// What is tested: the marker of an account's session (account-marker.ts): kept
// in localStorage, and followed from another tab.
//
// Cases:
// - ACC-3.8: the marker:
//   - is set, read and removed
//   - a localStorage that throws counts as no marker
// - ACC-3.8: another tab:
//   - removing the marker opens /login?ended
//   - not on the login, registration, confirmation, password and join pages
//   - not for another key, and not for a marker that is set
//   - not after the listener is removed

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  followAccountMarker,
  forgetAccount,
  hasAccount,
  rememberAccount,
} from "./account-marker.ts";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("ACC-3.8: the marker", () => {
  it("is set, read and removed", () => {
    expect(hasAccount()).toBe(false);

    rememberAccount();

    expect(hasAccount()).toBe(true);
    expect(localStorage.getItem("szop-account")).not.toBeNull();

    forgetAccount();

    expect(hasAccount()).toBe(false);
  });

  it("a localStorage that throws counts as no marker", () => {
    for (const method of ["getItem", "setItem", "removeItem"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new Error("SecurityError");
      });
    }

    expect(() => {
      rememberAccount();
      forgetAccount();
    }).not.toThrow();
    expect(hasAccount()).toBe(false);
  });
});

describe("ACC-3.8: another tab", () => {
  function change(pathname: string, key: string, newValue: string | null) {
    const assign = vi.fn();
    vi.stubGlobal("location", { pathname, assign });
    const stop = followAccountMarker();
    window.dispatchEvent(new StorageEvent("storage", { key, newValue }));
    stop();
    return assign;
  }

  it("removing the marker opens /login?ended", () => {
    expect(change("/lists/1", "szop-account", null)).toHaveBeenCalledWith(
      "/login?ended",
    );
  });

  it.each([
    "/login",
    "/register",
    "/register/sent",
    "/register/resend",
    "/verify",
    "/forgot-password",
    "/forgot-password/sent",
    "/reset-password",
    "/join",
  ])("does nothing on %s", (pathname) => {
    expect(change(pathname, "szop-account", null)).not.toHaveBeenCalled();
  });

  it.each([
    ["szop.registeredAddress", null],
    ["szop-account", "1"],
  ])("does nothing for the key %s set to %s", (key, newValue) => {
    expect(change("/", key, newValue)).not.toHaveBeenCalled();
  });

  it("does nothing after the listener is removed", () => {
    const assign = change("/login", "szop-account", null);
    vi.stubGlobal("location", { pathname: "/", assign });

    window.dispatchEvent(
      new StorageEvent("storage", { key: "szop-account", newValue: null }),
    );

    expect(assign).not.toHaveBeenCalled();
  });
});
