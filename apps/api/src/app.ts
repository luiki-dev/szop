// Purpose: builds the whole Fastify application from its dependencies, without
// listening on a port.
// Logic: sets up the server options, logging, validation, the error handler,
// the security plugins, the rate limiter, Better Auth, the bus of changes and
// every route plugin, with the SPA's routes last.
// Exports:
// - `buildApp`: called by server.ts and by the API tests that send requests
// - `AppDeps`: what it needs (config, database, Redis, catalog) and the fakes a
//   test may pass in
// - `LogStream`: where the log goes, for the tests that read it

import { randomUUID } from "node:crypto";
import Fastify, { LogController, type FastifyInstance } from "fastify";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import type { Seed } from "./catalog/seed.ts";
import { startingLanguageRoutes } from "./catalog/starting-language.ts";
import { contactRoutes } from "./contacts/routes.ts";
import { cappedSender } from "./email/capped.ts";
import { accountRoutes } from "./account/routes.ts";
import { createEmailSender, type EmailSender } from "./email/sender.ts";
import { createAuth } from "./auth/auth.ts";
import { authRoutes } from "./auth/routes.ts";
import { categoryRoutes } from "./catalog/categories.ts";
import { categoryOrderRoutes } from "./catalog/orders.ts";
import { unitRoutes } from "./catalog/units.ts";
import { catalogRoutes } from "./catalog/routes.ts";
import type { Config } from "./config.ts";
import type { Database } from "./db/database.ts";
import { readJournal } from "./db/schema-version.ts";
import type { Redis } from "./redis/redis.ts";
import { errorHandler } from "./errors.ts";
import { healthRoutes } from "./health/routes.ts";
import { languageHook } from "./i18n/i18n.ts";
import { createBus } from "./live/bus.ts";
import { changesRoutes } from "./live/routes.ts";
import { importRoutes } from "./import/routes.ts";
import { createRateLimiter } from "./limits/limiter.ts";
import { requestLimitPlugin } from "./limits/request-limit.ts";
import { passwordRoutes } from "./password/routes.ts";
import { instanceId } from "./instance.ts";
import { itemsRoutes } from "./items/routes.ts";
import { listsRoutes } from "./lists/routes.ts";
import { templatesRoutes } from "./templates/routes.ts";
import { registrationRoutes } from "./registration/routes.ts";
import { joinRoutes } from "./sharing/join.ts";
import { sharingRoutes } from "./sharing/routes.ts";
import { crossSite } from "./security/cross-site.ts";
import { headers } from "./security/headers.ts";
import { jsonOnly } from "./security/json-only.ts";
import { errorSerializer, requestSerializer } from "./security/log.ts";
import { readVersion } from "./version.ts";
import { webRoutes } from "./web/routes.ts";

// Read once, when the module loads.
const version = readVersion();

// Where the log goes: anything that takes one line at a time.
export interface LogStream {
  write(line: string): void;
}

// Everything the app needs from outside. Production and tests both call
// buildApp, passing real or fake dependencies (ADR 0007, decision 14).
export interface AppDeps {
  config: Config;
  db: Database;
  // The seed catalog, read and checked at startup by loadSeed.
  catalog: Seed;
  // Connecting or connected; the caller creates it and closes it, as the pool.
  redis: Redis;
  // Stdout when left out. Tests pass a stream they read back (ADR 0025,
  // decision 9).
  logStream?: LogStream;
  // Built from the config when left out; tests pass a fake that records
  // emails (ADR 0079, "Settled while building").
  email?: EmailSender;
  // The breach check's fetch; the global one when left out. Tests pass a fake
  // so none reaches the network.
  breachFetch?: typeof fetch;
  // Better Auth's password hasher; its own when left out. Tests pass one that
  // counts its calls.
  password?: Parameters<typeof createAuth>[0]["password"];
}

