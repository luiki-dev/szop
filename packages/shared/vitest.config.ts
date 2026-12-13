// Purpose: the Vitest project of the shared package's tests.
// Logic: none.
// Exports: the config, as the default export that the root vitest.config.ts
// picks up.

import { defineProject } from "vitest/config";

// The shared project of the root vitest.config.ts.
export default defineProject({
  test: {
    name: "shared",
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
