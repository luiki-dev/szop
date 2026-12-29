// Purpose: keeps secrets out of the log.
// Logic: hides the values in a URL's query string, and cuts the parameters of a
// failed database query from the error, its causes and its stack.
// Exports: `requestSerializer` and `errorSerializer` (given to the logger by
// app.ts), `failureOf` (a failure in a line of its own, for the cleanup and the
// sign-in) and `redactUrl` (the URL part, for its test).

import { DrizzleQueryError } from "drizzle-orm/errors";
import type { FastifyRequest } from "fastify";
import pino from "pino";

// Hides every query value and keeps the names, so no line that carries the
// request logs a token, whatever its parameter is called. Tokens travel in the
// query string, never in the path (ADR 0012, decision 9; ADR 0025, decision 6).
// A parameter without "=" is hidden whole: the bare value could be a token.
// Fastify's own warnings about programming errors, such as a reply sent twice,
// put the raw URL in their message, which this never sees.
export function redactUrl(url: string): string {
  const start = url.indexOf("?");
  if (start === -1) return url;
  const query = url
    .slice(start + 1)
    .split("&")
    .map((parameter) => {
      if (parameter === "") return parameter;
      const equals = parameter.indexOf("=");
      return equals === -1
        ? "[redacted]"
        : `${parameter.slice(0, equals)}=[redacted]`;
    })
    .join("&");
  return `${url.slice(0, start)}?${query}`;
}

// Fastify's default request serializer with the URL redacted, used by every
// log line that carries the request ("incoming request", errors). It leaves
// out `version`, the Accept-Version header, which Szop does not use.
export function requestSerializer(request: FastifyRequest): {
  method: string;
  url: string;
  host: string;
  remoteAddress: string;
  remotePort: number | undefined;
} {
  return {
    method: request.method,
    url: redactUrl(request.url),
    host: request.host,
    // The address behind the trusted proxies (ADR 0025, decision 7).
    remoteAddress: request.ip,
    remotePort: request.socket.remotePort,
  };
}

// Drizzle puts a failed query's parameters into the error's message, and its
// stack and `params` property hold them too: a session lookup that fails logs
// the session token (SEC-04). This copies the error chain with the parameters
// cut from every DrizzleQueryError, serializes the copy as pino does, then
// removes the "params: ..." text from the result's strings: Better Auth's
// APIError repeats the message in its `body`.
function withoutParams(
  error: unknown,
  seen: Set<unknown>,
  suffixes: string[],
): unknown {
  if (!(error instanceof Error) || seen.has(error)) return error;
  seen.add(error);
  const cause = withoutParams(error.cause, seen, suffixes);
  if (error instanceof DrizzleQueryError) {
    // Stryker disable next-line StringLiteral: split always returns one element, so the default is never used
    const [head = ""] = error.message.split("\nparams:");
    const suffix = error.message.slice(head.length);
    // Stryker disable next-line ConditionalExpression: pushing an empty suffix replaces nothing
    // Stryker disable next-line StringLiteral: pushing an empty suffix replaces nothing
    if (suffix !== "") suffixes.push(suffix);
    const copy = new Error(head, { cause });
    copy.name = error.name;
    const frames = error.stack?.indexOf("\n    at ") ?? -1;
    // Stryker disable next-line OptionalChaining: with frames found, the stack is defined
    // Stryker disable next-line StringLiteral: with frames found, the stack is defined
    const rest = error.stack?.slice(frames) ?? "";
    copy.stack =
      frames === -1 ? copy.message : `${copy.name}: ${copy.message}${rest}`;
    return copy;
  }
  // Stryker disable next-line ConditionalExpression: pino serializes a cause only into the stack text, which the text pass cleans
  if (cause === error.cause) return error;
  return Object.create(Object.getPrototypeOf(error) as object | null, {
    ...Object.getOwnPropertyDescriptors(error),
    // On Node 24 `stack` is an accessor that would not survive the copy.
    // Stryker disable next-line BooleanLiteral: the serializer only reads the copy
    stack: { value: error.stack, writable: true, configurable: true },
    // Stryker disable next-line BooleanLiteral: the serializer only reads the copy
    cause: { value: cause, writable: true, configurable: true },
  });
}

export function errorSerializer(error: unknown): pino.SerializedError {
  const suffixes: string[] = [];
  const serialized = pino.stdSerializers.err(
    withoutParams(error, new Set(), suffixes) as Error,
  );
  if (suffixes.length === 0) return serialized;
  const strip = (text: string) =>
    suffixes.reduce((rest, suffix) => rest.replaceAll(suffix, ""), text);
  try {
    let text = JSON.stringify(serialized);
    for (const suffix of suffixes) {
      text = text.replaceAll(JSON.stringify(suffix).slice(1, -1), "");
    }
    return JSON.parse(text) as pino.SerializedError;
  } catch {
    // A cycle or a BigInt in a property: keep what a reader needs, never throw.
    return {
      type: serialized.type,
      message: strip(serialized.message),
      stack: strip(serialized.stack),
      // `raw` is non-enumerable and never logged: left out on purpose.
    } as pino.SerializedError;
  }
}

// What is logged of a failure that stops no request: the error's name and code.
// Drizzle's error holds the query's parameters, so its cause is taken.
// PostgreSQL's text may hold a value too, but then there is a code.
export function failureOf(
  error: unknown,
): { name: string; code: string } | { name: string; reason: string } {
  const { name, code, message } = (
    error instanceof DrizzleQueryError ? error.cause : error
  ) as Error & { code?: string };
  return code ? { name, code } : { name, reason: message };
}
