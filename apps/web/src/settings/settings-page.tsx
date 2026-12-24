// Purpose: the Settings page at /settings.
// Logic: a column of cards: an account's own around the two every visitor has,
// or the guest's data below them; neither while the session loads.
// Exports: `SettingsPage`, for the routes (its own chunk).

import { useSession } from "../shell/use-session.ts";
import { AccountCard } from "./account-card.tsx";
import { DeleteAccount } from "./delete-account.tsx";
import { DeviceCard } from "./device-card.tsx";
import { GuestData } from "./guest-data.tsx";
import { PricesCard } from "./prices-card.tsx";

export function SettingsPage() {
  const { user, loading } = useSession();
  return (
    <div className="flex flex-col gap-3">
      {user && <AccountCard name={user.name} email={user.email} />}
      <PricesCard />
      <DeviceCard />
      {!loading && (user ? <DeleteAccount /> : <GuestData />)}
    </div>
  );
}
