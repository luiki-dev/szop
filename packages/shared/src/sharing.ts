// Purpose: the shape of sharing: a person's level on a list, a person on it,
// its links and its invitations, and joining by a link.
// Logic: an invited address is trimmed and put in lower case, so that other
// letters are not another address. A guest's name on joining and a contact's
// name follow the rules of an account's, and an empty one is none.
// Exports: the schemas of levels, people, links, invitations and joining, with
// their types, `sharingLimits`, and `addressSchema` and `contactNameSchema`
// (for contacts.ts too). Used by the lists' answers, the API's sharing routes
// and access layer, and the web application.

import { z } from "zod";
import { displayNameSchema, emailSchema } from "./accounts.ts";
import { i18n } from "./messages.ts";

export const sharingLimits = { peoplePerList: 20, linkDays: 7 } as const;

// What a person may do on a list: SHR-4.1 to SHR-4.3.
export const shareRoleSchema = z.enum(["editor", "shopper"]);
export const listRoleSchema = z.enum(["owner", ...shareRoleSchema.options]);

// name: null for a guest who gave none; the screen then shows `guestNumber`
// ("Guest 1"). It never holds an email address (SHR-3.4).
export const personSchema = z.object({
  id: z.uuid(),
  name: z.string().nullable(),
  guestNumber: z.int().min(1).nullable(),
  role: listRoleSchema,
  you: z.boolean(),
});

// The link to copy.
export const shareLinkSchema = z.object({
  url: z.url(),
  role: shareRoleSchema,
  expiresAt: z.iso.datetime(),
});

// Somebody else's address, as invited or kept as a contact. No address that
// gets mail is longer than 254 characters (RFC 5321).
export const addressSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(
    emailSchema({
      error: () => i18n._({ id: "Enter a valid email address." }),
    }).refine((email) => email.length <= 254, {
      error: () => i18n._({ id: "Enter a valid email address." }),
    }),
  );

// The name a user gives a contact; an empty one is none.
export const contactNameSchema = z
  .string()
  .trim()
  .transform((name) => name || null)
  .pipe(displayNameSchema.nullable())
  .nullable();

export const inviteSchema = z.object({
  email: addressSchema,
  role: shareRoleSchema,
  // Saves the address as a contact once the letter is out (CON-1.2).
  contact: z
    .object({ id: z.uuid().toLowerCase(), name: contactNameSchema })
    .optional(),
});

export const updatePersonSchema = z.object({ role: shareRoleSchema });

// What the owner sees: everyone on the list with the address they know them
// by (SHR-3.4), and what still lets somebody in.
export const sharingResponseSchema = z.object({
  people: z.array(
    personSchema.extend({
      address: z.string().nullable(),
      // Set for a guest: the name is their own words, not an account's.
      guest: z.boolean().optional(),
    }),
  ),
  invitations: z.array(
    z.object({
      id: z.uuid(),
      email: z.string(),
      name: z.string().nullable(),
      role: shareRoleSchema,
      expiresAt: z.iso.datetime(),
    }),
  ),
  links: z.array(shareLinkSchema),
});

// What a link leads to. `role` is the link's level; for a person who has the
// list already (`member`) it is their own, which may be the owner's.
export const joinPreviewSchema = z.object({
  listName: z.string(),
  // The name of the owner's account, never the address.
  sharedBy: z.string(),
  role: listRoleSchema,
  member: z.boolean(),
});

export const joinSchema = z.object({
  // Any shape: one the app did not make is a dead link, not a bad form.
  token: z.string(),
  // Only a guest's is kept.
  name: z
    .string()
    .trim()
    .transform((name) => name || undefined)
    .pipe(displayNameSchema.optional())
    .optional(),
});

export const joinedSchema = z.object({ listId: z.uuid() });

export type ShareLink = z.infer<typeof shareLinkSchema>;
export type Invite = z.infer<typeof inviteSchema>;
export type SharingResponse = z.infer<typeof sharingResponseSchema>;
export type JoinPreview = z.infer<typeof joinPreviewSchema>;
export type ListRole = z.infer<typeof listRoleSchema>;
export type ShareRole = z.infer<typeof shareRoleSchema>;
export type Person = z.infer<typeof personSchema>;
