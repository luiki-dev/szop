// What is tested: the setting of the checkbox's side (handedness.ts).
//
// Cases:
// - handedness:
//   - APR-2.1: is right when nothing is stored or the value is unknown
//   - APR-2.3: stores left and forgets it for right
//   - APR-2.3: holds for the visit when the storage throws
//   - APR-2.3: holds for the visit when only the write throws
//   - APR-2.3: holds for the visit when removing throws over a stored left

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  handednessKey,
  readHandedness,
  storeHandedness,
} from "./handedness.ts";

afterEach(() => {
  vi.restoreAllMocks();
  // With the storage working again, this also forgets a session's choice.
  storeHandedness("right");
});

describe("handedness", () => {
  it("APR-2.1: is right when nothing is stored or the value is unknown", () => {
    expect(readHandedness()).toBe("right");
    localStorage.setItem(handednessKey, "up");
    expect(readHandedness()).toBe("right");
  });

  it("APR-2.3: stores left and forgets it for right", () => {
    storeHandedness("left");
    expect(localStorage.getItem("szop-checkbox-side")).toBe("left");
    expect(readHandedness()).toBe("left");

    storeHandedness("right");
    expect(localStorage.getItem(handednessKey)).toBeNull();
  });

  it("APR-2.3: holds for the visit when the storage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    expect(readHandedness()).toBe("right");
    storeHandedness("left");

    expect(readHandedness()).toBe("left");
  });

  it("APR-2.3: holds for the visit when only the write throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("quota");
    });

    storeHandedness("left");

    expect(readHandedness()).toBe("left");
    expect(localStorage.getItem(handednessKey)).toBeNull();
  });

  it("APR-2.3: holds for the visit when removing throws over a stored left", () => {
    localStorage.setItem(handednessKey, "left");
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(() => {
      throw new Error("blocked");
    });

    storeHandedness("right");

    expect(readHandedness()).toBe("right");
    expect(localStorage.getItem(handednessKey)).toBe("left");
  });
});
