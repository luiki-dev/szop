// What is tested: that the screens of the production-like environment, over
// HTTPS, write nothing to the browser's console.
//
// Cases:
// - /, /lists/new, /archive, /templates, /catalog and /design log nothing to
//   the console

import { expect, test } from "../support/test.ts";

// The router's screens, as in apps/web/src/routes.tsx; /lists/:id is covered
// by session.spec.ts. The CSP guard comes from the fixture.
for (const path of [
  "/",
  "/lists/new",
  "/archive",
  "/templates",
  "/catalog",
  "/design",
]) {
  test(`${path} logs nothing to the console`, async ({ page }) => {
    const messages: string[] = [];
    page.on("console", (message) => {
      messages.push(`${message.type()}: ${message.text()}`);
    });
    await page.goto(path);
    // A visitor has no session, so no stream of changes keeps the network busy.
    await page.waitForLoadState("networkidle");
    expect(messages).toEqual([]);
  });
}
