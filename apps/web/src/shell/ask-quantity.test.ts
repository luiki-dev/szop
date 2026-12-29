// What is tested: the setting that asks for a quantity after a pick
// (ask-quantity.ts).
//
// Cases:
// - ask for quantity:
//   - ITM-2.8: is off when nothing is stored or the value is unknown
//   - ITM-2.8: stores on, forgets it for off, and the on state survives a
//     remount
//   - ITM-2.8: holds for the visit when the storage throws
//   - ITM-2.8: holds for the visit when only the write throws
//   - ITM-2.8: holds for the visit when removing throws over a stored on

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
  storeAskQuantity(false);
});

describe("ask for quantity", () => {
  it("ITM-2.8: is off when nothing is stored or the value is unknown", () => {
    expect(readAskQuantity()).toBe(false);
    localStorage.setItem(askQuantityKey, "maybe");
    expect(readAskQuantity()).toBe(false);
  });

  it("ITM-2.8: stores on, forgets it for off, and the on state survives a remount", () => {
    storeAskQuantity(true);
    expect(localStorage.getItem(askQuantityKey)).toBe("on");

    const first = renderHook(() => useAskQuantity());
    expect(first.result.current).toBe(true);
    first.unmount();

    const second = renderHook(() => useAskQuantity());
    expect(second.result.current).toBe(true);
    second.unmount();

    storeAskQuantity(false);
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
    expect(result.current).toBe(false);

    act(() => {
      storeAskQuantity(true);
    });
    expect(result.current).toBe(true);
    unmount();
    expect(readAskQuantity()).toBe(true);
  });

  it("ITM-2.8: holds for the visit when only the write throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    storeAskQuantity(true);

    expect(readAskQuantity()).toBe(true);
    expect(localStorage.getItem(askQuantityKey)).toBeNull();
  });

  it("ITM-2.8: holds for the visit when removing throws over a stored on", () => {
    localStorage.setItem(askQuantityKey, "on");
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    storeAskQuantity(false);

    expect(readAskQuantity()).toBe(false);
    expect(localStorage.getItem(askQuantityKey)).toBe("on");
  });
});
