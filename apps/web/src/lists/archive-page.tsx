// Purpose: the page at /archive, with the archived lists.
// Logic: none; it draws the lists panel in its archive form.
// Exports: `ArchivePage`, which the routes load.

import { ListsView } from "./lists-page.tsx";

export function ArchivePage() {
  return <ListsView archived />;
}
