// node apps/screener-table/scripts/build-series.mjs [--check]: writes src/series.json (series.ts), or fails when the file differs from what the catalog gives now
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = import.meta.dirname, file = path.join(here, '../src/series.json'), out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'series-')), 'series.json');
try {
  // the page's modules are written for its bundler: Node reads them with the workers' loader, transforming what type stripping leaves
  console.log(execFileSync('node', ['--experimental-transform-types', '--no-warnings=ExperimentalWarning', '--import', path.join(here, '../../backtest-worker/loader/register.mjs'), path.join(here, 'series.ts'), out], { encoding: 'utf8' }).trim());
  if (process.argv.includes('--check')) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== fs.readFileSync(out, 'utf8')) { console.error('src/series.json is not what catalog.json and the Screener give now: run node apps/screener-table/scripts/build-series.mjs and commit it'); process.exitCode = 1 } }
  else fs.copyFileSync(out, file);
} finally { fs.rmSync(path.dirname(out), { recursive: true, force: true }) }
