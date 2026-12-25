// Purpose: whether the browser is online, as the query library sees it.
// Logic: follows `onlineManager`, so a page and its rows draw again when the
// connection goes or comes back.
// Exports: `useOnline`, for the screens that disable a write offline.

import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

export function useOnline(): boolean {
  return useSyncExternalStore(
    (notify) => onlineManager.subscribe(notify),
    () => onlineManager.isOnline(),
    // For the one test that renders to a string.
    () => onlineManager.isOnline(),
  );
}
