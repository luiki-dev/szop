// Purpose: the settings of Lingui for the web application's texts.
// Logic: the English texts stand in the code; `lingui extract` collects them,
// with those of the shared package, into one .po catalog per language.
// Exports: the config, as the default export that Lingui and its Vite plugin
// load.

import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";
import { createSwcExtractor } from "@lingui/native-tools";
import { languages } from "../../packages/shared/src/languages.ts";

export default defineConfig({
  sourceLocale: "en",
  locales: [...languages],
  catalogs: [
    {
      path: "<rootDir>/src/locales/{locale}",
      include: ["<rootDir>/src", "<rootDir>/../../packages/shared/src"],
      exclude: ["**/*.test.*", "**/src/test/**", "**/src/design/**"],
    },
  ],
  extractors: [createSwcExtractor()],
  // Without line numbers, which would change a catalog with every edit.
  format: formatter({ lineNumbers: false }),
  // The macros' <Trans> without a context: see src/i18n/trans.tsx.
  runtimeConfigModule: { Trans: ["@/i18n/trans", "Trans"] },
});
