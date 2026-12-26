/* The pattern-worker's versions.
   - ENGINE_VERSION, the worker's engine version (EXEC-CHART-PATTERNS CP55 B; `/health` `pattern_engine`), derived as the
     screener-worker's screener_engine (apps/screener-worker/src/version.ts): the first 16 hex of the sha256 over the sorted
     lines `<path from the repository root> \t <sha256 of the file>` of every file that decides a number of an answer,
     plus the line `node \t <major>`. Not a hand-kept number, so it cannot stay the same while the code changes; the image
     keeps the repository layout, so the same files give the same version in the repository and in the image.
     ENGINE_SOURCES covers every module the image's start command loads (tests/version-sources.test.ts derives them with
     scripts/engine_version_coverage.mjs and fails on one no source covers): the worker's own modules, the screener-worker
     modules it loads the publication with (refresh, snapshot, intraday frames, pool), the cores those import (the screener
     core's universe attributes, the backtest core's priceSeries and intradaySeries, the Terminal's calculation module), the
     backtest worker's terminal.ts (it decodes the files) and the chart pattern engine (apps/edge-bff/chartpatterns: every
     pattern of an answer).
   - CHART_PATTERNS_VERSION, the chart pattern engine's identity (EXEC-CHART-PATTERNS CP71 A, the user 2026-12-18: "A ya";
     chartPatternsVersion below): the `engine` of every result, the key edge-bff stores the results by (CP60 B: a result of
     another engine is stale and scanned again) and a part of every scan's key here; `/health` `chart_patterns`. It
     replaced the hand-raised `ENGINE_VERSION` of chartpatterns core.ts (`cp-0.2.0`), which a change could forget. Each
     profile's configHash is in a scan's key too (patterns.ts). */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
  ['apps/edge-bff/shared/candle-pack.ts', /\.ts$/],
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

/** CP71 A: the folder of the chart pattern engine, hashed whole (every file, its subfolders too: a new file is covered
    without a list here) */
export const CHART_PATTERNS_DIR = 'apps/edge-bff/chartpatterns/src';
/** the worker's own row rules (patternRows: which patterns are kept, their rounding and ratios) shape every stored result
    too, so the identity reads this file as well, and what it loads from edge-bff's folder (ROW_RULES_FROM: the engine, and
    shared/candle-pack.ts, which writes the candles kept with each result), followed through; the screener-worker's modules it
    loads are the scan's plumbing: a change of them is no other result. The user's CP71 A, "A ya": a stored result never
    outlives a change of what made it */
export const ROW_RULES_FILE = 'apps/pattern-worker/src/patterns.ts', ROW_RULES_FROM = 'apps/edge-bff/';
/** a module's relative imports that load at run time (the rule of scripts/check_image_imports.mjs importsOf: type-only
    imports are erased by the type stripping and load nothing; the image holds every module these name, ERRORS M405) */
const RUNTIME_IMPORTS = [/(?:^|\n)\s*import\s+(?!type\b)[^'"`;]*?from\s*['"](\.{1,2}\/[^'"]+)['"]/g,
  /(?:^|\n)\s*export\s+(?!type\b)[^'"`;]*?from\s*['"](\.{1,2}\/[^'"]+)['"]/g, /(?:^|\n)\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/g,
  /\bimport\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g];

/** The files the chart pattern engine's identity reads, from the repository root, in path order: every file of
    CHART_PATTERNS_DIR, the worker's row rules (ROW_RULES_FILE) with what they load from ROW_RULES_FROM, and every module
    outside the folder that these files load at run time, followed through its own imports (today the
    Terminal's formula file apps/edge-bff/terminal/src/calc/indicators.ts: the ATR, Bollinger, Keltner, RVOL, EMA, ADX and
    RSI the engine reads; the kept candles' shared/candle-pack.ts). Resolved as the workers' loader does: as written, then .ts, then /index.ts. Throws on an import
    that resolves to no file, so a missing file stops the worker at its start rather than giving another identity. */
export function chartPatternsFiles(root = REPO_ROOT): string[] {
  const found = new Set<string>(), queue: string[] = [];
  const walk = (rel: string) => {
    for (const d of fs.readdirSync(path.join(root, rel), { withFileTypes: true }))
      if (d.isDirectory()) walk(`${rel}/${d.name}`); else queue.push(`${rel}/${d.name}`);
  };
  walk(CHART_PATTERNS_DIR);
  queue.push(ROW_RULES_FILE);
  while (queue.length) {
    const rel = queue.shift() as string;
    if (found.has(rel)) continue;
    found.add(rel);
    if (!/\.(m?[jt]s)$/.test(rel)) continue;
    const code = fs.readFileSync(path.join(root, rel), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const re of RUNTIME_IMPORTS) for (const m of code.matchAll(re)) {
      const base = path.posix.join(path.posix.dirname(rel), m[1]);
      const to = [base, `${base}.ts`, `${base}/index.ts`].find(c => fs.existsSync(path.join(root, c)) && fs.statSync(path.join(root, c)).isFile());
      if (rel === ROW_RULES_FILE && !base.startsWith(ROW_RULES_FROM)) continue;
      if (!to) throw new Error(`chart patterns identity: ${rel} imports ${m[1]}, which is no file`);
      queue.push(to);
    }
  }
  return [...found].sort();
}

/** CP71 A: `cp-` and the first 16 hex of the sha256 over chartPatternsFiles, each fed as its path, NUL, its byte length,
    NUL, its bytes (the length keeps one file's bytes from reading as the next file's path). A change of any of them (a
    detector, a threshold of a profile in config.ts, the core, a formula the engine reads) is another identity; the same
    files give the same identity wherever they are (the image keeps the repository layout). */
export function chartPatternsVersion(root = REPO_ROOT): string {
  const h = crypto.createHash('sha256');
  for (const rel of chartPatternsFiles(root)) {
    const bytes = fs.readFileSync(path.join(root, rel));
    h.update(`${rel}\0${bytes.length}\0`);
    h.update(bytes);
  }
  return `cp-${h.digest('hex').slice(0, 16)}`;
}

export const CHART_PATTERNS_VERSION = chartPatternsVersion();
