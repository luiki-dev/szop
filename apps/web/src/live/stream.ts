// Purpose: the open connection on which the server says which list changed.
// Logic: one EventSource at a time. The browser itself tries again after a lost
// connection; this file opens a new one where the browser would not: 30 seconds
// after an answer other than 200, and after 60 seconds of silence, for the
// server pings every 25.
// Exports: `openStream`, for use-live-changes.ts.

import { changeSchema } from "@szop/shared";

const silenceMs = 60_000;
const refusedMs = 30_000;

export function openStream({
  onChange,
  onOpen,
}: {
  // The list's ID, or null when any of them may have changed.
  onChange: (list: string | null) => void;
  // Every time, the first too: what was said in between is lost.
  onOpen: () => void;
}): { close: () => void } {
  let source: EventSource | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const connectIn = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(connect, ms);
  };
  const heard = () => {
    connectIn(silenceMs);
  };
  function connect() {
    source?.close();
    const next = new EventSource("/api/changes");
    source = next;
    heard();
    next.addEventListener("open", () => {
      heard();
      onOpen();
    });
    next.addEventListener("ping", heard);
    next.addEventListener("change", ({ data }: MessageEvent<string>) => {
      heard();
      onChange(changeSchema.parse(JSON.parse(data)).list);
    });
    next.addEventListener("error", () => {
      if (next.readyState === EventSource.CLOSED) connectIn(refusedMs);
    });
  }

  connect();
  return {
    close: () => {
      clearTimeout(timer);
      // Stryker disable next-line OptionalChaining: connect() has run, so there is one
      source?.close();
    },
  };
}
