// Purpose: the user's contacts and their changes.
// Logic: a change of a contact asks the contacts and the lists again, since a
// person may be called by their contact's name there; the sharing window asks
// for its people itself whenever it shows them. Changes go out one after
// another, so an Undo never overtakes its deletion. A change may show at once;
// a failed one is taken back by the next read and said by a toast.
// Exports: `useContacts`, `useChangeContact` and `nameOfContact`, for the
// Contacts page, its window and the sharing window.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Contact, ContactsResponse } from "@szop/shared";
import { getContacts } from "../api/client.ts";
import { showFailed } from "../shell/toasts.tsx";

export const contactsKey = ["contacts"];

export function useContacts(enabled = true) {
  return useQuery({
    queryKey: contactsKey,
    queryFn: getContacts,
    enabled,
    // Offline it fails rather than waits.
    networkMode: "always",
    retry: false,
  });
}

interface Write {
  send: () => Promise<void>;
  // What the page shows before the server answers.
  show?: (contacts: Contact[]) => Contact[];
  // What a toast says when it fails; without it the caller says it.
  failed?: string;
  onFailed?: () => void;
}

export function useChangeContact() {
  const client = useQueryClient();
  return useMutation({
    mutationKey: contactsKey,
    scope: { id: "contacts" },
    networkMode: "always",
    mutationFn: ({ send }: Write) => send(),
    onMutate: async ({ show }) => {
      if (!show) return;
      await client.cancelQueries({ queryKey: contactsKey });
      client.setQueryData<ContactsResponse>(
        contactsKey,
        (data) => data && { contacts: show(data.contacts) },
      );
    },
    onError: (error, { failed, onFailed }) => {
      onFailed?.();
      if (failed) showFailed(failed, error);
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: ["lists"] });
      // Only after the last one: an answer from before the next change would
      // show for a moment what that change has already taken away.
      if (client.isMutating({ mutationKey: contactsKey }) > 1) return;
      return client.invalidateQueries({ queryKey: contactsKey });
    },
  });
}

// What a contact is called: the account's name, the user's own, the address.
export const nameOfContact = (contact: Contact) =>
  contact.accountName ?? contact.name ?? contact.email;
