// Purpose: the React hook that tells whether the app is on its way to a given
// page, for showing that a link is loading.
// Logic: compares the router's pending navigation with the path.
// Exports: `usePendingTo`, used by the menu, the lists page and the import
// page.

import { useNavigation } from "react-router";

// True while the move that waits for its data is going to `to`: the link
// that started it shows busy.
export function usePendingTo(to: string): boolean {
  return useNavigation().location?.pathname === to;
}
