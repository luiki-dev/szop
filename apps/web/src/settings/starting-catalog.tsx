// Purpose: the starting catalog's language, at the end of the "Language" card.
// Logic: shows only when starting names are in another language than the
// app's: which one, how many would change, and a button that changes them at
// once. Then it goes, says how many changed, and everything that shows the
// names is asked for anew. When the question fails, nothing shows: the names
// work as they are.
// Exports: `StartingCatalog`, for language-card.tsx.

import { useId, useRef } from "react";
import { msg, plural, t } from "@lingui/core/macro";
import { i18n, type MessageDescriptor } from "@lingui/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Language } from "@szop/shared";
import { Button } from "@/components/ui/button.tsx";
import { changeStartingLanguage, getStartingLanguage } from "../api/client.ts";
import { currentLanguage } from "../i18n/language.ts";
import { showFailed, showNotice } from "../shell/toasts.tsx";
import { useOnline } from "../shell/use-online.ts";

// Whole sentences: a language's name takes another form in each.
const isIn: Record<Language, MessageDescriptor> = {
  en: msg`Starting catalog: English`,
  pl: msg`Starting catalog: Polish`,
  uk: msg`Starting catalog: Ukrainian`,
};
const changeTo: Record<Language, MessageDescriptor> = {
  en: msg`Change to English`,
  pl: msg`Change to Polish`,
  uk: msg`Change to Ukrainian`,
};

export function StartingCatalog() {
  const online = useOnline();
  const queryClient = useQueryClient();
  const titleId = useId();
  const button = useRef<HTMLButtonElement>(null);
  const language = currentLanguage();
  const queryKey = ["starting-language", language];
  const { data } = useQuery({
    queryKey,
    queryFn: () => getStartingLanguage(language),
    // The count changes with every product renamed: always the server's.
    gcTime: 0,
  });
  const change = useMutation({
    mutationFn: () => changeStartingLanguage(language),
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: (changed) => {
      // The button goes: keep the focus in the page.
      if (document.activeElement === button.current)
        document.querySelector("main")?.focus();
      queryClient.setQueryData(queryKey, null);
      for (const names of ["catalog", "lists", "templates"])
        void queryClient.invalidateQueries({ queryKey: [names] });
      showNotice(
        plural(changed, {
          one: "Changed # starting name",
          other: "Changed # starting names",
        }),
      );
    },
    onError: (error) => {
      showFailed(t`The starting catalog wasn't changed.`, error);
    },
  });

  if (!data) return null;
  return (
    <div
      role="group"
      aria-labelledby={titleId}
      className="mt-1 flex flex-col items-start gap-3 border-t pt-4"
    >
      <div>
        <p id={titleId} className="mb-1 text-sm font-semibold">
          {i18n._(isIn[data.from])}
        </p>
        <p className="text-xs text-muted-foreground">
          {plural(
            { count: data.count },
            {
              one: "Changes # starting name, also on lists and in templates.",
              other:
                "Changes # starting names, also on lists and in templates.",
            },
          )}{" "}
          {t`Names you renamed or added stay as they are.`}
        </p>
      </div>
      <Button
        ref={button}
        variant="outline"
        busy={change.isPending}
        disabled={!online}
        onClick={() => {
          change.mutate();
        }}
      >
        {i18n._(changeTo[language])}
      </Button>
    </div>
  );
}
