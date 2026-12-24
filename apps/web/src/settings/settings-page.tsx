// Purpose: the Settings page at /settings.
// Logic: a column of cards.
// Exports: `SettingsPage`, for the routes (its own chunk).

import { DeviceCard } from "./device-card.tsx";
import { PricesCard } from "./prices-card.tsx";

export function SettingsPage() {
  return (
    <div className="flex flex-col gap-3">
      <PricesCard />
      <DeviceCard />
    </div>
  );
}
