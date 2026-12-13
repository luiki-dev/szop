# Redis, quotas and rate limits (PH-39 + PH-20)

The spec of one implementation for two roadmap phases: Redis joins the stack, and the quotas and rate limits use it. The rules for this file are in [`CLAUDE.md`](CLAUDE.md).

## Contents

- [1. For the owner](#1-for-the-owner)
  - [1.1 Goal](#11-goal)
  - [1.2 Scope](#12-scope)
  - [1.3 Key decisions](#13-key-decisions)
  - [1.4 Refinements against the conversation](#14-refinements-against-the-conversation)
  - [1.5 Acceptance criteria](#15-acceptance-criteria)
  - [1.6 How the owner validates](#16-how-the-owner-validates)
  - [1.7 How it is built, time and risks](#17-how-it-is-built-time-and-risks)
- [2. Design](#2-design)
  - [2.1 Settings](#21-settings)
  - [2.2 The Redis client and health](#22-the-redis-client-and-health)
  - [2.3 The limiter](#23-the-limiter)
  - [2.4 Where each limit applies](#24-where-each-limit-applies)
  - [2.5 Quotas](#25-quotas)
  - [2.6 What the user sees](#26-what-the-user-sees)
  - [2.7 Infrastructure and workflows](#27-infrastructure-and-workflows)
  - [2.8 Tests](#28-tests)
  - [2.9 Living docs](#29-living-docs)
- [3. Plan and progress](#3-plan-and-progress)
  - [3.1 Review Focus](#31-review-focus)
  - [3.2 Rules for every task](#32-rules-for-every-task)
  - [3.3 Tasks](#33-tasks)
- [4. Log](#4-log)

## 1. For the owner

### 1.1 Goal

Redis runs next to PostgreSQL wherever Szop runs, and its first use is counting: a script cannot flood guest creation, registration, login or the API, and the count holds across instances. A workspace cannot outgrow its quotas, and the user is told which limit they hit and what to do. The learning goal is Redis itself: where it plugs in, which problem it solves here, and when not to use it.

### 1.2 Scope

1. **In:**
   1. [PH-39](../roadmap.md#ph-39-redis-in-the-stack) and [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits).
   2. Open points, whole: [OP-124](https://github.com/luiki-dev/szop/issues/357) (nothing bounds what the deploy role can create), [OP-125](https://github.com/luiki-dev/szop/issues/358) (the deploy role can put its own image under a release's tag), [OP-126](https://github.com/luiki-dev/szop/issues/359) (one session can use up the database connections), [OP-128](https://github.com/luiki-dev/szop/issues/368) (the guest limit can fall back to one shared counter), [OP-046](https://github.com/luiki-dev/szop/issues/110) (E2E limits set explicitly), [OP-157](https://github.com/luiki-dev/szop/issues/488) and [OP-160](https://github.com/luiki-dev/szop/issues/495) (two documentation points).
   3. Open points, only their PH-20 part: [OP-033](https://github.com/luiki-dev/szop/issues/116), [OP-047](https://github.com/luiki-dev/szop/issues/111), [OP-053](https://github.com/luiki-dev/szop/issues/26), [OP-055](https://github.com/luiki-dev/szop/issues/109).
   4. The open line of [#377](https://github.com/luiki-dev/szop/issues/377) (the breach check and the email service, called from a task on AWS) is checked at this demo.
2. **Out:** the event bus on Redis (PH-38), password reset (PH-29), quotas for things that do not exist yet (templates, catalog products, categories, units, the archive).

### 1.3 Key decisions

The numbers in brackets are the decisions of the brainstorm, in `.sessions/brainstorm/2026-12-12-ph-39-redis-and-limits/`.

| # | Decision | Why | Rejected |
|---|---|---|---|
| 1 | **When Redis is down**, the general 300 requests a minute stop being counted and the app works on; login, registration, guest creation and resend answer 503 [Service Unavailable] (7, 25). | Shopping must not depend on a counter; guessing passwords without a limit must not be possible. | Everything open; everything closed. |
| 2 | **`/api/health` answers 503 [Service Unavailable] naming Redis** when it is down; `/api/live`, the load balancer's check, looks at the process only (8). | The load balancer must not replace healthy tasks over a Redis outage. | Redis absent from the health check. |
| 3 | **ElastiCache, one `cache.t4g.micro` node**, encrypted, with a password (AUTH token) made in `infra/base` and kept in the Parameter Store (SSM) like the database password; the deploy role may read that one parameter (9). | The same pattern as the database; the demo gets the same password at each start. | The token made in `infra/demo`; IAM authentication. |
| 4 | **The deploy role is bounded by conditions**: only the demo's one database and one Redis node, by name, class and size (10). | Today nothing stops it from creating an expensive database. | A budget action. |
| 5 | **The `publish` job trusts only its own build**: it never reuses an image found under the commit's tag, and fails when the version tag is taken (13). | A taken deploy role could otherwise plant an image that a release adopts. Accepted: re-running a finished release fails. | A separate repository for demo images. |
| 6 | **`node-redis`** as the client (14). | Redis's own client, actively developed. | `ioredis`. |
| 7 | **Email cap: 150 in any 24 hours** (16); **guests: 10 an hour per IP address** (15); **login: also 10 failed tries in 15 minutes per email address** (17). | 150 stays under the email service's 200; the per-address count stops guessing spread over many IP addresses. | A cap per calendar day, which lets twice as many through around midnight. |
| 8 | **An import over a quota imports nothing** and keeps the guest's data (18). | Half an import is hard to undo. | Importing as much as fits. |
| 9 | **The messages** are those of the [approved mockup](2026-12-12-PH-39-redis-and-limits/mockups/limit-messages.html) ([artifact](https://claude.ai/artifact/AtNWaCxxEsczic4UsZv7tz)): when to try again is said in minutes (19); a quota is mentioned only when adding is tried, in a red box above the add field, and the typed text stays (20, 22, 23, 24). | The user learns what to do, in the place they are looking at. | A toast for the item quota; a live countdown. |
| 10 | **Before and after, measured**: today's two instances let through twice the limit; afterwards exactly the limit, as a permanent test. "Redis: when yes, when no" goes into the [stack overview](../architecture/stack-overview.md) (12). | The learning goal. | A load test. |
| 11 | **OP-160 is a written rule**: a migration applied anywhere is never rewritten (11). | Cheap, and the case is rare. | An automatic check. |

### 1.4 Refinements against the conversation

Not decided in the brainstorm; Claude's proposals, approved with part 1 or changed.

1. **One limiter of our own instead of two libraries' limiters.** The conversation and [ADR 0036](../decisions/0036-scalability-and-isolation.md), decision 8, assumed `@fastify/rate-limit` for the API and Better Auth's limiter for login, both counting in Redis. Neither fits: Better Auth's can only allow or refuse, so it can neither answer 503 [Service Unavailable] nor count per email address; the other would still need our own store for `node-redis`. One small atomic script serves every limit, with one error shape. The only new runtime dependency is `redis`. The cost: about 100 lines that are ours to maintain.
2. **`/api/live` and `/api/health` are not limited,** or the load balancer's and the watch script's checks would use up a shared counter.
3. **What counts as a try.** Every login try counts for the IP address; only a wrong password counts for the email address. A registration refused for its content (a weak or leaked password) and a failed guest creation are not counted, so a user fixing their password does not lock themselves out.
4. **Over the per-email limit, a registration still counts, only without an email.** The app answers as usual and the newest registration replaces the pending one, as today ([ACC-2.9](../requirements/ACC-accounts-and-guest-mode.md#acc-2)); the link sent earlier stops working, and "send the link again" gives a working one. Keeping the older registration instead would let a stranger who registered the address first have it confirmed with their password.
5. **The values live in the code, with one optional setting `LIMITS`** that overrides any of them without a code change. Every other setting stays required; 14 more required ones would be noise.
6. **One text not on the mockup:** a new guest's first list while Redis is down says "Not saved. Try again in a few minutes."
7. **Four criteria reworded and one added.** They were shown in the conversation and not answered one by one, so approving part 1 approves them:
   1. [LIM-3.1](../requirements/LIM-limits.md#lim-3): drops "archived ones included" (there is no archive yet) and adds that the typed text stays.
   2. [LIM-4.6](../requirements/LIM-limits.md#lim-4): "a daily number" becomes 150 in any 24 hours.
   3. [LIM-4.8](../requirements/LIM-limits.md#lim-4): the app says **when** to try again.
   4. [ACC-4.5](../requirements/ACC-accounts-and-guest-mode.md#acc-4): adds that the guest's data is kept.
   5. [LIM-4.11](../requirements/LIM-limits.md#lim-4), new: row 1 of the table above.

### 1.5 Acceptance criteria

1. **Whole:** [LIM-1.7](../requirements/LIM-limits.md#lim-1); [LIM-3.1, LIM-3.2](../requirements/LIM-limits.md#lim-3); [LIM-4.1, 4.2, 4.3, 4.5, 4.6, 4.7, 4.8, 4.10, 4.11](../requirements/LIM-limits.md#lim-4); [ACC-4.5](../requirements/ACC-accounts-and-guest-mode.md#acc-4).
2. **In part:** [LIM-1.1](../requirements/LIM-limits.md#lim-1) (no archive yet), [LIM-1.2](../requirements/LIM-limits.md#lim-1) (no templates), [LIM-1.8](../requirements/LIM-limits.md#lim-1) (the import only); [LIM-4.4, LIM-4.9](../requirements/LIM-limits.md#lim-4) (no password reset).
3. **Outside the requirements:**
   1. `/api/health` reports Redis, up or down, and the app starts while Redis is down.
   2. The deploy role is refused a database or Redis node bigger than the demo's.
   3. A release never carries an image its own run did not build.
   4. 300 requests at once from one session cause no server error, or the measured result is filed as an issue.

### 1.6 How the owner validates

1. **Local, about 10 minutes** (`docker compose up -d`, `pnpm dev`):
   1. Add the new `REDIS_*` lines from `apps/api/.env.example` to your `apps/api/.env`, if the build did not (it is outside git). Type a wrong password 11 times: the red box says in how many minutes to try again.
   2. Start the API with `LIMITS='{"lists":2,"itemsPerList":3}'`, then try a third list and a fourth item: the red box is there and the text stays.
   3. `docker compose stop redis`: lists still work, login says it isn't working right now, `/api/health` names Redis. Start it again: login works without restarting the app.
2. **AWS, about an hour, mostly waiting; about $0.02 an hour more than today's demo:**
   1. Before `demo-up`: apply `infra/base` from the branch. It adds the token, the permissions and ElastiCache's service role.
   2. Press `demo-up` on the branch; `/api/health` reports Redis up.
   3. Register an account: the email arrives, and a leaked password is refused ([#377](https://github.com/luiki-dev/szop/issues/377)).
   4. Press `demo-down`: it finishes with nothing left over.
   5. After the merge: apply `infra/base` from `main`.
3. **To read, if wanted:** "Redis: when yes, when no" in the [stack overview](../architecture/stack-overview.md), with the before and after numbers.

Checked by hand: [LIM-3.1](../requirements/LIM-limits.md#lim-3), [LIM-4.8](../requirements/LIM-limits.md#lim-4), [LIM-4.11](../requirements/LIM-limits.md#lim-4) (local).

### 1.7 How it is built, time and risks

1. **Method and models.** Opus 5.5 coordinates. Subagents on Sonnet 5.5 build the API and web tasks. Opus 5.5 subagents build the IAM and token task and the limiter's core: a mistake there is a security hole that tests may not show. Haiku 5.5 does the two small documentation points. Native: the two measurements, the living docs and the mutation run, which need the whole picture. The whole-branch review runs on Opus 5.5.
2. **Review level: `critical`**, because the work touches secrets, IAM and login.
3. **Mutation testing: yes,** one narrow run on the limiter and quota files: an off-by-one there is easy to miss.
4. **Approved with this part, so not stops in the build:** the ElastiCache resources and their security group, the token, the IAM changes of 1.3 rows 3 and 4, ElastiCache's service-linked role, the dependency `redis`. Anything else on the [stops' list](CLAUDE.md#stops) still stops.
5. **Time:** 16 tasks, 4 to 6 five-hour windows, over 2026-12-12 and 13. If it runs late, it continues after the window resets; nothing is cut without asking.
6. **Weekly limit:** 🟢 on track (9% used on 2026-12-12); this work takes about 30 to 40%.
7. **Risks:**
   1. The ElastiCache and IAM parts are proved only at `demo-up`. A missing permission means a fix and another apply of `infra/base` by the owner.
   2. Ten wrong passwords lock anyone's login for 15 minutes, also when a stranger types them, and the stranger can repeat it. Accepted, and written into the threat model.
   3. The email cap can be used up on purpose: one IP address can cause about 10 emails an hour, so several can reach 150 in a few hours, and then nobody can confirm an account until it frees up. The user is not told, because the criteria say the answer stays as usual. Without the cap the email service would refuse at 200 anyway. Accepted, and written into the threat model.
   4. People behind one IP address share its 10 logins and 10 guests, as the criteria say.
   5. The deploy role's bound has one gap: AWS offers no condition for the size a database may grow to by itself.
   6. Growth: the limits touch many existing tests, and about 23 files build the app.
8. **Lenses.** Does it need building: yes, the libraries cover only part (1.4, point 1). Cost: $0.018 an hour while the demo runs, nothing otherwise. Data migration: none, the schema does not change. Future debt: a fixed window lets up to twice the limit through around its edge, which is fine for these limits; the email cap uses a sliding window instead.

## 2. Design

### 2.1 Settings

| Variable | Value |
|---|---|
| `REDIS_HOST`, `REDIS_PORT` | required |
| `REDIS_TLS` | required: `none` (local) or `verify-full` (AWS; Node's own certificate authorities cover ElastiCache) |
| `REDIS_PASSWORD` | the AUTH token; required with `verify-full`, optional otherwise, never logged |
| `REDIS_KEY_PREFIX` | required, such as `szop:`; keeps tests, E2E and the scale check apart |
| `LIMITS` | optional JSON, merged over the defaults; strict, so an unknown name or a value below 1 stops the start |

`Config` gains `redis: RedisSettings` and `limits: Limits` (`apps/api/src/limits/limits.ts`):

```ts
export interface RateLimit { max: number; seconds: number }
export interface Limits {
  guestsPerIp: RateLimit;            // 10 / 3600
  registrationsPerIp: RateLimit;     // 5 / 3600
  registrationsPerEmail: RateLimit;  // 3 / 3600
  resendsPerIp: RateLimit;           // 5 / 3600
  resendsPerEmail: RateLimit;        // 3 / 3600
  loginsPerIp: RateLimit;            // 10 / 900
  loginFailuresPerEmail: RateLimit;  // 10 / 900
  requests: RateLimit;               // 300 / 60
  emails: RateLimit;                 // 150 / 86400
  lists: number;                     // 200
  itemsPerList: number;              // 500
}
export type CounterName = Exclude<keyof Limits, "lists" | "itemsPerList" | "emails">;
```

An override replaces a whole entry: `{"requests":{"max":5,"seconds":60}}`.

### 2.2 The Redis client and health

1. `apps/api/src/redis/redis.ts`: `createRedis(settings: RedisSettings, log): Redis`, a `node-redis` client with `disableOfflineQueue: true`, `connectTimeout` 2000 ms, `socketTimeout` 5000 ms with `pingInterval` 2000 ms (check that an idle connection survives), reconnecting without end at up to 2 s, and an `error` listener that logs only a change of state.
2. Every call is raced against 500 ms (`withDeadline`), so a Redis that accepts the connection and never answers counts as down.
3. `server.ts` starts connecting without waiting for it, so the app starts with Redis down; it closes the client at shutdown and after a failed start. `buildApp` takes `redis` as a required dependency.
4. `healthSchema`: both variants gain `redis: { status: "up" | "down" }`; the `ok` variant needs both up; in the `error` variant `database` is either of its two shapes. 503 [Service Unavailable] if either is down. The check is a `PING`.

### 2.3 The limiter

`apps/api/src/limits/limiter.ts`:

```ts
export interface RateLimiter {
  // 0: allowed and counted. Otherwise the milliseconds until the next try; a refused try is not counted.
  consume(name: CounterName, subject: string): Promise<number>;
  refund(name: CounterName, subject: string): Promise<void>;
  // false: the cap is reached.
  takeEmail(): Promise<boolean>;
}
export function createRateLimiter(redis: Redis, options: { limits: Limits; prefix: string }): RateLimiter;
```

Three Lua scripts, each atomic:

1. `consume`: `n = GET key or 0`; `n >= max` → return `PTTL`; else `INCR`, and when the result is 1 `PEXPIRE`; return 0. The window starts at the first request.
2. `refund`: `DECR` only when the key exists, so a refund after the window's end leaves no key without an expiry.
3. `takeEmail`: a sorted set by Redis's `TIME`: `ZREMRANGEBYSCORE` what is older than the window, `ZCARD >= max` → 0, else `ZADD` with a unique member, `PEXPIRE`, 1.

**Subjects** (`apps/api/src/limits/subjects.ts`):

1. `ipSubject(ip)`: IPv4 as it is, an IPv4-mapped IPv6 address as its IPv4, IPv6 as its /64.
2. `emailSubject(secret, email)`: HMAC-SHA-256 of the trimmed, lower-cased address, so Redis holds no addresses.
3. `sessionSubject(secret, cookieHeader)`: for a session cookie (either name, see `auth.ts`) whose signature is valid, a SHA-256 of the token; otherwise `null`. Better Auth signs `token.signature` with HMAC-SHA-256 in base64, URL-encoded in the cookie; compare with `timingSafeEqual`. No database read.

### 2.4 Where each limit applies

| Where | Counter | Over the limit | Given back |
|---|---|---|---|
| Every `/api/*` request but `/api/live` and `/api/health`: an `onRequest` hook in a `fastify-plugin` plugin registered after `jsonOnly`, before any session read (a bare `app.addHook` in `buildApp` would run before the web baseline, so a 429 would miss the security headers) | `requests`, by session or else by IP | 429 | never |
| `POST /api/auth/sign-in/anonymous` | `guestsPerIp` | 429 | when the answer is not 200 [OK] |
| `POST /api/auth/sign-in/email` | `loginsPerIp` | 429 | never |
| | `loginFailuresPerEmail`, taken before the password check, so parallel tries cannot pass | 429, the same for known and unknown addresses | unless the answer is 401 [Unauthorized] |
| `POST /api/auth/sign-up/email` | `registrationsPerIp` | 429 | when the answer is 400 or 422 |
| | `registrationsPerEmail` | answers as usual, **muted** | when the answer is 400 or 422 |
| `POST /api/registration/resend` | `resendsPerIp` | 429 | never |
| | `resendsPerEmail` | 204 [No Content] without calling Better Auth | never |
| Every email | `emails` | not sent; the log names the kind, never the address | never |

1. **429 [Too Many Requests]:** code `too_many_requests`, `Retry-After` in seconds, rounded up. Message: "Too many tries. Try again in 12 minutes." (rounded up, at least 1, "1 minute" in the singular); for `requests` "Too many changes at once. Try again in a minute."
2. **Redis failing:** the `requests` hook lets the request through; the other counters answer 503 [Service Unavailable], code `service_unavailable`, message "This isn't working right now. Try again in a few minutes." A failed refund is logged and changes nothing.
3. **When the second counter refuses**, the first one stays counted.
4. **The email is read from the parsed body.** When it is not a string, the per-email counter is skipped and Better Auth answers its own 400 [Bad Request].
5. **Muted sign-up:** `apps/api/src/auth/muted.ts` exports `muted = new AsyncLocalStorage<true>()`. `authRoutes` runs the handler inside `muted.run(true, …)`, and `onExistingUserSignUp` and `sendVerificationEmail` send nothing when `muted.getStore()` is set. `signUpBefore` stays as it is. Not a mark on the `Request`: Better Auth hands these two callbacks a clone (`safeCloneRequest`), so an identity check would silently never match.
6. **The email cap** is `cappedSender` around the `EmailSender`. Over the cap, and when Redis fails, `send` rejects with an error named `EmailCapReached` or Redis's own, and `sendInBackground` logs it with the kind, as it logs every failure; the answer does not change.
7. **Any other request over the general limit**, such as opening a page, shows the screen's present load error. Redis's counters may be lost on a restart or a new demo; the email service's own quota is then the last guard.
8. **Better Auth's own limiter is off** (`rateLimit: { enabled: false }`), and the `Map` in `registration/routes.ts` goes. This closes OP-128: `request.ip` always exists.

### 2.5 Quotas

`apps/api/src/limits/quotas.ts`:

```ts
export class QuotaExceeded extends Error {}  // its message is the user's text
// message gets the count after the insert
export async function checkListQuota(tx, workspaceId: string, max: number, message?: (count: number) => string): Promise<void>;
export async function checkItemQuota(tx, list: { workspaceId: string; id: string }, max: number, message?: string): Promise<void>;
```

1. **Insert first, then check, in one transaction:** lock the parent row with `.for("no key update")`, count, and throw when the count is over the maximum, which rolls everything back. Two inserts at once queue on the lock, and the second counts the first's row. Not `for("update")`: both inserts already hold a key-share lock on the parent through the foreign key, and a full lock would deadlock them.
2. **Check only when a row was created:** a retry with an ID that exists answers as today, also at the limit.
3. `POST /lists` checks in its present transaction; `POST /lists/:listId/items` gains one, and a `null` from `insertItem` (the list is gone) skips the check and answers as today. Every item counts, the ones in the haul too. Restoring an item (undo) is the same request, so the same rule.
4. `POST /import` checks after `insertCopies` and before `deleteUser`: the lists, then each imported list's items.
5. `errorHandler` answers `QuotaExceeded` with 409 [Conflict] and the code `quota_exceeded`.
6. **Messages:** "You've reached the limit of 200 lists. Delete some to make room."; "You've reached the limit of 500 items on this list. Delete some to make room."; import: "Nothing was imported. Your account has 199 lists and the limit is 200. Untick some lists here, or delete some from your account first." (the count after the insert less the lists imported; "1 list" in the singular). An imported list over the items quota, possible only when the limit was lowered: "Nothing was imported. “Groceries” has more than 500 items, the limit for a list. Untick it here." (the list's own name). The numbers come from `Limits`.

### 2.6 What the user sees

The [mockup](2026-12-12-PH-39-redis-and-limits/mockups/limit-messages.html) rules the look. `S` is the server's message, shown as it is.

| Screen | 429 | 503 | 409 |
|---|---|---|---|
| Log in | `S` | "Logging in isn't working right now. Try again in a few minutes." | — |
| Register | `S` | "Creating an account isn't working right now. Try again in a few minutes." | — |
| Resend, and "send again" on the login and sent pages | `S` | "The link wasn't sent. Try again in a few minutes." | — |
| New list, red box under the name field | `S` | "Not saved. Try again in a few minutes." | `S` |
| Add an item, red box above the add field | toast | — | `S` |
| Any other change to an item | toast | — | toast |
| Import | `S` | — | `S` |

1. **Toast:** "Milk wasn't saved. " followed by `S`; other failures keep today's text.
2. **Resend** leaves its page only on success or on a failure other than 429 and 503, as today, since those two say nothing about the address.
3. **The item box** stays until the name changes or an item is added. The refused name comes back into the field only if the field is empty. Focus stays in the field; the box is announced (`role="alert"`) and tied to the field with `aria-describedby`. When the bar is gone by then, the toast says it.
4. **The new list's other errors** move into the same red box (today red text on the gray page, 4.2:1 against the 4.5:1 of [NFR-2.2](../requirements/NFR-non-functional-requirements.md#nfr-2)).

### 2.7 Infrastructure and workflows

1. **`infra/base`:**
   1. `/szop/redis-auth-token`, made like the database password (`ephemeral "random_password"`, 64 characters, no specials, `value_wo`).
   2. The execution role may read it (added to `ReadAppSecrets`, or the task does not start); the deploy role gets `ssm:GetParameter` on that one parameter, the first value it may read, because ElastiCache, unlike the database, takes its password from Terraform.
   3. A new policy `szop-ci-deploy-demo-redis`: create, modify, delete, describe and tag the replication group, the subnet group and what they need, in the demo's region, with the project's tags, the replication group by the demo's name in its ARN, so only one can exist. Creating requires `elasticache:CacheNodeType` = `cache.t4g.micro`, `TransitEncryptionEnabled` and `AuthTokenEnabled` true, `NumNodeGroups` 1, and `ReplicasPerNodeGroup` 0 when AWS fills the key in (4.3, item 41). A Deny covers modifying to another node type and changing the number of shards or replicas.
   4. The database: `CreateInstance` names the demo's instance instead of `db:*`, and creating requires `rds:DatabaseClass` = `db.t4g.micro`, `rds:MultiAz` false and `rds:StorageSize` ≤ 20; a Deny covers modifying beyond any of them. Pattern: `DenyUnmanagedMasterPassword`, with `…IfExists` where a modify may leave the key out.
   5. `aws_iam_service_linked_role` for `elasticache.amazonaws.com`. If the account has it already, the owner imports it; say so in the runbook.
   6. The plan role needs nothing new: `ReadOnlyAccess` covers ElastiCache, and its deny on parameter values stays.
2. **`infra/demo`:**
   1. `redis.tf`: a security group `szop-demo-redis` (6379 from the tasks only), a subnet group on the database's private subnets, an `aws_elasticache_replication_group` (`engine = "redis"`, 7.1, one node, no failover, both encryptions on, no snapshots, `auth_token_wo`).
   2. The tasks' egress to 6379; `REDIS_*` in the app container, the password through `secrets`.
   3. The token is read with `ephemeral "aws_ssm_parameter"`, so it reaches neither the plan nor the state, `count = var.plan_only ? 0 : 1`. `plan_only` (default `false`) is `true` in CI's plan, whose role may not read parameters. With it, `auth_token_wo_version` is null too: the provider requires the two together.
3. **`demo-down`:** the leftovers check learns the ElastiCache ARN types the demo creates (the replication group, its cluster, the subnet group), which it would report as "type not checked". Each is asked with its own `describe` call; a `NotFound` answer means it is gone.
4. **`release-please.yml`, `publish`:** the version tag exists → the job fails with a message. Otherwise it downloads this run's build and pushes it under the version tag only: the push loop over both tags goes, and so do the reuse in "Look for the commit's image" and the step "Tag the commit's image"; the summary names the version only. Tags are immutable, so nothing can replace it afterwards.
5. **`compose.yaml`:** `redis:7.2-alpine`, the closest official image to ElastiCache's 7.1, pinned like the others, on `127.0.0.1:6379` and the default network, with a healthcheck, in `depends_on` of every app service outside prodlike. `app-a` and `app-b` share the prefix `szop-scale:`.
6. **`redis-tls` in the prodlike profile**, like `postgres-tls`, so the first connection with TLS and a password is not the one at `demo-up`: the same image, TLS only (the plain port off), a password, the prodlike network only, no published port, a certificate for `redis-tls` from the script's throwaway authority. `app-prodlike` waits for it and gets `REDIS_HOST=redis-tls`, `REDIS_TLS=verify-full`, `REDIS_PASSWORD` and `NODE_EXTRA_CA_CERTS=/certs/ca.pem`, so the app needs no setting of its own for the authority. `scripts/check-prodlike.sh` makes the certificate, names the service in `services` and checks what 2.8, point 6 says. It does not cover IAM, the security groups, the Parameter Store or ElastiCache 7.1 against 7.2: `demo-up` does.

### 2.8 Tests

1. **Real Redis, no mock**, as with PostgreSQL. `testConfig()` gives each app a random `REDIS_KEY_PREFIX`, so tests cannot meet each other's counters; `global-setup.ts` fails with "Cannot reach Redis at … Start it with `docker compose up -d`."
2. **Redis down** is a client pointed at a closed port; **Redis hung** is a TCP server that accepts and never answers.
3. **Helpers** hand out IP addresses from a counter instead of a random last byte.
4. **E2E** sets `LIMITS` explicitly in `start-server.ts` (OP-046) and a prefix unique to the run.
5. **`check:scale`** proves [LIM-4.10](../requirements/LIM-limits.md#lim-4) on two instances.
6. **`check:prodlike`** proves that `/api/health` reports Redis up over TLS with the password, and that `redis-tls` refuses a connection without TLS and one without the password.

### 2.9 Living docs

`architecture.md`, `stack-overview.md` (with "Redis: when yes, when no"), `threat-model.md`, `aws-resources.md`, `visual-design.md` (the box above the add field), `demo-environment.md`, `testing.md`, `setup.md`, `ci-cd.md`, `scripts.md`, `tools/redis.md` (new), `tools/better-auth.md`, `tools/docker-compose.md`, the glossary, the requirements. The ADR comes from `/finish-phase` and notes the change to [ADR 0036](../decisions/0036-scalability-and-isolation.md), decision 8.

## 3. Plan and progress

✅ Part 1 approved by the owner on 2026-12-12, together with the `redis-tls` service in the prodlike profile (2.7, point 5).

### 3.1 Review Focus

Failures most likely to bite a user that the tasks' plain tests would miss; each has its test in the task named.

1. Redis accepts the connection and never answers: requests must not hang (Task 3, Task 7).
2. Twenty parallel logins with a wrong password: exactly 10 reach the password check (Task 8).
3. Two inserts at once, one below the quota: exactly one succeeds and neither deadlocks (Task 10).
4. A forged, cut or doubled session cookie: counted by IP, never a 500 [Internal Server Error] (Task 6, Task 7).
5. A fourth registration of a pending address: its password is the one that counts, no earlier password can be confirmed, and a resend gives a working link (Task 9).

### 3.2 Rules for every task

1. An implementer reads [`CLAUDE.md`](CLAUDE.md) and parts 2 and 3 of this spec first, and runs `graphify query` before exploring code.
2. Every step list below ends with the same two steps, not repeated: the touched package's `typecheck`, `lint` and tests pass; commit and push, with the boxes ticked and part 4 updated.
3. Test names start with the criterion's ID where one applies.

### 3.3 Tasks

### Task 1: Two documentation points

- **Files:** Modify `docs/development/phase-walkthrough.md`, `docs/development/tools/drizzle.md`.
- **Interfaces:** none.
- **Steps:**
  - [x] OP-157: delete the row "Owner presses `mutation`" from the walkthrough; `grep -n "mutation" docs/development/phase-walkthrough.md` names no workflow.
  - [x] OP-160: under the migrations section of `drizzle.md`, the rule: a migration applied to any database, a local one included, is never edited or regenerated; a change is a new migration; say why (the recorded hash no longer matches) and how to recover a local database.
- **Method and model:** subagent, Haiku 5.5.

### Task 2: The "before" measurement

- **Files:** none kept; the numbers go into part 4.
- **Interfaces:** produces the "before" numbers for Task 15.
- **Steps:**
  - [x] On today's code, start the scale profile as `scripts/check-scale.sh` does and send 70 `POST /api/auth/sign-in/anonymous` through `http://127.0.0.1:8081` with the app's origin. Count the 200s and 429s; expected about 60 allowed against a limit of 30.
  - [x] Restart `app-a`, send 40 more and count: a restart forgets the counter.
  - [x] Write both results into part 4; remove the containers and the `szop_scale` database.
- **Method and model:** native; a few commands whose result only the coordinator needs.

### Task 3: Redis in compose, the configuration, the client and health

- **Files:** Create `apps/api/src/redis/redis.ts`, `apps/api/src/redis/redis.test.ts`. Modify `compose.yaml`, `apps/api/.env.example`, `apps/api/package.json`, `apps/api/src/{config,config.test,app,server}.ts`, `apps/api/src/health/routes.ts`, `apps/api/src/health/routes.test.ts`, `apps/api/src/test/{config,global-setup}.ts`, `packages/shared/src/health.ts`, `e2e/start-server.ts`, `scripts/check-{scale,prodlike,image}.sh` where they start services, every caller of `buildApp` (about 23 files; give them one test helper for the client, closed with the app), and the web's health fixtures. The local `apps/api/.env`, outside git, gets the new lines too, or `pnpm dev` and the E2E server do not start.
- **Interfaces:** produces `RedisSettings { host; port; tls: "none" | "verify-full"; password?; keyPrefix }`, `type Redis`, `createRedis(settings, log): Redis`, `withDeadline<T>(call: Promise<T>, ms = 500): Promise<T>`, `AppDeps.redis: Redis`, and `Health` with `redis.status`.
- **Steps:**
  - [x] `config.test.ts`: the `REDIS_*` variables are read; `verify-full` without a password fails naming `REDIS_PASSWORD`; an error never prints the password. Fails, then code, then passes.
  - [x] Add the compose service; `docker compose up -d --wait` is healthy.
  - [x] `redis.test.ts`: a `PING` answers; on a closed port a command rejects at once instead of queueing; on a server that never answers it rejects within 1 s; a connection idle for 6 s still answers. Fails, then code, then passes.
  - [x] `health/routes.test.ts`: both up → 200 with `redis: {status: "up"}`; Redis down → 503 with the database still `up` and its schema version; Redis hung → 503 within 1 s; `/api/live` → 200 in each case. Fails, then code, then passes.
  - [x] A test that the app starts with Redis down and reports it up once it comes; `server.ts` closes the client at shutdown.
  - [x] `redis-tls` as in 2.7, point 6, and its checks in `scripts/check-prodlike.sh` (2.8, point 6). Prove that the refusal checks can fail: run them once against a Redis that accepts both.
  - [x] `pnpm check:scale` and `pnpm check:prodlike` pass.
- **Method and model:** subagent, Sonnet 5.5.

### Task 4: `infra/base`, the token and the permissions

- **Files:** Modify `infra/base/{secrets,app_roles,ci_roles,outputs}.tf` and whichever file holds the plan role's permissions; `docs/operations/demo-environment.md` (the service role's import).
- **Interfaces:** produces the parameter `/szop/redis-auth-token` and the policy `szop-ci-deploy-demo-redis`.
- **Steps:**
  - [x] Check the action and condition key names of 2.7 against AWS's service authorization reference or the Terraform provider's docs; a key that does not exist for an action goes into part 4 with its replacement.
  - [x] Write 2.7, point 1. `pnpm check:infra` passes; each policy stays under 6,144 characters and the role under 10 policies.
  - [x] With the profile `claude-readonly`, when it has a login, run `aws iam simulate-custom-policy` on the new documents: a `db.t4g.micro` with 20 GB allowed, `db.m7g.large` denied, 100 GB denied, a modify that names no class allowed, `cache.t4g.micro` allowed, `cache.r7g.large` denied. Without a login or the permission, write it into part 4 as unchecked.
- **Method and model:** subagent, Opus 5.5: IAM, where a mistake is a security hole.

### Task 5: `infra/demo` and the workflows around it

- **Files:** Create `infra/demo/redis.tf`. Modify `infra/demo/{locals,service,variables,outputs}.tf`, `.github/workflows/ci.yml` (the demo plan's `-var plan_only=true`), `.github/workflows/demo-down.yml`.
- **Interfaces:** consumes the names of Task 4 and the variables of Task 3.
- **Steps:**
  - [x] Write 2.7, points 2 and 3. The `REDIS_*` names in `service.tf` equal those in `config.ts`.
  - [x] `pnpm check:infra` and `pnpm check:workflows` pass.
  - [x] After the push, CI's plan of both modules passes and shows the replication group with one node and both encryptions.
- **Method and model:** subagent, Sonnet 5.5.

### Task 6: The limiter's core

- **Files:** Create `apps/api/src/limits/{limits,limiter,subjects}.ts` and their `.test.ts`. Modify `apps/api/src/{config,config.test}.ts`, `apps/api/.env.example`, `apps/api/src/test/{config,auth,registration}.ts`, `e2e/start-server.ts`.
- **Interfaces:** produces `Limits`, `RateLimiter`, `createRateLimiter`, `ipSubject`, `emailSubject` and `sessionSubject` as in 2.1 and 2.3; `testConfig` accepts `limits: Partial<Limits>`.
- **Steps:**
  - [x] `limits.test.ts`: the defaults equal 2.1; an override replaces one entry and leaves the rest; an unknown name, a `max` of 0 and broken JSON each stop the start naming `LIMITS`. Fails, code, passes.
  - [x] `limiter.test.ts`, with short windows: `max` tries give 0 and the next gives a wait between 1 ms and the window; a refused try does not extend the wait; after the window 0 again; 50 parallel calls at `max` 10 → exactly 10 zeros; two limiters on two clients share the count; a refund makes room for one; a refund after the window leaves no key; every key has an expiry. Fails, code, passes.
  - [x] `takeEmail`: `max` times true, then false; true again when the **first** email leaves the window, not when all do. Fails, code, passes.
  - [x] `subjects.test.ts`: `::ffff:192.0.2.1` equals `192.0.2.1`; `2001:db8:1:2::1` equals `2001:db8:1:2:ffff::9` and differs from `2001:db8:1:3::1`; the compressed and full spellings are equal; `" A@X.pl"` equals `"a@x.pl"`; the result contains no address. `sessionSubject` accepts a cookie from a real sign-in under both names; a changed signature, no signature, an empty value and broken URL encoding give `null`. Fails, code, passes.
  - [x] Give the E2E server explicit `LIMITS`, every rate limit at 10,000, `lists` 200 and `itemsPerList` 50 (so Task 12's journey can fill a list), and fix the comments in `e2e/support/test.ts` and `e2e/start-server.ts`.
- **Method and model:** subagent, Opus 5.5: every other limit rests on it, and its races are hard to see in review.

### Task 7: The general limit

- **Files:** Create `apps/api/src/limits/request-limit.ts`, `request-limit.test.ts`, `refuse.ts`. Modify `apps/api/src/app.ts`, `packages/shared/src/api-error.ts` (the codes listed).
- **Interfaces:** consumes Task 6. Produces `refuseTooMany(reply, waitMs, message?)`, which sets `Retry-After` and sends the 429, and `waitText(waitMs): string`.
- **Steps:**
  - [x] `waitText`: 1 ms → "1 minute", 60,000 → "1 minute", 60,001 → "2 minutes", 720,000 → "12 minutes". Fails, code, passes.
  - [x] LIM-4.5 at `max` 3: the fourth request of a session → 429 with the code, the message and a `Retry-After` from 1 to 60; another session on the same IP passes; requests without a session share the IP's counter, and so do forged cookies. Fails, code, passes.
  - [x] A 429 carries the security headers, and a cross-site request is refused as today without being counted.
  - [x] OP-126: a refused request makes no database query (a counting `db`). `/api/live` and `/api/health` are never refused. An unknown `/api/` path is counted; `/lists`, a page, is not.
  - [x] LIM-4.11: with Redis down, and with Redis hung, `GET /api/lists` answers 200 within 1 s, and 20 requests log one warning.
- **Method and model:** subagent, Sonnet 5.5.

### Task 8: Guest and login limits

- **Files:** Modify `apps/api/src/auth/{auth,routes}.ts`, `apps/api/src/app.ts`, `apps/api/src/auth/{routes,sign-in}.test.ts`.
- **Interfaces:** consumes Tasks 6 and 7. `authRoutes` gains `limiter: RateLimiter` and `secret: string`. Produces `refuseUnavailable(reply)` in `refuse.ts`.
- **Steps:**
  - [x] LIM-4.1: the 11th guest from one IP → 429 "Too many tries. Try again in 60 minutes."; another IP passes; LIM-4.7: two addresses of one /64 share the count. The old test of 30 goes. Fails, code (Better Auth's limiter off), passes.
  - [x] LIM-4.3 per IP: 10 logins, right or wrong, then 429, also with the right password.
  - [x] LIM-4.3 per email, each try from a new IP: 10 wrong passwords, then 429 for the right one too; an address with no account behaves the same; 9 wrong, one right, then one more wrong is still answered 401 [Unauthorized]; the address in other letter case shares the count.
  - [x] 20 parallel wrong logins from 20 IPs: the counting password hasher is called exactly 10 times.
  - [x] LIM-4.11: with Redis down both endpoints answer 503 `service_unavailable`; `get-session` and `sign-out` work.
- **Method and model:** subagent, Sonnet 5.5.

### Task 9: Registration and resend limits, the email cap

- **Files:** Create `apps/api/src/email/capped.ts`, `capped.test.ts`, `apps/api/src/auth/muted.ts`. Modify `apps/api/src/auth/{auth,routes}.ts`, `apps/api/src/registration/routes.ts`, `apps/api/src/app.ts`, `apps/api/src/auth/sign-up.test.ts`, `apps/api/src/registration/routes.test.ts`.
- **Interfaces:** consumes Tasks 6 to 8. Produces `cappedSender(sender: EmailSender, limiter: RateLimiter): EmailSender` and `muted: AsyncLocalStorage<true>`.
- **Steps:**
  - [x] LIM-4.2 per IP: the 6th registration → 429; five refused passwords use nothing up. Fails, code, passes.
  - [x] LIM-4.2 and LIM-4.9 per email, from new IPs: the 4th registration has the same status and body shape as the 3rd and sends no email, for a pending and for a verified address, through the real Better Auth handler, not a stub. After it the 3rd's link is refused, a resend's link verifies, and only the 4th's password logs in.
  - [x] LIM-4.4: the 6th resend from one IP → 429; the 4th for one address → 204 and no email, for pending, verified and unknown addresses. The old test of 3 in 60 seconds goes.
  - [x] LIM-4.6 at a cap of 2: the third email is not sent, the registration still answers as usual, and the log line names the kind and holds no address.
  - [x] LIM-4.11: with Redis down, registration and resend → 503, no account is created and no email is sent.
- **Method and model:** subagent, Sonnet 5.5.

### Task 10: Quotas in the API

- **Files:** Create `apps/api/src/limits/quotas.ts`, `quotas.test.ts`. Modify `apps/api/src/{errors,errors.test,app}.ts`, `apps/api/src/{lists,items,import}/routes.ts` and their `routes.test.ts`, `packages/shared/src/api-error.ts`.
- **Interfaces:** consumes `Limits`. Produces `QuotaExceeded`, `checkListQuota` and `checkItemQuota` as in 2.5; the three plugins gain `limits: Limits`.
- **Steps:**
  - [x] LIM-1.1 and LIM-3.2 at 2 lists: the third → 409 `quota_exceeded` with the exact message and no row; a retry of an existing ID passes at the limit; after a deletion a new one passes. LIM-1.7: the same for a guest and an account. Fails, code, passes.
  - [x] LIM-1.2 at 3 items: the same three cases; another list is not affected; someone else's list still answers 404 [Not Found].
  - [x] Two parallel inserts at one below the limit, 20 rounds, for lists and for items: one 201 [Created] and one 409 in each, never a 500.
  - [x] ACC-4.5 and LIM-1.8: an import that passes the lists quota, and one whose list passes the items quota, → 409 with the message, nothing copied, and the guest and their lists still there; with fewer lists ticked it then passes.
  - [x] The defaults appear in the messages: 200 and 500.
- **Method and model:** subagent, Sonnet 5.5.

### Task 11: Limit and outage messages on the registration and import screens

- **Files:** Modify `apps/web/src/registration/{login,register,resend,sent}-page.tsx`, `apps/web/src/import/import-page.tsx`, their tests, and `apps/web/src/api/{client,auth}.test.ts` where they pin old texts.
- **Interfaces:** consumes the codes and messages of 2.4 and 2.5. Produces `refusalText(error: unknown, unavailable: string): string | null` in `apps/web/src/api/client.ts`: by the code, not the status (409 is also `nothing_to_import`): the server's message for `quota_exceeded` and `too_many_requests`, `unavailable` for `service_unavailable`, else `null`.
- **Steps:**
  - [x] `refusalText`: the three codes, and `null` for `nothing_to_import` and a network failure. Fails, code, passes.
  - [x] LIM-4.8 per screen of 2.6: a 429 shows the server's text, a 503 the screen's text, a network failure today's text; the button stays active and the typed values stay.
  - [x] Resend: 429 and 503 stay on the page with the box; success goes on to the sent page.
  - [x] ACC-4.5: import's 409 shows the text, the ticks stay, and Import can be pressed again.
- **Method and model:** subagent, Sonnet 5.5.

### Task 12: Quota messages on lists and items

- **Files:** Modify `apps/web/src/components/ui/form-error.tsx`, `apps/web/src/lists/{new-list-page,list-screen}.tsx`, `apps/web/src/lists/use-items.ts`, `apps/web/src/lists/items/add-bar.tsx`, `apps/web/src/shell/toasts.tsx`, their tests; one E2E journey in `e2e/tests/`.
- **Interfaces:** consumes `refusalText`. `FormError` gains `id?: string` and `focus?: boolean` (default `true`); `useAddItem(listId, id, onRefused?: (name: string, message: string) => boolean)`, where `true` means it was shown and no toast is needed; `showNotSaved(name: string, error?: unknown)`.
- **Steps:**
  - [x] LIM-3.1, new list: a 409 shows the red box with the server's text and the name stays; today's network error is in the same box.
  - [x] LIM-3.1, items: a 409 removes the optimistic row, shows the box above the field, puts the name back and keeps focus in the field; a name typed meanwhile is not overwritten; changing the name or a successful add removes the box; with the bar unmounted the toast speaks.
  - [x] Toasts: 429 → "Milk wasn't saved. Too many changes at once. Try again in a minute."; a refused undo → "Milk wasn't saved. " and the quota's text; a network failure as today.
  - [x] E2E: a list filled to 50 items through the API, adding one more shows the box; the accessibility check and a screenshot in both color schemes, compared with the mockup's 4.A.
- **Method and model:** subagent, Sonnet 5.5.

### Task 13: The scale check and the connection pool

- **Files:** Modify `scripts/check-scale.sh`, `docs/development/scripts.md`.
- **Interfaces:** consumes the compose prefix `szop-scale:`.
- **Steps:**
  - [x] LIM-4.10: the script deletes the `szop-scale:*` keys, sends 15 guest sign-ins through nginx and fails unless exactly 10 answer 200 and 5 answer 429. Prove it can fail: give the two instances different prefixes once.
  - [x] Repeat Task 2's restart of `app-a`: the count survives. Numbers into part 4.
  - [x] OP-126: one burst of 300 parallel `GET /api/lists` with one session against one instance. No 5xx → the pool stays at 5; otherwise file an issue through `/phase-tracking`. Numbers into part 4.
- **Method and model:** native; it continues Task 2 and needs its numbers.

### Task 14: The `publish` job

- **Files:** Modify `.github/workflows/release-please.yml` (the job and both comments), `infra/base/ci_roles.tf` (comments), `docs/development/ci-cd.md`.
- **Interfaces:** none.
- **Steps:**
  - [x] Write 2.7, point 4: only `ImageNotFoundException` for the version tag lets the job go on; a tag that exists and any other error each fail it with their own message. The summary names `szop:<version>` and the digest.
  - [x] Run the lookup step's shell locally with a stub `aws`: the tag exists → exit 1; access denied → exit 1; `ImageNotFoundException` → exit 0.
  - [x] `pnpm check:workflows` passes; the release role keeps its permissions (a `docker push` uses them, `ecr:PutImage` and `ecr:BatchGetImage` included), and only the comments in `infra/base/ci_roles.tf` that describe the reuse change.
- **Method and model:** subagent, Sonnet 5.5.

### Task 15: The living docs

- **Files:** those of 2.9 not already updated.
- **Interfaces:** consumes the numbers of Tasks 2 and 13.
- **Steps:**
  - [x] "Redis: when yes, when no" in `stack-overview.md`: what it is, where it plugs into Szop, the scripts, what happens when it is down, its main settings (persistence, eviction, TLS and AUTH), the alternatives PostgreSQL and process memory with when each is enough, and the before and after numbers.
  - [x] The threat model: Redis as the second data store, the limits at each entry point, the accepted risks of 1.7.
  - [x] The rest of 2.9; `grep -rn "rate-limit\|customStorage\|30 an hour\|3 in 60" docs --include=*.md` leaves only ADRs, specs and archives.
- **Method and model:** native; it needs the whole picture.

### Task 16: The mutation run

- **Files:** mutate `apps/api/src/limits/*.ts`, `apps/api/src/email/capped.ts`, `apps/api/src/auth/routes.ts`. Sources for expected values: [LIM](../requirements/LIM-limits.md), [ACC](../requirements/ACC-accounts-and-guest-mode.md), this spec's part 2, ADR 0036.
- **Interfaces:** none.
- **Steps:**
  - [x] `pnpm exec stryker run --mutate <files>`; triage each survivor as [`testing.md`](../development/testing.md#mutation-testing) says, into part 4.
  - [x] Add the missing tests; run again on the files that changed.
- **Method and model:** native; the triage needs the spec and every earlier ruling.

## 4. Log

### 4.1 Decided alone

1. **The prodlike Redis gets its own service with TLS and a password** (2.7, point 6). Proposed by Claude after the spec's review, accepted by the owner with part 1; not a deviation, kept here because the review did not see it.
2. Task 1: OP-160 edits the existing "Never edit a migration once it is on `main`" pitfall instead of adding a second bullet. Expected: the rule for any applied database, a local one included, with why and the recovery. Done: one bullet, widened, with the recorded hash's mismatch and `pnpm db:reset`. Why: two bullets on one rule could drift apart.
3. Task 3: `redis-tls` uses a fixed local password, `redis-prodlike-local`, written in `compose.yaml` and the healthcheck, like `postgres-tls`'s `szop-app-local`. Expected: "a password" (2.7, point 6). Why: throwaway, on a network with no published port.
4. Task 4: the names `infra/demo` must use. Expected: "the demo's name in its ARN". Done: the replication group and the cache subnet group are both `szop-demo`, like the database's; the security group is `szop-demo-redis` (2.7, point 2). `redis.tf` must set `num_node_groups = 1` and `replicas_per_node_group = 0`. Why: with `num_cache_clusters` the provider sends neither value, the two conditions find no key and the create is refused.
5. Task 4: the subnet group a replication group uses is allowed by its exact name, not also by its tags as for the database. Why: the name already limits it to the demo's, and a tag key AWS did not fill in would refuse `demo-up`.
6. Task 4: the state check of the runbook also searches for Redis's password, since Terraform now handles its value.
7. Task 5: `REDIS_KEY_PREFIX` is `szop:` in the demo, the value `.env.example` shows; the demo has one app and one Redis, so nothing needs keeping apart. The db-setup task gets no `REDIS_*`: its entry point loads only the database settings.
8. Task 5: with `plan_only`, `auth_token_wo_version` is null as well as `auth_token_wo`. Expected: only the token skipped. Why: the provider's schema makes the two require each other, so a version without a token fails the plan. Not run against AWS (no login); `terraform validate` passes.
10. Task 5 (review): the destroys run with `plan_only` true too, so a missing parameter cannot block a teardown: `TF_VAR_plan_only` in `demo-down`'s destroy step and in the runbook's manual destroy, not `-var`, because an older recorded commit declares no such variable and Terraform ignores an undeclared `TF_VAR_*` but fails on an undeclared `-var`.
9. Task 5: `demo-down`'s leftovers check asks `describe-replication-groups`, `describe-cache-clusters` and `describe-cache-subnet-groups` for the three ARN types, and counts a `NotFound` answer as gone, like the EC2 types. A group in `deleting` is still listed, so the retry loop waits for it. `outputs.tf` needed no change: nothing outside Terraform reads the endpoint.
11. Task 6: the scripts go with `EVAL`, not `EVALSHA`. Expected: the limiter survives a Redis that restarted and lost its scripts. Done: the text (under 500 bytes) is sent with each call, so there is no NOSCRIPT case. Why: registering scripts in node-redis means changing `createRedis` and the client's type, to save a few hundred bytes a call.
12. Task 6: `consume` returns at least 1 when it refuses. Expected: 0 means "allowed". Why: `PTTL` is 0 in a key's last millisecond, so the plain value would let a refused, uncounted try through.
13. Task 6: of a session cookie sent twice, the first counts, as in Better Auth; with both names present, `__Host-` is tried first. Why: the request is then counted for the session that Better Auth reads.
14. Task 6: an `ip` that is no address (a trusted proxy may pass one on) is its own subject instead of an error.
15. Task 7: the hook decides "is it an API request" from the matched route (`routeOptions.url`), and from the decoded path only when no route matched. Why: the exemption of `/api/live` and `/api/health` then agrees with Fastify's routing for any spelling (`/api/%6Cive`, a query string); `/API/lists`, `//api/lists` and `/api%2Flists` reach no route, and the not-found handler serves them as pages, so they are not counted.
16. Task 7: the subject of a request is `ip:<subject>` when there is no valid session cookie; a session's is its hash. Why: the two kinds of subject can never meet in one key.
17. Task 7: the hook logs one warning when a try fails and none again until a try succeeds, with the request's logger. Why: a hung Redis makes `createRedis` log only after its 5 s socket timeout, so the app logs the first failure itself; a down Redis logs once through `createRedis` as well, in the Redis client's own logger.
18. Task 8: the limits are decided on `${method} ${pathname}` of the `URL` that is handed to Better Auth, the same value the allowlist reads. Expected: the limits hold for every spelling Better Auth routes to the endpoints. Done: from its installed router, a trailing slash, a double slash and a percent-encoded letter already answer 404 [Not found] (no `skipTrailingSlashes`, no decoding), and the allowlist agrees; a query string, `/./` and a backslash are normalised by `URL` to the endpoint, so they are counted like it. Tested with each spelling after the limit is used up. Why: one value for both decisions cannot drift.
19. Task 8 (fix round): `createAuth` keeps its `trustedProxies` option and `advanced.ipAddress`. Expected: Better Auth's limiter is off, so what only it needed goes. Done at first: both removed, wrongly: Better Auth writes the client's address into `sessions.ip_address` at every session creation, read from X-Forwarded-For with these proxies, so without them a forged entry is stored. Restored, with a test through a real sign-in (the stored address is the client's, not a forged first entry).
20. Task 8: the email counter is skipped when the body has no string `email`, and the 400 is Better Auth's (2.4, point 4); the per-address counter still counts that try.
21. Task 11: "send again" on the sent page shows a 429 or 503 in a red box (`FormError`) above the buttons, not a toast; other failures keep the toast. Expected: "the same sentence in the same box" (mockup 2.1), and 2.6's toast rule covers items only. Why: the user can read the time left and the message stays until the next try.
22. Task 11: a 503 on Import (no text in 2.6) keeps today's "The lists weren't imported" text; only the two codes of 2.6 change it.
23. Task 11: the register page's other 4xx still show the server's message as before (Better Auth's own 400s and 422s); only the three codes go through `refusalText`.

24. Task 9: the email cap wraps the sender in `buildApp` (`cappedSender(email, limiter)` handed to `createAuth`), so every email, also a later feature's, passes it. The cap's Redis call makes the background send finish later than the answer; the test helper `registerAndGetLink` and the two sign-up tests that read the sent emails now wait for them (`vi.waitFor`), and tests of "nothing sent" wait 100 ms.
25. Task 9: the `registrationsPerEmail` counter, when it refuses, is not in the list of counters to give back (it was not taken); the per-address one is given back on 400 or 422 as 2.4 says. When Redis fails on it, the answer is 503 as for the other counters, and the per-address one stays counted (2.4, point 3).
26. Task 9: the resend's address comes from the already validated body (`registrationSchema.pick({ email })`), so it needs no string check as in `authRoutes`.

27. Task 12: the item box clears when an add is submitted, not when its answer is a success. Expected: "an item is added" (2.6, point 3). Why: the submit is the moment the person acts; a refusal of that add shows its own box again, and no hook callback is needed for the success.
28. Task 12: the new list's red box is `FormError` with `focus` off inside `TitleField` (for the server's or network's error only; the typing errors stay a line), so the name field keeps the focus and `aria-describedby` points at the box. Expected: "the same red box" (2.6, point 4). A 503 says "Not saved. Try again in a few minutes."
29. Task 12: `useRenameList` passes its error to `showNotSaved` too, so a 429 on a rename says the reason. Expected: "any other change to an item: toast" (2.6); a rename is the same kind of change.
30. Task 12: only a 409 `quota_exceeded` with a message goes to the box (`onRefused`); a 429 on an add is a toast, as 2.6's table says.
31. Task 10: an imported list's items are counted from the rows already read (`readGuestLists`), not by a second query after `insertCopies`. Expected: "after `insertCopies`... each imported list's items" (2.5, point 4). Why: the copies equal those rows, the new lists are invisible to any other transaction before commit, so no lock or query is needed. The order of the two checks: item 36.
32. Task 10: `POST /lists/:listId/items` runs `insertItem` in a transaction and, on a `null` (the foreign key refused), ends it without a check; the failed statement has aborted the transaction, so it rolls back, as 2.5 point 3 says.
33. Task 10: lock order, pair by pair (a foreign key check holds a key-share lock on its parent row, and a "no key update" lock does not conflict with it). List insert: key share then no-key-update on `workspaces`, so two list inserts, or a list insert and the import's copy into the same account, queue on the second lock and none waits for a lock the other holds. Item insert: key share on `lists` and `workspaces` (two foreign keys), then no-key-update on its `lists` row; it never touches the `workspaces` row beyond the share, so it cannot meet a list insert's lock. List delete (single or by ids) takes `lists` rows and, by cascade, `list_items` rows, and no `workspaces` lock: it waits on an item insert's key share and that insert's next lock is on the same row it already holds, so no cycle (tested). Guest deletion (the import's `deleteUser`) and the conversion's `UPDATE workspaces` take the guest workspace row's strongest lock; they wait on a guest's list insert's share and that insert asks only for the lock on the same row (tested). Undo is an item insert. The import locks the guest `users` row first, then `to`'s `workspaces` row; no other path takes them in the other order, and two imports into one account queue on the `to` row. `for("update")` was tried and deadlocks two inserts that both precede both checks (test).
34. Task 14: the lookup step stays one step ("Check the version tag is free") and treats the error as "not found" only when the CLI's output contains `An error occurred (ImageNotFoundException) when calling the DescribeImages operation`, with no anchor at the start. Expected: "only `ImageNotFoundException` lets the job go on" (2.7, point 4). Why: the CLI v2 prints a blank line and an `aws: [ERROR]: ` prefix before that sentence (checked with the real CLI 2.40.3 against a fake ECR), so an anchored match failed every release; the code with its operation keeps an `AccessDeniedException` whose message names the exception from passing.
35. Task 14: the role's `PutImage` and `BatchGetImage` stay, with their comment rewritten (a `docker push` writes and checks the tag with them); `DescribeImages` stays for the lookup and the summary. Expected: "the release role keeps its permissions".
36. Task 10 (follow-up): the import's items-per-list check now runs before `insertCopies`, since it reads only the rows already read, so a refusal inserts up to 100,000 rows less. Expected: 2.5, point 4, "the lists, then each imported list's items". Consequence: when both limits are exceeded, the items message is the one shown. The lists check still runs after the insert.
37. Task 12: the E2E journey (`e2e/tests/quotas.spec.ts`) fills the list through the page's own `fetch` (the API refuses a write without the same-origin header, so Playwright's `request` gets 403 [Forbidden]) and attaches the two screenshots to the report instead of `toHaveScreenshot`: baselines come only from the `e2e-baselines` workflow, so a new one cannot be committed from here. It also removes one item and checks the box goes and the add passes. Compared by eye with mockup 4.A: same box above the field, spacing, colors, both schemes, phone and desktop width; nothing in `apps/web` needed a change.

### 4.2 Deviations

1. Task 3: the shared test client. Expected: "one test helper for the client, closed with the app". Done: `testRedis()` in `apps/api/src/test/redis.ts` hands every test of a file one client, connected before the file's tests and destroyed after them (`redis-setup.ts`, a Vitest `setupFiles` entry), so no test file needed an `afterEach` of its own. Why: with the offline queue off, a command before the connection is ready fails, so a client built inside a test would race its first request. The client is destroyed, not `close()`d: `close()` waited past the 10 s hook limit in `breach.test.ts`, which replaces timers.
2. Task 3: `RedisSettings` lives in `config.ts` (like `DatabaseSettings`), and `Redis` is `ReturnType` of a one-line wrapper of `createClient`, since the bare `ReturnType<typeof createClient>` is a wider type that `createClient`'s own result does not satisfy.
3. Task 3: `createRedis` takes a minimal `RedisLog { info; warn }`, not a Fastify logger, because `server.ts` has to build the client before the app that owns the logger; it forwards to `app.log` through a closure that runs only after `app` exists.
4. Task 3: the `healthSchema`'s `ok` variant fixes `redis` to `up`, and the `error` variant allows `up` or `down`, so `{status: "error"}` with both up cannot be built.
5. Task 3: `scripts/check-{scale,image}.sh` needed no edit: they start the app services by name, and compose's `depends_on` starts `redis`. CI's `docker compose up -d --wait` names no service, so it starts Redis too, and `cp .env.example .env` gets the new lines.
6. Task 4: `rds:MultiAz` on create. Expected: the condition `false`. Done: `BoolIfExists` `false`. Why: the provider leaves `multi_az = false` out of the request, so a plain `Bool` could refuse the demo's own database. A request with `true` is still refused, and one without the key gets RDS's default, one zone.
7. Task 4: the Deny statements. Expected: `…IfExists` where a modify may leave the key out. Done: the class and the node type use `StringNotEquals` with a `Null` condition; storage and Multi-AZ use `NumericGreaterThan` and `Bool` `true`. Why: in a Deny, `StringNotEqualsIfExists` matches a missing key, so it would refuse every modify that names no class.
8. Task 4: the ElastiCache conditions stand only on the `replicationgroup` resource. The same create may also be checked against the node (`cluster:szop-demo-*`), the subnet group and the default parameter group, allowed by name in a statement with the region only. Why: AWS's reference lists no ElastiCache key for those types on `CreateReplicationGroup`, so a condition there would refuse every create. The bound holds, since the create must also pass on the replication group.
9. Task 5: the third box (CI's plan of both modules shows the group) stays open. Expected: ticked after the push. Why: `ci.yml`'s plan job runs on pull requests only, and `gh run list` shows no run for this branch. It runs when the PR opens; `finish-phase` must check that the plan shows one node, both encryptions and no token.
10. Task 6: `refund` takes one back only when the count is above 0; 2.3 says "only when the key exists". Why: refunds that arrive after their window ended could push the next window's count below 0 and let more than `max` tries through.
11. Task 6: `emailSubject` signs `email:<address>`, not the bare address. Why: Better Auth signs session tokens with the same secret and algorithm, and any string can be posted as an email, so without the prefix a Redis key could equal a valid cookie signature.
12. Task 6: the tests of `LIMITS` (override, unknown name, `max` 0, broken JSON) are in `config.test.ts`, not `limits.test.ts`, because they go through `loadConfig` and its valid environment is there.
13. Task 6's review: `sessionSubject` also refuses a token with a dot. Expected: a valid signature is enough (2.3). Why: the JWT in a verification email's link is signed with the same secret, so it passed as a session cookie and gave its receiver a fresh allowance; a session token is letters and digits only.
14. Task 8: the 500 test builds `authRoutes` on a plain Fastify with a fake `auth` whose handler rejects, since Better Auth answers its own errors and no real request makes it throw. The refunds run in a `finally`, with the status 500; a failed refund is logged and does not hide the answer.

### 4.3 Findings

**The spec's review** (2026-12-12, level `critical`: Sonnet 5.5 with the code, Opus 5.5 on parts 1 and 2):

1. ✅ 🔴 Keeping the older pending account over the per-email limit could confirm a stranger's password. Changed: 1.4, point 4; Task 9.
2. ✅ 🟠 The mute relied on Better Auth passing the same `Request`; it passes a clone, so it would never have worked. Changed to `AsyncLocalStorage`: 2.4, point 5.
3. ✅ 🟠 A hook added in `buildApp` runs before the web baseline, so a 429 would lack the security headers. Changed: 2.4; a test in Task 7.
4. ✅ 🟠 The deploy role's bound left the number of databases and nodes open. Changed: 2.7, point 1.
5. ✅ 🟠 The email cap can be used up on purpose, and the login lock repeated; both were missing from the risks. Added: 1.7.
6. ✅ ⚪ Smaller gaps closed: the email's kind in the log, the import's texts, `refusalText` by code, the push loop in `publish`, the local `.env`, the second E2E comment.
7. ✖️ A 403 [Forbidden] for a right password on an unverified account is given back, so it tells that the password is right: [ACC-3.11](../requirements/ACC-accounts-and-guest-mode.md#acc-3) wants that answer.

**The "before" measurement** (Task 2, 2026-12-12; two instances behind nginx, Better Auth's counter in each process's memory, the limit 30 guests an hour per IP address):

| Step | 200 [OK] | 429 [Too Many Requests] |
|---|---|---|
| 70 guest sign-ins from one address | 60 | 10 |
| 40 more after a restart of `app-a` | 20 | 20 |

**Problem:** two instances let through twice the limit, and a restart gives one of them a fresh count: 80 guests in the hour where 30 are allowed.

**The "after" measurement** (Task 13, 2026-12-12; the same two instances, the counter in Redis, the limit 10 guests an hour per IP address):

| Step | 200 [OK] | 429 [Too Many Requests] |
|---|---|---|
| 15 guest sign-ins from one address | 10 | 5 |
| 40 more after a restart of `app-a`, both instances reached | 0 | 40 |

With a different prefix for each instance, so that they count apart, all 15 passed and `check:scale` failed, as it should.

**The connection pool** (Task 13, [OP-126](https://github.com/luiki-dev/szop/issues/359)): 300 parallel `GET /api/lists` with one session against one instance, sent from the other container: 300 times 200 [OK], no error in the log, 0.6 s in all, the slowest answer 0.55 s. The pool stays at 5. It was measured on one machine, with the database beside the app; on AWS each query takes longer.

Task 3:

8. ✅ ⚪ (done in Task 16's follow-up: `start-server.ts` now connects to Redis and gives the same message as `global-setup.ts`; checked with the port set to 1.) **Problem:** `e2e/start-server.ts` checks that PostgreSQL is reachable and says "Start it with `docker compose up -d`", but not Redis. Expected: the same message for Redis, as `global-setup.ts` now gives (2.8, point 1). Done: nothing; with Redis down the E2E API starts, `/api/health` answers 503 [Service Unavailable] and Playwright's wait for it times out without saying why. Why left: 2.8 asks for the message in `global-setup.ts` only. Left for the coordinator to take or file.

Task 4:

9. ✅ **Checked later the same day,** after the owner's login: `aws iam simulate-custom-policy` on the two rendered policies answered all 17 cases as expected, the step's six among them, and also: a second zone, another name, a replica, no TLS, no token and reading the Better Auth secret are denied; reading the Redis token is allowed. The simulation uses the keys its caller gives, so what AWS itself sends is proved only at `demo-up` (item 14). Before that: `aws iam simulate-custom-policy` did not run, because `claude-readonly` had no valid login. Done instead: the two rendered policies (3,152 and 2,846 characters; the role has 7 managed policies) went through a small local evaluator, 47 cases with the expected answer, all of the step's cases among them. It tests the policies' logic, not AWS's behaviour.
10. ✅ (proved by `demo-up` run 49142713974, 2026-12-13, after the fixes of items 41 and 42) **Unproved until the first `demo-up`:** which resource types and keys AWS really checks on `CreateReplicationGroup`, and whether ElastiCache creates its network interfaces through the service-linked role alone. The names were checked in AWS's machine-readable service reference and the provider's source (6.75.0); the documentation pages were blocked by the network policy. A wrong guess shows as a refused `demo-up`.
11. ✅ 🟠 **Problem:** the role can still have more than one database. Expected: only one can exist (2.7, point 1). `ModifyDBInstance` can rename an instance, AWS's reference lists no condition key for the new name, and after a rename `szop-demo` can be created again. Why it matters: a taken deploy role could repeat it, though each instance stays within the class, storage and zone limits at creation. Fixed: the role lost the action (4.4, question 1).
12. ⏳ ⚪ (filed as [OP-169](https://github.com/luiki-dev/szop/issues/517)) **Problem:** the role can modify Redis to run without its password or TLS; the conditions cover the create only. Expected: 2.7 asks for a Deny on size, not on this, so no rule is broken. Why it matters: the security group would be the only guard left. Task 4's review: the provider's source suggests the password cannot be dropped without user groups, which the role may not touch, so TLS is the part left open. Not added, as a Deny is outside what the owner approved; if one is wanted, only `elasticache:TransitEncryptionEnabled` `false` fits, since `AuthTokenEnabled` says that the request carries a token, and a Deny on it would refuse ordinary modifies.
13. ✅ ⚪ **Problem:** if RDS has grown the volume past 20 GB and AWS fills `rds:StorageSize` from the existing instance, every modify of that instance is refused. Creating and destroying are not affected. Fixed the same way.
14. ✅ 🟠 **Problem** (Task 4's review): the Deny statements on the database's class, storage and zones may not stop a modify. Expected: a modify cannot exceed the bounds (2.7, point 1). AWS's reference describes the three keys as properties of the instance, so on a modify AWS may fill them from the existing one, and a larger class would pass. Why it matters: a taken deploy role could then enlarge the database. The simulation cannot settle it, since its caller supplies the keys. Fixed the same way.

Task 6:

15. ⏳ ⚪ (filed as [OP-168](https://github.com/luiki-dev/szop/issues/516)) **Problem:** a refund that arrives after its window ended, when a new window has already counted a try, takes one from the new window. Expected: a refund gives back its own try (2.4). What happens: that window allows one try more for each such late refund. Why it matters little: it needs a request that spans the window's end. Why left: 2.3's interface passes no window to `refund`.
16. ✅ ⚪ **Problem:** `apps/api/src/auth/sign-up.test.ts`, line 64, still picks a random last byte for the address. Expected: addresses from a counter (2.8, point 3). Why it matters: once registrations are limited to 5 per address, a chance repeat can fail a test now and then. **To do:** use `nextIp()` there in Task 9, which edits that file; it was not in Task 6's files.

Task 7:

17. ⏳ ⚪ (filed as [OP-168](https://github.com/luiki-dev/szop/issues/516)) **Problem:** with a Redis that is connected but hung, every request waits 500 ms for the deadline before it goes through. Expected: LIM-4.11 asks for an answer within 1 s, which holds; a breaker that skips Redis for some seconds after a failure would remove the wait, but 2.4 does not ask for one.

The reviews of Tasks 3, 5 and 6:

18. ✅ 🟠 **Problem:** `redis.close()` never returned against a Redis that accepts a connection and never answers, so a shutdown ended with an error and a failed start lingered. Changed: `destroy()` in both places (75ac914).
19. ✅ 🟠 **Problem:** `demo-down` could need the Redis token to destroy the demo, so a missing parameter could leave it running and costing. Changed: the destroy does not read it (88ce668).
20. ⏳ ⚪ (filed as [OP-168](https://github.com/luiki-dev/szop/issues/516)) **Problem:** a session cookie in quotes, or with a space before `=`, is counted by the IP address, though Better Auth accepts it. Expected: counted by the session (2.3). Why it matters little: browsers do not send these forms, and no request goes uncounted; a client gains one extra allowance.

Task 9:

21. ✅ ⚪ Task 6's item 16 (`sign-up.test.ts` picked random addresses): done, the file uses `nextIp()`.
22. ✅ ⚪ **Problem:** `auth/sign-in.test.ts` ("a right password on an unverified account sends no email") checks the sender after one `setImmediate`, which no longer outlasts the email cap's Redis call, so its "nothing sent" assertion can pass for the wrong reason. Expected: the test waits as the new ones do. Fixed in Task 8's fix round: the test waits 100 ms, as the new ones do.

23. ✅ ⚪ Task 10: **Problem** (existed before the task): the import and the verification of a registration that keeps guest data deadlocked on one guest (the import held the guest's `users` row, the verification the account's row, and each needed the other's: deleting the guest sets the account's `registered_by_guest`). **Fixed** in "fix(api): lock the guest's row first when a registration is verified": `beforeVerification` locks the guest's row (`FOR NO KEY UPDATE`) before the account's, the import's order; a deterministic test failed with `deadlock detected` before. A guest gone after the wait leaves the two updates matching nothing, as before; sign-in only shares the guest's row, sign-up's replacement and the guest's discard take the rows in the same or no overlapping order.

The reviews of Tasks 10, 11, 12 and 14:

24. ✅ ⚪ **Problem:** a server error with an empty message showed an empty red box. Expected: the box always says something (2.6). Changed: an empty message falls back to the screen's own text (f849baf).
25. ✅ 🟠 **Problem:** a refused add kept its box and its name in the add bar after moving to another list, where they say something untrue. Expected: the box belongs to the list that is full (2.6). Changed: the add bar starts anew on each list (586a16d).
26. ✅ 🔴 **Problem:** the `publish` job's lookup took a free version tag for an unknown error, because the AWS CLI now prints `aws: [ERROR]: ` before it, so every release would have failed. Expected: "not found" lets the job go on (2.7, point 4). Changed: the match allows the prefix (1a2665b), checked with the real CLI against a local fake registry, not against AWS.
27. ✅ ⚪ **Problem:** an import refused for a list with too many items had copied everything first, up to 100,000 rows. Changed: that check runs before the copy (b53a2d9; 4.1, item 36).

Task 16 (the mutation run, 2026-12-13):

28. ✅ ⚪ The second run on `subjects.ts`, `request-limit.ts`, `limits.ts` and `auth/routes.ts`: 93.53% (280 killed, 9 timeouts, 17 survived, 3 without coverage). No new test is needed; each of the 20 is one of these:
    - **Equivalent:** `signedToken`'s length and `=` guards (80) and its length compare (86) cover each other, since any other signature fails the HMAC compare anyway; `emailSubject` with upper for lower case folds to the same key; `refundIf` giving `undefined` for `false` is falsy too; `status === 422` in `signUpAfter` cannot be reached, the 422 [Unprocessable Content] having been turned into a 200 [OK] before it.
    - **Texts with no behavior to test:** log messages and objects, the 404 [Not Found] text, the plugin's name, the schema issue's `code`.
    - **Defaults with no coverage:** `?? ""` for a URL with no path, and the `[]` defaults of the canonical address's split, reachable by no input.
29. ⏳ ⚪ **Problem:** two web tests failed once each in a full parallel run and pass alone, three runs each (ITM-7.3's undo test earlier; this time `login-page.test.tsx`, "ACC-3.11: an unverified account shows Confirm your address first"). Expected: a test does not depend on the load. Left: not found; the suites stay green alone. Filed as [#515](https://github.com/luiki-dev/szop/issues/515).

The whole-branch review (Opus 5.5, level `critical`, 2026-12-13; 0 Critical, 2 Important, 4 Minor):

30. ✅ 🟠 **Problem:** `ci-cd.md` told the owner that a taken version tag means the image is released. The deploy role can still push any tag (OP-125), so a planted image would be accepted. Expected: a release never carries an image its own run did not build (1.5, criterion 3). Changed: the runbook says to compare the digest with the run's `build` artifact, and to treat a mismatch as an incident. The option of a separate repository stays rejected (1.3, row 5), so the gap is an accepted residual risk.
31. ✅ 🟠 **Problem:** the threat model said the per-email limit narrows the cancelling of a pending registration; a registration over the limit still replaces the account, only without an email. Expected: the document says what the guard does. Changed: it says the limit only caps the emails and names the resend path to the stranger's registration.
32. ✅ ⚪ **Problem:** `phase-walkthrough.md` still showed the removed reuse path of `publish`. Changed to the version tag only.
33. ✖️ ⚪ A password in a raw Redis error beyond the connection's listener: dropped; node-redis's authentication errors do not quote the password, and the listener's redaction covers the connection errors, which are the ones that carry the sent arguments.
34. ✖️ ⚪ No region condition on `ReadRedisAuthToken`: dropped; the statement names one ARN, which fixes the region (taste).
35. ✖️ ⚪ A refund to 0 gives the next try a fresh window: dropped; it can extend a window, never add tries.

36. ✖️ ⚪ The ledger's minors: the list screen picks the box or the line by comparing message strings, and an empty quota message is untested (Task 12); `QuotaExceeded` lives beside the quotas and `errors.ts` imports it, and which list the refusal names when several are over is not fixed (Task 10). Dropped: no rule is broken, and each is a matter of taste.

The owner's remarks from the hand checks (2026-12-13, on the production-like environment):

37. ✅ 🟠 **Problem:** with only Redis down, the menu said "Database: down". Expected: the database's own state ([APP-1.4](../requirements/APP-app-wide-behavior.md#app-1)). The screen took every error answer of `/api/health` for a dead database, which was true until Redis joined it; a false alarm sends whoever reads it to the wrong service. Changed: the line shows `database.status`, and the schema version stays while the database is up (the owner's second remark). The menu does not name Redis: a new line would be a UI decision, and the criterion asks for the API and the database only.
38. ✅ ⚪ **Problem:** the new list's red box stood 72 px too low on a phone, after the spacer of the pinned "Create" bar, and touched the field on a desktop. Expected: under the field with a 12 px gap, as on the approved mockup. Changed: the box comes before the bar, with the gap; measured at 12 px on both sizes. The line of a typing error moved above the spacer with it.
39. ✅ ⚪ **Problem:** an item added to a full list flashed as a row before the refusal. Expected: a row the server is known to refuse is not shown; it looks saved and then vanishes. Changed: the default of 500 is `itemLimits.perList` in `packages/shared`, used by the API's defaults and by the screen, which shows no row in advance on a full list. Accepted: with `LIMITS` set below 500 (the hand checks, E2E) the row still flashes, since the screen knows the default only; sending the quota with each list was rejected as an API change for a test setting.
40. ⏳ ⚪ **To do:** the focus moves to "Add item" after a list is created. Outside this work; filed as [OP-170](https://github.com/luiki-dev/szop/issues/519) in PH-21, the nearest phase that changes the UI.

The first `demo-up` (2026-12-13, run 49137075202):

41. ✅ 🟠 **Problem:** the deploy role could not create the demo's Redis: `CreateReplicationGroup` got 403 [Forbidden] and `demo-up` stopped half way. Expected: the role may create this one node (2.7, point 1). The condition asked for `ReplicasPerNodeGroup` = 0, but AWS leaves the key out when the request says 0, so it never matched; the simulation of item 9 missed it because it supplied the key itself. Found with a probe the owner ran as the administrator: each condition alone, against a subnet group that does not exist. The tags and the other four keys matched. Changed, with the owner's yes: `NumericEqualsIfExists`. A second probe showed that a request for one replica is refused. **Left open, accepted:** IAM lets a request with `NumCacheClusters` 2 through, since AWS has no condition key for it; whether ElastiCache then takes it next to `NumNodeGroups` 1 is not checked. At worst a taken deploy role gets a few more `cache.t4g.micro` nodes: cost, not data (the threat model lists it).
42. ✅ 🟠 **Problem:** the second `demo-up` (run 49139799016) passed item 41's condition and got 403 [Forbidden] on `parametergroup:*`. Expected: as in item 41. The request named no parameter group, so AWS checked the role against all of them, and the role allows `default.*` only. Changed: `redis.tf` names `default.redis7`, the group AWS picks by itself; the role stays as it is. The second probe, with the whole policy, let this request through and refused it without the name. `demo-up` run 49142713974 then created the node and started the app.

### 4.4 Questions waiting for the owner

1. ✅ **`rds:ModifyDBInstance` on the CI deploy role** (4.3, items 11, 13 and 14; asked and answered 2026-12-12). **Answer: A.** The action and the four Deny statements on it are gone, PH-35's on the managed password included, since nothing is left for them to deny. The provider (6.75.0) calls it on a plain create only for a CA certificate that is not the default, and on a delete only for deletion protection; the demo sets neither. **Problem:** 1.3 allows the role one small database, but a modify can rename it, which makes room for another, and may enlarge it. **To decide:**
   - **A (recommended):** drop the action from the role. It closes all three items. Cost: a change to a running demo's database needs a new demo, which is created afresh for each session anyway.
   - **B:** keep it, and accept both gaps in 1.7 and the threat model.

### 4.5 The state

2026-12-13: built, reviewed and checked by hand, locally and on AWS. Left to the owner: the merge, then `infra/base` applied from `main`.

### 4.6 Summary

**Delivered.** Redis runs beside PostgreSQL in compose (with a TLS and password service for the production-like check) and on AWS as one ElastiCache node. A limiter of Szop's own counts guests, registrations, resends, logins, requests and emails across instances ([LIM-4](../requirements/LIM-limits.md#lim-4)); lists and items have quotas ([LIM-1](../requirements/LIM-limits.md#lim-1), [LIM-3](../requirements/LIM-limits.md#lim-3)); the screens say which limit was hit and when to try again; `/api/health` names Redis. The deploy role is bound to the demo's one database and one Redis node, the `publish` job pushes only its own build, and the pool is checked under the limits. Measured before and after: 80 guests an hour from one address across two instances before, 10 after (`check:scale`).

**Checked on the final head:** `pnpm check` green, E2E 271 passed and 44 skipped, API 728 tests, web 784 tests (one load-only failure, filed as [#515](https://github.com/luiki-dev/szop/issues/515)), mutation run 93.5% on the second run with every survivor equivalent or a text (4.3, item 28).

**Decided alone:** 4.1 holds 37 calls. The ones that change what the code is: `EVAL` instead of `EVALSHA` (item 11), the email's HMAC prefixed `email:` (deviation 11), a session cookie with a dot refused so a verification link's JWT is not a session (deviation 13), the import's items checked before the copy (item 36), and the lock order that fixed a deadlock between an import and a verification on one guest (4.3, item 23).

**Deviations:** 14 (4.2), most of them types and test helpers. The ones of substance: IAM Deny statements use `Null` conditions where `…IfExists` would match a missing key (7), and the ElastiCache bound stands on the replication group only (8).

**Significant changes:**

1. `apps/api/src/limits/limiter.ts`: the Lua scripts, atomic check and count, a sliding window for the email cap.
2. `apps/api/src/limits/subjects.ts` and `request-limit.ts`: who is counted (IP by /64, session by a verified signature, email by HMAC) and the hook that counts every API request.
3. `apps/api/src/limits/quotas.ts`: insert first, then count under the workspace's row lock.
4. `apps/api/src/redis/redis.ts`: the client, its 500 ms deadline and its health.
5. `apps/api/src/auth/routes.ts` and `registration/routes.ts`: the limits, the refunds and the mute of emails over a per-email limit.
6. `infra/base/ci_roles.tf`: the bound on the deploy role, `ModifyDBInstance` gone, and the Redis token as an ephemeral write-only value.
7. `infra/demo/redis.tf`: the replication group, its subnet group and security group.
8. `.github/workflows/release-please.yml`: `publish` pushes its own build and fails on a taken tag.
9. `apps/web/src/lists/` and `registration/`: the red boxes, `refusalText`, and the add bar that starts anew on each list.
10. `docs/decisions/0088-redis-and-limits.md`: the decisions and the reasons.

**Findings:** all in 4.3: the spec's review (items 1 to 7), those of the tasks, and the whole-branch review (items 30 to 35: two Important, both documentation, fixed). Filed: [OP-168](https://github.com/luiki-dev/szop/issues/516) (limiter edges), [OP-169](https://github.com/luiki-dev/szop/issues/517) (Redis modify without TLS), [#515](https://github.com/luiki-dev/szop/issues/515) (flaky web tests). Item 10 (which keys AWS checks) took two refused `demo-up` runs and two fixes (items 41 and 42); the third passed.

**Hand checks (1.6), done 2026-12-13:** local: wrong passwords, the quotas through `LIMITS`, Redis stopped and started. AWS, commit `3ca8eca`: `/api/health` reports the database and Redis up on both instances; one `cache.t4g.micro` node with both encryptions and the password; a guest's list and item survive a reload; a leaked password is refused, the email arrives and its link confirms the account. Lighthouse's LCP was 3.2 s against the 2.5 s limit (3.1 s on `main`); the owner accepted it, known as [#387](https://github.com/luiki-dev/szop/issues/387). Not tried on AWS: reaching a rate limit.

**Weekly limit:** 🟢 on track as part 1 says (9% used on 2026-12-12, this work expected to take 30 to 40%); the usage log covers none of the three main sessions, so there is no measured `seven_day_pct`.
