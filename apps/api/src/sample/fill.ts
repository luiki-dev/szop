// Purpose: writes the sample data of content.ts into one account.
// Logic: everything is one transaction that locks the account's row, so a
// failure leaves nothing and two runs cannot both fill it. Only a verified
// account with no list, no template, no saved category order and an unchanged
// catalog is filled.
// Without an address it first makes the local account, and refuses any
// database that is not on this machine, in a local container included. The
// second person has no row in `accounts`, so nobody can log in as them; they
// are made once, and a user with their address who has such a row is refused.
// Exports: `runSample` (used by sample-data.ts; true when it made the local
// account, so its password is the one below), `fillSample`, `SampleRefused`
// (what a refusal throws), `sampleAccount` (the local account's address and
// password) and `friendEmail`.

import { languageSchema, uuidv7, type Language } from "@szop/shared";
import { hashPassword } from "better-auth/crypto";
import { and, eq, sql } from "drizzle-orm";
import { ownWorkspace, type Executor } from "../access/workspace.ts";
import { readCatalog, readCurrency } from "../catalog/repository.ts";
import { catalogIn, type Seed } from "../catalog/seed.ts";
import {
  accounts,
  categories,
  categoryOrders,
  listItems,
  listMembers,
  lists,
  products,
  templateItems,
  templates,
  units,
  users,
  workspaces,
} from "../db/schema.ts";
import { inLanguage } from "../i18n/i18n.ts";
import { changedByGuest } from "../import/repository.ts";
import { friend, sample, type SampleItem } from "./content.ts";

export const sampleAccount = {
  email: "sample@example.com",
  password: "sample-shopping-list",
};
export const friendEmail = "sample-friend@szop.invalid";

// postgres-tls is the production-like copy's, a name only its network has.
const localHosts = ["127.0.0.1", "localhost", "::1", "postgres-tls"];

export class SampleRefused extends Error {}

// For what the code above it makes sure is there.
function found<Value>(value: Value | undefined): Value {
  // Stryker disable next-line ConditionalExpression: it only narrows the type, no caller is left without the value
  // Stryker disable next-line StringLiteral: the same, nothing shows the message
  if (value === undefined) throw new Error("Sample data: a row is missing.");
  return value;
}

// The user's ID, made when the address has none.
async function userOf(
  tx: Executor,
  values: typeof users.$inferInsert,
): Promise<{ id: string; language: Language | null; created: boolean }> {
  const [created] = await tx
    .insert(users)
    .values(values)
    .onConflictDoNothing()
    .returning({ id: users.id, language: users.language });
  if (created) return { ...created, created: true };
  const [row] = await tx
    .select({ id: users.id, language: users.language })
    .from(users)
    .where(eq(users.email, values.email));
  return { ...found(row), created: false };
}

export async function runSample(
  db: Executor,
  seed: Seed,
  { address, databaseHost }: { address?: string; databaseHost: string },
): Promise<boolean> {
  if (address === undefined && !localHosts.includes(databaseHost)) {
    throw new SampleRefused(
      "Without --user the command runs only on a local database.",
    );
  }
  return db.transaction(async (tx) => {
    if (address !== undefined) {
      const [user] = await tx
        .select({ id: users.id, language: users.language })
        .from(users)
        .where(eq(users.email, address.toLowerCase()));
      if (!user) throw new SampleRefused("No account has that address.");
      const language = languageSchema.catch("en").parse(user.language);
      await fillSample(tx, seed, { userId: user.id, language });
      return false;
    }
    const user = await userOf(tx, {
      name: "Sample",
      email: sampleAccount.email,
      emailVerified: true,
      language: "pl",
      currency: "PLN",
    });
    if (user.created) {
      await tx.insert(accounts).values({
        userId: user.id,
        accountId: user.id,
        providerId: "credential",
        password: await hashPassword(sampleAccount.password),
      });
    }
    await fillSample(tx, seed, {
      userId: user.id,
      language: languageSchema.catch("pl").parse(user.language),
    });
    return user.created;
  });
}

export function fillSample(
  db: Executor,
  seed: Seed,
  { userId, language }: { userId: string; language: Language },
): Promise<void> {
  // The language of a workspace made here: its catalog and its currency.
  return inLanguage(language, () =>
    db.transaction((tx) => fill(tx, seed, userId, language)),
  );
}

async function checkUntouched(tx: Executor, workspaceId: string) {
  const ownRows = [
    ...(await tx
      .select()
      .from(lists)
      .where(eq(lists.workspaceId, workspaceId))
      .limit(1)),
    ...(await tx
      .select()
      .from(templates)
      .where(eq(templates.workspaceId, workspaceId))
      .limit(1)),
  ];
  if (ownRows.length > 0) {
    throw new SampleRefused("The account already has a list or a template.");
  }
  for (const table of [categories, units, products, categoryOrders]) {
    const changed = await tx
      .select()
      .from(workspaces)
      .innerJoin(table, eq(table.workspaceId, workspaces.id))
      .where(and(eq(workspaces.id, workspaceId), changedByGuest(table)))
      .limit(1);
    if (changed.length > 0) {
      throw new SampleRefused("The account's catalog was changed.");
    }
  }
}

