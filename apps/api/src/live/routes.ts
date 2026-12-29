// Purpose: GET /api/changes, the stream of Server-Sent Events that tells an
// open screen which list changed.
// Logic: needs a session, a guest's is enough. A user has at most 10 streams
// on one instance, else 429 [Too many requests]. A stream pings at once and
// every 25 seconds, and ends after 15 minutes, when the app closes, and when
// its reader is too slow. The answer is a stream given to reply.send, so the
// security headers and a renewed cookie stay.
// Exports: `changesRoutes`, the plugin registered by app.ts, and its options
// `ChangesRoutesOptions`.

import { PassThrough } from "node:stream";
import type { FastifyInstance } from "fastify";
import type { Auth } from "../auth/auth.ts";
import { sessionHook } from "../auth/session.ts";
import type { Database } from "../db/database.ts";
import { ClientError } from "../errors.ts";
import { i18n } from "../i18n/i18n.ts";
import { refuseTooMany } from "../limits/refuse.ts";
import type { Bus } from "./bus.ts";

export interface ChangesRoutesOptions {
  db: Database;
  auth: Auth;
  bus: Bus;
}

const streamsPerUser = 10;
const pingEveryMs = 25_000;
// 15 minutes: the session is looked at again when the browser reconnects.
const pingsPerStream = (15 * 60_000) / pingEveryMs;

export function changesRoutes(
  app: FastifyInstance,
  { db, auth, bus }: ChangesRoutesOptions,
): void {
  app.addHook("preHandler", sessionHook(auth, db));

  const open = new Map<string, number>();
  const streams = new Set<() => void>();
  let closing = false;
  // Before the server waits for its connections: an open stream would hold it.
  app.addHook("preClose", (done) => {
    closing = true;
    for (const end of streams) end();
    done();
  });

  app.get(
    "/changes",
    // A HEAD would hold a stream open and answer nothing.
    { exposeHeadRoute: false },
    async (request, reply) => {
      if (request.user === null) {
        throw new ClientError(401, "unauthorized", "Sign-in required");
      }
      const userId = request.user.id;
      const count = open.get(userId) ?? 0;
      if (count >= streamsPerUser) {
        return refuseTooMany(
          reply,
          pingEveryMs,
          i18n._({ id: "Too many changes at once. Try again in a minute." }),
        );
      }
      open.set(userId, count + 1);

      const stream = new PassThrough();
      const write = (event: string, data: object) => {
        // Ended while it waited for the bus. A destroyed one takes no harm.
        if (stream.writableEnded) return;
        const taken = stream.write(
          `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`,
        );
        // The reader does not keep up: cut off, and it reads again on return.
        if (!taken) stream.destroy();
      };
      const unsubscribe = bus.subscribe(userId, (list) => {
        write("change", { list });
      });
      let pings = 0;
      const timer = setInterval(() => {
        pings += 1;
        if (pings === pingsPerStream) end();
        else write("ping", {});
      }, pingEveryMs);
      let over = false;
      function release(): void {
        if (over) return;
        over = true;
        clearInterval(timer);
        unsubscribe();
        // Stryker disable next-line CallExpression: ending it again does nothing, it is only kept in memory
        streams.delete(end);
        const left = (open.get(userId) ?? 1) - 1;
        open.set(userId, left);
        // Stryker disable next-line ConditionalExpression,CallExpression: a count of 0 is the same as none, only kept in memory
        if (left === 0) open.delete(userId);
      }
      function end(): void {
        // Stryker disable next-line CallExpression: a reader that answers closes the stream at once, which releases it too
        release();
        stream.end();
      }
      streams.add(end);
      // Ended, cut off, or the client is gone: Fastify destroys the stream then,
      // also when the client left before it was sent.
      stream.on("close", release);

      await bus.ready();
      write("ping", {});
      // The app began to close while we waited.
      if (closing) end();

      return (
        reply
          .header("content-type", "text/event-stream")
          .header("cache-control", "no-store")
          // Kept alive after the stream, it would hold up the server's closing.
          .header("connection", "close")
          .header("x-accel-buffering", "no")
          .send(stream)
      );
    },
  );
}
