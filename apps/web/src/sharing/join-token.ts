// Purpose: keeps the invitation's token from the address until the joining.
// Logic: the tab keeps it in sessionStorage (in memory when that throws), so a
// reload shows the invitation again; an empty value says that the tab has
// joined. The browser keeps it in localStorage only once somebody left to log
// in or create an account. A tab with none of its own takes the browser's, and
// so do a login and a confirmed address, over the tab's.
// Exports:
// - `readJoinAddress`: for main.tsx, takes the token out of the address.
// - `takeJoin`, `spendJoin`, `joinUsed`: for the join page.
// - `clearJoin`: forgets a dead token, or for a log out both.
// - `saveJoin`, `keepJoin`: keep a token, or the tab's, in the browser.
// - `joinSaved`, `moveJoin`: whether the browser keeps one, and the move of it
//   into the tab, for the pages that go to /join.
// - `joinKept`: whether either keeps one, for the import question.

const key = "szop.join";

let memory: string | null = null;

function fromTab(): string | null {
  try {
    return sessionStorage.getItem(key) ?? memory;
  } catch {
    return memory;
  }
}

function toTab(token: string): void {
  try {
    sessionStorage.setItem(key, token);
    memory = null;
  } catch {
    memory = token;
  }
}

function dropTab(): void {
  memory = null;
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Nothing was kept.
  }
}

function fromBrowser(): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function forgetBrowser(): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing was kept.
  }
}

export function saveJoin(token: string): void {
  try {
    localStorage.setItem(key, token);
  } catch {
    // Without a storage the person opens the link again.
  }
}

export function keepJoin(): void {
  const token = fromTab();
  if (token) saveJoin(token);
}

export function joinSaved(): boolean {
  return fromBrowser() !== null;
}

export function joinKept(): boolean {
  return Boolean(fromTab()) || joinSaved();
}

export function moveJoin(): boolean {
  const saved = fromBrowser();
  if (saved === null) return false;
  toTab(saved);
  forgetBrowser();
  return true;
}

export function takeJoin(): string | null {
  if (fromTab() === null) moveJoin();
  return fromTab() || null;
}

// Another token the browser keeps waits for its own joining.
export function clearJoin(token?: string): void {
  dropTab();
  if (token === undefined || fromBrowser() === token) forgetBrowser();
}

export function spendJoin(token: string): void {
  clearJoin(token);
  toTab("");
}

export function joinUsed(): boolean {
  return fromTab() === "";
}

// NFR-4.8: before the first request, so no request and no history entry
// carries the token.
export function readJoinAddress(): void {
  const { pathname, search } = window.location;
  const token = new URLSearchParams(search).get("token");
  if (!/^\/join\/?$/i.test(pathname) || token === null) return;
  if (token) toTab(token);
  else dropTab();
  window.history.replaceState(window.history.state, "", "/join");
}
