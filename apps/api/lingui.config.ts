// Purpose: the settings of Lingui for the texts the server sends.
// Logic: the English texts stand in the code, as the `id` of an `i18n._` call;
// `lingui extract` collects them, with those of the shared package, into one
// .po catalog per language, and `lingui compile` turns each into a .ts file,
// committed, since Node runs the sources as they are.
// Exports: the config, as the default export that Lingui loads.

import { defineConfig } from "@lingui/cli";
import { formatter } from "@lingui/format-po";
import { createSwcExtractor } from "@lingui/native-tools";
import { languages } from "../../packages/shared/src/languages.ts";

export default defineConfig({
  sourceLocale: "en",
  locales: [...languages],
  catalogs: [
    {
      path: "<rootDir>/src/i18n/locales/{locale}",
      include: ["<rootDir>/src", "<rootDir>/../../packages/shared/src"],
      exclude: ["**/*.test.*", "**/src/test/**", "**/locales/**"],
    },
  ],
  extractors: [createSwcExtractor()],
  // Without line numbers, which would change a catalog with every edit.
  format: formatter({ lineNumbers: false }),
  compileNamespace: "ts",
});
