/* The pattern-worker's engine version (EXEC-CHART-PATTERNS CP55 B), derived as the screener-worker's screener_engine
   (apps/screener-worker/src/version.ts): the first 16 hex of the sha256 over the sorted lines `<path from the repository
   root> \t <sha256 of the file>` of every file that decides a number of an answer, plus the line `node \t <major>`. Not
   a hand-kept number, so it cannot stay the same while the code changes; the image keeps the repository layout, so the
   same files give the same version in the repository and in the image. ENGINE_SOURCES covers every module the image's
   start command loads (tests/version-sources.test.ts derives them with scripts/engine_version_coverage.mjs and fails on
   one no source covers): the worker's own modules, the screener-worker modules it loads the publication with (refresh,
   snapshot, intraday frames, pool), the cores those import (the screener core's universe attributes, the backtest
   core's priceSeries and intradaySeries, the Terminal's calculation module), the backtest worker's terminal.ts (it
   decodes the files) and the chart pattern engine (apps/edge-bff/chartpatterns: every pattern of an answer). The
   engine's own ENGINE_VERSION and each profile's configHash are in a result too (patterns.ts). */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export { ENGINE_VERSION as CHART_PATTERNS_VERSION } from '../../edge-bff/chartpatterns/src/index.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '../../..');
/** [directory or file from the repository root, the names it covers]; a directory is walked with its subfolders */
export const ENGINE_SOURCES: [string, RegExp][] = [
  ['apps/pattern-worker/src', /\.ts$/],
  ['apps/edge-bff/chartpatterns/src', /\.ts$/],
  ['apps/screener-worker/src', /\.ts$/],
  ['apps/edge-bff/screener/src/core', /\.(ts|json)$/],
  ['apps/edge-bff/backtest/src/core', /\.(ts|json)$/],
  ['apps/edge-bff/terminal/src/calc', /\.ts$/],
  // the loader registers the lab formulas in every process it starts (loader/register.mjs '@edge-lab'): loaded, so covered
  ['apps/edge-bff/terminal/src/lab', /\.ts$/],
  ['apps/edge-bff/terminal/src/data/flowRegistry.json', /\.json$/],
  ['apps/edge-bff/shared/broker-entries.ts', /\.ts$/],
  ['apps/backtest-worker/src/terminal.ts', /\.ts$/],
];

const sha256 = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');

export function engineVersion(root = REPO_ROOT, nodeMajor = process.versions.node.split('.')[0]): string {
  const lines: string[] = [];
  for (const [entry, pattern] of ENGINE_SOURCES) {
    const files: string[] = [];
    const walk = (rel: string) => {
      const at = path.join(root, rel);
      if (!fs.statSync(at).isDirectory()) { files.push(rel); return }
      for (const d of fs.readdirSync(at, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1))
        if (d.isDirectory()) walk(`${rel}/${d.name}`); else if (pattern.test(d.name)) files.push(`${rel}/${d.name}`);
    };
    walk(entry);
    for (const f of files) lines.push(`${f}\t${sha256(fs.readFileSync(path.join(root, f)))}`);
  }
  lines.sort();
  lines.push(`node\t${nodeMajor}`);
  return sha256(lines.join('\n')).slice(0, 16);
}

export const ENGINE_VERSION = engineVersion();
