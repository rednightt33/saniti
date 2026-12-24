/* The versions every answer carries (report API CONTRACT 8.3; TARGET ARCHITECTURE 6.8 "Versions") and the start-up
   checks (6.8 "Consumers", TEST PLAN 10b.10 "Start-up check"):
   - screener_engine: a content hash computed here at start, the first 16 hex of the sha256 over the sorted lines
     `<path from the repository root> \t <sha256 of the file>` of every file that decides a number of an answer: the
     screener core (apps/edge-bff/screener/src/core, .ts and .json: contract, evaluation, the generated registry), the
     worker's own modules, the backtest core and the Terminal's calculation module the screener core imports (P5a: and
     the flow registry its flow.ts reads), the
     backtest worker's terminal.ts (it decodes the files), plus the line `node \t <major>` (report 6.8: "and the Node
     major version"). Not a hand-kept number, so it cannot stay the same while the code changes; the image keeps the
     repository layout, so the same files give the same version in the repository and in the image;
   - registry: the backtest registry_version, passed through; screener_registry: screener-registry.json's own hash.
   Start-up (checkStartup): the backtest registry artifact must match its sources in the image (the backtest worker's
   own check, through build-registry.mjs), every source screener-registry.json names, except the build-only oracle
   script, must be in the image with the sha256 the file records, and screener-metrics.json and presets.json must
   pass catalog.ts catalogProblems with the transform functions and pattern types transforms.ts computes; otherwise
   the worker refuses to start. */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { REGISTRY_VERSION } from '../../edge-bff/backtest/src/core/registry.ts';
import { SCREENER_REGISTRY_VERSION, SOURCES, registryProblems } from '../../edge-bff/screener/src/core/registry.ts';
import { catalogProblems } from '../../edge-bff/screener/src/core/catalog.ts';
import { IMPLEMENTED_PATTERNS, IMPLEMENTED_TRANSFORMS } from '../../edge-bff/screener/src/core/transforms.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(HERE, '../../..');
/** [directory or file from the repository root, the names it covers] */
export const ENGINE_SOURCES: [string, RegExp][] = [
  ['apps/edge-bff/screener/src/core', /\.(ts|json)$/],
  ['apps/screener-worker/src', /\.ts$/],
  ['apps/edge-bff/backtest/src/core', /\.(ts|json)$/],
  ['apps/edge-bff/terminal/src/calc', /\.ts$/],
  // 3f TR-2: the lab formulas the workers register ('@edge-lab'): a lab formula changes an answer like a released one
  ['apps/edge-bff/terminal/src/lab', /\.ts$/],
  // P5a: the flow indicators' registry decides their defaults (calc/flow.ts flowDefaults)
  ['apps/edge-bff/terminal/src/data/flowRegistry.json', /\.json$/],
  ['apps/backtest-worker/src/terminal.ts', /\.ts$/],
  // ERRORS M838: modules the formulas import from outside these folders decide a number too: the chart-pattern engine
  // (the lab indicator I68) and the broker-list rule of the flow indicators (calc/flow.ts, FL57; screener core
  // flowmetrics.ts). tests/version.test.ts derives the modules the image's start command loads and fails on one no source
  // covers, unless NOT_ANSWERS says why
  ['apps/edge-bff/chartpatterns/src', /\.ts$/],
  ['apps/edge-bff/shared/broker-entries.ts', /\.ts$/],
];
/** SOURCES roles the image does not carry: the oracle mapping is read at build time only (registry.ts SOURCES). */
const BUILD_ONLY = new Set(['oracle']);

const sha256 = (b: Buffer | string) => crypto.createHash('sha256').update(b).digest('hex');

export function engineVersion(root = REPO_ROOT, nodeMajor = process.versions.node.split('.')[0]): string {
  const lines: string[] = [];
  for (const [entry, pattern] of ENGINE_SOURCES) {
    // EXEC-BACKTEST-REVAMP P0.2: a directory is walked with its subfolders (the shared grammar lives in a subfolder of
    // the backtest core), so a moved or new module cannot change an answer while the version stays the same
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
export { REGISTRY_VERSION, SCREENER_REGISTRY_VERSION };

/** The start-up checks; problems = what disagrees (empty when the worker may start). */
export async function checkStartup(root = REPO_ROOT): Promise<{ ok: boolean; problems: string[] }> {
  // the screener registry, then screener-metrics.json and presets.json against what transforms.ts computes (catalog.ts
  // checks the files alone at import; the transform and pattern lists need transforms.ts, which it cannot import)
  const problems = [...registryProblems(), ...catalogProblems({ transforms: IMPLEMENTED_TRANSFORMS, patterns: IMPLEMENTED_PATTERNS })];
  const { registryVersion } = await import('../../backtest-worker/scripts/build-registry.mjs') as { registryVersion: () => string };
  const found = registryVersion();
  if (found !== REGISTRY_VERSION) problems.push(`backtest-registry.json has registry_version ${REGISTRY_VERSION}, its sources hash to ${found}`);
  for (const s of SOURCES) {
    if (BUILD_ONLY.has(s.role)) continue;
    const file = path.join(root, s.file);
    if (!fs.existsSync(file)) { problems.push(`${s.file} (${s.role}) is not in the image`); continue }
    const got = sha256(fs.readFileSync(file));
    if (got !== s.sha256) problems.push(`${s.file} (${s.role}) has sha256 ${got.slice(0, 16)}..., screener-registry.json was built from ${s.sha256.slice(0, 16)}...: run npm run registry in apps/edge-bff/screener`);
  }
  return { ok: problems.length === 0, problems };
}
