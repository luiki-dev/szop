# Task 5, fix round 2: report

Changed: apps/web/src/import/import-page.tsx, discard-dialog.tsx (new `error` prop), both tests, visual-design.md (/import paragraph), ADR 0083 "Settled while building" entry 7.
- Failure is the house line above the buttons, focused via ref; copy unchanged.
- Failed discard stays in the dialog (plural/singular, connection sentence via notSaved); retry works; 409 goes to / silently. Page `failed` covers the import only.
- Rows on bg-muted. Select all unchanged.
RED: 4 of 33 import tests failed before the change. GREEN: 33/33. `pnpm check`: passed (105 files, 1339 tests).
Concern: the working tree held unrelated uncommitted edits (workspace.ts, vite.config.ts, vite.md); left out of the commit.
