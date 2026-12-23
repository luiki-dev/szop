// Purpose: the settings of the end-to-end tests.
// Logic: starts the app through start-server.ts and says in which browsers and
// screen sizes the tests run. All run with reduced motion.
// Exports: the config, as the default export that Playwright loads.

import { defineConfig, devices } from "@playwright/test";

// The E2E server's port, written once and handed to start-server.ts. Not
// 3000, so a running `pnpm start`, with the development database, is never
// tested by mistake (ADR 0026, decision 2).
const port = 3100;
const baseURL = `http://127.0.0.1:${String(port)}`;
const ci = Boolean(process.env.CI);

// The E2E suite against the production build (ADR 0007, decisions 5, 11
// and 15; ADR 0013, decision 2; the details in ADR 0026).
export default defineConfig({
  testDir: "tests",
  // Each test starts in a fresh browser context, a fresh guest, so the tests
  // run in parallel (ADR 0007, decision 15).
  fullyParallel: true,
  // Half the cores, the default, opens too many browsers at once on a machine
  // with many cores: a test failed at 8 and none at 4. CI keeps the default.
  workers: ci ? undefined : 4,
  // A forgotten test.only would pass CI while running one test.
  forbidOnly: ci,
  // In CI, one retry tells a flaky test from a broken one, and a test that
  // passes only on its retry still fails the run (ADR 0026, decision 4).
  retries: ci ? 1 : 0,
  failOnFlakyTests: ci,
  // The HTML report holds the trace and screenshot of every failed test; it
  // is what CI uploads. github puts failures on the PR as annotations.
  reporter: ci
    ? [["github"], ["html", { open: "never" }]]
    : [["list"], ["html", { open: "never" }]],
  // Screenshot comparison (ADR 0086, decision 3): CSS animations and the
  // caret are off. Compared in CI only: a local machine renders fonts up to
  // 243 px apart from CI's baselines, so locally the journeys run unchecked.
  ignoreSnapshots: !ci,
  // A long journey with an axe scan per step takes over 30 s in Firefox when
  // the machine is busy.
  timeout: 60_000,
  expect: {
    toHaveScreenshot: {
      animations: "disabled",
      caret: "hide",
      // CI against CI differs by 0 to 6 px; a token change moves many by 20+.
      maxDiffPixels: 20,
    },
  },
  use: {
    baseURL,
    // No fade between screens: React ignores a click or a key while it
    // prepares one. A test about motion sets no-preference itself.
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // NFR-1.1: every journey runs in desktop Chromium, desktop Firefox and an
  // emulated Android phone.
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "desktop-firefox", use: { ...devices["Desktop Firefox"] } },
    { name: "pixel", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // Resets szop_e2e, then runs the API, which serves the built SPA.
    command: "node start-server.ts",
    url: `${baseURL}/api/health`,
    env: { E2E_PORT: String(port) },
    // A fresh server every run: whatever already answers on the port is
    // refused, never tested.
    reuseExistingServer: false,
    // The API logs at warn, so only what matters shows.
    stdout: "pipe",
    // SIGTERM, not SIGKILL, so the API shuts down as it does on ECS.
    gracefulShutdown: { signal: "SIGTERM", timeout: 5000 },
  },
});
