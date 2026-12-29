// What is tested: the guard in support/test.ts that fails a test on a Content
// Security Policy violation.
//
// Cases:
// - NFR-4.4: the CSP guard catches an injected style element
// - NFR-4.4: a second browser's page that breaks the policy fails its test,
//   and a journey's own failure is the one reported

import {
  expect,
  inOtherBrowser,
  test,
  type CspViolation,
} from "../support/test.ts";

type Page = import("@playwright/test").Page;

const injectStyle = (page: Page) =>
  page.evaluate(() => {
    const style = document.createElement("style");
    style.textContent = "body { color: red; }";
    document.head.append(style);
  });

// The guard catches what it is there for: a <style> element added at run
// time, which the CSP blocks (ADR 0013, decision 9). If the guard stops
// listening, or the built app loses its CSP, this test fails.
test("NFR-4.4: the CSP guard catches an injected style element", async ({
  page,
  cspViolations,
}) => {
  await page.goto("/");
  await injectStyle(page);
  await expect
    .poll(() => cspViolations.map((violation) => violation.directive))
    .toEqual(["style-src-elem"]);
  // Expected here, so emptied before the guard's own check after the test.
  cspViolations.length = 0;
});

test("NFR-4.4: a second browser's page that breaks the policy fails its test, and a journey's own failure is the one reported", async ({
  browser,
  baseURL,
}) => {
  const violations: CspViolation[] = [];
  const breaking = async (page: Page) => {
    await page.goto("/");
    await injectStyle(page);
  };
  await expect(
    inOtherBrowser(browser, { baseURL }, breaking, violations),
  ).rejects.toThrow("the browser reported CSP violations");
  expect(violations.map((violation) => violation.directive)).toEqual([
    "style-src-elem",
  ]);

  await expect(
    inOtherBrowser(browser, { baseURL }, async (page) => {
      await breaking(page);
      throw new Error("the journey's own");
    }),
  ).rejects.toThrow("the journey's own");
});
