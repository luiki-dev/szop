// Purpose: one of the several cards of a page that holds more than one, such
// as Settings. A page's one centered box is a `Card` (card.tsx).
// Logic: little: a region named by its title.
// Exports: `Section`, for the settings and design pages.

import { useId, type ReactNode } from "react";

// visual-design.md, section 6: the column's width, a title, then the content
// 12 px apart.
export function Section({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-surface bg-card p-4 text-card-foreground"
    >
      <h2 id={titleId} className="text-lg font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}
