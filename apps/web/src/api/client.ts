// Purpose: all the other calls to the API: health, catalog, categories, units,
// products, the starting catalog's language, the workspace's currency, lists,
// templates, saved orders, items, the sharing of a list, the contacts and the
// import.
// Logic: gives up after 10 seconds and turns a failed answer into one kind of
// error. Offline a write fails without being sent. When a write to lists,
// items, products or the currency gets a 401 [Unauthorized], it signs in as a
// guest, once for all tabs, and repeats the call; a guest that has become an
// account is sent to the login page, keeping the token of an invitation open
// there, and so is an account whose session ended (account-marker.ts). Reads
// and the import do not sign in; a read answered session_ended without the
// marker is repeated once. A "template/<id>" in the place of a list's ID
// (`templateOwner`) sends the list, item and rename calls to /api/templates and
// gives the answers a list's shape, so the template editor reuses the list's
// hooks.
// Exports: one function per call, used by the query hooks and the router, and
// helpers: for sending (`send`, `deadline`, `failure`, `errorCode`,
// `guestSignIn`, used by auth.ts) and for telling the user about an error
// (`ApiRequestError`, `notSaved`, `withAdvice`, `refusalText`, used by the
// hooks and screens); for a list's or template's owner key (`templateOwner`,
// `isTemplateOwner`) and its screen's address (`pagePath`).

import { t } from "@lingui/core/macro";
import { onlineManager } from "@tanstack/react-query";
import { z } from "zod";
import {
  apiErrorSchema,
  catalogCategorySchema,
  catalogProductSchema,
  catalogUnitSchema,
  categoryOrderPositionsSchema,
  categoryOrderSchema,
  categoryOrdersResponseSchema,
  catalogResponseSchema,
  contactsResponseSchema,
  discardedSchema,
  healthSchema,
  importedSchema,
  importSummarySchema,
  listItemSchema,
  listSchema,
  listsResponseSchema,
  listWithItemsSchema,
  shareLinkSchema,
  sharingResponseSchema,
  startingChangedSchema,
  startingLanguageSchema,
  templateItemSchema,
  templateSchema,
  templatesResponseSchema,
  templateWithItemsSchema,
  type CatalogCategory,
  type CatalogProduct,
  type CatalogResponse,
  type CatalogUnit,
  type CategoryOrder,
  type CategoryOrderPositions,
  type CategoryPositions,
  type ContactsResponse,
  type CreateContact,
  type UpdateContact,
  type CurrencyCode,
  type CheckItems,
  type CreateCategory,
  type CreateCategoryOrder,
  type CreateItem,
  type CreateItems,
  type CreateList,
  type CreateProduct,
  type CreateTemplate,
  type CreateUnit,
  type Health,
  type ImportSummary,
  type Language,
  type List,
  type ListItem,
  type ListWithItems,
  type PutNote,
  type UpdateItem,
  type OrderCategories,
  type StartingLanguage,
  type Template,
  type UpdateCategory,
  type UpdateCategoryOrder,
  type UpdateList,
  type UpdateProduct,
  type UpdateUnit,
  currencyChangedSchema,
  type Invite,
  type ShareLink,
  type ShareRole,
  type SharingResponse,
} from "@szop/shared";
import { hasAccount, openEndedLogin } from "./account-marker.ts";
import { connectedFetch } from "./connection.ts";
import { keepJoin } from "../sharing/join-token.ts";

// What an unreadable JSON body becomes.
// Stryker disable next-line ArrowFunction: `null` and `undefined` are both an unreadable body, handled the same
const unreadable = () => null;

// How long a request may wait for the server, and what a request that waited
// that long fails with.
export const timeLimit = 10_000;
export const timeoutMessage = () => t`The server didn't answer in time.`;

// A signal that aborts with our own error after the limit, so fetch rejects
// with it as it is. Not AbortSignal.timeout: Vitest's fake timers do not
// drive it.
export function deadline(): AbortSignal {
  const controller = new AbortController();
  setTimeout(() => {
    controller.abort(new Error(timeoutMessage()));
  }, timeLimit);
  return controller.signal;
}

