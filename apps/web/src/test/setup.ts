// Purpose: runs before every web test file.
// Logic: starts the fake API, which fails a test on a request nobody expected,
// cleans up after each test, keeps its late answers from the next one, fills in
// what jsdom lacks, and lengthens the wait of `findBy…` and `waitFor`.
// Exports: nothing; Vitest runs it (see vitest.config.ts).

import { AsyncLocalStorage } from "node:async_hooks";
import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, beforeEach } from "vitest";
import { i18n } from "@lingui/core";
import "../i18n/language.ts";
import { resetOrigin } from "../registration/use-cancel.ts";
import { stubEventSource } from "./event-source.ts";
import { stubMatchMedia } from "./match-media.ts";
import { server } from "./server.ts";

// 1 s by default, too short on a loaded machine. Only a wait that would have
// failed gets longer.
configure({ asyncUtilTimeout: 5000 });

// jsdom does not implement scrolling and prints "Not implemented" for it.
window.scrollTo = () => undefined;

// Nor does it draw, so what it calls visible is all that is not `hidden`, and
// not `visibility: hidden` when asked about it.
Element.prototype.checkVisibility = function (options) {
  return (
    this.isConnected &&
    !this.closest("[hidden]") &&
    !(
      options?.visibilityProperty &&
      getComputedStyle(this).visibility === "hidden"
    )
  );
};

// Every test starts on a phone in the light scheme; a test that needs
// another answer stubs it again. The stream of changes connects to nothing.
beforeEach(() => {
  stubMatchMedia();
  stubEventSource();
  resetOrigin();
  // jsdom's browser prefers "en-US"; a test in another language switches.
  i18n.activate("en");
});

// A request nobody wrote a handler for must fail the test, not reach a real
// network. MSW 3's "error" strategy rejects the request but does not fail the
// test, and a rejected fetch looks like the "Can't reach the API" state that
// several tests expect. So the callback records the request and rejects it
// (a callback that returned would let it through to the network), and
// afterEach fails the test that made it.
const unhandled: string[] = [];

beforeAll(() => {
  server.listen({
    onUnhandledFrame({ frame }) {
      const { request } = frame.data as { request: Request };
      const description = `${request.method} ${request.url}`;
      unhandled.push(description);
      throw new Error(`No request handler for ${description}`);
    },
  });
  // A request that outlives its test never settles: it would show its toast,
  // or send the next request, in a later test (a request without an answer
  // gives up after 10 s).
  const send = globalThis.fetch;
  server.events.on("request:start", () => {
    arrive.getStore()?.();
  });
  globalThis.fetch = (...args) => {
    const from = test;
    const { promise, resolve: arrived } = Promise.withResolvers<unknown>();
    onTheirWay.push(promise);
    return new Promise((resolve, reject) => {
      const answer = arrive.run(arrived, () => send(...args));
      // One aborted on its way never arrives.
      void answer.then(arrived, arrived);
      answer.then(
        (response) => {
          if (from === test) resolve(response);
        },
        (error: unknown) => {
          // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors -- passed on as fetch gave it
          if (from === test) reject(error);
        },
      );
    });
  };
});

// The number of the running test.
let test = 0;

// One promise per request of the test, resolved when the request reaches the
// fake API, and the function that resolves it, known to that request alone.
let onTheirWay: Promise<unknown>[] = [];
const arrive = new AsyncLocalStorage<(value?: unknown) => void>();

// The check is registered first so it runs last: Vitest runs afterEach hooks
// in reverse order, and a throw in one hook stops the hooks after it. Running
// last lets the cleanup below happen even when this check fails.
afterEach(() => {
  const requests = unhandled.splice(0);
  if (requests.length > 0) {
    throw new Error(`Requests without a handler: ${requests.join(", ")}`);
  }
});

// Without Vitest globals, Testing Library cannot register its own cleanup.
afterEach(async () => {
  cleanup();
  test += 1;
  // A request looks for its handler a moment after it is sent: without the
  // wait, one sent as the test ends finds none and fails the next test.
  await Promise.all(onTheirWay);
  onTheirWay = [];
  server.resetHandlers();
  // The history entries of a memory router all start with the key "default".
  sessionStorage.clear();
  // An account's session leaves a marker that would end the next test's.
  localStorage.clear();
});

afterAll(() => {
  server.close();
});
