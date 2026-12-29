// What is tested: the stream of changes: when it is opened again and what it
// tells, with a stand-in for the browser's EventSource and a fake clock.
// Cases:
// - SYN-1.1: tells which list changed, and null for all of them
// - SYN-1.2: tells of every opening, the browser's own new try too
// - SYN-1.2: 60 seconds of silence open a new stream, also when the first one
//   never opened
// - SYN-1.2: a ping, a change and an opening start the 60 seconds again
// - SYN-1.2: refused, as with 429, it is tried again after 30 seconds
// - closed, it neither tries again nor waits for anything

import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { streams } from "../test/event-source.ts";
import { openStream } from "./stream.ts";

const list = "0197a3c2-0000-7000-8000-000000000001";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

function open() {
  const onChange = vi.fn();
  const onOpen = vi.fn();
  const stream = openStream({ onChange, onOpen });
  const [source] = streams();
  if (!source) throw new Error("No stream was opened");
  return { stream, source, onChange, onOpen };
}

test("SYN-1.1: tells which list changed, and null for all of them", () => {
  const { source, onChange } = open();
  expect(source.url).toBe("/api/changes");

  source.opens();
  source.says("change", { list });
  source.says("change", { list: null });

  expect(onChange.mock.calls).toEqual([[list], [null]]);
});

test("SYN-1.2: tells of every opening, the browser's own new try too", () => {
  const { source, onOpen } = open();
  expect(onOpen).not.toHaveBeenCalled();

  source.opens();
  expect(onOpen).toHaveBeenCalledTimes(1);

  source.drops();
  vi.advanceTimersByTime(30_000);
  expect(streams()).toEqual([source]);
  source.opens();
  expect(onOpen).toHaveBeenCalledTimes(2);
});

test("SYN-1.2: 60 seconds of silence open a new stream", () => {
  const { source, onOpen } = open();
  source.opens();

  vi.advanceTimersByTime(59_999);
  expect(streams()).toEqual([source]);
  vi.advanceTimersByTime(1);

  const [next, ...others] = streams();
  expect(next).not.toBe(source);
  expect(others).toEqual([]);
  next?.opens();
  expect(onOpen).toHaveBeenCalledTimes(2);
});

test("SYN-1.2: a stream that never opens is replaced after 60 seconds", () => {
  const { source } = open();

  vi.advanceTimersByTime(59_999);
  expect(streams()).toEqual([source]);
  vi.advanceTimersByTime(1);

  expect(streams()).toHaveLength(1);
  expect(streams()[0]).not.toBe(source);
});

test("SYN-1.2: a ping, a change and an opening start the 60 seconds again", () => {
  const { source } = open();

  vi.advanceTimersByTime(50_000);
  source.opens();
  vi.advanceTimersByTime(50_000);
  source.says("ping");
  vi.advanceTimersByTime(50_000);
  source.says("change", { list });
  vi.advanceTimersByTime(50_000);

  expect(streams()).toEqual([source]);
});

test("SYN-1.2: refused, as with 429, it is tried again after 30 seconds", () => {
  const { source } = open();

  source.isRefused();
  vi.advanceTimersByTime(29_999);
  expect(streams()).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(streams()).toHaveLength(1);

  // The silence is counted anew, not from the refused one.
  vi.advanceTimersByTime(59_999);
  expect(streams()).toHaveLength(1);
});

test("closed, it neither tries again nor waits for anything", () => {
  const { stream, source } = open();
  source.opens();

  stream.close();

  expect(streams()).toEqual([]);
  expect(vi.getTimerCount()).toBe(0);
});
