// Purpose: the `test` function that the specs use instead of Playwright's own.
// Logic: adds two things to each browser: a client address of its own, so that
// the limits of one test do not stop another, and a guard that fails the test
// when the page breaks the Content Security Policy.
// Exports: `test` and `expect` (for every spec), `guardContext` and
// `inOtherBrowser` (for a spec that opens another browser context) and the type
// `CspViolation`.

import {
  test as base,
  expect,
  type Browser,
  type BrowserContext,
  type BrowserContextOptions,
  type Page,
} from "@playwright/test";

// What the browser reported about one blocked resource.
export interface CspViolation {
  directive: string;
  blocked: string;
  source: string;
  sample: string;
}

// The guard of every context: its own client address, and a listener that
// collects CSP violations. A test that opens a second context calls this too.
// Returns the check to run when the context's work is done.
export async function guardContext(
  context: BrowserContext,
  cspViolations: CspViolation[],
): Promise<() => Promise<void>> {
  // Each test is its own client address, so a rate limit per address counts
  // per test, not once for the whole suite. The E2E server sets the limits
  // and trusts 127.0.0.1 as a proxy (start-server.ts).
  const octets = Array.from({ length: 3 }, () =>
    Math.floor(Math.random() * 256),
  );
  await context.setExtraHTTPHeaders({
    "X-Forwarded-For": `10.${octets.join(".")}`,
  });
  await context.exposeBinding(
    "reportCspViolation",
    (_source, violation: CspViolation) => {
      cspViolations.push(violation);
    },
  );
  await context.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const page = window as unknown as {
        reportCspViolation: (violation: CspViolation) => Promise<void>;
      };
      void page.reportCspViolation({
        directive: event.effectiveDirective,
        blocked: event.blockedURI,
        source: `${event.sourceFile}:${String(event.lineNumber)}`,
        sample: event.sample,
      });
    });
  });
  return async () => {
    // One round trip per open page, so a report sent in the test's last
    // moment has arrived before the check.
    // A crashed or navigating page must not hide the CSP check below.
    for (const page of context.pages()) {
      await page.evaluate(() => undefined).catch(() => undefined);
    }
    expect(cspViolations, "the browser reported CSP violations").toEqual([]);
  };
}

// A second browser beside the test's own, guarded like it and closed after.
// cspViolations is for csp-guard.spec.ts alone, to see what was caught.
export async function inOtherBrowser(
  browser: Browser,
  use: BrowserContextOptions,
  run: (page: Page) => Promise<void>,
  cspViolations: CspViolation[] = [],
) {
  const context = await browser.newContext(use);
  const check = await guardContext(context, cspViolations);
  try {
    await run(await context.newPage());
    await check();
  } finally {
    await context.close();
  }
}

// Every journey imports test and expect from here, never from
// @playwright/test (ESLint enforces it in tests/), so the CSP guard runs in
// every test without being asked for (ADR 0013, decision 9; ADR 0026,
// decision 7). NFR-4.4: a journey fails on any CSP violation.
export const test = base.extend<{ cspViolations: CspViolation[] }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright reads a fixture's dependencies from this pattern, and this one has none.
  cspViolations: async ({}, use) => {
    await use([]);
  },
  // The context, wrapped: Playwright creates page from it, so the listener is
  // in place before the first page opens, on every page and navigation.
  context: async ({ context, cspViolations }, use) => {
    const check = await guardContext(context, cspViolations);
    await use(context);
    await check();
  },
});

export { expect };
