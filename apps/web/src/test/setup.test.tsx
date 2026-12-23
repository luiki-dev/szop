// What is tested: the setup of every web test keeps one test out of the next.
//
// Cases:
// - an answer that comes after its test ended reaches nobody
// - a request sent as its test ends still finds that test's handler

import { http, HttpResponse } from "msw";
import { describe, expect, it } from "vitest";
import { server } from "./server.ts";

describe("a request that outlives its test", () => {
  let answer = () => {};
  let settled = false;

  it("is left waiting by one test", async () => {
    const gate = new Promise<void>((resolve) => {
      answer = resolve;
    });
    let asked = false;
    server.use(
      http.get("/api/late", async () => {
        asked = true;
        await gate;
        return HttpResponse.json({});
      }),
    );
    void fetch("/api/late").finally(() => {
      settled = true;
    });
    await expect.poll(() => asked).toBe(true);
  });

  it("is not answered in the next one", async () => {
    answer();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(settled).toBe(false);
  });
});

describe("a request sent as its test ends", () => {
  it("is sent by one test, which has a handler for it", () => {
    server.use(http.get("/api/last", () => HttpResponse.json({})));
    void fetch("/api/last");
  });

  it("does not fail the next one", async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
  });
});
