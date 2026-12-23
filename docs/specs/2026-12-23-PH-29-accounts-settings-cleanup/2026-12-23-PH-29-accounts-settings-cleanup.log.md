# Log: passwords, settings and automatic cleanup (PH-29 + PH-30 + PH-31)

Sections 4.1 to 4.3 of [the spec](../2026-12-23-PH-29-accounts-settings-cleanup.md).

## 4.1 Decided alone

From the spec's review, before the approval; what the review corrected stands in the spec itself.

1. **An import question open on another device is lost** when a change or a reset logs that device out. It is so after a log out today; the guest's lists stay until that session's date, but nobody is asked about them again.
2. **An unconfirmed account deleted after 7 days takes no lists with it:** a guest's workspace moves to the account when the address is confirmed, not at the registration. A link sent again on the seventh day does not prolong the account; registering again costs a minute.
3. **The current session keeps its token after a change of the password.** Better Auth would replace the session, and the import question would go with its row. Whoever stole this very cookie stays logged in; a log out ends it. For `threat-model.md`.
4. **A reset clears the login counter of the request's IP address,** which gives whoever shares that address ten more logins. The limit per account still stands for every account but the one reset.
5. **"Your password was changed" counts towards the cap of all emails a day.** Over the cap it is not sent, and the password is changed all the same.
6. **"Forgot password" takes a little longer for an address that exists,** by the writing of one row, as the resend of the registration does. The email itself is sent in the background and adds nothing.
7. **The reset checks the password against the breached ones before it checks the link,** so a made-up link can start that lookup. The general request limit covers it, and it sends out only five characters of a hash.
8. **The marker of an account's session is in `localStorage`** and holds no data. A browser that blocks it behaves as today.

## 4.2 Deviations

## 4.3 Findings
