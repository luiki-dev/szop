# ADR 0088 — Redis, quotas and rate limits

- **Status:** ✅ Accepted
- **Date:** 2026-12-13
- **Refines:** [ADR 0036](0036-scalability-and-isolation.md), decision 8 (Redis counts, with a limiter of Szop's own, not the two libraries' options)
- **Revisits:** [ADR 0041](0041-security-scanners-details.md), decision 16 (the Deny on `rds:ModifyDBInstance` goes, with the action it denied)

Built as one spec, [PH-39 and PH-20](../specs/2026-12-12-PH-39-redis-and-limits.md): its part 1 holds the full decisions, part 4 the log.

## Context

- **Problem:** Better Auth's limiter and the registration route's `Map` count in each process's memory. Measured before the work with two instances behind nginx: 70 guest sign-ins from one address gave 60 [OK] and 10 [Too Many Requests] where 30 are allowed, and after a restart of one instance 20 more got through. The count neither holds across instances nor survives a restart.
- **Problem:** nothing stops a workspace from growing without bound, and nothing tells the user which limit they hit.
- **Problem:** the CI deploy role could create a database or cache of any size, put its own image under a release's tag, and one session could use up the database connections (OP-124, OP-125, OP-126).

## Decisions

| # | Decision | Options considered | Outcome |
|---|---|---|---|
| 1 | Where the counters live | Memory; PostgreSQL; Redis | **Redis**, in the stack beside PostgreSQL in every environment, ElastiCache with one `cache.t4g.micro` node on AWS _(the owner's choice)_. Counts must be atomic and shared by instances, and expire by themselves. |
| 2 | The limiter | The libraries' options (`@fastify/rate-limit`, Better Auth's storage); a limiter of Szop's own | **Szop's own, small, in Lua** (`apps/api/src/limits/`): one script per step so check and count are atomic; a fixed window for the counters, a sliding one for the email cap; Better Auth's own limiter is off _(Claude's call, from the spec's review)_. The libraries' hooks run before the web baseline and see a cloned `Request`, so a 429 would lack the security headers and the mute would not work. |
| 3 | The client | `node-redis`; `ioredis` | **`node-redis`** _(the owner's choice)_: Redis's own client. Scripts go with `EVAL`, so a restarted Redis needs no script cache. |
| 4 | When Redis is down | All open; all closed; split | **Split:** the general 300 requests a minute are not counted and the app works on; login, registration, guest creation and resend answer 503 [Service Unavailable]; `/api/health` names Redis, `/api/live` looks at the process only _(the owner's choice)_. Shopping must not depend on a counter, and guessing passwords must not become free. |
| 5 | The subjects counted | IP address only; also session and email | **IP address, the validated session, and the email address** by its HMAC (prefixed `email:`, so no key equals a cookie signature) _(Claude's call)_. A session cookie counts only with a valid signature and no dot, so a verification link's JWT does not pass as one. |
| 6 | The numbers | — | 10 guests an hour and 10 logins per IP address, 10 failed logins per email in 15 minutes, 3 registrations per email an hour, 150 emails in any 24 hours (under the email service's 200), 300 requests a minute _(the owner's choice, in the spec)_. Quotas: lists per account and items per list, checked by inserting first and then counting under the workspace's row lock.<br>✏️ **Refined by [ADR 0099](0099-passwords-settings-and-cleanup-phase-details.md), decision 7:** the ten wrong passwords are counted together for the login, the change of the password and the deletion of the account, and block for a full 15 minutes. |
| 7 | The user's messages | A toast; a countdown; a box | **Minutes, in the place the user is looking at:** a red box on the form, a box above the add field for the item quota with the typed text kept, a toast for other changes _(the owner's choice, on the approved mockup)_. An import over a quota imports nothing. |
| 8 | The deploy role's bound | A budget action; conditions | **IAM conditions:** one database `szop-demo`, its class, storage and zone; one Redis replication group by name and node type (the number of nodes is not fully bound: `NumCacheClusters` has no condition key). **`rds:ModifyDBInstance` and the four Denys on it are removed,** PH-35's on the managed password included, since the provider calls it on a create only for a non-default CA certificate and on a delete only for deletion protection, which the demo sets neither of _(the owner's choice, A)_. A change to a running demo's database needs a new demo. |
| 9 | The Redis password | Made in `infra/demo`; IAM authentication; made in `infra/base` | **Made in `infra/base`** as an ephemeral write-only value, kept in the Parameter Store and read by the deploy role from that one parameter _(Claude's call, the database's pattern)_. It reaches neither state nor plan; the CI plan skips it (`plan_only`). |
| 10 | The release image | Reuse an image found under the commit's tag; build and push only its own | **`publish` pushes only its own build under the version tag and fails when the tag is taken** _(the owner's choice)_. Accepted: re-running a finished release fails. Residual risk, accepted: the role can still push a tag first, so a taken tag is a failure the owner checks by digest (the runbook says how); a separate repository for demo images was rejected. |
| 11 | Local TLS Redis | Plain only; a second service with TLS and a password | **A separate `redis-tls` service for the production-like check,** like `postgres-tls` _(Claude's proposal, accepted with the spec)_. |
| 12 | Mutation testing | None; one narrow run | **One run on the limiter, subjects, request hook, limits and auth routes:** 93.5%; each of the 20 survivors is equivalent, a text, or an unreachable default (spec, 4.3, item 28). |

## Consequences

- **Redis is a dependency of the API** in every environment: `docker compose up -d` starts it, the E2E and Vitest setup say so when it is missing, and `/api/health` answers 503 without it.
- **The demo costs about $0.018 an hour more** while it runs; `infra/base` must be applied before the first `demo-up`, after importing ElastiCache's service-linked role if the account has it.
- **Counters can exceed their limit around a window's edge:** a fixed window lets up to twice the limit through there, and a late refund adds room to the next window. Accepted for these limits.
- **Anyone can lock someone's login for 15 minutes** with ten wrong passwords, and use up the email cap on purpose; both are in the threat model.
- **The IAM and ElastiCache parts are proved only at `demo-up`:** a missing permission means a fix and another apply of `infra/base` by the owner.
- **Limits are set by `LIMITS`** (JSON); the E2E suite sets its own so no journey meets a limit.