export function buildApp({
  config,
  db,
  catalog,
  redis,
  logStream,
  email = createEmailSender(config.email),
  breachFetch,
  password,
}: AppDeps): FastifyInstance {
  const app = Fastify({
    // By address, never a hop count or true (ADR 0025, decision 7).
    trustProxy: config.trustedProxies,
    // Only the items batch takes a larger body, by its own route limit
    // (NFR-4.13); a bigger one answers 413.
    bodyLimit: 16 * 1024,
    // Unique across tasks, so two tasks never log the same ID for different
    // requests. Never taken from the request: the load balancer keeps a
    // trace ID's Root the client sends, and Fastify's requestIdHeader stays
    // at its default, off (ADR 0036, decision 10; PH-37 spec, decision 4).
    genReqId: () => randomUUID(),
    logger: {
      level: config.logLevel,
      stream: logStream,
      serializers: { req: requestSerializer, err: errorSerializer },
    },
    // The load balancer asks /api/live every 10 seconds and the watch script
    // /api/health every second; their request lines would bury everything
    // else. Matched by route, so look-alike paths keep theirs, and the
    // health route's own warning still logs. Fastify's own error lines for
    // the routes go too, which is safe while /api/health catches its every
    // error and /api/live has nothing to fail (ADR 0033, decision 7).
    logController: new LogController({
      disableRequestLogging: (request) =>
        request.routeOptions.url === "/api/health" ||
        request.routeOptions.url === "/api/live",
    }),
  });

  // Zod schemas on routes validate requests and serialize responses.
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  // One JSON shape for every error, including the ones the plugins below
  // raise.
  app.setErrorHandler(errorHandler);

  // First, so that every answer below speaks the language of its request.
  languageHook(app);

  // The web baseline, before any route, so every response and request goes
  // through it (ADR 0012, decisions 7 and 8).
  app.register(headers);
  app.register(crossSite);
  app.register(jsonOnly);

  // One limiter for every limit; later tasks are handed this one.
  const limiter = createRateLimiter(redis, {
    limits: config.limits,
    prefix: config.redis.keyPrefix,
  });
  app.register(requestLimitPlugin, {
    limiter,
    secret: config.betterAuthSecret,
    origin: config.appOrigin,
  });

  // Every email goes through this one, so that the daily cap counts it.
  const capped = cappedSender(email, limiter);

  // Better Auth over this app's database. Null until a session hook sets it.
  app.decorateRequest("user", null);
  const auth = createAuth({
    db,
    secret: config.betterAuthSecret,
    origin: config.appOrigin,
    trustedProxies: config.trustedProxies,
    email: capped,
    limiter,
    log: app.log,
    breachFetch,
    password,
  });
  app.register(authRoutes, {
    prefix: "/api",
    auth,
    limiter,
    secret: config.betterAuthSecret,
  });

  // Carries each change to the open streams, between instances over Redis.
  const bus = createBus(redis, app.log, { prefix: config.redis.keyPrefix });
  app.addHook("onClose", (_, done) => {
    bus.close();
    done();
  });
  app.register(changesRoutes, { prefix: "/api", db, auth, bus });

  // Each feature's routes are a plugin; later ones get their services as
  // plugin options.
  app.register(healthRoutes, {
    prefix: "/api",
    db,
    redis,
    journal: readJournal(),
    commit: config.commit,
    version,
    instance: instanceId,
  });

  app.register(registrationRoutes, {
    prefix: "/api",
    auth,
    limiter,
    secret: config.betterAuthSecret,
  });

  app.register(passwordRoutes, {
    prefix: "/api",
    auth,
    limiter,
    secret: config.betterAuthSecret,
    breachFetch,
  });

  app.register(accountRoutes, {
    prefix: "/api",
    db,
    bus,
    auth,
    catalog,
    limiter,
    secret: config.betterAuthSecret,
    email: capped,
    breachFetch,
  });

  app.register(catalogRoutes, {
    prefix: "/api",
    db,
    auth,
    catalog,
    limits: config.limits,
  });

  app.register(startingLanguageRoutes, {
    prefix: "/api",
    db,
    auth,
    catalog,
  });

  app.register(categoryRoutes, {
    prefix: "/api",
    db,
    auth,
    catalog,
    limits: config.limits,
  });

  app.register(categoryOrderRoutes, {
    prefix: "/api",
    db,
    auth,
    catalog,
    limits: config.limits,
  });

  app.register(unitRoutes, {
    prefix: "/api",
    db,
    auth,
    catalog,
    limits: config.limits,
  });

  app.register(contactRoutes, {
    prefix: "/api",
    db,
    auth,
    catalog,
    limits: config.limits,
  });

  app.register(listsRoutes, {
    prefix: "/api",
    db,
    bus,
    auth,
    catalog,
    limits: config.limits,
  });

  app.register(sharingRoutes, {
    prefix: "/api",
    db,
    bus,
    auth,
    limiter,
    limits: config.limits,
    email: capped,
    secret: config.betterAuthSecret,
    origin: config.appOrigin,
  });

  app.register(joinRoutes, {
    prefix: "/api",
    db,
    bus,
    auth,
    limits: config.limits,
    secret: config.betterAuthSecret,
  });

  app.register(templatesRoutes, {
    prefix: "/api",
    db,
    auth,
    catalog,
    limits: config.limits,
  });

  app.register(importRoutes, {
    prefix: "/api",
    db,
    bus,
    auth,
    catalog,
    limits: config.limits,
  });

  app.register(itemsRoutes, {
    prefix: "/api",
    db,
    bus,
    auth,
    limits: config.limits,
  });

  // The built SPA, and index.html for the app's own paths. Registered last:
  // its not-found handler answers every path no route above claims.
  app.register(webRoutes, { root: config.webRoot });

  return app;
}
