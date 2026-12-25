// Purpose: keeps "a failed change puts the old value back" right when more
// than one of the changes waiting behind each other fails.
// Logic: a change remembers what the screen showed when it was made, which may
// be the result of a change not saved yet. When that one settles, the first
// change still waiting gets the state the server is known to hold, to put back
// if it fails too; the ones behind it get theirs when it settles.
// Exports: `subjectOf`, what a change is about; `passOn` and `passOnEach`, for
// one value and for a map of them, used by the hooks that show a change before
// its answer.

import type { QueryClient } from "@tanstack/react-query";

// An item's changes carry its ID in their meta, since they share the list's
// scope; any other change is about what its scope orders.
export const subjectOf = (mutation: {
  meta: { itemId?: unknown } | undefined;
  options: { scope?: { id: string } };
}) => mutation.meta?.itemId ?? mutation.options.scope?.id;

// What the waiting changes put back when they fail, in the order made.
const waiting = (queryClient: QueryClient, subject: string) =>
  queryClient
    .getMutationCache()
    .getAll()
    .filter((one) => one.state.isPaused && subjectOf(one) === subject)
    .flatMap((one) =>
      one.state.context ? [one.state.context as { previous: unknown }] : [],
    );

export function passOn(
  queryClient: QueryClient,
  subject: string,
  previous: unknown,
) {
  const [next] = waiting(queryClient, subject);
  if (next) next.previous = previous;
}

// Each value goes to the first waiting change that holds its key.
export function passOnEach(
  queryClient: QueryClient,
  subject: string,
  previous: Map<string, unknown>,
) {
  const maps = waiting(queryClient, subject).map(
    (one) => one.previous as Map<string, unknown>,
  );
  for (const [key, value] of previous)
    maps.find((one) => one.has(key))?.set(key, value);
}