// Every request has a time limit. A 200 and a 503 both carry a health body: the
// 503 says the database is down, which is an answer, not a failure of the
// request. Anything else, or a body that does not match the schema, is an
// error.
export async function getHealth(): Promise<Health> {
  const response = await connectedFetch("/api/health", { signal: deadline() });
  if (response.status !== 200 && response.status !== 503) {
    throw new Error(`GET /api/health answered ${String(response.status)}`);
  }
  return healthSchema.parse(await response.json());
}

// An error body carries a message worth showing; anything else only the
// status. A 200 whose body is not a catalog (the SPA and the API from
// different deploys) is an error too, not a crash further on.
export async function getCatalog(): Promise<CatalogResponse> {
  const response = await read("/api/catalog");
  if (response.status !== 200) {
    throw await failure("GET", "/api/catalog", response);
  }
  const body: unknown = await response.json().catch(unreadable);
  const catalog = catalogResponseSchema.safeParse(body);
  if (!catalog.success) {
    throw new Error(t`The catalog came in a shape this page does not know`);
  }
  return catalog.data;
}

// A failed request to the lists API; the status lets a page tell "not found"
// from "unreachable", and the code, when the body had one, tells a refusal.
export class ApiRequestError extends Error {
  readonly status: number;
  readonly code: string | undefined;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

// Whether a failed change leaves the user unsure it was saved: false only for
// a refusal with its own message (a 4xx but 401), which a retry would not
// change; true for a timeout, no network, a 5xx, a second 401 and an
// unreadable answer.
export function notSaved(error: Error): boolean {
  if (!(error instanceof ApiRequestError)) return true;
  // An ApiRequestError is only made for a failed response (status 400 or more).
  return error.status >= 500 || error.status === 401;
}

// A sentence that says what failed, with the advice about the connection when
// the change may be lost.
export function withAdvice(sentence: string, error: Error): string {
  return notSaved(error)
    ? `${sentence} ${t`Check your connection and try again.`}`
    : sentence;
}

// What a refusal says to the user, by its code (a 409 is also
// nothing_to_import): the server's message for a limit or a quota, the
// screen's own text when the service is down, a text for a level too low on a
// shared list or for a list archived meanwhile, else null.
export function refusalText(
  error: unknown,
  unavailable: string,
): string | null {
  if (!(error instanceof ApiRequestError)) return null;
  if (error.code === "service_unavailable") return unavailable;
  if (error.code === "forbidden")
    return t`Your access to this list doesn't allow it.`;
  if (error.code === "list_archived")
    return t`This list is archived, so it can't be changed.`;
  const shown =
    error.code === "too_many_requests" || error.code === "quota_exceeded";
  // An empty message would be an empty box: the screen's own text shows.
  return shown && error.message !== "" ? error.message : null;
}

const json = { "content-type": "application/json" };

// The API refuses writes that are not JSON, so every write with a body sends
// the header. A DELETE has no body and must not claim one: Fastify answers 400
// to JSON with nothing in it. Offline nothing is sent, so a change that waited
// for another does not go out after the banner said that changes are off
// (NET-1.2).
export function send(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body: unknown,
  signal: AbortSignal,
): Promise<Response> {
  if (!onlineManager.isOnline())
    return Promise.reject(new Error(t`There is no connection.`));
  return body === undefined
    ? connectedFetch(path, { method, signal })
    : connectedFetch(path, {
        method,
        headers: json,
        body: JSON.stringify(body),
        signal,
      });
}

// The body of a response that is not the answer: the API's message and code
// when it sent them, in the app's shape ({ error: { code, message } }) or in
// Better Auth's ({ code?, message }); else only the status.
export async function failure(
  method: string,
  path: string,
  response: Response,
): Promise<ApiRequestError> {
  const body: unknown = await response.json().catch(unreadable);
  const error = apiErrorSchema.safeParse(body);
  // Better Auth's own errors may come as a flat message, with or without a code.
  const flat = z
    .object({ code: z.string().optional(), message: z.string() })
    .safeParse(body);
  const found = error.success
    ? error.data.error
    : flat.success
      ? flat.data
      : null;
  // Every request with a converted guest's session answers this, in every tab:
  // the notice at /login is the place to go, and it ends the session.
  if (
    response.status === 401 &&
    found?.code === convertedCode &&
    window.location.pathname !== "/login"
  ) {
    // An invitation opened by that guest waits for the login.
    if (window.location.pathname === "/join") keepJoin();
    window.location.assign("/login?confirmed");
  } else if (response.status === 401 && hasAccount()) {
    // An account's session ended elsewhere (ACC-3.8).
    openEndedLogin();
  }
  return new ApiRequestError(
    found?.message ??
      t`${{ request: `${method} ${path}` }} answered ${{ status: String(response.status) }}`,
    response.status,
    found?.code,
  );
}

const convertedCode = "guest_converted";
const endedCode = "session_ended";

// The code of an answer that is still to be read.
export async function errorCode(
  response: Response,
): Promise<string | undefined> {
  const body: unknown = await response.clone().json().catch(unreadable);
  return apiErrorSchema.safeParse(body).data?.error.code;
}

// A read. One answered session_ended has had its cookie cleared, so without
// the marker it goes once more, as a visitor's.
async function read(path: string): Promise<Response> {
  const signal = deadline();
  const response = await connectedFetch(path, { signal });
  if (response.status !== 401 || hasAccount()) return response;
  if ((await errorCode(response)) !== endedCode) return response;
  return connectedFetch(path, { signal });
}

async function signIn(signal: AbortSignal): Promise<void> {
  const path = "/api/auth/sign-in/anonymous";
  const response = await send("POST", path, {}, signal);
  if (!response.ok) throw await failure("POST", path, response);
}

// Signs in as a guest unless a session exists by the time this runs. Under a
// lock shared by all tabs, so tabs that meet make one sign-in, not one each
// (Better Auth answers `null`, or fails, when there is no session). jsdom has
// no navigator.locks, so the callback runs alone there.
export function guestSignIn(signal: AbortSignal): Promise<void> {
  const signInUnlessSession = async () => {
    const session = await connectedFetch("/api/auth/get-session", { signal })
      .then((response) =>
        response.ok ? (response.json() as Promise<unknown>) : null,
      )
      .catch(() => undefined);
    if (!session) await signIn(signal);
  };
  return "locks" in navigator
    ? navigator.locks.request(
        "szop-guest-sign-in",
        { signal },
        signInUnlessSession,
      )
    : signInUnlessSession();
}

// Runs a write, and on a 401 (no session, or a stale cookie) signs in as a
// guest and writes once more, never in a loop; with an account's marker it
// does neither. The whole run shares one deadline. Plain fetch, not
// better-auth/client, to keep the first screen's JavaScript small.
async function withSession(
  write: (signal: AbortSignal) => Promise<Response>,
): Promise<Response> {
  const signal = deadline();
  const response = await write(signal);
  // With the marker, or for a converted guest, it is not a stale cookie: the
  // caller's `failure` sends the browser to /login.
  if (response.status !== 401 || hasAccount()) return response;
  if ((await errorCode(response)) === convertedCode) return response;
  await guestSignIn(signal);
  return write(signal);
}

async function readList(
  method: string,
  path: string,
  response: Response,
): Promise<List> {
  if (!response.ok) throw await failure(method, path, response);
  const body: unknown = await response.json().catch(unreadable);
  if (path.startsWith("/api/templates/")) {
    const template = templateSchema.safeParse(body);
    if (!template.success) {
      throw new Error(t`The list came in a shape this page does not know`);
    }
    return asList(template.data);
  }
  const list = listSchema.safeParse(body);
  if (!list.success) {
    throw new Error(t`The list came in a shape this page does not know`);
  }
  return list.data;
}

export async function getLists(): Promise<List[]> {
  const path = "/api/lists";
  const response = await read(path);
  if (!response.ok) throw await failure("GET", path, response);
  const body: unknown = await response.json().catch(unreadable);
  const lists = listsResponseSchema.pick({ lists: true }).safeParse(body);
  if (!lists.success) {
    throw new Error(t`The lists came in a shape this page does not know`);
  }
  return lists.data.lists;
}

// A template's editor shares the list screen's hooks and parts, with the owner
// "template/<id>" in the place of a list's ID: its calls go to /api/templates
// and its answers become a list's shape (never archived, nothing checked,
// shared with nobody).
const templateOwnerPrefix = "template/";
export const templateOwner = (id: string) => `${templateOwnerPrefix}${id}`;
export const isTemplateOwner = (owner: string) =>
  owner.startsWith(templateOwnerPrefix);
const ownerPath = (owner: string) =>
  isTemplateOwner(owner)
    ? `/api/templates/${encodeURIComponent(owner.slice(templateOwnerPrefix.length))}`
    : `/api/lists/${encodeURIComponent(owner)}`;
// The app's address of the list's or the template's screen.
export const pagePath = (owner: string) =>
  ownerPath(owner).slice("/api".length);
// The ID is the owner key, so the list hooks cache it where they look.
const asList = (template: Template): List => ({
  ...template,
  id: templateOwner(template.id),
  archivedAt: null,
  templateName: null,
  checkedCount: 0,
  role: "owner",
  members: [],
  openLinks: false,
});

export async function getList(id: string): Promise<ListWithItems> {
  const path = ownerPath(id);
  const response = await read(path);
  if (!response.ok) throw await failure("GET", path, response);
  const body: unknown = await response.json().catch(unreadable);
  if (isTemplateOwner(id)) {
    const template = templateWithItemsSchema.safeParse(body);
    if (!template.success) {
      throw new Error(t`The list came in a shape this page does not know`);
    }
    return {
      ...asList(template.data),
      items: template.data.items.map((item) => ({
        ...item,
        checkedAt: null,
        checkedBy: null,
      })),
      categoryOrder: template.data.categoryOrder,
      people: [],
      catalog: null,
      note: null,
    };
  }
  const list = listWithItemsSchema.safeParse(body);
  if (!list.success) {
    throw new Error(t`The list came in a shape this page does not know`);
  }
  return list.data;
}

export async function createList(body: CreateList): Promise<List> {
  const path = "/api/lists";
  return readList(
    "POST",
    path,
    await withSession((signal) => send("POST", path, body, signal)),
  );
}

export async function updateList(
  id: string,
  changes: UpdateList,
): Promise<List> {
  const path = ownerPath(id);
  return readList(
    "PATCH",
    path,
    await withSession((signal) => send("PATCH", path, changes, signal)),
  );
}

// The currency of every unarchived list at once; answers how many changed.
export async function setListsCurrency(
  currency: CurrencyCode,
): Promise<number> {
  const path = "/api/lists/currency";
  const response = await withSession((signal) =>
    send("POST", path, { currency }, signal),
  );
  const answer = await readAnswer(
    "POST",
    path,
    response,
    currencyChangedSchema,
  );
  return answer.changed;
}

// Replaces the note written from `base`: 409 note_changed when it is another by
// now.
export async function saveListNote(id: string, body: PutNote): Promise<void> {
  const path = `${ownerPath(id)}/note`;
  await expectNoContent(
    "PUT",
    path,
    await withSession((signal) => send("PUT", path, body, signal)),
  );
}

// The sharing of a list, which only its owner reads and changes (SHR-2,
// SHR-3), but for leaving it (SHR-3.4).
export async function getSharing(id: string): Promise<SharingResponse> {
  const path = `/api/lists/${id}/sharing`;
  return readAnswer("GET", path, await read(path), sharingResponseSchema);
}

const contactsPath = "/api/contacts";

export async function getContacts(): Promise<ContactsResponse> {
  const response = await read(contactsPath);
  return readAnswer("GET", contactsPath, response, contactsResponseSchema);
}

export const createContact = (body: CreateContact) =>
  change("POST", contactsPath, body);
export const updateContact = (id: string, body: UpdateContact) =>
  change("PATCH", `${contactsPath}/${id}`, body);
export const deleteContact = (id: string) =>
  change("DELETE", `${contactsPath}/${id}`);

async function change(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<void> {
  await expectNoContent(
    method,
    path,
    await withSession((signal) => send(method, path, body, signal)),
  );
}

// Makes the list's link of a level, or gives the one there is seven days anew.
export async function putShareLink(
  id: string,
  role: ShareRole,
): Promise<ShareLink> {
  const path = `/api/lists/${id}/links/${role}`;
  const response = await withSession((signal) =>
    send("PUT", path, undefined, signal),
  );
  return readAnswer("PUT", path, response, shareLinkSchema);
}

export const deleteShareLink = (id: string, role: ShareRole) =>
  change("DELETE", `/api/lists/${id}/links/${role}`);
export const invite = (id: string, body: Invite) =>
  change("POST", `/api/lists/${id}/invitations`, body);
export const resendInvitation = (id: string, invitation: string) =>
  change("POST", `/api/lists/${id}/invitations/${invitation}/resend`);
export const deleteInvitation = (id: string, invitation: string) =>
  change("DELETE", `/api/lists/${id}/invitations/${invitation}`);
export const updatePerson = (id: string, person: string, role: ShareRole) =>
  change("PATCH", `/api/lists/${id}/people/${person}`, { role });
export const removePerson = (id: string, person: string) =>
  change("DELETE", `/api/lists/${id}/people/${person}`);
export const leaveList = (id: string) =>
  change("DELETE", `/api/lists/${id}/people/me`);

export function renameList(id: string, name: string): Promise<List> {
  return updateList(id, { name });
}

const itemsAnswerSchema = z.object({ items: z.array(listItemSchema) });

// A template's item is answered without the check, which a list's screen has.
const itemSchema = (path: string) =>
  path.startsWith("/api/templates/")
    ? templateItemSchema.transform((one) => ({
        ...one,
        checkedAt: null,
        checkedBy: null,
      }))
    : listItemSchema;

async function readItem(
  method: string,
  path: string,
  response: Response,
): Promise<ListItem> {
  if (!response.ok) throw await failure(method, path, response);
  const body: unknown = await response.json().catch(unreadable);
  const parsed = itemSchema(path).safeParse(body);
  if (!parsed.success) {
    throw new Error(t`The item came in a shape this page does not know`);
  }
  return parsed.data;
}

const itemsPath = (listId: string) => `${ownerPath(listId)}/items`;

export async function createItem(
  listId: string,
  body: CreateItem,
): Promise<ListItem> {
  const path = itemsPath(listId);
  return readItem(
    "POST",
    path,
    await withSession((signal) => send("POST", path, body, signal)),
  );
}

// Adds a batch in one request; the answer holds the items in request order.
export async function createItems(
  listId: string,
  body: CreateItems,
): Promise<ListItem[]> {
  const path = `${itemsPath(listId)}/batch`;
  const response = await withSession((signal) =>
    send("POST", path, body, signal),
  );
  if (!response.ok) throw await failure("POST", path, response);
  const answer = z
    .object({ items: z.array(itemSchema(path)) })
    .safeParse(await response.json().catch(unreadable));
  if (!answer.success) {
    throw new Error(t`The items came in a shape this page does not know`);
  }
  return answer.data.items;
}

export async function updateItem(
  listId: string,
  id: string,
  changes: UpdateItem,
): Promise<ListItem> {
  const path = `${itemsPath(listId)}/${encodeURIComponent(id)}`;
  return readItem(
    "PATCH",
    path,
    await withSession((signal) => send("PATCH", path, changes, signal)),
  );
}

export async function increaseItem(
  listId: string,
  id: string,
  by: number,
): Promise<ListItem> {
  const path = `${itemsPath(listId)}/${encodeURIComponent(id)}/increase`;
  return readItem(
    "POST",
    path,
    await withSession((signal) => send("POST", path, { by }, signal)),
  );
}

// A 204 has no body to read.
async function expectNoContent(
  method: string,
  path: string,
  response: Response,
) {
  if (!response.ok) throw await failure(method, path, response);
}

export async function updateWorkspace(body: {
  currency: CurrencyCode;
}): Promise<void> {
  const path = "/api/workspace";
  await expectNoContent(
    "PATCH",
    path,
    await withSession((signal) => send("PATCH", path, body, signal)),
  );
}

export async function deleteList(id: string): Promise<void> {
  const path = `/api/lists/${encodeURIComponent(id)}`;
  await expectNoContent(
    "DELETE",
    path,
    await withSession((signal) => send("DELETE", path, undefined, signal)),
  );
}

export async function deleteLists(ids: string[]): Promise<void> {
  const path = "/api/lists/delete";
  await expectNoContent(
    "POST",
    path,
    await withSession((signal) => send("POST", path, { ids }, signal)),
  );
}

export async function archiveLists(
  lists: { id: string; archivedAt?: string }[],
): Promise<void> {
  const path = "/api/lists/archive";
  await expectNoContent(
    "POST",
    path,
    await withSession((signal) => send("POST", path, { lists }, signal)),
  );
}

export async function unarchiveLists(ids: string[]): Promise<void> {
  const path = "/api/lists/unarchive";
  await expectNoContent(
    "POST",
    path,
    await withSession((signal) => send("POST", path, { ids }, signal)),
  );
}

export async function getCategoryOrders() {
  const path = "/api/catalog/orders";
  const response = await read(path);
  if (!response.ok) throw await failure("GET", path, response);
  const body: unknown = await response.json().catch(unreadable);
  const orders = categoryOrdersResponseSchema.safeParse(body);
  if (!orders.success) {
    throw new Error(
      t`The saved orders came in a shape this page does not know`,
    );
  }
  return orders.data.orders;
}

const orderPath = (id: string) =>
  `/api/catalog/orders/${encodeURIComponent(id)}`;

// One saved order with its positions: what Load puts into the current order.
export async function getCategoryOrder(
  id: string,
): Promise<CategoryOrderPositions> {
  const path = orderPath(id);
  return readAnswer(
    "GET",
    path,
    await read(path),
    categoryOrderPositionsSchema,
  );
}

export async function createCategoryOrder(
  body: CreateCategoryOrder,
): Promise<CategoryOrder> {
  const path = "/api/catalog/orders";
  return readAnswer(
    "POST",
    path,
    await withSession((signal) => send("POST", path, body, signal)),
    categoryOrderSchema,
  );
}

// A rename, or `overwrite`: the current order replaces the saved one.
export async function updateCategoryOrder(
  id: string,
  changes: UpdateCategoryOrder,
): Promise<CategoryOrder> {
  const path = orderPath(id);
  return readAnswer(
    "PATCH",
    path,
    await withSession((signal) => send("PATCH", path, changes, signal)),
    categoryOrderSchema,
  );
}

export async function deleteCategoryOrder(id: string): Promise<void> {
  const path = orderPath(id);
  await expectNoContent(
    "DELETE",
    path,
    await withSession((signal) => send("DELETE", path, undefined, signal)),
  );
}

// Sets every category's position at once; 409 order_stale when the categories
// are not exactly the ones the server holds.
export async function putCategoryPositions(
  body: CategoryPositions,
): Promise<void> {
  const path = "/api/catalog/categories/positions";
  await expectNoContent(
    "PUT",
    path,
    await withSession((signal) => send("PUT", path, body, signal)),
  );
}

// One saved order (or none, null) on many lists at once.
export async function setListsCategoryOrder(
  ids: string[],
  categoryOrderId: string | null,
): Promise<void> {
  const path = "/api/lists/category-order";
  await expectNoContent(
    "POST",
    path,
    await withSession((signal) =>
      send("POST", path, { ids, categoryOrderId }, signal),
    ),
  );
}

export async function getTemplates(): Promise<Template[]> {
  const path = "/api/templates";
  const response = await read(path);
  if (!response.ok) throw await failure("GET", path, response);
  const body: unknown = await response.json().catch(unreadable);
  const templates = templatesResponseSchema.safeParse(body);
  if (!templates.success) {
    throw new Error(t`The templates came in a shape this page does not know`);
  }
  return templates.data.templates;
}

export async function createTemplate(body: CreateTemplate): Promise<Template> {
  const path = "/api/templates";
  const response = await withSession((signal) =>
    send("POST", path, body, signal),
  );
  if (!response.ok) throw await failure("POST", path, response);
  const answer = templateSchema.safeParse(
    await response.json().catch(unreadable),
  );
  if (!answer.success) {
    throw new Error(t`The template came in a shape this page does not know`);
  }
  return answer.data;
}

export async function deleteTemplates(ids: string[]): Promise<void> {
  const path = "/api/templates/delete";
  await expectNoContent(
    "POST",
    path,
    await withSession((signal) => send("POST", path, { ids }, signal)),
  );
}

async function readProduct(
  method: string,
  path: string,
  response: Response,
): Promise<CatalogProduct> {
  if (!response.ok) throw await failure(method, path, response);
  const product = catalogProductSchema.safeParse(
    await response.json().catch(unreadable),
  );
  if (!product.success) {
    throw new Error(t`The product came in a shape this page does not know`);
  }
  return product.data;
}

const productsPath = "/api/catalog/products";

export async function createProduct(
  body: CreateProduct,
): Promise<CatalogProduct> {
  return readProduct(
    "POST",
    productsPath,
    await withSession((signal) => send("POST", productsPath, body, signal)),
  );
}

export async function updateProduct(
  id: string,
  changes: UpdateProduct,
): Promise<CatalogProduct> {
  const path = `${productsPath}/${encodeURIComponent(id)}`;
  return readProduct(
    "PATCH",
    path,
    await withSession((signal) => send("PATCH", path, changes, signal)),
  );
}

// A product that is already gone (404) is what the user asked for.
export async function deleteProduct(id: string): Promise<void> {
  const path = `${productsPath}/${encodeURIComponent(id)}`;
  const response = await withSession((signal) =>
    send("DELETE", path, undefined, signal),
  );
  if (response.status === 404) return;
  await expectNoContent("DELETE", path, response);
}

async function readAnswer<T>(
  method: string,
  path: string,
  response: Response,
  schema: z.ZodType<T>,
): Promise<T> {
  if (!response.ok) throw await failure(method, path, response);
  const answer = schema.safeParse(await response.json().catch(unreadable));
  if (!answer.success) {
    throw new Error(t`The answer came in a shape this page does not know`);
  }
  return answer.data;
}

const categoriesPath = "/api/catalog/categories";
const categoryPath = (id: string) =>
  `${categoriesPath}/${encodeURIComponent(id)}`;

export async function createCategory(
  body: CreateCategory,
): Promise<CatalogCategory> {
  return readAnswer(
    "POST",
    categoriesPath,
    await withSession((signal) => send("POST", categoriesPath, body, signal)),
    catalogCategorySchema,
  );
}

export async function updateCategory(
  id: string,
  changes: UpdateCategory,
): Promise<CatalogCategory> {
  const path = categoryPath(id);
  return readAnswer(
    "PATCH",
    path,
    await withSession((signal) => send("PATCH", path, changes, signal)),
    catalogCategorySchema,
  );
}

export async function orderCategories(body: OrderCategories): Promise<void> {
  const path = `${categoriesPath}/order`;
  await expectNoContent(
    "PUT",
    path,
    await withSession((signal) => send("PUT", path, body, signal)),
  );
}

// A category that is already gone (404) is what the user asked for.
export async function deleteCategory(id: string): Promise<void> {
  const path = categoryPath(id);
  const response = await withSession((signal) =>
    send("DELETE", path, undefined, signal),
  );
  if (response.status === 404) return;
  await expectNoContent("DELETE", path, response);
}

// How many of the user's list items sit in the category and below.
export async function getCategoryUsage(id: string): Promise<number> {
  const path = `${categoryPath(id)}/usage`;
  const answer = await readAnswer(
    "GET",
    path,
    await read(path),
    z.object({ items: z.int() }),
  );
  return answer.items;
}

const unitsPath = "/api/catalog/units";
const unitPath = (id: string) => `${unitsPath}/${encodeURIComponent(id)}`;

export async function createUnit(body: CreateUnit): Promise<CatalogUnit> {
  return readAnswer(
    "POST",
    unitsPath,
    await withSession((signal) => send("POST", unitsPath, body, signal)),
    catalogUnitSchema,
  );
}

export async function updateUnit(
  id: string,
  changes: UpdateUnit,
): Promise<CatalogUnit> {
  const path = unitPath(id);
  return readAnswer(
    "PATCH",
    path,
    await withSession((signal) => send("PATCH", path, changes, signal)),
    catalogUnitSchema,
  );
}

// A unit that is already gone (404) is what the user asked for.
export async function deleteUnit(id: string): Promise<void> {
  const path = unitPath(id);
  const response = await withSession((signal) =>
    send("DELETE", path, undefined, signal),
  );
  if (response.status === 404) return;
  await expectNoContent("DELETE", path, response);
}

// Sets the checked time of many items of a list; the answer holds them all.
export async function checkItems(
  listId: string,
  body: CheckItems,
): Promise<ListItem[]> {
  const path = itemsPath(listId);
  const answer = await readAnswer(
    "PATCH",
    path,
    await withSession((signal) => send("PATCH", path, body, signal)),
    itemsAnswerSchema,
  );
  return answer.items;
}

// An item that is already gone (404) is what the user asked for.
export async function deleteItem(listId: string, id: string): Promise<void> {
  const path = `${itemsPath(listId)}/${encodeURIComponent(id)}`;
  const response = await withSession((signal) =>
    send("DELETE", path, undefined, signal),
  );
  if (response.status === 404) return;
  await expectNoContent("DELETE", path, response);
}

// What /import offers: the guest's lists, or null (204) when there is nothing
// to ask. Plain fetch: a 401 is a failure here, never a reason to sign in as a
// guest.
export async function getImportSummary(): Promise<ImportSummary | null> {
  const path = "/api/import";
  const response = await read(path);
  if (response.status === 204) return null;
  if (!response.ok) throw await failure("GET", path, response);
  const body = importSummarySchema.safeParse(
    await response.json().catch(unreadable),
  );
  if (!body.success) {
    throw new Error(t`The import came in a shape this page does not know`);
  }
  return body.data;
}

// Which language the starting names are in and how many would change in this
// one; null (204) when none would.
export async function getStartingLanguage(
  language: Language,
): Promise<StartingLanguage | null> {
  const path = `/api/catalog/starting-language?language=${language}`;
  const response = await read(path);
  if (response.status === 204) return null;
  return readAnswer("GET", path, response, startingLanguageSchema);
}

// Answers how many names changed.
export async function changeStartingLanguage(
  language: Language,
): Promise<number> {
  const path = "/api/catalog/starting-language";
  const answer = await readAnswer(
    "POST",
    path,
    await withSession((signal) => send("POST", path, { language }, signal)),
    startingChangedSchema,
  );
  return answer.changed;
}

// Both writes answer a count. A 409 (nothing_to_import) is an ApiRequestError
// with that code, for the page to tell from a failure.
async function postForCount(
  path: string,
  body: unknown,
  schema: typeof importedSchema | typeof discardedSchema,
): Promise<number> {
  const response = await send("POST", path, body, deadline());
  if (!response.ok) throw await failure("POST", path, response);
  const answer = schema.safeParse(await response.json().catch(unreadable));
  if (!answer.success) {
    throw new Error(t`The answer came in a shape this page does not know`);
  }
  return "imported" in answer.data
    ? answer.data.imported
    : answer.data.discarded;
}

export function importLists(
  listIds: string[],
  templateIds: string[],
): Promise<number> {
  return postForCount("/api/import", { listIds, templateIds }, importedSchema);
}

// `{}` and not nothing: the API refuses a JSON request with no body.
export function discardGuestLists(): Promise<number> {
  return postForCount("/api/import/discard", {}, discardedSchema);
}
