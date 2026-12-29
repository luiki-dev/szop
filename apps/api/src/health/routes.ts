// Purpose: the routes that tell whether the API works.
// Logic: /api/live answers as long as the process runs. /api/health also asks
// PostgreSQL for the schema version and Redis for a PING, and answers 503
// [Service unavailable] when either fails.
// Exports: `healthRoutes`, the plugin registered by app.ts, and its options
// `HealthRoutesOptions`.

import { healthSchema, type Health } from "@szop/shared";
import type { FastifyInstance } from "fastify";
import type { ZodTypeProvider } from "fastify-type-provider-zod";
import type { Database } from "../db/database.ts";
import { currentSchemaVersion, type Journal } from "../db/schema-version.ts";
import { withDeadline, type Redis } from "../redis/redis.ts";

export interface HealthRoutesOptions {
  db: Database;
  redis: Redis;
  journal: Journal;
  commit: string;
  version: string;
  instance: string;
}

// GET /api/health: the readiness check (ADR 0008, decision 15). One query
// proves the database reachable and gives the schema version, and a PING
// proves Redis reachable, both at once; the body also
// names the commit the API was built from and the instance that answered,
// up or down.
export function healthRoutes(
  app: FastifyInstance,
  { db, redis, journal, commit, version, instance }: HealthRoutesOptions,
): void {
  // GET /api/live: the load balancer's check. It touches only the process, so
  // a database outage does not make the load balancer replace the task
  // (ADR 0036, decision 4).
  app.get("/live", () => ({ status: "ok" }));

  app
    .withTypeProvider<ZodTypeProvider>()
    .get(
      "/health",
      { schema: { response: { 200: healthSchema, 503: healthSchema } } },
      async (request, reply) => {
        // Helmet sends same-origin on every response, which makes the browser
        // fail a no-cors request from the landing page on dzwoniec.com as if
        // nothing had answered. same-site lets the page receive the (opaque)
        // answer, and only pages of this site, never another site's; every other
        // route keeps same-origin (ADR 0046). The 503 below counts as an answer.
        void reply.header("Cross-Origin-Resource-Policy", "same-site");

        const [database, cache] = await Promise.allSettled([
          currentSchemaVersion(db, journal),
          withDeadline(redis.ping()),
        ]);
        // The details go to the log only: the route is public.
        if (database.status === "rejected") {
          request.log.warn(database.reason, "database check failed");
        }
        if (cache.status === "rejected") {
          request.log.warn(cache.reason, "redis check failed");
        }
        const common = { commit, version, instance };
        const databaseUp =
          database.status === "fulfilled"
            ? { status: "up" as const, schemaVersion: database.value }
            : undefined;
        if (databaseUp && cache.status === "fulfilled") {
          return {
            status: "ok",
            ...common,
            database: databaseUp,
            redis: { status: "up" },
          } satisfies Health;
        }
        return reply.code(503).send({
          status: "error",
          ...common,
          database: databaseUp ?? { status: "down" },
          redis: { status: cache.status === "fulfilled" ? "up" : "down" },
        } satisfies Health);
      },
    );
}
