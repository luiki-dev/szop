// What is tested: the setting that asks for a quantity after a pick
// (ask-quantity.ts).
//
// Cases:
// - ask for quantity:
//   - ITM-2.8: is on when nothing is stored or the value is unknown
//   - ITM-2.8: stores off, forgets it for on, and the off state survives a
//     remount
//   - ITM-2.8: holds for the visit when the storage throws
//   - ITM-2.8: holds for the visit when only the write throws
//   - ITM-2.8: holds for the visit when removing throws over a stored off

import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  askQuantityKey,
  readAskQuantity,
  storeAskQuantity,
  useAskQuantity,
} from "./ask-quantity.ts";

afterEach(() => {
  vi.restoreAllMocks();
  // With the storage working again, this also forgets a session's choice.
  storeAskQuantity(true);
});

describe("ask for quantity", () => {
  it("ITM-2.8: is on when nothing is stored or the value is unknown", () => {
    expect(readAskQuantity()).toBe(true);
    localStorage.setItem(askQuantityKey, "maybe");
    expect(readAskQuantity()).toBe(true);
  });

  it("ITM-2.8: stores off, forgets it for on, and the off state survives a remount", () => {
    storeAskQuantity(false);
    expect(localStorage.getItem(askQuantityKey)).toBe("off");

    const first = renderHook(() => useAskQuantity());
    expect(first.result.current).toBe(false);
    first.unmount();

    const second = renderHook(() => useAskQuantity());
    expect(second.result.current).toBe(false);
    second.unmount();

    storeAskQuantity(true);
    expect(localStorage.getItem(askQuantityKey)).toBeNull();
  });

  it("ITM-2.8: holds for the visit when the storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    const { result, unmount } = renderHook(() => useAskQuantity());
    expect(result.current).toBe(true);

    act(() => {
      storeAskQuantity(false);
    });
    expect(result.current).toBe(false);
    unmount();
    expect(readAskQuantity()).toBe(false);
  });

  it("ITM-2.8: holds for the visit when only the write throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    storeAskQuantity(false);

    expect(readAskQuantity()).toBe(false);
    expect(localStorage.getItem(askQuantityKey)).toBeNull();
  });

  it("ITM-2.8: holds for the visit when removing throws over a stored off", () => {
    localStorage.setItem(askQuantityKey, "off");
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    storeAskQuantity(true);

    expect(readAskQuantity()).toBe(true);
    expect(localStorage.getItem(askQuantityKey)).toBe("off");
  });
});
