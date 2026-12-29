// Purpose: the shape of contacts: the addresses a user keeps, with an optional
// name of their own.
// Logic: an address and a name follow the rules of an invitation's; a change
// needs at least one field.
// Exports: the schemas of a contact, of the list of contacts, and of creating
// and changing one, with their types. Used by the API's contact routes and the
// web application.

import { z } from "zod";
import {
  addressSchema,
  contactNameSchema,
  shareRoleSchema,
} from "./sharing.ts";

// `name` is the user's own; `accountName` is the account's, only while that
// person is on one of the user's lists (CON-1.3).
export const contactSchema = z.object({
  id: z.uuid(),
  email: z.string(),
  name: z.string().nullable(),
  accountName: z.string().nullable(),
  lists: z.array(
    z.object({ id: z.uuid(), name: z.string(), role: shareRoleSchema }),
  ),
});

export const contactsResponseSchema = z.object({
  contacts: z.array(contactSchema),
});

export const createContactSchema = z.object({
  id: z.uuid().toLowerCase(),
  email: addressSchema,
  name: contactNameSchema,
});

export const updateContactSchema = z
  .object({
    email: addressSchema.optional(),
    name: contactNameSchema.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    error: "Send at least one field",
  });

export type Contact = z.infer<typeof contactSchema>;
export type ContactsResponse = z.infer<typeof contactsResponseSchema>;
export type CreateContact = z.infer<typeof createContactSchema>;
export type UpdateContact = z.infer<typeof updateContactSchema>;
