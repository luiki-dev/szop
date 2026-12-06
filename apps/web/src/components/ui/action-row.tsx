import type { ReactNode } from "react";
import { desktopQuery, useMediaQuery } from "../../shell/use-media-query.ts";

// The buttons of a form or an overlay (ADR 0086, decision 12). Phone: the main
// button, then Cancel, stacked at full width 8 px apart, the side action
// centered below. Desktop: one row at the right, Cancel then the main button,
// the side action at the far left. No divider.
export function ActionRow({
  primary,
  cancel,
  side,
}: {
  primary: ReactNode;
  cancel?: ReactNode;
  side?: ReactNode;
}) {
  const desktop = useMediaQuery(desktopQuery);
  if (desktop) {
    return (
      <div className="flex items-center justify-end gap-2">
        {side && <div className="mr-auto">{side}</div>}
        {cancel}
        {primary}
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 [&>*]:w-full">
      {primary}
      {cancel}
      {side && <div className="flex justify-center">{side}</div>}
    </div>
  );
}
