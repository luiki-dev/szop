// Purpose: the "Language" card of the settings page.
// Logic: a choice shows at once and is saved with the user. The title also
// says "(Language)" outside English, and every language stands under its own
// name, so that a user who cannot read the current one finds theirs. The
// change draws the page anew, so the field takes the focus back. Below it, the
// starting catalog, when it is in another language.
// Exports: `LanguageCard`, for the settings page.

import { useEffect, useRef } from "react";
import { t } from "@lingui/core/macro";
import { useQueryClient } from "@tanstack/react-query";
import type { Language } from "@szop/shared";
import { currentLanguage } from "../i18n/language.ts";
import { languageMutation, useSaveLanguage } from "../i18n/use-language.ts";
import { FormField, fieldControl } from "@/components/ui/form-field.tsx";
import { Section } from "@/components/ui/section.tsx";
import { useOnline } from "../shell/use-online.ts";
import { useSession } from "../shell/use-session.ts";
import { StartingCatalog } from "./starting-catalog.tsx";

const ownNames: Record<Language, string> = {
  // eslint-disable-next-line lingui/no-unlocalized-strings -- its own name, in every language
  en: "English",
  // eslint-disable-next-line lingui/no-unlocalized-strings -- as above
  pl: "Polski",
  uk: "Українська",
};

export function LanguageCard() {
  const online = useOnline();
  // Before the user is known, their language could undo the choice.
  const { loading } = useSession();
  const queryClient = useQueryClient();
  const save = useSaveLanguage();
  const field = useRef<HTMLSelectElement>(null);
  const current = currentLanguage();
  const title = t`Language`;

  useEffect(() => {
    if (queryClient.isMutating({ mutationKey: languageMutation }))
      field.current?.focus();
  }, [queryClient]);

  return (
    <Section title={current === "en" ? title : `${title} (Language)`}>
      <FormField label={t`Interface language`} htmlFor="settings-language">
        <select
          ref={field}
          id="settings-language"
          // The choice, while its texts are on their way.
          value={save.isPending ? save.variables : current}
          disabled={!online || loading}
          onChange={(event) => {
            // The options are the languages' codes.
            save.mutate(event.target.value as Language);
          }}
          className={fieldControl}
        >
          {Object.entries(ownNames).map(([code, name]) => (
            <option key={code} value={code} lang={code}>
              {name}
            </option>
          ))}
        </select>
      </FormField>
      <StartingCatalog />
    </Section>
  );
}
