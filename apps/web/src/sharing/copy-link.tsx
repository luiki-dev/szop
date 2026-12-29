// Purpose: copying a list's link, and the field that shows it when the browser
// refuses.
// Logic: the write to the clipboard starts within the tap and is given the link
// as a promise, so a browser that asks for a tap still takes it. Making the
// link gives it seven days anew; copied, a toast says until when. A link that
// could not be made is said by the caller's `onFailed`, without the field.
// Exports: `copyLink`, `useCopyLink` and `LinkByHand`, for the sharing window.

import { t } from "@lingui/core/macro";
import { useState } from "react";
import type { ShareLink, ShareRole } from "@szop/shared";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { putShareLink } from "../api/client.ts";
import { formatDate } from "../i18n/format.ts";
import { showNotice } from "../shell/toasts.tsx";

export async function copyLink(
  url: Promise<string>,
): Promise<"copied" | "refused"> {
  let written: Promise<boolean>;
  const content = url.then((text) => new Blob([text], { type: "text/plain" }));
  // A link that wasn't made is thrown below; a clipboard that refuses never
  // listens to this one.
  content.catch(() => undefined);
  try {
    // Throws where there is no clipboard, as on plain HTTP.
    written = navigator.clipboard
      .write([new ClipboardItem({ "text/plain": content })])
      .then(
        () => true,
        () => false,
      );
  } catch {
    written = Promise.resolve(false);
  }
  await url;
  return (await written) ? "copied" : "refused";
}

export function useCopyLink(
  listId: string,
  change: <T>(send: () => Promise<T>) => Promise<T>,
  onFailed: (error: unknown) => void,
) {
  // The link to copy by hand, of the level it was asked for.
  const [byHand, setByHand] = useState<ShareLink | null>(null);
  const copy = async (role: ShareRole) => {
    setByHand(null);
    const link = change(() => putShareLink(listId, role));
    try {
      const copied = await copyLink(link.then((made) => made.url));
      const made = await link;
      if (copied === "refused") setByHand(made);
      else {
        const date = formatDate(made.expiresAt);
        showNotice(t`Copied. The link works until ${date}.`, "link-copied");
      }
    } catch (error) {
      onFailed(error);
    }
  };
  const forget = () => {
    setByHand(null);
  };
  return { byHand, copy, forget };
}

// Selected at once: the next step is to copy it. One function for every render,
// or the field would take the focus back at each.
const focusAndSelect = (field: HTMLInputElement | null) => {
  field?.focus();
  field?.select();
};

export function LinkByHand({ url }: { url: string }) {
  return (
    <FormField label={t`Copy the link by hand`} htmlFor="share-link">
      <input
        id="share-link"
        readOnly
        value={url}
        ref={focusAndSelect}
        onFocus={(event) => {
          event.target.select();
        }}
        className={fieldControl}
      />
    </FormField>
  );
}
