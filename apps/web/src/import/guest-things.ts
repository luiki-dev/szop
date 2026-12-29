// Purpose: names what this browser holds from before the login.
// Logic: "2 lists", "1 template": only what there is. The words are the object
// of "Import …", "Discard …" and "This browser has …", which a language may
// write another way than a count on its own, so they have a context.
// Exports: `guestThings`, for the import page and its discard question.

import { plural, t } from "@lingui/core/macro";

export const guestThings = (lists: number, templates: number) => [
  ...(lists > 0 ? [guestLists(lists)] : []),
  ...(templates > 0 ? [guestTemplates(templates)] : []),
];

export const guestLists = (count: number) =>
  t({
    context: "after Import, Discard and This browser has",
    message: plural(count, { one: "# list", other: "# lists" }),
  });

export const guestTemplates = (count: number) =>
  t({
    context: "after Import, Discard and This browser has",
    message: plural(count, { one: "# template", other: "# templates" }),
  });
