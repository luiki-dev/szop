// Purpose: the root of the unit and integration tests: what `pnpm test` runs.
// Logic: none; it lists the projects (api, web, shared, landing, hooks,
// scripts) and the settings of the coverage report.
// Exports: the config, as the default export that Vitest loads.

import { defineConfig } from "vitest/config";

// One project per package, plus the landing page's, the push hook's and the
// scripts' tests (ADR 0007, decision 8; ADR 0076).
export default defineConfig({
  test: {
    projects: [
      "apps/api/vitest.config.ts",
      "apps/web/vitest.config.ts",
      "packages/shared/vitest.config.ts",
      {
        test: {
          name: "landing",
          environment: "node",
          include: ["apps/landing/**/*.test.js"],
        },
      },
      {
        test: {
          name: "hooks",
          environment: "node",
          include: [".claude/hooks/**/*.test.ts"],
        },
      },
      {
        test: {
          name: "scripts",
          environment: "node",
          include: ["scripts/**/*.test.ts", "sandbox/**/*.test.ts"],
        },
      },
    ],
    // Measured, never gated (ADR 0007, decision 19). include lists files no
    // test loads too, such as server.ts, so they show up at 0%.
    coverage: {
      provider: "v8",
      include: [
        "apps/*/src/**/*.{ts,tsx}",
        "packages/*/src/**/*.ts",
        ".claude/hooks/**/*.ts",
      ],
      // Test infrastructure, not app code; global-setup.ts would show 0%,
      // since it runs outside the test workers.
      exclude: ["apps/*/src/test/**"],
      reporter: ["text", "html", "json-summary"],
    },
  },
});
