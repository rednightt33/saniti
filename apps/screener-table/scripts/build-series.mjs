// node apps/screener-table/scripts/build-series.mjs [--check]: writes src/series.json (series.ts), or fails when the file differs from what the catalog gives now
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { createRequire } from 'node:module'; import { execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, '../../..'), file = path.join(here, '../src/series.json'), esbuild = createRequire(path.join(root, 'apps/edge-bff/screener/package.json'))('esbuild');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'series-')), js = path.join(tmp, 'series.mjs'), out = path.join(tmp, 'series.json'), lab = path.join(root, 'apps/edge-bff/terminal/src/lab/index.ts');
try {
  await esbuild.build({ entryPoints: [path.join(here, 'series.ts')], bundle: true, outfile: js, platform: 'node', format: 'esm', target: 'node22', loader: { '.css': 'empty' }, logLevel: 'warning', plugins: [{ name: 'lab', setup(b) { b.onResolve({ filter: /^@edge-lab$/ }, () => ({ path: lab })) } }] });
  console.log(execFileSync('node', [js, out], { encoding: 'utf8' }).trim());
  if (process.argv.includes('--check')) { if (!fs.existsSync(file) || fs.readFileSync(file, 'utf8') !== fs.readFileSync(out, 'utf8')) { console.error('src/series.json is not what catalog.json and the Screener give now: run node apps/screener-table/scripts/build-series.mjs and commit it'); process.exitCode = 1 } }
  else fs.copyFileSync(out, file);
} finally { fs.rmSync(tmp, { recursive: true, force: true }) }
