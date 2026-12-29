// Purpose: the browser's EventSource for the tests, which jsdom lacks.
// Logic: connects to nothing and says nothing by itself: a test that needs the
// stream takes it from `streams()` and makes it open, speak or fail.
// Exports: `FakeEventSource`, for the tests of the live changes; `streams`, the
// ones not closed; `changedByOther`, an event under a whole page;
// `stubEventSource`, for setup.ts, which starts each test with none.

import { act } from "@testing-library/react";
import { vi } from "vitest";

let made: FakeEventSource[] = [];

export class FakeEventSource extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSED = 2;
  readyState = FakeEventSource.CONNECTING;
  readonly url: string;

  constructor(url: string) {
    super();
    this.url = url;
    made.push(this);
  }

  close() {
    this.readyState = FakeEventSource.CLOSED;
  }

  opens() {
    this.readyState = FakeEventSource.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  says(event: "change" | "ping", data: object = {}) {
    // As in a browser: a closed one says nothing more.
    if (this.readyState === FakeEventSource.CLOSED) return;
    this.dispatchEvent(new MessageEvent(event, { data: JSON.stringify(data) }));
  }

  // The connection is lost, and the browser tries again by itself.
  drops() {
    this.readyState = FakeEventSource.CONNECTING;
    this.dispatchEvent(new Event("error"));
  }

  // An answer other than 200, after which a browser gives up.
  isRefused() {
    this.readyState = FakeEventSource.CLOSED;
    this.dispatchEvent(new Event("error"));
  }
}

export const streams = () =>
  made.filter((one) => one.readyState !== FakeEventSource.CLOSED);

export function stubEventSource() {
  made = [];
  vi.stubGlobal("EventSource", FakeEventSource);
}

// Another person changed the list (null: any of them), and the server says so.
export function changedByOther(list: string | null) {
  const [stream] = streams();
  if (!stream) throw new Error("No stream is open");
  act(() => {
    stream.says("change", { list });
  });
}
