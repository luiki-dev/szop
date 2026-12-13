// Purpose: test helper: reads what the app logs.
// Logic: collects the log lines in memory and parses them.
// Exports: `captureLog` (for `buildApp`), `LogLine` (one parsed line) and
// `silentLog` (a logger that drops everything).

import Fastify from "fastify";
import type { LogStream } from "../app.ts";

export type LogLine = Record<string, unknown>;

// An in-memory log for one app: pass `stream` to buildApp as logStream, and
// read what was logged with `lines()`. The app must log at "info" or below.
export function captureLog(): { stream: LogStream; lines(): LogLine[] } {
  const written: string[] = [];
  return {
    stream: {
      write(line: string): void {
        written.push(line);
      },
    },
    lines(): LogLine[] {
      return written.map((line) => JSON.parse(line) as LogLine);
    },
  };
}

// For code that wants a FastifyBaseLogger and whose lines nobody reads.
export const silentLog = Fastify().log;
