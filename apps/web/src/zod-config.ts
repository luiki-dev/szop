// Purpose: stops Zod from trying out `eval`, which our Content Security Policy
// reports as a violation.
// Logic: one setting. main.tsx must import this file before any other.
// Exports: nothing; it is imported for its effect.

// Stryker disable all: one configuration line, which the E2E CSP guard checks
import { z } from "zod";

// Turns off zod's compiled fast path in the browser. Without it, zod probes
// for eval support with `new Function("")` when the shared schemas are built,
// and the CSP (no 'unsafe-eval', ADR 0012, decision 8) blocks and reports
// that probe on every page load, failing the E2E CSP guard (ADR 0026). zod
// skips the probe under jitless. Imported first in main.tsx, but the order of
// the built chunks matters too: vite.config.ts puts this file and zod in one
// chunk, so the config runs before any chunk that builds a schema.
z.config({ jitless: true });
