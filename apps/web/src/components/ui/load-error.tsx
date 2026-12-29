// Purpose: the card shown when data could not be loaded, with Try again.
// Logic: none.
// Exports: `LoadError`, for the catalog, lists and list pages.

import { t } from "@lingui/core/macro";
import { TriangleAlert } from "lucide-react";
import { Button } from "./button.tsx";
import { Card } from "./card.tsx";

// The card for a page whose data could not be loaded (g10-load-error): a red
// ⚠ and heading, grey text, Try again as the primary button.
export function LoadError({
  title,
  message,
  onRetry,
}: {
  title: string;
  message: string;
  onRetry: () => void;
}) {
  return (
    <Card className="items-center text-center">
      <TriangleAlert
        aria-hidden="true"
        className="size-8 text-destructive-text"
      />
      <h2 className="text-lg font-bold text-destructive-text">{title}</h2>
      <p className="text-muted-foreground">{message}</p>
      <Button onClick={onRetry}>{t`Try again`}</Button>
    </Card>
  );
}
