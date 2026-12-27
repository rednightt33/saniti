/* EXEC-CHART-PATTERNS CP212 (the user 2026-12-25: "Ya, perbaiki"; ERRORS M1338): writes apps/edge-bff/catalog/chart_patterns.json,
   the identity of the chart pattern engine as the pattern-worker derives it from the engine's files
   (apps/pattern-worker/src/version.ts chartPatternsVersion, imported here: one rule). edge-bff's image cannot hold those
   files (its build folder is apps/edge-bff), so it reads this file to know a changed engine from its deploy on, not from
   the engine's first scan. A change of the engine, of a formula it reads (terminal/src/calc) or of the worker's row rules
   changes it: run this in the same commit. scripts/tests/test_registries_current.py (generated_file, every push) fails
   otherwise.

     node --experimental-strip-types --no-warnings=ExperimentalWarning scripts/build_chart_patterns_identity.mjs [--check] */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chartPatternsVersion } from '../apps/pattern-worker/src/version.ts';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'apps/edge-bff/catalog/chart_patterns.json');
const text = JSON.stringify({ schema_version: 1, note: 'Written by scripts/build_chart_patterns_identity.mjs from the chart pattern engine\'s files; never by hand (EXEC-CHART-PATTERNS CP212).', engine: chartPatternsVersion(ROOT) }, null, 2) + '\n';
if (process.argv.includes('--check')) {
  const now = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
  if (now !== text) { console.error('apps/edge-bff/catalog/chart_patterns.json is not of the engine\'s files as they are: run node --experimental-strip-types scripts/build_chart_patterns_identity.mjs and commit it'); process.exit(1) }
  console.log('chart_patterns.json: ok');
} else { fs.writeFileSync(OUT, text); console.log(`chart_patterns.json: ${JSON.parse(text).engine}`) }
