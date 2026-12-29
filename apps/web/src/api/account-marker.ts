// Purpose: remembers that this browser had an account's session which nobody
// ended here, and sends a browser whose session ended to the login page
// (ACC-3.8).
// Logic: keeps the marker `szop-account` in localStorage; a storage that throws
// counts as no marker. The marker removed in another tab ends this one too.
// The pages for people without a session are never left.
// Exports: `rememberAccount` and `onVisitorPage` (for auth.ts), `isVisitorPath`
// (for the guest's panel), `forgetAccount` (for a log out), `hasAccount` (for
// client.ts and the routes) and `openEndedLogin` (for auth.ts and client.ts),
// and `followAccountMarker` (for main.tsx).

const key = "szop-account";

export function rememberAccount(): void {
  try {
    localStorage.setItem(key, "1");
  } catch {
    // Without a storage a session that ended looks like a visitor's.
  }
}

export function hasAccount(): boolean {
  try {
    return localStorage.getItem(key) !== null;
  } catch {
    return false;
  }
}

// For a session ended on purpose.
export function forgetAccount(): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing was kept.
  }
}

// Login, registration, confirmation, forgotten and new password, and the
// invitation at /join, which somebody without a session opens too.
export function isVisitorPath(pathname: string): boolean {
  return /^\/(login|register|verify|forgot-password|reset-password|join)(\/|$)/.test(
    pathname,
  );
}

export function onVisitorPage(): boolean {
  return isVisitorPath(window.location.pathname);
}

// A full page load, so nothing of the account stays in memory.
export function openEndedLogin(): void {
  if (!onVisitorPage()) window.location.assign("/login?ended");
}

// Another tab's first answer clears the cookie they share, so this one would
// see only a visitor's answers. Answers the function that stops following.
export function followAccountMarker(): () => void {
  const listen = (event: StorageEvent) => {
    if (event.key === key && event.newValue === null) openEndedLogin();
  };
  window.addEventListener("storage", listen);
  return () => {
    window.removeEventListener("storage", listen);
  };
}
