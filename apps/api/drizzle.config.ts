// Purpose: settings of drizzle-kit, the tool behind `pnpm db:generate`.
// Logic: none; it says where the schema is read from and where the migrations
// are written.
// Exports: the config, as the default export that drizzle-kit loads.

import { defineConfig } from "drizzle-kit";

// drizzle-kit's settings. `generate` compares the schema with the last
// snapshot and writes a migration; it never connects to a database.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  out: "./drizzle",
});
