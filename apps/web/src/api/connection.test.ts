// What is tested: how the app learns that the connection is lost or back: the
// check of the server after a request with no answer, and the browser's own
// events. `fetch` is a stub and the timers are fake.
//
// Cases:
// - after a request with no answer:
//   - NET-1.1: the server answers the check: still online
//   - NET-1.1: the check gets no answer either: offline
//   - NET-1.1: a check that hangs is given up after 5 seconds
//   - NET-1.1: any answer to the check counts, a 503 too
//   - NET-1.1: an answer from the browser's cache does not count
//   - two requests that fail together start one check
//   - the caller gets the error of its own request
// - an answer of any status starts no check
// - LNG-2.2: a request says the app's language and keeps its own headers
// - while offline:
//   - NET-1.1: asks again 5 seconds after each failed check, and an answer
//     ends it
// - the browser's events:
//   - NET-1.1: offline turns the state at once, and an answered check back
//   - NET-1.1: online changes nothing before the check's answer
//   - NET-1.1: an answer from before the browser went offline is dropped
//   - NET-1.1: a browser that starts offline counts as gone offline
//   - a browser that starts online asks nothing

import { onlineManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { switchLanguage } from "../i18n/language.ts";
import { connectedFetch, followConnection } from "./connection.ts";

const live = "/api/live";
const ok = () => Promise.resolve(new Response("{}"));
const lost = () => Promise.reject(new TypeError("Failed to fetch"));
// Settles only when its signal aborts, as a network that hangs.
const hangs = (_: string, init?: RequestInit) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => {
      reject(new Error("aborted"));
    });
  });

// What the server's check meets; every other request is lost.
let answer: (path: string, init?: RequestInit) => Promise<Response>;
const fetchStub = vi.fn((path: string, init?: RequestInit) =>
  path === live ? answer(path, init) : lost(),
);
const checks = () => fetchStub.mock.calls.filter(([path]) => path === live);
const settle = () => vi.advanceTimersByTimeAsync(0);
const loseOne = async () => {
  await expect(connectedFetch("/api/lists")).rejects.toThrow();
  await settle();
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchStub);
  fetchStub.mockClear();
  answer = ok;
});

// The module keeps its running check: let it end, answered.
afterEach(async () => {
  answer = ok;
  await vi.advanceTimersByTimeAsync(10_000);
  expect(onlineManager.isOnline()).toBe(true);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("LNG-2.2: a request says the app's language and keeps its own headers", async () => {
  await switchLanguage("pl");
  await connectedFetch(live, { headers: { "X-Own": "1" } });
  const sent = new Headers(fetchStub.mock.calls.at(-1)?.[1]?.headers);
  expect(sent.get("Accept-Language")).toBe("pl");
  expect(sent.get("X-Own")).toBe("1");
});

describe("after a request with no answer", () => {
  it("NET-1.1: the server answers the check: still online", async () => {
    await loseOne();

    expect(checks()).toHaveLength(1);
    expect(onlineManager.isOnline()).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(checks()).toHaveLength(1);
  });

  it("NET-1.1: the check gets no answer either: offline", async () => {
    answer = lost;
    await loseOne();

    expect(onlineManager.isOnline()).toBe(false);
  });

  it("NET-1.1: a check that hangs is given up after 5 seconds", async () => {
    answer = hangs;
    await loseOne();

    await vi.advanceTimersByTimeAsync(4_999);
    expect(onlineManager.isOnline()).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    expect(onlineManager.isOnline()).toBe(false);
  });

  it("NET-1.1: any answer to the check counts, a 503 too", async () => {
    answer = () => Promise.resolve(new Response("", { status: 503 }));
    await loseOne();

    expect(checks()).toHaveLength(1);
    expect(onlineManager.isOnline()).toBe(true);
  });

  it("NET-1.1: an answer from the browser's cache does not count", async () => {
    // Firefox answers from its cache while it is offline.
    answer = (_, init) => (init?.cache === "no-store" ? lost() : ok());
    await loseOne();

    expect(onlineManager.isOnline()).toBe(false);
  });

  it("two requests that fail together start one check", async () => {
    answer = hangs;
    await Promise.all([loseOne(), loseOne()]);

    expect(checks()).toHaveLength(1);
  });

  it("the caller gets the error of its own request", async () => {
    await expect(connectedFetch("/api/lists")).rejects.toThrow(
      new TypeError("Failed to fetch"),
    );
  });
});

it("an answer of any status starts no check", async () => {
  const refused = new Response("", { status: 500 });
  fetchStub.mockResolvedValueOnce(refused);

  await expect(connectedFetch("/api/lists")).resolves.toBe(refused);
  await settle();

  expect(checks()).toHaveLength(0);
});

describe("while offline", () => {
  it("NET-1.1: asks again 5 seconds after each failed check, and an answer ends it", async () => {
    answer = lost;
    await loseOne();
    expect(checks()).toHaveLength(1);

    await vi.advanceTimersByTimeAsync(4_999);
    expect(checks()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(checks()).toHaveLength(2);
    expect(onlineManager.isOnline()).toBe(false);

    // A request lost in between starts no check of its own.
    await loseOne();
    expect(checks()).toHaveLength(2);

    answer = ok;
    await vi.advanceTimersByTimeAsync(5_000);
    expect(checks()).toHaveLength(3);
    expect(onlineManager.isOnline()).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(checks()).toHaveLength(3);
  });
});

describe("the browser's events", () => {
  // The manager listens while something follows it, as the banner does.
  let stop: () => void;
  beforeEach(() => {
    stop = onlineManager.subscribe(() => undefined);
  });
  afterEach(() => {
    stop();
  });

  it("NET-1.1: offline turns the state at once, and an answered check back", async () => {
    followConnection();

    window.dispatchEvent(new Event("offline"));
    expect(onlineManager.isOnline()).toBe(false);
    expect(checks()).toHaveLength(1);

    await settle();
    expect(onlineManager.isOnline()).toBe(true);
  });

  it("NET-1.1: online changes nothing before the check's answer", async () => {
    followConnection();
    answer = lost;
    window.dispatchEvent(new Event("offline"));
    await settle();
    expect(checks()).toHaveLength(1);

    window.dispatchEvent(new Event("online"));
    expect(checks()).toHaveLength(2);
    await settle();
    expect(onlineManager.isOnline()).toBe(false);

    answer = ok;
    window.dispatchEvent(new Event("online"));
    expect(onlineManager.isOnline()).toBe(false);
    await settle();
    expect(onlineManager.isOnline()).toBe(true);
    // The check planned before the event is gone.
    await vi.advanceTimersByTimeAsync(60_000);
    expect(checks()).toHaveLength(3);
  });

  it("NET-1.1: an answer from before the browser went offline is dropped", async () => {
    followConnection();
    const early = Promise.withResolvers<Response>();
    answer = () => early.promise;
    await loseOne();

    answer = lost;
    window.dispatchEvent(new Event("offline"));
    early.resolve(new Response("{}"));
    await settle();

    expect(onlineManager.isOnline()).toBe(false);
  });

  it("NET-1.1: a browser that starts offline counts as gone offline", async () => {
    vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    answer = lost;
    followConnection();

    expect(onlineManager.isOnline()).toBe(false);
    expect(checks()).toHaveLength(1);
    await settle();
  });

  it("a browser that starts online asks nothing", async () => {
    followConnection();
    await settle();

    expect(checks()).toHaveLength(0);
    expect(onlineManager.isOnline()).toBe(true);
  });
});
