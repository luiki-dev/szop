---
description: The summary comment every TypeScript file starts with. Read before creating or changing a .ts or .tsx file.
paths:
  - "**/*.ts"
  - "**/*.tsx"
trigger: glob
globs: "**/*.ts, **/*.tsx"
---

# File summaries in code

Every `*.ts` and `*.tsx` file, tests and configuration included, starts with a summary in `//` comments, so the owner can understand a file before reading its code. Write it with a new file, and correct it in the same commit when a change makes it untrue.

- **A source file** has three parts: `Purpose:` (what the file is for), `Logic:` (what logic it holds, or "none") and `Exports:` (what it exports and for what: each export by name when there are at most five, otherwise in general who uses them and for what).
- **A test file** has two: `What is tested:` (the code or behavior, and how when that is not plain) and `Cases:` (the tests' titles as a list, nested like the `describe`s; a parameterized test is one line that says what its values cover).
- It stands first in the file, with an empty line after it. Other comments, such as `// Stryker disable all` and the reasons behind the code, stay below it.
- Use plain words, lines of at most 80 characters, and no history of changes.

Examples: `apps/api/src/access/workspace.ts` and `apps/api/src/security/cross-site.test.ts`.
