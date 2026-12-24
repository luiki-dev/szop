# Redis

Redis is an in-memory data store. In Szop it holds the counters of the rate limits ([LIM-4](../../requirements/LIM-limits.md#lim-4)), so a limit counts the same for every task of the API. What it is, and when not to use it: [Redis: when yes, when no](../../architecture/stack-overview.md#27-redis-when-yes-when-no).

## Why Szop uses it

- **Counters shared by the tasks:** the demo runs two to four tasks, and a counter in one task's memory would let each task allow the whole limit ([ADR 0036](../../decisions/0036-scalability-and-isolation.md), decision 8).
- **`redis` (node-redis), the official client,** in `apps/api`. The limiter on top of it is Szop's own code, `src/limits/` ([PH-39's spec](../../specs/2026-12-12-PH-39-redis-and-limits.md), 1.4).

## Configuration

**In `compose.yaml`:**

- `redis`: `redis:7.2-alpine`, the closest official image to ElastiCache's Redis 7.1. Published on `127.0.0.1:6379`, with no password and no TLS. Snapshots and the append-only file are off, so a restart empties it. `pnpm db:up` and CI start it with PostgreSQL.
- `redis-tls`, in the `prodlike` profile: TLS only, with a password, as ElastiCache is. It uses a throwaway certificate from `scripts/check-prodlike.sh` and publishes no port.

**In the API** ([`apps/api/.env.example`](../../../apps/api/.env.example)): `REDIS_HOST`, `REDIS_PORT`, `REDIS_TLS` (`none` or `verify-full`), `REDIS_PASSWORD` (required with `verify-full`) and `REDIS_KEY_PREFIX`. The prefix keeps programs that share one Redis apart: `szop:` for development, `szop-app:` for the image, `szop-scale:` for the scale check, and one of its own for each test app and E2E run. `LIMITS` changes the limits themselves; the defaults are in `src/limits/limits.ts`.

**On the demo:** [Deployment](../../architecture/architecture.md#5-deployment).

## Everyday use

```bash
docker compose exec redis redis-cli --scan --pattern 'szop:*'   # the counters of pnpm dev
docker compose exec redis redis-cli ttl '<key>'                 # seconds until a counter's window ends
docker compose restart redis                                    # forget every counter
```

- **"Too many tries" while developing:** restart Redis, as above, or raise the limit with `LIMITS` in `apps/api/.env`.
- **An account locked by wrong passwords:** its counter is `<prefix>limit:passwordFailuresPerEmail:<hash of the address>`, shared by the login and the settings. A password reset clears it, and it ends by itself 15 minutes after the tenth wrong password. The hash does not say whose it is, so in development restart Redis rather than look for the key.
- **`Cannot reach Redis at 127.0.0.1:6379` in a test run:** Redis is not running; start it with `pnpm db:up`.
- **Login answers 503 [Service Unavailable] but the lists work:** the API cannot reach Redis. `/api/health` says `"redis":{"status":"down"}`, and the API's log says why. It reconnects by itself.

## Official documentation

- Redis: <https://redis.io/docs/latest/>
- node-redis: <https://redis.io/docs/latest/develop/clients/nodejs/>
- The image: <https://hub.docker.com/_/redis>
