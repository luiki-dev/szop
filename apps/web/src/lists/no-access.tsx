// Purpose: what a list's address shows when the list is not there for me: it
// was deleted, my access ended, or it never was (SHR-3.2).
// Logic: says so and leads to Lists.
// Exports: `NoAccess`, for the list page and the catalog browser.

import { t } from "@lingui/core/macro";
import { Link } from "react-router";
import brokenLink from "@/brand/broken-link.svg";
import { buttonVariants } from "@/components/ui/button.tsx";
import { Card } from "@/components/ui/card.tsx";
import { cn } from "@/lib/utils.ts";

export function NoAccess() {
  return (
    <Card picture={{ src: brokenLink, alt: "" }}>
      <h2 className="text-center text-lg font-bold">
        {t`You no longer have access to this list`}
      </h2>
      <p className="text-center">
        {t`The list was deleted or your access has ended.`}
      </p>
      <Link to="/" className={cn(buttonVariants(), "mt-3")}>
        {t`My lists`}
      </Link>
    </Card>
  );
}
