// Purpose: the general limit on how many API requests one user or one IP
// address may send.
// Logic: counts each request by its session, or by its IP address when it has
// no session cookie signed by the API, before any other work is done. It skips
// the health routes and lets requests through when Redis fails.
// Exports: `requestLimitPlugin`, registered by app.ts, and its options
// `RequestLimitOptions`.

import type { FastifyInstance, FastifyRequest } from "fastify";
import fp from "fastify-plugin";
import { refuseTooMany } from "./refuse.ts";
import type { RateLimiter } from "./limiter.ts";
import { ipSubject, sessionSubject } from "./subjects.ts";
import { i18n } from "../i18n/i18n.ts";

export interface RequestLimitOptions {
  limiter: RateLimiter;
  secret: string;
  origin: string;
}

// Whether the request goes to the API, decided as Fastify routes it: by the
// matched route when there is one (so /api/%6Cists and /api/lists?x=1 are
// the one route), else by the path the not-found handler reads, decoded.
// Fastify's routes are case-sensitive, so /API/lists is a page, not the API.
function isApi(request: FastifyRequest): boolean {
  const route = request.routeOptions.url;
  if (route !== undefined && route !== "*") return route.startsWith("/api/");
  let path = request.url.split("?", 1)[0] ?? "";
  try {
    path = decodeURI(path);
  } catch {
    // Fastify answers 400 [Bad request] for a broken encoding anyway.
  }
  return path === "/api" || path.startsWith("/api/");
}

function requestLimit(
  app: FastifyInstance,
  options: RequestLimitOptions,
): void {
  const { limiter, secret, origin } = options;
  // Whether the last try failed, so a Redis that is away logs once, not per
  // request (createRedis logs its own changes of state).
  let failing = false;

  app.addHook("onRequest", async (request, reply) => {
    const route = request.routeOptions.url;
    if (route === "/api/live" || route === "/api/health" || !isApi(request)) {
      return;
    }
    const subject =
      sessionSubject(secret, origin, request.headers.cookie) ??
      `ip:${ipSubject(request.ip)}`;
    let waitMs: number;
    try {
      waitMs = await limiter.consume("requests", subject);
    } catch (error) {
      // Over a Redis failure the request goes through (PH-39 spec, 2.4, point 2).
      if (!failing) {
        failing = true;
        request.log.warn({ err: error }, "Request limit unavailable");
      }
      return;
    }
    failing = false;
    if (waitMs > 0) {
      return refuseTooMany(
        reply,
        waitMs,
        i18n._({ id: "Too many changes at once. Try again in a minute." }),
      );
    }
  });
}

// fastify-plugin turns off encapsulation, so the hook reaches every route.
export const requestLimitPlugin = fp(requestLimit, {
  name: "szop-request-limit",
});
