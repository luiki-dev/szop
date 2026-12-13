// Purpose: the shape of the answer of /api/health.
// Logic: none; only the schema.
// Exports: `healthSchema` and its type `Health`.

import { z } from "zod";

const databaseUp = z.object({
  status: z.literal("up"),
  schemaVersion: z.string(),
});

// The body of GET /api/health: 200 when the database and Redis are up, 503
// when either is down (ADR 0020, decision 5; PH-39 spec, 2.2). In the error
// variant the database is either of its two shapes, since Redis alone can be
// the one that is down. The schema says nothing about the HTTP status;
// that stays the client's concern. schemaVersion is the latest migration's
// name, or "unknown" when the database holds one this code does not know.
// commit is the full hash of the commit the API was built from, or "unknown"
// outside the image (PH-12d spec, decision 3); it is in both variants, so a
// redeploy shows which version answers even when the database is down.
// version is the release version from the root package.json, in both
// variants too (PH-16c spec).
// instance names the process that answered, 8 hexadecimal characters drawn
// at its start, so the answers show which task behind the load balancer
// gave them (PH-37 spec, decision 3).
export const healthSchema = z.discriminatedUnion("status", [
  z.object({
    status: z.literal("ok"),
    commit: z.string(),
    version: z.string(),
    instance: z.string(),
    database: databaseUp,
    redis: z.object({ status: z.literal("up") }),
  }),
  z.object({
    status: z.literal("error"),
    commit: z.string(),
    version: z.string(),
    instance: z.string(),
    database: z.union([databaseUp, z.object({ status: z.literal("down") })]),
    redis: z.object({ status: z.enum(["up", "down"]) }),
  }),
]);

export type Health = z.infer<typeof healthSchema>;
