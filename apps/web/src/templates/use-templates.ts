// Purpose: the React hooks that load and create templates.
// Logic: a created template joins the cached overview and shows a toast with
// Open, which goes to the template's editor.
// Exports: `useTemplates` and `useCreateTemplate`, used by the New list page
// and the Save as template dialog.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import type { Template } from "@szop/shared";
import { createTemplate, getTemplates } from "../api/client.ts";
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

// networkMode "always": the write is tried even when the browser thinks it is
// offline, so the failure comes back as an error to show, not a silent pause.
export function useCreateTemplate() {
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
      const id = toastManager.add({
        description: `Template «${template.name}» saved`,
        actionProps: {
          children: "Open",
          onClick: () => {
            toastManager.close(id);
            void navigate(`/templates/${template.id}`);
          },
        },
      });
    },
  });
}
