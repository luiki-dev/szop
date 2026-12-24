# Limits (LIM)

The quotas, text lengths and rate limits that protect the service. Part of the [functional requirements](functional-requirements.md), which explain how requirements and their criteria are written and show the status of every requirement.

All values below are configurable defaults, adjustable without code changes. They are the same for guests and registered users.

## LIM-1

🎯 [MVP] · ✅ Done (8 of 8) · ✅ Criteria finalized ([PH-28](../roadmap.md#ph-28-templates))

Workspace quotas:

| What | Limit |
|---|---|
| Lists (active and archived together) | 200 |
| Items per list or template | 500 |
| Templates | 100 |
| Saved orders of the categories ([CAT-4](CAT-categories.md#cat-4)) | 100 |
| Catalog products | 2,000 |
| Categories | 300, at most 5 levels deep |
| Units | 50 |

| ID | Criterion | Status |
|---|---|---|
| LIM-1.1 | A workspace holds at most 200 lists, active and archived together. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) · lists; archived ones since [PH-25](../roadmap.md#ph-25-archive-and-duplicate) |
| LIM-1.2 | A list or a template holds at most 500 items. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) · lists; templates since [PH-28](../roadmap.md#ph-28-templates) |
| LIM-1.3 | A workspace holds at most 100 templates. | ✅ [PH-28](../roadmap.md#ph-28-templates) |
| LIM-1.4 | A workspace's catalog holds at most 2,000 products. | ✅ [PH-26](../roadmap.md#ph-26-catalog-and-units) |
| LIM-1.5 | A workspace holds at most 300 categories, nested at most 5 levels deep; a new category, or a move that would bring the category or any of its subcategories deeper, is refused. | ✅ [PH-27](../roadmap.md#ph-27-categories) · [OP-041](https://github.com/luiki-dev/szop/issues/100) |
| LIM-1.6 | A workspace holds at most 50 units. | ✅ [PH-51](../roadmap.md#ph-51-units) |
| LIM-1.7 | The limits are the same for guests and registered users. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| LIM-1.8 | An action that adds several things at once (an import, a duplicate, adding from the catalog, a list from a template) and would pass a quota adds nothing. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) · the import; adding from the catalog since [PH-24](../roadmap.md#ph-24-catalog-browser) · [OP-047](https://github.com/luiki-dev/szop/issues/111) |

## LIM-2

🎯 [MVP] · 🚧 In progress (2 of 2) · ❔ Criteria not finalized

Text lengths: names (list, item, product, category, template, unit) at most 100 characters; item notes at most 500 characters. Forms enforce the same limits.

| ID | Criterion | Status |
|---|---|---|
| LIM-2.1 | A list, item, product, category, template or unit name is at most 100 characters; an item's note is at most 500. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) (list names) · [PH-17](../roadmap.md#ph-17-list-items) (item names and notes) · product names since [PH-26](../roadmap.md#ph-26-catalog-and-units) · category names since [PH-27](../roadmap.md#ph-27-categories) · unit names since [PH-51](../roadmap.md#ph-51-units) · template names since [PH-28](../roadmap.md#ph-28-templates) |
| LIM-2.2 | A form refuses a text over its limit before sending it, with the same limit the API applies. | ✅ [PH-16a](../roadmap.md#ph-16a-guests-first-list) (list names) · [PH-17](../roadmap.md#ph-17-list-items) (item names and notes) · product names since [PH-26](../roadmap.md#ph-26-catalog-and-units) · category names since [PH-27](../roadmap.md#ph-27-categories) · unit names since [PH-51](../roadmap.md#ph-51-units) |

## LIM-3

🎯 [MVP] · 🚧 In progress (2 of 2) · ❔ Criteria not finalized

When a quota is reached, the app explains which limit was hit and how to make room (for example "You've reached the limit of 200 lists. Delete some to make room.").

| ID | Criterion | Status |
|---|---|---|
| LIM-3.1 | When a quota is reached, the message names the limit and says how to make room, such as "You've reached the limit of 200 lists. Delete some to make room."; what the user typed stays. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| LIM-3.2 | The API answers a request that would pass a quota with 409 [Conflict] and the code `quota_exceeded`. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |

## LIM-4

🎯 [MVP] · ✅ Done (12 of 12) · ✅ Criteria finalized ([PH-29](../roadmap.md#ph-29-password-reset-and-change))

Rate limits protect the service from abuse:

| What | Limit |
|---|---|
| Creating anonymous guests | 10 per hour per IP address |
| Registrations | 5 per hour per IP address, and 3 per hour per email address registered |
| Login attempts | 10 per 15 minutes per IP address |
| Wrong passwords, wherever the app asks for one | 10 per 15 minutes per account or email address, then none for 15 minutes; a right password starts the count again |
| Password-reset and verification-resend requests | 5 per hour per IP address, and 3 per hour per email address |
| Requests without a session | 300 per minute per IP address |
| All other API requests | 300 per minute per session |
| Emails sent, in total | 150 in any 24 hours, below the email service's sending quota |

IPv6 addresses are grouped by their /64 block. When a limit is hit, the app says when to try again. The per-email limits on registration, reset and resend and the email cap are the exception: registration, reset and resend requests then answer as usual and send no email, so the answer never reveals anything about the address ([ACC-2](ACC-accounts-and-guest-mode.md#acc-2), [ACC-3](ACC-accounts-and-guest-mode.md#acc-3)).

| ID | Criterion | Status |
|---|---|---|
| LIM-4.1 | At most 10 guests an hour are created from one IP address. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| LIM-4.2 | At most 5 registrations an hour come from one IP address, and at most 3 an hour for one email address. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| LIM-4.3 | At most 10 login attempts every 15 minutes come from one IP address, and at most 10 wrong passwords every 15 minutes for one email address, counted from its last right one. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) · the login; every other place that asks for a password since [PH-29](../roadmap.md#ph-29-password-reset-and-change) and [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |
| LIM-4.4 | At most 5 password-reset and verification-resend requests an hour come from one IP address, and at most 3 an hour for one email address. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) · resend; password reset since [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| LIM-4.5 | At most 300 requests a minute without a session come from one IP address, and at most 300 a minute come from one session. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| LIM-4.6 | The service sends at most 150 emails in any 24 hours in total, below the email service's sending quota. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| LIM-4.7 | IPv6 addresses count by their /64 block. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| LIM-4.8 | A request over a limit gets 429 [Too Many Requests], and the app says when to try again. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| LIM-4.9 | When a per-email limit or the email cap is reached, registration, reset and resend answer as usual and send no email. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) · registration and resend; password reset since [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
| LIM-4.10 | A limit holds across all of the service's running instances, not per instance. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) |
| LIM-4.11 | When the store that counts the limits is down, login, registration, guest creation, resend, password reset, password change and account deletion answer 503 [Service Unavailable], and all other requests work without the general limit. | ✅ [PH-20](../roadmap.md#ph-20-quotas-and-rate-limits) · the reset and the change since [PH-29](../roadmap.md#ph-29-password-reset-and-change), the deletion since [PH-30](../roadmap.md#ph-30-settings-and-account-deletion) |
| LIM-4.12 | Every wrong password counts towards one limit, wherever it is typed: the login, changing the password or deleting the account. A right password sets the count back to zero. After the tenth, no password is taken for that account for the next 15 minutes, a right one included; a password reset by email lifts this. | ✅ [PH-29](../roadmap.md#ph-29-password-reset-and-change) |
