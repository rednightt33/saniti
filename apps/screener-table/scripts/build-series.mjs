// node apps/screener-table/scripts/build-series.mjs [--check]: writes src/series.json and src/past.json (series.ts), or fails when one differs from what the catalog gives now
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
const here = import.meta.dirname, dir = fs.mkdtempSync(path.join(os.tmpdir(), 'series-')), files = ['series.json', 'past.json'].map(n => [n, path.join(here, '../src', n), path.join(dir, n)]);
try {
  // the page's modules are written for its bundler: Node reads them with the workers' loader, transforming what type stripping leaves
  console.log(execFileSync('node', ['--experimental-transform-types', '--no-warnings=ExperimentalWarning', '--import', path.join(here, '../../backtest-worker/loader/register.mjs'), path.join(here, 'series.ts'), ...files.map(f => f[2])], { encoding: 'utf8' }).trim());
  for (const [name, file, out] of files) if (!process.argv.includes('--check')) fs.copyFileSync(out, file); else if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== fs.readFileSync(out, 'utf8')) { console.error(`src/${name} is not what catalog.json, the Screener and the Terminal's registry give now: run node apps/screener-table/scripts/build-series.mjs and commit it`); process.exitCode = 1 }
} finally { fs.rmSync(dir, { recursive: true, force: true }) }
