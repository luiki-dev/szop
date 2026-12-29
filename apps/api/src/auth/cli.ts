// Purpose: gives Better Auth's command-line tool an instance to read the tables
// from.
// Logic: none; the instance has dummy settings and is never used by the app.
// Exports: `auth`, the name the tool looks for.

// Stryker disable all: only Better Auth's CLI loads it
import Fastify from "fastify";
import { createDatabase } from "../db/database.ts";
import { createAuth } from "./auth.ts";

// The instance `pnpm dlx @better-auth/cli generate` reads to learn the tables.
// The database settings are dummies: createDatabase opens no connection.
export const auth = createAuth({
  db: createDatabase({
    host: "localhost",
    port: 5432,
    name: "x",
    user: "x",
    password: "x",
    tls: "none",
  }),
  secret: "x".repeat(32),
  origin: "http://localhost",
  email: { send: () => Promise.resolve() },
  limiter: { clear: () => Promise.resolve() },
  log: Fastify().log,
});
