// Purpose: the Vitest project of the web application's tests.
// Logic: none; it sets a simulated browser (jsdom), the import aliases, the
// time limit and the setup file.
// Exports: the config, as the default export that the root vitest.config.ts
// picks up.

import { fileURLToPath } from "node:url";
import { lingui } from "@lingui/vite-plugin";
import react from "@vitejs/plugin-react";
import { defineProject } from "vitest/config";

// The web project of the root vitest.config.ts. jsdom is a simulated browser
// in Node (ADR 0007, decision 9).
export default defineProject({
  plugins: [
    react(),
    lingui({
      macroTransform: true,
      // Vitest runs from the root, where Lingui would look for its config.
      configPath: fileURLToPath(new URL("./lingui.config.ts", import.meta.url)),
    }),
  ],
  resolve: {
    alias: {
      // The same "@/" alias as vite.config.ts, which Vitest does not load.
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      // The workspace package from this checkout's own files: through pnpm's
      // symlink it would resolve to the original repository, not Stryker's
      // sandbox copy, and mutants in packages/shared would never be seen.
      "@szop/shared": fileURLToPath(
        new URL("../../packages/shared/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    name: "web",
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    // A loaded machine runs a test several times slower, and a limit that is
    // never reached costs nothing.
    testTimeout: 20_000,
    setupFiles: ["src/test/setup.ts"],
  },
});
