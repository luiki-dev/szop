// The load generator of ../2026-12-23-alternative-hosting-analysis.md: USERS
// virtual users for SECS seconds against BASE, each a guest who creates a list,
// adds 20 items and checks each one off, with no pause between requests. Any
// answer other than 2xx stops the run, so a run that prints numbers is valid.
import { randomUUID } from "node:crypto";
const base = process.env.BASE,
  users = +process.env.USERS,
  secs = +process.env.SECS;
const lat = {},
  status = {};
let bytes = 0,
  sessions = 0;
const end = Date.now() + secs * 1000;
async function call(kind, method, path, jar, body) {
  const t = performance.now();
  const r = await fetch(base + path, {
    method,
    headers: {
      "sec-fetch-site": "same-origin",
      origin: base,
      "accept-encoding": "br",
      ...(body && { "content-type": "application/json" }),
      ...(jar.c && { cookie: jar.c }),
    },
    body: body && JSON.stringify(body),
  });
  const buf = await r.arrayBuffer();
  bytes += buf.byteLength;
  (lat[kind] ??= []).push(performance.now() - t);
  const k = `${kind} ${r.status}`;
  status[k] = (status[k] ?? 0) + 1;
  const sc = r.headers.getSetCookie();
  if (sc.length) jar.c = sc.map((s) => s.split(";")[0]).join("; ");
  if (!r.ok) {
    console.error(
      `FAILED ${kind} ${r.status} ${Buffer.from(buf).toString().slice(0, 200)}`,
    );
    process.exit(1);
  }
}
async function user() {
  while (Date.now() < end) {
    const jar = {};
    await call("guest", "POST", "/api/auth/sign-in/anonymous", jar, {});
    await call("catalog", "GET", "/api/catalog", jar);
    const id = randomUUID();
    await call("newlist", "POST", "/api/lists", jar, { id, name: "Zakupy" });
    const items = Array.from({ length: 20 }, (_, i) => ({
      id: randomUUID(),
      name: "Produkt " + i,
      quantity: 1000,
    }));
    for (const it of items) {
      if (Date.now() > end) return;
      await call("additem", "POST", `/api/lists/${id}/items`, jar, it);
    }
    for (const it of items) {
      if (Date.now() > end) return;
      await call("check", "PATCH", `/api/lists/${id}/items/${it.id}`, jar, {
        checked: true,
      });
      await call("getlist", "GET", `/api/lists/${id}`, jar);
    }
    await call("lists", "GET", "/api/lists", jar);
    sessions++;
  }
}
await Promise.all(Array.from({ length: users }, user));
const p = (a, q) =>
  a.sort((x, y) => x - y)[Math.floor(a.length * q)].toFixed(0);
const all = Object.values(lat).flat();
console.log(
  `users=${users} req/s=${(all.length / secs).toFixed(0)} p50=${p(all, 0.5)}ms p95=${p(all, 0.95)}ms p99=${p(all, 0.99)}ms sessions=${sessions} avgBytes=${(bytes / all.length).toFixed(0)}`,
);
for (const [k, a] of Object.entries(lat))
  console.log(`  ${k}: n=${a.length} p50=${p(a, 0.5)} p95=${p(a, 0.95)}`);
console.log("  " + JSON.stringify(status));