async function fill(
  tx: Executor,
  seed: Seed,
  userId: string,
  language: Language,
): Promise<void> {
  const [user] = await tx
    .select({ verified: users.emailVerified, guest: users.isAnonymous })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user?.verified || user.guest) {
    throw new SampleRefused("The account is not verified.");
  }
  const context = await ownWorkspace(tx, { id: userId }, seed);
  const { workspaceId } = context;
  await checkUntouched(tx, workspaceId);

  // The account's own categories and products.
  const catalog = await readCatalog(tx, context);
  const categoryIds = new Map<string, string>();
  const nextPosition = new Map<string | null, number>();
  for (const category of catalog.categories) {
    const next = nextPosition.get(category.parentId) ?? 0;
    nextPosition.set(category.parentId, Math.max(next, category.position + 1));
  }
  for (const [key, category] of Object.entries(sample.categories)) {
    const id = uuidv7();
    const parentId =
      "parent" in category ? found(categoryIds.get(category.parent)) : null;
    const position = nextPosition.get(parentId) ?? 0;
    nextPosition.set(parentId, position + 1);
    categoryIds.set(key, id);
    await tx.insert(categories).values({
      workspaceId,
      id,
      parentId,
      position,
      name: category.name[language],
      icon: "icon" in category ? category.icon : null,
      // Not the transaction's time, which a workspace made above has too:
      // the row must count as the user's own.
      createdAt: sql`clock_timestamp()`,
    });
  }

  // A starting product by its English name: its ID is the seed's. One the
  // workspace has deleted comes without its category and unit.
  const named = new Map(
    catalogIn(seed, language).products.map((p) => [p.id, p]),
  );
  const startingId = new Map(seed.products.map((p) => [p.name, p.id]));
  const unitByName = new Map(seed.units.map((u) => [u.name, u.id]));
  const idsOf = (rows: { id: string }[]) => new Set(rows.map((row) => row.id));
  const present = (has: Set<string>, id: string | null | undefined) =>
    id && has.has(id) ? id : null;
  const mine = idsOf([...catalog.categories, ...catalog.units]);

  // `has`: the categories and units of the workspace the item goes into.
  const resolve = (item: SampleItem, has: Set<string>) => {
    if (item.own !== undefined) {
      const product = sample.products[item.own];
      return {
        name: product.name[language],
        categoryId: found(categoryIds.get(product.category)),
        unitId: present(has, unitByName.get(product.unit)),
      };
    }
    const product = found(named.get(found(startingId.get(item.product))));
    return {
      name: product.name,
      categoryId: present(has, product.categoryId),
      unitId: present(has, product.unitId),
    };
  };

  await tx.insert(products).values(
    Object.keys(sample.products).map((key) => ({
      workspaceId,
      id: uuidv7(),
      ...resolve({ own: key as keyof typeof sample.products }, mine),
      price: null,
      createdAt: sql`clock_timestamp()`,
    })),
  );

  const start = Date.now();
  // Items are shown in the order of their IDs, one per millisecond.
  const itemsOf = (
    items: SampleItem[],
    into: string,
    has: Set<string>,
    checkedBy: string,
  ) =>
    items.map((item, i) => ({
      workspaceId: into,
      id: uuidv7(start + i),
      ...resolve(item, has),
      quantity: item.quantity ?? null,
      price: item.price ?? null,
      note: item.note?.[language] ?? null,
      ...(item.bought && { checkedAt: new Date(), checkedBy }),
    }));

  const currency = await readCurrency(tx, context);
  // Lists are shown newest first.
  const listsWithId = sample.lists.map((list, i) => ({
    ...list,
    id: uuidv7(start - i),
  }));
  for (const { id, ...list } of listsWithId) {
    await tx.insert(lists).values({
      workspaceId,
      id,
      name: list.name[language],
      currency,
      sortByCategory: !list.plain,
      archivedAt: list.archived ? new Date() : null,
      note: list.note?.[language] ?? null,
    });
    if (list.items.length === 0) continue;
    await tx.insert(listItems).values(
      itemsOf(list.items, workspaceId, mine, userId).map((row) => ({
        ...row,
        listId: id,
      })),
    );
  }

  for (const template of sample.templates) {
    const templateId = uuidv7();
    await tx.insert(templates).values({
      workspaceId,
      id: templateId,
      name: template.name[language],
      currency,
    });
    await tx.insert(templateItems).values(
      itemsOf(template.items, workspaceId, mine, userId).map((row) => ({
        ...row,
        templateId,
      })),
    );
  }

  // The second person: one of my lists is shared with them, and one of theirs
  // with me.
  const other = await userOf(tx, {
    name: friend.name,
    email: friendEmail,
    emailVerified: true,
    language,
  });
  const [login] = await tx
    .select({ id: accounts.id })
    .from(accounts)
    .where(eq(accounts.userId, other.id));
  if (login) {
    throw new SampleRefused("The second person's address has an account.");
  }
  const theirs = await ownWorkspace(tx, { id: other.id }, seed);
  const theirCatalog = await readCatalog(tx, theirs);
  const theirListId = uuidv7();
  await tx.insert(lists).values({
    workspaceId: theirs.workspaceId,
    id: theirListId,
    name: friend.list.name[language],
    currency: await readCurrency(tx, theirs),
  });
  await tx
    .insert(listItems)
    .values(
      itemsOf(
        friend.list.items,
        theirs.workspaceId,
        idsOf([...theirCatalog.categories, ...theirCatalog.units]),
        other.id,
      ).map((row) => ({ ...row, listId: theirListId })),
    );
  const shared = found(listsWithId.find((list) => list.shared));
  await tx.insert(listMembers).values([
    { userId: other.id, workspaceId, listId: shared.id, role: "shopper" },
    {
      userId,
      workspaceId: theirs.workspaceId,
      listId: theirListId,
      role: "editor",
    },
  ]);
}
