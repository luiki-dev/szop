// Purpose: remembers the email address last used to sign up or to ask for the
// link again, to fill it in on the next pages.
// Logic: keeps it in localStorage until a verification or a login removes it.
// Exports: `saveRegisteredAddress`, `registeredAddress`,
// `forgetRegisteredAddress`, used by the registration pages.

const key = "szop.registeredAddress";

// The address of the last sign-up, kept for /register/sent and its "Send the
// link again", until a verification removes it.
export function saveRegisteredAddress(email: string): void {
  localStorage.setItem(key, email);
}

export function registeredAddress(): string | null {
  return localStorage.getItem(key);
}

export function forgetRegisteredAddress(): void {
  localStorage.removeItem(key);
}
