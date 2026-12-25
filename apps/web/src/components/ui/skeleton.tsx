// Purpose: the placeholders of a page that loads, made so that they never
// flash.
// Logic: a skeleton shows only after a delay, and once shown it stays for a
// minimum time.
// Exports:
// - `Skeleton`: wraps a page's placeholder in that timing, for the pages and
//   the shell.
// - `CardSkeleton`: the placeholder of a page that is one card.
// - `SectionSkeleton`: the placeholder of a page of sections (/settings).
// - `useDelayedShow`: the timing alone, also for the verify page.
// - `SKELETON_DELAY` and `SKELETON_MINIMUM`: the two times, also for the
//   loaders in routes.tsx.

import { Card } from "./card.tsx";
import { useEffect, useRef, useState, type ReactNode } from "react";

// A placeholder is worse than nothing on a fast load: it shows only after
// `delay` ms, and once shown stays at least `minimum` ms, so it never flashes
// (NFR-3.4). Data that comes before the delay shows nothing at all.
export const SKELETON_DELAY = 300;
export const SKELETON_MINIMUM = 500;

export function useDelayedShow(
  loading: boolean,
  delay = SKELETON_DELAY,
  minimum = SKELETON_MINIMUM,
) {
  const [shown, setShown] = useState(false);
  const since = useRef<number>(undefined);

  useEffect(() => {
    if (loading) {
      // Already shown: a new load keeps it, with its first start.
      if (since.current !== undefined) return;
      const timer = setTimeout(() => {
        since.current = Date.now();
        setShown(true);
      }, delay);
      return () => {
        clearTimeout(timer);
      };
    }
    // Stryker disable next-line ConditionalExpression: equivalent, without the guard a timer hides a skeleton that is already hidden
    if (since.current === undefined) return;
    const timer = setTimeout(
      () => {
        since.current = undefined;
        setShown(false);
      },
      Math.max(0, since.current + minimum - Date.now()),
    );
    return () => {
      clearTimeout(timer);
    };
  }, [loading, delay, minimum]);

  return shown;
}

// The page's placeholder (`children`), drawn only while the page loads and
// only past the delay of `useDelayedShow`.
export function Skeleton({
  loading,
  children,
}: {
  loading: boolean;
  children: ReactNode;
}) {
  return useDelayedShow(loading) ? children : null;
}

// The placeholder of a page that is one card (the auth pages, /import).
export function CardSkeleton() {
  return (
    <Card
      aria-busy="true"
      data-testid="skeleton-card"
      className="h-64 motion-safe:animate-pulse"
    >
      {null}
    </Card>
  );
}

// The placeholder of a page of sections (/settings): one block of a Section's
// look, as wide as the column, so the box keeps its width.
export function SectionSkeleton() {
  return (
    <div
      aria-busy="true"
      data-testid="skeleton-card"
      className="h-56 rounded-surface bg-card motion-safe:animate-pulse"
    />
  );
}
