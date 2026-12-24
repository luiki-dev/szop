# Log: Offline state (PH-22)

Sections 4.1 to 4.3 of [the spec](../2026-12-24-PH-22-offline-state.md).

## 4.1 Decided alone

1. **Which openers are off** (the spec's 1.4 point 1): the owner decided only the menu's "Log in" and left the rest to the agent. If wrong, single gates are added or removed; nothing else depends on it.
2. **The check goes to `/api/live`,** the route the load balancer asks: it touches no database and no rate limit, and a working server with a broken database is not a lost connection.
3. **The banner has no `role="status"`,** only `aria-live="polite"`: 11 lookups in the tests find a page's own status by that role, and a live region works without it.
4. **Nothing announces the end of the offline state** to a screen reader: the banner just goes, as it does for the eye. If wrong, one hidden sentence is added.
5. **"Try again" on a load error stays on offline:** it only reads, and the query runs by itself when the connection is back.
6. **No screenshot baselines** (the spec's 1.4 point 7).

## 4.2 Deviations

## 4.3 Findings
