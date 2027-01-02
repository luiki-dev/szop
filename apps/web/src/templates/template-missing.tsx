// Purpose: what a template's pages show for a template that is not there.
// Logic: none: the header's way back to Templates and the missing card.
// Exports: `TemplateMissing`, for the template editor and the catalog browser;
// `backToTemplates`, the header's back link of the editor's other states.

import { t } from "@lingui/core/macro";
import { ListHeader } from "../lists/list-screen.tsx";
import { NotFound } from "../not-found/not-found.tsx";

export const backToTemplates = () => ({
  to: "/templates",
  label: t`Back to templates`,
});

export function TemplateMissing() {
  return (
    <>
      <h1 className="sr-only">{t`Template`}</h1>
      <ListHeader field={null} back={backToTemplates()} />
      <div className="mt-4">
        <NotFound message={t`This template doesn't exist or was deleted.`} />
      </div>
    </>
  );
}
