// Purpose: test helper: waits for a write to reach the server.
// Logic: resolves when a successful response to a method and path has come
// back.
// Exports: `written`.

import type { Page, Response } from "@playwright/test";

// Resolves when a write of this kind has succeeded. Start it before the
// action that sends them: a reload or a second tab must not outrun a write.
export function written(page: Page, method: string, path: RegExp) {
  return new Promise<void>((resolve) => {
    const onResponse = (response: Response) => {
      if (
        response.request().method() === method &&
        path.test(new URL(response.url()).pathname) &&
        response.ok()
      ) {
        page.off("response", onResponse);
        resolve();
      }
    };
    page.on("response", onResponse);
  });
}
