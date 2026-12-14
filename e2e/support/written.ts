// Purpose: test helper: waits for a write to reach the server.
// Logic: resolves when the given number of successful responses to a method
// and path have come back.
// Exports: `written`.

import type { Page, Response } from "@playwright/test";

// Resolves when `count` writes of this kind have succeeded. Start it before the
// action that sends them: a reload or a second tab must not outrun a write.
export function written(page: Page, method: string, path: RegExp, count = 1) {
  return new Promise<void>((resolve) => {
    let seen = 0;
    const onResponse = (response: Response) => {
      if (
        response.request().method() === method &&
        path.test(new URL(response.url()).pathname) &&
        response.ok() &&
        ++seen === count
      ) {
        page.off("response", onResponse);
        resolve();
      }
    };
    page.on("response", onResponse);
  });
}
