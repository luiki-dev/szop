export default {
  // The Vitest runner on the root config, so Stryker runs the same projects
  // as `pnpm test` (ADR 0055).
  // pnpm does not hoist the runner next to core, where Stryker would look.
  plugins: [import.meta.resolve("@stryker-mutator/vitest-runner")],
  testRunner: "vitest",
  vitest: { configFile: "vitest.config.ts" },
  // Runs only the tests that cover a mutant, not the whole suite.
  coverageAnalysis: "perTest",
  // A symlink to a folder: Stryker copies it as a file and fails.
  ignorePatterns: [".agents/rules"],
  // Application logic only: tests, test helpers, declarations and the one
  // shadcn/ui component that holds no Szop logic are left out (ADR 0086).
  mutate: [
    "apps/api/src/**/*.ts",
    "apps/web/src/**/*.{ts,tsx}",
    "packages/shared/src/**/*.ts",
    "!**/*.test.{ts,tsx}",
    "!apps/*/src/test/**",
    "!**/*.d.ts",
    "!apps/web/src/components/ui/dropdown-menu.tsx",
  ],
  // No threshold: the score is read, not enforced (ADR 0007, decision 19).
  // The first run of the whole suite takes 6 to 12 minutes in Stryker's one
  // worker (3867 tests), past its 5-minute default, and grows with the tests.
  dryRunTimeoutMinutes: 30,
  reporters: ["clear-text", "progress", "html"],
  htmlReporter: { fileName: "reports/mutation/mutation.html" },
};
