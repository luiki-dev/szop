// Purpose: the open screen follows what other people do on shared lists.
// Logic: while somebody has a session, a guest too, and the page is visible, it
// holds one stream (stream.ts). An event is fetched at once: the list, Lists
// and the list's people; `null` and every opening of the stream fetch all of
// them. What is not on the screen is only marked stale. An event waits while a
// change of my own is on its way, whose shown state an answer would undo, and
// until a second has passed since the last fetch. A load already on its way is
// not cut short, and the change is fetched once more after it.
// Exports: `useLiveChanges`, for app-shell.tsx.

import { useEffect, useSyncExternalStore } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useSessionUser } from "../shell/use-session.ts";
import { openStream } from "./stream.ts";

const restMs = 1000;

function follow(queryClient: QueryClient) {
  // The lists that changed; null stands for any of them.
  const waiting = new Set<string | null>();
  let opened = false;
  let resting: ReturnType<typeof setTimeout> | undefined;
  let over = false;

  const fetchWaiting = () => {
    if (
      over ||
      resting !== undefined ||
      (!opened && waiting.size === 0) ||
      queryClient.isMutating({ mutationKey: ["lists"] }) > 0
    )
      return;
    resting = setTimeout(() => {
      resting = undefined;
      fetchWaiting();
    }, restMs);
    const all = opened || waiting.has(null);
    const changed = all ? [null] : [...waiting];
    const filters = all
      ? [{ queryKey: ["lists"] }, { queryKey: ["sharing"] }]
      : [
          { queryKey: ["lists"], exact: true },
          ...changed.flatMap((list) => [
            { queryKey: ["lists", list] },
            { queryKey: ["sharing", list] },
          ]),
        ];
    // An opening alone does not ask twice for the page's first load.
    const told = waiting.size > 0;
    waiting.clear();
    opened = false;

    // A load on its way goes on, or a slow connection would never show one. Its
    // answer may be older than the change, which so comes again after it.
    const loads = filters
      .flatMap((filter) => queryClient.getQueryCache().findAll(filter))
      .filter((query) => told || query.state.data !== undefined)
      // Only a load on its way has a promise.
      .flatMap((query) => query.promise ?? []);
    if (loads.length > 0)
      void Promise.allSettled(loads).then(() => {
        for (const list of changed) waiting.add(list);
        fetchWaiting();
      });
    for (const filter of filters)
      void queryClient.invalidateQueries(filter, { cancelRefetch: false });
  };

  const stream = openStream({
    onChange: (list) => {
      waiting.add(list);
      fetchWaiting();
    },
    onOpen: () => {
      opened = true;
      fetchWaiting();
    },
  });
  // The last of my changes has ended.
  const unsubscribe = queryClient.getMutationCache().subscribe(fetchWaiting);
  return () => {
    over = true;
    // Stryker disable next-line CallExpression: fetchWaiting does nothing now, it is only kept in memory
    unsubscribe();
    stream.close();
  };
}

function onVisibility(tell: () => void) {
  document.addEventListener("visibilitychange", tell);
  // Stryker disable next-line BlockStatement: a listener left behind tells nobody, it is only kept in memory
  return () => {
    // Stryker disable next-line CallExpression,StringLiteral: the same
    document.removeEventListener("visibilitychange", tell);
  };
}

export function useLiveChanges() {
  const queryClient = useQueryClient();
  // Every user's own, a guest's too.
  const email = useSessionUser()?.email;
  const visible = useSyncExternalStore(
    onVisibility,
    () => document.visibilityState === "visible",
  );
  useEffect(() => {
    if (email === undefined || !visible) return;
    return follow(queryClient);
  }, [queryClient, email, visible]);
}
