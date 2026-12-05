import type { QueryClient } from "@tanstack/react-query";

// The app's first load ends when the shell first mounts, whichever route the
// app opened on (one with no loader too); until then the loaders do not wait,
// so the page draws at once with its own skeleton. Task 3's HydrateFallback
// replaces this. Every move after it waits for its data.
const done = new WeakSet<QueryClient>();
export const endFirstLoad = (queryClient: QueryClient) => {
  done.add(queryClient);
};
export const isFirstLoad = (queryClient: QueryClient) => !done.has(queryClient);
