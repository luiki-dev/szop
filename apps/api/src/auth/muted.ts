// Purpose: lets a sign-up over the per-email limit run as usual but send no
// email, so that the answer gives nothing away.
// Logic: a flag that lives for one request (AsyncLocalStorage).
// Exports: `muted`, set by auth/routes.ts and read by the email callbacks in
// auth.ts.

import { AsyncLocalStorage } from "node:async_hooks";

// Set while Better Auth handles a sign-up that is over its per-email limit:
// the two email callbacks send nothing then (PH-39 spec, 2.4, point 5). Not a
// mark on the Request, since Better Auth hands the callbacks a clone of it.
export const muted = new AsyncLocalStorage<true>();
