// Purpose: the shape of the errors the API answers; Better Auth's own may come
// in another, flat shape.
// Logic: none; only the schema.
// Exports: `apiErrorSchema` and its type `ApiError`.

import { z } from "zod";

// The body of every error the API answers, whatever the status: a stable,
// snake-case code the client can branch on and a message for people. The
// schema says nothing about the HTTP status; that stays the client's concern.
// Codes: invalid_input (400), forbidden_cross_site (403), not_found (404),
// unit_not_found and category_not_found (404, a change of an item),
// quota_exceeded (409, the message is for people), name_taken (409),
// too_deep (409), inside_itself (409), order_stale (409), list_archived (409),
// unsupported_media_type (415), too_many_requests (429),
// service_unavailable (503), any other 4xx (the status text in snake case),
// internal_error (500).
export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
