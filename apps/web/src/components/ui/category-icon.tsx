// Purpose: the picture of a category.
// Logic: one SVG file per name, from catalog/icons, drawn as decoration since
// the category's name stands beside it. A name with no file draws the neutral
// one. The size is in rem, so it grows with the text and holds its place while
// the file loads. `muted` is greyscale.
// Exports: `CategoryIcon`, for the screens that show a category, the category
// form, its icon grid and /design.

import { neutralIcon, type CategoryIcon as IconName } from "@szop/shared";
import { cn } from "@/lib/utils.ts";

const files = import.meta.glob<string>("../../catalog/icons/*.svg", {
  query: "?url&no-inline",
  import: "default",
  eager: true,
});

const urlOf = (name: IconName) => files[`../../catalog/icons/${name}.svg`];

// In px at the default text size: 20 in a chip of the cart, 24 in a row or a
// heading, 32 in the grid.
const sizes = { 20: "size-5", 24: "size-6", 32: "size-8" } as const;

export function CategoryIcon({
  icon,
  size = 24,
  muted = false,
}: {
  icon: IconName;
  size?: keyof typeof sizes;
  muted?: boolean;
}) {
  return (
    <img
      src={urlOf(icon) ?? urlOf(neutralIcon)}
      alt=""
      draggable={false}
      loading="lazy"
      className={cn("shrink-0", sizes[size], muted && "grayscale")}
    />
  );
}
