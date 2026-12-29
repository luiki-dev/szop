// Purpose: a page's one centered box. A page with several cards uses
// `Section` (section.tsx).
// Logic: little: it can be a form, and it can have a picture above its content.
// Exports:
// - `Card`: for the registration and import pages, the load error and the
//   skeletons.
// - `CardPicture`: the box every such picture sits in, also used by NotFound.

import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils.ts";

// The one card (ADR 0086, decision 16; g7): the content's width on a phone,
// 400 px at most and centered on a desktop, padding 16, children 12 px apart.
// A picture heads it, 32 px from the top and 28 px above the heading. Pass
// `as="form"` for a card that is a form.
export function Card({
  children,
  picture,
  as = "div",
  className,
  ...props
}: {
  children: ReactNode;
  picture?: { src: string; alt: string };
  as?: "div" | "form";
} & ComponentProps<"form">) {
  // The props are a form's; a div takes the same ones that matter (className, ids).
  const Tag = as as "form";
  return (
    <Tag
      {...(as === "form" ? { noValidate: true } : { "data-card": "" })}
      className={cn(
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        "mx-auto flex w-full max-w-100 flex-col gap-3 rounded-surface bg-card p-4 text-card-foreground",
        className,
      )}
      {...props}
    >
      {picture && <CardPicture {...picture} className="mt-4 mb-4" />}
      {children}
    </Tag>
  );
}

// A picture in the same 208 x 144 box whatever its shape, so a wide drawing
// and a tall one take the same room.
export function CardPicture({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <img
      src={src}
      alt={alt}
      // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
      className={cn("mx-auto h-36 w-52 object-contain", className)}
    />
  );
}
