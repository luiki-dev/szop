// What is tested: where the invitation's token waits between the address and
// the joining.
//
// Cases:
// - the invitation's token:
//   - NFR-4.8: it leaves the address and the history entry, and only on /join
//   - SHR-2.3: the browser keeps it only once asked, and the tab takes it back
//   - SHR-2.3: a tab keeps its own over the one another tab saved, and a new
//     link leaves the saved one alone
//   - SHR-2.3: a login or a confirmation takes the saved one, over one the tab
//     only looked at
//   - SHR-2.3: a joining and a dead link leave another saved one, and clearing
//     all removes both
//   - a joining marks the tab as used, across a reload, until a new link
//   - SHR-2.3: a tab that has joined leaves the one another tab saved, also
//     when Back opens the page again
//   - a storage that throws keeps it in memory

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearJoin,
  joinKept,
  joinSaved,
  joinUsed,
  keepJoin,
  moveJoin,
  readJoinAddress,
  saveJoin,
  spendJoin,
  takeJoin,
} from "./join-token.ts";

const at = (address: string) => {
  window.history.replaceState(null, "", address);
};

afterEach(() => {
  vi.restoreAllMocks();
  clearJoin();
  at("/");
});

describe("the invitation's token", () => {
  it("NFR-4.8: it leaves the address and the history entry, and only on /join", () => {
    at("/verify?token=other");
    readJoinAddress();
    expect(window.location.search).toBe("?token=other");
    expect(takeJoin()).toBeNull();

    const entries = window.history.length;
    at("/join?token=abc");
    readJoinAddress();
    expect(window.location.pathname + window.location.search).toBe("/join");
    expect(window.history.length).toBe(entries);
    expect(takeJoin()).toBe("abc");

    // A reload: no token in the address, the tab still has it.
    readJoinAddress();
    expect(takeJoin()).toBe("abc");
  });

  it("SHR-2.3: the browser keeps it only once asked, and the tab takes it back", () => {
    at("/join?token=abc");
    readJoinAddress();
    expect(joinSaved()).toBe(false);
    keepJoin();
    expect(joinSaved()).toBe(true);
    expect(localStorage.getItem("szop.join")).toBe("abc");

    // Another tab, such as the one the confirmation email opens.
    sessionStorage.clear();
    expect(takeJoin()).toBe("abc");
    expect(joinSaved()).toBe(false);
    expect(takeJoin()).toBe("abc");
  });

  it("SHR-2.3: a tab keeps its own over the one another tab saved, and a new link leaves the saved one alone", () => {
    at("/join?token=a");
    readJoinAddress();
    // Another tab's "Create account".
    saveJoin("b");
    readJoinAddress();
    expect(takeJoin()).toBe("a");
    expect(localStorage.getItem("szop.join")).toBe("b");

    at("/Join?token=c");
    readJoinAddress();
    expect(window.location.search).toBe("");
    expect(takeJoin()).toBe("c");
    expect(localStorage.getItem("szop.join")).toBe("b");
  });

  it("SHR-2.3: a login or a confirmation takes the saved one, over one the tab only looked at", () => {
    at("/join?token=a");
    readJoinAddress();
    expect(moveJoin()).toBe(false);
    expect(joinKept()).toBe(true);
    saveJoin("b");
    expect(moveJoin()).toBe(true);
    expect(takeJoin()).toBe("b");
    expect(joinSaved()).toBe(false);
    expect(joinKept()).toBe(true);
  });

  it("SHR-2.3: a joining and a dead link leave another saved one, and clearing all removes both", () => {
    at("/join?token=a");
    readJoinAddress();
    saveJoin("b");
    clearJoin("a");
    expect(sessionStorage.getItem("szop.join")).toBeNull();
    expect(localStorage.getItem("szop.join")).toBe("b");

    saveJoin("a");
    spendJoin("a");
    expect(joinSaved()).toBe(false);

    saveJoin("b");
    clearJoin();
    expect(joinKept()).toBe(false);
  });

  it("a joining marks the tab as used, across a reload, until a new link", () => {
    at("/join?token=a");
    readJoinAddress();
    expect(joinUsed()).toBe(false);
    spendJoin("a");
    readJoinAddress();
    expect(joinUsed()).toBe(true);
    expect(joinKept()).toBe(false);
    expect(takeJoin()).toBeNull();
    keepJoin();
    expect(joinSaved()).toBe(false);

    at("/join?token=b");
    readJoinAddress();
    expect(joinUsed()).toBe(false);
  });

  it("SHR-2.3: a tab that has joined leaves the one another tab saved, also when Back opens the page again", () => {
    at("/join?token=a");
    readJoinAddress();
    spendJoin("a");
    saveJoin("b");
    expect(takeJoin()).toBeNull();
    expect(joinSaved()).toBe(true);
  });

  it("a storage that throws keeps it in memory", () => {
    const refuse = () => {
      throw new Error("no storage");
    };
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(refuse);
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(refuse);
    vi.spyOn(Storage.prototype, "removeItem").mockImplementation(refuse);
    at("/join?token=abc");
    readJoinAddress();
    keepJoin();
    expect(joinSaved()).toBe(false);
    expect(takeJoin()).toBe("abc");
    clearJoin();
    expect(takeJoin()).toBeNull();
  });
});
