// Purpose: the React hooks that load, create and delete templates.
// Logic: a created template joins the cached overview and, unless the caller
// opens it at once, shows a toast with Open, which goes to the template's
// editor. Deleted templates leave the cache at once.
// Exports: `useTemplates`, `useCreateTemplate` and `useDeleteTemplates`, used
// by the New list page, the Save as template dialog, the Templates page and
// the editor.

import { t } from "@lingui/core/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import type { Template } from "@szop/shared";
import {
  createTemplate,
  deleteTemplates,
  getTemplates,
} from "../api/client.ts";
import { toastManager } from "../shell/toasts.tsx";

// No retries, as for the lists: a failed load hides what depends on it.
export function useTemplates(enabled = true) {
  return useQuery({
    queryKey: ["templates"],
    queryFn: getTemplates,
    enabled,
    retry: false,
  });
}

// networkMode "always": offline the write fails at once (`send`), so an error
// comes back to show, not a silent pause.
export function useCreateTemplate(toast = true) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  return useMutation({
    mutationFn: createTemplate,
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: (template) => {
      queryClient.setQueryData<Template[]>(
        ["templates"],
        (templates) =>
          templates && [
            template,
            ...templates.filter((one) => one.id !== template.id),
          ],
      );
      void queryClient.invalidateQueries({ queryKey: ["templates"] });
      if (!toast) return;
      const id = toastManager.add({
        description: t`Template «${{ name: template.name }}» saved`,
        data: { opens: true },
        actionProps: {
          children: t`Open`,
          onClick: () => {
            toastManager.close(id);
            void navigate(`/templates/${template.id}`);
          },
        },
      });
    },
  });
}

// Not optimistic: the confirmation dialog stays busy until the answer. An ID
// the server no longer knows is deleted all the same (it answers 204).
export function useDeleteTemplates() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteTemplates,
    // Stryker disable next-line StringLiteral: any value but "online" behaves as "always", so `""` is the same
    networkMode: "always",
    onSuccess: (_, ids) => {
      queryClient.setQueryData<Template[]>(["templates"], (templates) =>
        templates?.filter((one) => !ids.includes(one.id)),
      );
      void queryClient.invalidateQueries({ queryKey: ["templates"] });
    },
  });
}
