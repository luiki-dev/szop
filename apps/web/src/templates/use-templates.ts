// Purpose: the React hooks that load, create and delete templates, and that
// load the saved orders their names come from.
// Logic: a created template joins the cached overview and, unless the caller
// opens it at once, shows a toast with Open, which goes to the template's
// editor. Deleted templates leave the cache at once.
// Exports: `useTemplates`, `useCreateTemplate`, `useDeleteTemplates` and
// `useCategoryOrders`, used by the New list page, the Save as template
// dialog, the Templates page and the editor.

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import type { Template } from "@szop/shared";
import {
  createTemplate,
  deleteTemplates,
  getCategoryOrders,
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

// networkMode "always": the write is tried even when the browser thinks it is
// offline, so the failure comes back as an error to show, not a silent pause.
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

// The saved orders, for their names: a template carries only the ID of its
// order. No retries, as for the templates.
export function useCategoryOrders(enabled = true) {
  return useQuery({
    queryKey: ["category-orders"],
    queryFn: getCategoryOrders,
    enabled,
    retry: false,
  });
}
