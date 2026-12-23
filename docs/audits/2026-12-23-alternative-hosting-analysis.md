# Alternative hosting and Szop 24/7: analysis — 2026-12-23

- **Date:** 2026-12-23, on `main` at `5e9208c7`
- **Phase:** [PH-56 Alternative hosting and Szop 24/7](../roadmap.md#ph-56-alternative-hosting-and-szop-247), whose brainstorm starts from this document
- **Status:** a point-in-time record. Prices and offers change, so the phase checks again the ones it decides on; the text stays as written.

The owner asked whether Szop could run all the time at a small cost, how small, and under which assumptions about users and performance. Three questions:

1. Which other hosts, or combinations of hosts, provide what Szop needs today?
2. What do they cost next to Amazon Web Services (AWS) for up to 15 users, for 1000, and for well above 1000?
3. Can AWS be unplugged and another host plugged in, and can Szop stay one app that is deployable on several hosts?

Nothing was deployed to an outside host. The facts come from four places: the code and Terraform, a load test of the real image on the owner's computer, the hosts' price pages and price lists read on 2026-12-23, and calculations from those. Each section says which. [What was not checked](#what-was-not-checked) lists the gaps.

## Contents

- [Summary](#summary)
- [What Szop needs from a host](#what-szop-needs-from-a-host)
- [How much load one instance carries](#how-much-load-one-instance-carries)
  - [The measurement](#the-measurement)
  - [Memory, start and database size](#memory-start-and-database-size)
  - [From users to requests](#from-users-to-requests)
  - [Repeating the measurement](#repeating-the-measurement)
- [What it costs](#what-it-costs)
  - [Comparison](#comparison)
  - [AWS left on](#aws-left-on)
  - [How the other rows were calculated](#how-the-other-rows-were-calculated)
- [The hosts](#the-hosts)
  - [Virtual private servers](#virtual-private-servers)
  - [Platforms as a service](#platforms-as-a-service)
  - [Managed databases and Redis on their own](#managed-databases-and-redis-on-their-own)
  - [Looked at and left out](#looked-at-and-left-out)
  - [Email](#email)
- [Unplugging AWS](#unplugging-aws)
  - [Where the boundary already is](#where-the-boundary-already-is)
  - [What a plug-in is](#what-a-plug-in-is)
  - [What stands in the way](#what-stands-in-the-way)
- [What an always-on Szop still lacks](#what-an-always-on-szop-still-lacks)
- [Where the brainstorm starts](#where-the-brainstorm-starts)
- [What was not checked](#what-was-not-checked)
- [Sources](#sources)

## Summary

- **Always on is realistic at about €5 a month, net,** on one virtual private server (VPS) running the app, PostgreSQL, Redis and a proxy for HTTPS with Docker Compose. By the load test and the load model below, that size is enough for 15 users and for 1000.
- **Today's AWS setup left on would cost $74–88 a month** for the same users. Most of it is the price of managed parts that cost the same with no traffic: the load balancer, the database, Redis and the public addresses.
- **Recommended:** AWS stays the on-demand demo and the place to learn a cloud platform; the always-on Szop runs on a VPS, from the same image.
- **The price of the cheap option is one machine.** Its failure is an outage, and system updates, backups and restores become the owner's work. Well above 1000 users the reason to spend more is availability, backups and support, not processor time.
- **AWS can be unplugged, and mostly already is.** The app is one image configured by environment variables, and the only AWS call in its code is the optional email transport. A second host is a second deployment folder around the same image, with no "host layer" inside the app.
- **The hosting is the small part of the work.** Backups with a tested restore, an outage alarm, email to people Szop has never met and a privacy notice are missing on every host, AWS included.

## What Szop needs from a host

From the code and `infra/`:

| Need | Today on AWS | What another host has to give |
|---|---|---|
| Run one container image (Node.js 24, amd64), at least one copy | Elastic Container Service (ECS) on Fargate | Docker, or a platform that runs an image |
| PostgreSQL 18 with a direct connection | RDS | The same version. Not through a pooler in transaction mode: the lock around migrations belongs to a database session |
| Redis, with Lua scripts (`EVAL`) | ElastiCache | Any Redis 8 or a compatible service; it holds the rate limits' counters today, and the event bus once live updates exist |
| HTTPS in front, passing the visitor's address on | Application Load Balancer (ALB) | A reverse proxy or the platform's own, at addresses `TRUSTED_PROXIES` can name |
| Sending email | Simple Email Service (SES) | SES from anywhere, or a provider over SMTP |
| Secrets as environment variables | Secrets Manager, Parameter Store | Any way to set variables |
| A process that is always running | Fargate task | No sleeping when idle: emails go out after the response, and the cleanup job ([PH-31](../roadmap.md#ph-31-automatic-cleanup)) and WebSockets ([PH-33](../roadmap.md#ph-33-live-updates)) are planned to live in the API |

The last row rules out hosts that stop the container between requests, or give it processor time only during one.

## How much load one instance carries

### The measurement

The image `szop:local`, with its own PostgreSQL 18.7 and Redis 8.12, on the owner's 16-core desktop, the containers limited to the processor shares in the table. Each virtual user is a guest who creates a list, adds 20 items and checks each one off, reading the list again after every check, with no pause between requests. The rate limits were raised out of the way. Every answer was 2xx; a first run with failing requests was thrown away. The runs took 12 to 15 seconds each. p95 is the time that 95% of requests stay under.

| Setup | 1 user | 5 users | 20 users |
|---|---|---|---|
| App on 0.25 vCPU and 512 MB, the demo's size; PostgreSQL on 1 vCPU | 31 requests/s, p95 84 ms | 34 requests/s, p95 488 ms | 28 requests/s, p95 2600 ms: overloaded |
| App on 1 vCPU; PostgreSQL on 1 vCPU | 107 requests/s, p95 12 ms | 186 requests/s, p95 65 ms | 169 requests/s, p95 219 ms |
| App, PostgreSQL and Redis together on 2 cores, as on a small VPS | not run | 224 requests/s, p95 41 ms | 250 requests/s, p95 102 ms |

"Users" here send requests back to back, which no person does: 20 of them stand for far more than 20 people. The desktop's cores are probably faster than those of a cheap VPS, so read the figures as an upper bound for one.

### Memory, start and database size

- **Memory under load:** the app 134–215 MB, PostgreSQL 50–93 MB, Redis 7–12 MB; 240–320 MB for the whole stack. A server with 2 GB has room to spare, one with 1 GB is enough but tight once the operating system and a proxy are added.
- **Start of the app:** on an empty database, with all migrations, 18.8 s at 0.25 vCPU and 4.4 s at 1 vCPU; on a migrated one 12.7 s and 3.4 s. With one copy of the app, each deployment is an outage of that length.
- **Database size:** 14 MB with 36 users and 575 items, 22 MB with 99 users and 1,900 items: about 130 KB a user, mostly the catalog each one gets. 1000 users are then about 130 MB and 20,000 about 2.6 GB, an extrapolation from two points.

### From users to requests

**Assumptions, not measurements:** 30% of the users are active on a day, one session is 80 requests, the busiest hour takes 15% of the day, and bursts inside it are 5 times its average.

| Users | Requests a day | Busiest hour, average | Bursts |
|---|---|---|---|
| 15 | about 360 | below 1 a minute | a few requests at once |
| 1000 | about 24,000 | 1 a second | 5 a second |
| 20,000 | about 480,000 | 20 a second | 100 a second |
| 100,000 | about 2,400,000 | 100 a second | 500 a second |

Next to the measurement: one 0.25 vCPU task covers 1000 users, two shared cores cover the bursts of 20,000 on paper (100 against 224–250), and 100,000 needs several copies of the app and a bigger database. Live updates ([PH-33](../roadmap.md#ph-33-live-updates)) will change the picture, since every open list then holds a connection.

### Repeating the measurement

[`compose.yaml`](2026-12-23-alternative-hosting-analysis/compose.yaml) starts the isolated stack and [`load.mjs`](2026-12-23-alternative-hosting-analysis/load.mjs) generates the load, so the phase can run the same test on a real VPS. From the folder, with the image built as `szop:local`:

```bash
APP_CPUS=1 docker compose up -d            # APP_CPUS, PG_CPUS, APP_MEM and PG_MEM set the limits
USERS=5 SECS=12 docker compose run --rm gen
docker compose down -v
```

For the third row, the running containers were put on the same two cores with `docker update --cpus 2 --cpuset-cpus 0,1 <the app, pg and rd containers>`.

## What it costs

### Comparison

A month, without tax, for the hosting only: no email, domain, backup storage or the owner's time. Dollars and euros are left as the hosts quote them.

| Host | Up to 15 users | 1000 users | 20,000 users |
|---|---|---|---|
| AWS as today, left on | $74–88 | $104 | about $309 |
| AWS Lightsail, one virtual machine | $6.86–11.77 | $11.77 | $23.54 |
| **VPS (OVHcloud, no commitment), recommended** | **€4.49** | **€4.49–8.49** | **€8.49–12.24** |
| Railway | about $5 | about $5–7 | not calculated |
| Fly.io, with Redis at Upstash | about $9 | $20–57 | about $105 |
| Render | about $23, or $13 with its free Redis | about $23 | about $92 |

The rows do not buy the same thing. A VPS or a Lightsail machine is one machine the owner looks after. AWS from 1000 users on has a standby database in a second data center. Render, Fly.io and Railway take the operating system and the deployment off the owner's hands.

### AWS left on

From the official price list for Frankfurt (`eu-central-1`), 730 hours a month:

| Part | Unit price | A month |
|---|---|---|
| Fargate task, 0.25 vCPU and 0.5 GB | $0.04656 per vCPU-hour, $0.00511 per GB-hour | $10.36 |
| ALB | $0.027 per hour, plus $0.008 per capacity unit | $19.71 |
| Each public IPv4 address: two for the ALB, one per task | $0.005 per hour | $3.65 |
| RDS `db.t4g.micro` with 20 GB | $0.019 per hour, $0.137 per GB | $16.61 |
| ElastiCache for Redis, `cache.t4g.micro` | $0.018 per hour | $13.14 |
| Hosted zone, secrets, logs, stored images | estimated | about $3.50 |

- **Up to 15 users:** the demo with one task is $74, with today's two tasks $88.
- **1000 users:** two tasks and the same database size in Multi-AZ (a standby in a second availability zone) are $104.
- **20,000 users:** four tasks of 0.5 vCPU and 1 GB, `db.t4g.medium` in Multi-AZ with 50 GB, and two `cache.t4g.small` nodes are about $309.

None of these has a firewall, a content delivery network, alarms or paid support. [ADR 0008](../decisions/0008-hosting.md), decision 1 estimated an always-on AWS at roughly €30–50 a month; that was before the second task ([ADR 0040](../decisions/0040-two-tasks-details.md)) and Redis ([ADR 0088](../decisions/0088-redis-and-limits.md)).

**Lightsail** is AWS's simple virtual machine, with the address included, in Frankfurt: 0.5 GB $4.91, 1 GB $6.86, 2 GB $11.77, 4 GB $23.54. It is the VPS option for staying with AWS, at more than twice OVHcloud's price for half the memory.

### How the other rows were calculated

- **VPS:** VPS-1 for 15 users; VPS-1 or VPS-2 for 1000; VPS-2 or VPS-3 for 20,000. All on one machine.
- **Railway:** 0.32 GB of memory at $10 a GB plus an assumed 0.05 vCPU at $20 is $4.20, inside the $5 plan. 0.5 GB and 0.1 vCPU are $7.
- **Fly.io,** Frankfurt prices, 1.154 times the listed ones:
  - 15 users: one machine with 512 MB $5.07, Developer Postgres $4, free Upstash: $9.07. That is above the $5 of usage the free plan includes, and past it Fly.io bills the whole month.
  - 1000 users: two machines $10.14, about $5.76 of Upstash commands, and Developer Postgres $4 ($20) or Basic $38 with 10 GB ($57).
  - 20,000 users: four machines $20.28, Starter Postgres $72 with 10 GB $2.80, and Upstash's fixed plan from $10 ($105). **Not verified:** whether that plan carries the 58 million commands a month this load makes. Paid per command they are about $115, which makes the row about $210, so a Redis of its own on Fly.io would be the better choice.
- **Render:**
  - 15 and 1000 users: web $7, Postgres $6, Redis (Key Value) $10; $13 in all with the free Key Value.
  - 20,000 users: two web services with 2 GB $50, Postgres 1 GB $19 with 10 GB $3, Key Value 1 GB $20.

## The hosts

Read on 2026-12-23, prices a month without tax unless noted.

### Virtual private servers

| Host | Plan | Price | Notes |
|---|---|---|---|
| OVHcloud | VPS-1: 2 cores, 4 GB, 40 GB | €4.49, or €3.81 for 12 months | A weekly backup is included. Prices from its public catalogue; the sizes from a summary of its page, less certain |
| | VPS-2: 4 cores, 8 GB, 75 GB | €8.49, or €7.21 | |
| | VPS-3 | €12.24, or €10.40 | Size not recorded |
| | VPS-4 | €23.49, or €19.96 | Size not recorded |
| Hetzner | CX23: 2 vCPU, 4 GB | €5.99 | With IPv4 and 20 TB of traffic. **Every cost-optimized plan was shown as currently unavailable** |
| | CX33 | €8.99 | |
| | CX43 | €16.49 | |
| | CAX11, an ARM processor | €6.49 | Needs an arm64 image |
| | Load balancer LB11 | €7.49 | Two CX33 behind it are about €25 |
| netcup | VPS 500 G12.5: 2 cores, 4 GB, 64 GB | €8.26 | Unclear whether tax is included |
| | VPS 1000: 4 cores, 8 GB | €14.50 for 12 months | The same |

**For:** the lowest price, a fixed bill, everything Szop needs on one machine, and the stack already exists as the `app` profile of `compose.yaml`. **Against:** one machine; the owner patches the system, watches it and restores it.

### Platforms as a service

| Host | What was read |
|---|---|
| Render | Web service with 0.5 CPU and 512 MB $7, with 1 CPU and 2 GB $25. Postgres 256 MB $6, 1 GB $19, storage $0.30 a GB. Key Value (Redis) 256 MB $10, 1 GB $20; a free one of about 25 MB, by a secondary source. A free web service sleeps after 15 minutes and a free Postgres expires after 30 days. 5 GB of outgoing traffic, then $0.15 a GB |
| Fly.io | Machine with 2 shared CPUs and 512 MB $4.39, about $5.07 in Frankfurt. Managed Postgres: Developer $4 (256 MB, failover, daily backup, no point-in-time restore, pauses when no client is connected, no pooling), Basic $38 (1 GB), Starter $72 (2 GB), Launch $282; storage $0.28 a GB. A dedicated IPv4 $2, outgoing traffic $0.02 a GB |
| Railway | Hobby $5, including $5 of usage. Memory $10 a GB, processor $20 a vCPU, volume $0.15 a GB, outgoing traffic $0.05 a GB |

**For:** the platform runs the machine, HTTPS and the deployment. **Against:** more expensive than a VPS as soon as the database has to be a real one, and all three need the proxy question settled first ([What stands in the way](#what-stands-in-the-way)).

### Managed databases and Redis on their own

- **Neon (PostgreSQL):** free with 100 compute-hours, 1 GB and 5 GB of outgoing traffic. The free database always sleeps after 5 minutes and wakes in "a few hundred milliseconds"; restore reaches 6 hours back. Paid: $0.106 a compute-hour and $0.35 a GB, restore up to 7 days back at $0.20 a GB. At the smallest size, 0.25 of a compute unit, 3 hours awake a day are 22.5 compute-hours (free) and 18 hours a day 135 (about $14). An uptime monitor must call `/api/live`: `/api/health` queries the database and would keep it awake.
- **Upstash (Redis):** free up to 500,000 commands a month and about 250 MB, then $0.20 per 100,000; fixed plans from $10. A script counts as one command plus one for each call inside it, about 4 for each request to Szop: 43,000 a month for 15 users (free), 2.9 million for 1000 (about $6), 58 million for 20,000 (about $115).

Next to a VPS they are worth a thought only for the database: a managed one takes backups and restores off the owner, for more money and a slower connection.

### Looked at and left out

- **Google Cloud Run:** about $45 a month for one always-on instance with 1 vCPU and 0.5 GB, without a database. The cheap mode, billed by request, gives no processor time between requests, which breaks background emails, WebSockets and the cleanup job.
- **Oracle Cloud's Always Free machines:** reportedly halved in 2026 to 2 processors and 12 GB on ARM, with reports of no capacity and of terminated machines. Free, but nothing to promise people a service on; needs an arm64 image.
- **Cloudflare Tunnel** in front of a machine at home: available on every plan; whether WebSockets pass through it was not confirmed.

### Email

| Provider | Price | Limit that matters |
|---|---|---|
| Amazon SES | $0.10 per 1,000, or $0.16 on Essentials, the default for new accounts since 2026-07-21 | Szop's account is in the SES sandbox: verified addresses only, 200 a day. AWS has to approve production access |
| Resend | Free up to 3,000 a month, then $20 for 50,000 | 100 a day on the free plan |
| Brevo | Free | 300 a day, by a secondary source: its price page could not be read |

SES works from any host: at Szop's own cap of 150 emails a day ([LIM-4](../requirements/LIM-limits.md#lim-4)) it costs at most $0.45–0.72 a month. Off AWS its client needs access keys in the environment, which was not tried.

## Unplugging AWS

### Where the boundary already is

The app does not know that it runs on AWS:

- **One image** for every environment, serving the API and the built web app.
- **Every setting is an environment variable,** checked at start in `apps/api/src/config.ts`.
- **One use of the AWS SDK in the app's source,** the SES transport in `apps/api/src/email/sender.ts`, chosen with `EMAIL_TRANSPORT`; the other transport is plain SMTP.
- **One AWS default:** with `DATABASE_TLS=verify-full` the API trusts Amazon's certificate bundle, unless `DATABASE_CA_FILE` names another.
- **It already runs without AWS:** `compose.yaml` has the profiles `app`, `scale` and `prodlike`, and the load test ran the same image on settings alone.

Everything AWS-specific is outside the app: 3,398 lines of Terraform in `infra/`, and the workflows `demo-up.yml` and `demo-down.yml` (742 lines).

### What a plug-in is

**To decide:** where the difference between hosts lives.

- **A deployment folder per host, around one image (recommended).** `infra/` stays the AWS one; a VPS gets, for example, `deploy/vps/` with a Compose file, the proxy's configuration and a runbook. What they share is a contract that already exists: the image, the environment variables, PostgreSQL, Redis, a proxy that passes the visitor's address on, and a way to send email.
- **A host abstraction inside the app or one set of Terraform modules for all hosts.** Not recommended: the app has nothing to abstract, since the settings already do it, and a load balancer with managed services has little in common with one machine running Compose. The shared layer would be code to maintain that saves nothing.

So the answer to "one universal app, deployable on several hosts" is yes. **The cost is in the number of targets:** each one has to be deployed, tested and kept up to date, or it stops working without anyone noticing. Two are enough: AWS for learning, a VPS for always on.

### What stands in the way

| # | Needed for | Problem | To do |
|---|---|---|---|
| 1 | Any email provider other than SES | The SMTP transport sends without a login and does not insist on encryption, so no real provider accepts it | Settings for the user, the password and TLS in `config.ts`, used in `sender.ts` |
| 2 | Every host outside AWS | The image is pushed only to Szop's private registry on AWS (ECR), which another host cannot pull from without AWS credentials | Publish the image to GitHub's container registry too |
| 3 | Render, Railway, Fly.io | `TRUSTED_PROXIES` takes only known addresses. Where the platform's proxy has no published ones, all visitors look like one address and share one limit of 10 new guests an hour ([LIM-4](../requirements/LIM-limits.md#lim-4)) | Find each platform's proxy ranges, or change how the proxy is trusted ([ADR 0025](../decisions/0025-web-security-baseline-details.md), decision 7). Not needed on a VPS, where the proxy is Szop's own |
| 4 | A managed database outside AWS | The slim image has no system certificate file, and the API trusts only Amazon's bundle by default, so the connection is refused | Mount the provider's certificate file and set `DATABASE_CA_FILE` |
| 5 | An email provider other than SES | The domain tells receivers to reject mail that is not signed for it (DMARC `p=reject`, and an SPF record that allows no sender at the apex), so mail from a new provider would be rejected | DKIM records for the new provider in the domain's DNS |
| 6 | ARM machines only | The image is built for amd64 | An arm64 build; not needed on the recommended VPS |

For the recommended VPS with SES, only number 2 is required.

## What an always-on Szop still lacks

**Problem:** the demo starts empty and is destroyed after a session, so nothing protects data that is meant to last, and nobody is told when the service stops. This holds on every host. [OP-033](https://github.com/luiki-dev/szop/issues/116) already lists most of it.

**To do:**

- **Backups of the database, off the machine, with a restore that has been tried.** A VPS provider's weekly backup may lose a week of lists.
- **An alarm for an outage,** from outside the host, calling `/api/live`.
- **System updates** on a VPS, for the operating system, Docker, PostgreSQL and Redis.
- **Email to strangers:** SES production access, or another provider. Szop's own cap of 150 emails a day also has to rise at 1000 users, since one busy day of registrations uses it up.
- **A privacy notice,** once people outside the owner's circle leave an email address.
- **The rest of OP-033:** a content delivery network with a firewall, error tracking, a storage alarm, separate database roles for migrations and for the running app. Its Multi-AZ database applies to AWS only; on one machine the backups take its place.

## Where the brainstorm starts

**To decide:**

1. **Who the always-on Szop is for:** the owner and people they know (up to 15), or anyone. This settles email, the privacy notice and how much protection is needed. No recommendation: it is the owner's call.
2. **The host:** a VPS (recommended), Lightsail, or a platform. OVHcloud was the cheapest on the day; check Hetzner's availability again.
3. **Email:** SES with production access (recommended: no code change, about the cheapest), or a provider over SMTP.
4. **How a new version gets there:** by hand from a runbook, or a workflow; and whether a release waits for the owner's approval as the demo does.
5. **What happens to the domain:** the demo and the always-on Szop cannot both be at `szop.dzwoniec.com`.

**Proposed scope:** the image in GitHub's registry, `deploy/vps/` with a runbook, backups with a tried restore, an outage alarm, and SMTP with a login only if question 3 picks a provider other than SES. The phase's ADR revisits [ADR 0008](../decisions/0008-hosting.md), decision 1 (short sessions on demand) and decision 2 (a VPS rejected because it teaches less about cloud platforms): both stay true for the demo, and an always-on Szop is a second purpose next to it.

## What was not checked

- **No outside host was tried.** No image was deployed and no email sent; SES with keys off AWS is expected to work, not proven.
- **The processor of a cheap VPS** is probably slower than the desktop's cores the load test ran on. The margin is large (5 requests a second needed for 1000 users, over 200 measured), but it is not a measurement.
- **The load model is an assumption.** Szop has no users to measure.
- **OVHcloud's sizes** come from a summary of its page. **Hetzner's plans** could not be ordered on the day.
- **The rows for Railway, Fly.io and Render** are calculations from unit prices, not quotes, and Upstash's fixed plan was not checked against its limits.
- **The proxy addresses** of Render, Railway and Fly.io.
- **Not in any price:** tax, backup storage, a monitoring service, the owner's time.

## Sources

Read on 2026-12-23.

- AWS: the [price list for RDS](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/eu-central-1/index.csv) and the same API for the other services; [SES pricing](https://aws.amazon.com/ses/pricing/)
- OVHcloud: the [public VPS catalogue](https://api.ovh.com/1.0/order/catalog/public/vps?ovhSubsidiary=IE) and the [VPS page](https://www.ovhcloud.com/en-ie/vps/)
- Hetzner: [cost-optimized plans](https://www.hetzner.com/cloud/cost-optimized/), [load balancer](https://www.hetzner.com/cloud/load-balancer/)
- netcup: [VPS](https://www.netcup.com/en/server/vps)
- Render: [pricing](https://render.com/pricing.md), [free tiers compared](https://render.com/articles/platforms-with-a-real-free-tier-for-developers-in-2026)
- Fly.io: [pricing](https://fly.io/pricing.md), [Managed Postgres](https://fly.io/docs/mpg)
- Railway: [plans](https://docs.railway.com/pricing/plans.md)
- Neon: [plans](https://neon.com/docs/introduction/plans)
- Upstash: [pricing](https://upstash.com/pricing/redis.md), [billing](https://upstash.com/docs/redis/overall/billing)
- Google Cloud: [Cloud Run pricing](https://cloud.google.com/run/pricing)
- Oracle Cloud: [Always Free resources](https://docs.oracle.com/iaas/Content/FreeTier/resourceref.htm), [a user's breakdown of the free tier](https://fullmetalbrackets.com/blog/oci-free-tier-breakdown)
- Email: [Resend](https://resend.com/pricing), [Brevo](https://www.brevo.com/pricing/)
