// Purpose: follow a setting kept in localStorage when another tab changes it.
// Logic: a `storage` event for the setting's key, or with a null key (a
// cleared storage), counts.
// Exports: `followOtherTabs`, for color-scheme.ts and handedness.ts, whose
// tests cover it.

// Returns the unsubscribe.
export function followOtherTabs(
  storageKey: string,
  onChange: () => void,
): () => void {
  const onStorage = ({ key }: StorageEvent) => {
    if (key === null || key === storageKey) onChange();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener("storage", onStorage);
  };
}
