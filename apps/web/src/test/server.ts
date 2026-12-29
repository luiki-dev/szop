// Purpose: test helper: a fake API for the web tests (Mock Service Worker).
// Logic: answers the common calls by default; a test replaces the answers it
// cares about.
// Exports: `server` and `healthyBody`, the answer of a working API.

import type { Health } from "@szop/shared";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";
import { smallCatalog } from "./catalog.ts";

export const healthyBody = {
  status: "ok",
  commit: "unknown",
  version: "0.2.0",
  instance: "00000000",
  database: { status: "up", schemaVersion: "0000_init" },
  redis: { status: "up" },
} satisfies Health;

// The handlers every test starts with; a test overrides one with server.use().
export const server = setupServer(
  http.get("/api/health", () => HttpResponse.json(healthyBody)),
  // A request that gets no answer makes the app check the connection.
  http.get("/api/live", () => HttpResponse.json({ status: "ok" })),
  // The home screen asks for the lists; a test that cares overrides this.
  http.get("/api/lists", () => HttpResponse.json({ lists: [] })),
  // The New list page asks for the templates; a test that cares overrides this.
  http.get("/api/catalog/orders", () => HttpResponse.json({ orders: [] })),
  http.get("/api/templates", () => HttpResponse.json({ templates: [] })),
  // The registration pages ask whether an account is signed in already.
  http.get("/api/auth/get-session", () => HttpResponse.json(null)),
  // An account's session asks whether a guest has lists to import: none.
  http.get("/api/import", () => new HttpResponse(null, { status: 204 })),
  // The page of a reset link asks whether the link still works: yes.
  http.post(
    "/api/password/reset/check",
    () => new HttpResponse(null, { status: 204 }),
  ),
  // Signing up first signs in the browser as a guest when it has no session.
  http.post("/api/auth/sign-in/anonymous", () => HttpResponse.json({})),
  // A list's screen asks for the catalog too.
  http.get("/api/catalog", () => HttpResponse.json(smallCatalog)),
  // The starting catalog is in the chosen language.
  http.get(
    "/api/catalog/starting-language",
    () => new HttpResponse(null, { status: 204 }),
  ),
  // A chosen language is saved.
  http.put("/api/language", () => new HttpResponse(null, { status: 204 })),
);
