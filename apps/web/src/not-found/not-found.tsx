// Purpose: what shows for a page or a list that does not exist.
// Logic: none: a picture, a message and a link back to the lists.
// Exports: `NotFound`, for the route of unknown addresses and for the list
// page.

import { t } from "@lingui/core/macro";
import { Link } from "react-router";
import trashCan from "@/brand/trash-can.svg";
import { buttonVariants } from "@/components/ui/button.tsx";
import { cn } from "@/lib/utils.ts";
import { CardPicture } from "@/components/ui/card.tsx";

// A page or a list that is not there: the toppled trash can, what is wrong
// and a way back, with no card (ADR 0086, decision 16, option B). The shell's
// h1 (or the list page's) sits above it, and the picture is 32 px under
// the content's top.
export function NotFound({ message }: { message: string }) {
  return (
    <section className="flex flex-col items-center gap-3 pt-8 text-center">
      <CardPicture src={trashCan} alt="" className="mb-4" />
      <h2 className="text-lg font-bold">{t`Nothing here`}</h2>
      <p className="text-muted-foreground">{message}</p>
      <Link
        to="/"
        data-shortcut="back"
        // Stryker disable next-line StringLiteral: Tailwind class names, jsdom applies no CSS
        className={cn(buttonVariants(), "mt-3 w-full max-w-100")}
      >
        {t`Back to lists`}
      </Link>
    </section>
  );
}
