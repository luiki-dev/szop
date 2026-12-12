import { AsyncLocalStorage } from "node:async_hooks";

// Set while Better Auth handles a sign-up that is over its per-email limit:
// the two email callbacks send nothing then (PH-39 spec, 2.4, point 5). Not a
// mark on the Request, since Better Auth hands the callbacks a clone of it.
export const muted = new AsyncLocalStorage<true>();
