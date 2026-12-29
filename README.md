# Szop

Szop is a web application for tracking shopping lists — not only groceries, but any kind of shopping: a hardware store run, party supplies, a renovation project.

It is built for the phone in your hand in the store as much as for planning at a desk, and you can start using it right away, without creating an account.

## Features

- **Shopping lists** — create, rename and delete lists. Archive the ones you are done with, duplicate an existing list, or uncheck everything to reuse the same list next week.
- **Adding items** — type into one input and Szop suggests products from your catalog, or press enter to add whatever you typed as a one-off item (and optionally save it to the catalog). You can also browse the catalog by category and add several products at once.
- **Item details** — every item can carry a quantity, a unit, a short note and a price. The list totals what you have bought and what is still ahead of you.
- **Shopping** — check items off as you go: they drop into the cart at the bottom, so the list shows only what is left.
- **Your own catalog and categories** — Szop starts you off with a predefined product catalog and a category tree, and both are yours to change: add, rename, remove, and nest categories up to five levels deep.
- **Ordering that matches the store** — arrange your categories in the order you actually walk the aisles, and every list sorts itself that way. Prefer a plain list instead? Turn category sorting off and items stay in the order you added them.
- **Templates** — keep reusable sets of items, like a camping trip or a weekly shop, and start a new list from one in a tap.
- **Accounts and guest mode** — use Szop without signing up: your lists are kept on our server and tied to this browser. Create an account and your lists, catalog and categories come with you to every device.
- **Sharing** — share a list by a link, copied or sent by email, as "Can shop" (check items off) or "Can edit" (add, change and remove items). Whoever opens the link can join with an account or as a guest, and you can change what they may do or remove them at any time.
- **Live updates** — everyone on a shared list sees the others' changes as they happen.
- **Contacts** — keep the people you share with, and Szop suggests them as you type.
- **Notes** — a list can carry a note, and web addresses in notes open as links.
- **Currencies** — choose from ten, and give each list its own.
- **Languages** — Polish, Ukrainian and English.
- **Keyboard** — everything works without a mouse, with shortcuts for what you do often.

## Future ideas

- Themes, including choosing light or dark mode yourself (for now, Szop follows your device's setting)
- Android application
- Advanced functionality for subscribers
- AI-driven list creation: from a dish's name, from a photo of a paper list or a recipe, and for events and projects
- Social login
- Multiple store layouts to pick from per list
- Manual ordering of items on a list
- Offline use: checking items off at first, full editing later, with changes syncing when you are back online
- Installing Szop on your phone's home screen, like an app
- An admin panel for the predefined catalog, users and moderation

## Tech stack

- **Frontend** — React single-page application built with Vite, React Router, TanStack Query and React Hook Form, styled with Tailwind CSS and shadcn/ui components on Base UI
- **Backend** — Node.js with Fastify, REST API
- **Shared** — Zod schemas and domain rules used by both frontend and backend, all in TypeScript
- **Database** — PostgreSQL with Drizzle
- **Authentication** — Better Auth, cookie-based sessions

## Development

Szop is a pnpm monorepo in TypeScript. You need Node.js 24, pnpm and Docker.

```bash
pnpm install
cp apps/api/.env.example apps/api/.env
pnpm db:up   # PostgreSQL, Redis and a local mailbox, in Docker
pnpm dev     # the API and the web app's dev server
```

Then open `http://localhost:5173`. `pnpm build` and `pnpm start` run the app the production way instead: the API serves the built page and itself on one port, `http://localhost:3000`.

`pnpm check` runs the linter, the formatter, the translation and type checks and the tests; `pnpm test:e2e` runs the end-to-end tests. Every script is in `package.json`.

The project's documentation is kept in a separate, private repository. Comments in the code refer to it by ID: `ADR 0009` is a decision, `PH-32` a phase, `OP-070` an open point and `LST-7` a requirement.
