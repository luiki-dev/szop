// Purpose: test helper: an open stream of changes, read as a browser does.
// Logic: listens on a free port, since a stream needs a real connection, and
// collects the events as they arrive.
// Exports: `openChanges` with its type `ChangeStream`, used by the tests of
// the live updates.

import type { AddressInfo } from "node:net";
import type { FastifyInstance } from "fastify";
import { onTestFinished } from "vitest";

export interface ChangeStream {
  response: Response;
  // Every event so far, the pings too.
  events: { event: string; data: unknown }[];
  // The lists of the `change` events so far.
  changes(): (string | null)[];
  // Resolves when the stream ends, by the server or by close().
  ended: Promise<void>;
  close(): void;
}

// The server's address, listening from the first call on.
async function baseUrl(app: FastifyInstance): Promise<string> {
  if (!app.server.listening) await app.listen({ port: 0, host: "127.0.0.1" });
  return `http://127.0.0.1:${String((app.server.address() as AddressInfo).port)}`;
}

export async function openChanges(
  app: FastifyInstance,
  cookie?: string,
  headers: Record<string, string> = {},
): Promise<ChangeStream> {
  const abort = new AbortController();
  const response = await fetch(`${await baseUrl(app)}/api/changes`, {
    headers: { ...headers, ...(cookie && { cookie }) },
    signal: abort.signal,
  });
  const events: ChangeStream["events"] = [];
  async function read(): Promise<void> {
    let text = "";
    try {
      const decoder = new TextDecoder();
      for await (const chunk of response.body ?? []) {
        text += decoder.decode(chunk as Uint8Array, { stream: true });
        const parts = text.split("\n\n");
        text = parts.pop() ?? "";
        for (const part of parts) {
          const found = /^event: (\w+)\ndata: (.*)$/.exec(part);
          if (!found) continue;
          events.push({
            event: found[1] ?? "",
            data: JSON.parse(found[2] ?? "") as unknown,
          });
        }
      }
    } catch {
      // Closed or cut off: ended either way.
    }
  }
  // An error's body is JSON, which the caller reads itself.
  const ended = response.ok ? read() : Promise.resolve();
  const close = () => {
    abort.abort();
  };
  onTestFinished(close);
  return {
    response,
    events,
    changes: () =>
      events
        .filter(({ event }) => event === "change")
        .map(({ data }) => (data as { list: string | null }).list),
    ended,
    close,
  };
}
