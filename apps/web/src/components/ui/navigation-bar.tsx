// Purpose: the thin bar at the top of the screen while the next page waits for
// its data.
// Logic: shows only when the wait is longer than 300 ms.
// Exports: `NavigationBar`, for the shell.

import { useEffect, useState } from "react";
import { useNavigation } from "react-router";

// A thin bar at the top of the content column while a move waits for its
// data, drawn only after 300 ms: a fast move never shows it (NFR-3.4). A
// short segment crosses it, as in g1-loading.
export function NavigationBar() {
  const moving = useNavigation().state !== "idle";
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!moving) return;
    const timer = setTimeout(() => {
      setShown(true);
    }, 300);
    return () => {
      clearTimeout(timer);
      setShown(false);
    };
  }, [moving]);

  if (!shown) return null;
  return (
    <div
      aria-hidden="true"
      data-slot="navigation-bar"
      className="fixed top-(--banner-height) left-(--column-center) z-toast h-1 w-(--column-width) -translate-x-1/2 overflow-hidden"
    >
      <div className="h-full w-2/5 bg-primary motion-safe:animate-bar-slide" />
    </div>
  );
}
