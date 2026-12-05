import { useNavigation } from "react-router";

// True while the move that waits for its data is going to `to`: the link
// that started it shows busy.
export function usePendingTo(to: string): boolean {
  return useNavigation().location?.pathname === to;
}
