import { TriangleAlert } from "lucide-react";
import { useEffect, useRef } from "react";

// A refusal that is not a field's (g2-g10-v2): red border, light red fill, ⚠.
// It takes focus when it mounts, so a screen reader reads it and the Tab key
// continues from it; place it above the action row.
export function FormError({ children }: { children: string }) {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    ref.current?.focus();
  }, []);
  return (
    <p
      ref={ref}
      role="alert"
      tabIndex={-1}
      className="flex items-start gap-2 rounded-control border-2 border-destructive bg-destructive-surface px-3 py-2 text-sm font-semibold text-destructive-text outline-none"
    >
      <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      {children}
    </p>
  );
}
