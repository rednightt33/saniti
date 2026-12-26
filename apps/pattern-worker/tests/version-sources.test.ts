/* ERRORS M838's rule for the pattern-worker (CP55 B): its engine version covers every module the image's start command
   loads that decides a number of an answer. ENGINE_SOURCES (src/version.ts) is checked against the modules derived from
   the Dockerfile's start command (scripts/engine_version_coverage.mjs), so a module imported later outside the list
   cannot change an answer while the version, and every result keyed on it, stays the same.
   CP71 A (the user 2026-12-18: "A ya"): the chart pattern engine's identity, the `engine` edge-bff stores the results by,
   is derived from the engine's files (chartPatternsVersion): a change of any of them is another identity, the same files
   give the same identity, and the image holds every file it reads. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { CHART_PATTERNS_DIR, CHART_PATTERNS_VERSION, ROW_RULES_FILE, ENGINE_SOURCES, ENGINE_VERSION, REPO_ROOT, chartPatternsFiles, chartPatternsVersion, engineVersion } from '../src/version.ts';
import { versionCoverage } from '../../../scripts/engine_version_coverage.mjs';
import { checkImage, imageOf } from '../../../scripts/check_image_imports.mjs';

test('every module the start command loads is a source of the engine version or decides no number', () => {
  const r = versionCoverage('apps/pattern-worker/Dockerfile', ENGINE_SOURCES);
  assert.ok(r.files.includes('apps/edge-bff/chartpatterns/src/engine.ts'), 'the chart pattern engine');
  assert.ok(r.files.includes('apps/screener-worker/src/snapshot.ts'), 'the publication is loaded with the screener-worker\'s modules');
  assert.ok(r.files.includes('apps/pattern-worker/src/thread.ts'), 'the thread script is walked (server.ts imports it)');
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.uncovered, [], `not covered by ENGINE_SOURCES (add the folder, or name it in NOT_ANSWERS with why it decides no number): ${r.uncovered.join(', ')}`);
  assert.deepEqual(r.stale, []);
});

test('the engine version is a content hash of its sources and the Node major', () => {
  assert.match(ENGINE_VERSION, /^[0-9a-f]{16}$/);
  assert.equal(engineVersion(), ENGINE_VERSION);
  assert.notEqual(engineVersion(REPO_ROOT, '23'), ENGINE_VERSION, 'another Node major is another engine');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pattern-engine-'));
  try {
    for (const [entry] of ENGINE_SOURCES) {
      fs.mkdirSync(path.dirname(path.join(tmp, entry)), { recursive: true });
      fs.cpSync(path.join(REPO_ROOT, entry), path.join(tmp, entry), { recursive: true });
    }
    assert.equal(engineVersion(tmp), ENGINE_VERSION, 'the same files give the same version wherever they are');
    for (const rel of ['apps/edge-bff/chartpatterns/src/engine.ts', 'apps/pattern-worker/src/patterns.ts', 'apps/screener-worker/src/snapshot.ts']) {
      const before = fs.readFileSync(path.join(tmp, rel));
      fs.appendFileSync(path.join(tmp, rel), ' ');
      assert.notEqual(engineVersion(tmp), ENGINE_VERSION, rel);
      fs.writeFileSync(path.join(tmp, rel), before);
    }
    assert.equal(engineVersion(tmp), ENGINE_VERSION);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
});

/** every file under a folder of the repository (its subfolders too), from the repository root */
function filesUnder(root: string, dir: string): string[] {
  return (fs.readdirSync(path.join(root, dir), { recursive: true }) as string[]).map(f => `${dir}/${f.split(path.sep).join('/')}`)
    .filter(f => fs.statSync(path.join(root, f)).isFile()).sort();
}

test('CP71 A: the chart pattern identity is derived from every file of the engine folder and the modules it loads', () => {
  assert.match(CHART_PATTERNS_VERSION, /^cp-[0-9a-f]{16}$/);
  assert.equal(chartPatternsVersion(), CHART_PATTERNS_VERSION, 'stable');
  const files = chartPatternsFiles(), outside = files.filter(f => !f.startsWith(`${CHART_PATTERNS_DIR}/`));
  assert.deepEqual(files.filter(f => f.startsWith(`${CHART_PATTERNS_DIR}/`)), filesUnder(REPO_ROOT, CHART_PATTERNS_DIR), 'the folder, whole');
  assert.ok(outside.includes('apps/edge-bff/terminal/src/calc/indicators.ts'), 'the formulas the engine reads (ATR, Bollinger, ...)');
  assert.ok(outside.includes(ROW_RULES_FILE), "the worker's row rules: a change of them is another identity too");
  assert.ok(outside.includes('apps/edge-bff/shared/candle-pack.ts'), 'the form of the candles kept with a result (check round 2026-12-26, E3-5)');
  assert.deepEqual(outside.filter(f => f.startsWith('apps/screener-worker/')), [], "the scan's plumbing is no part of a result");
  const loaded = new Set(checkImage('apps/pattern-worker/Dockerfile').files);
  assert.deepEqual(outside.filter(f => !loaded.has(f)), [], 'outside the folder: only modules the worker loads at run time');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chart-patterns-id-'));
  try {
    for (const f of files) {
      fs.mkdirSync(path.dirname(path.join(tmp, f)), { recursive: true });
      fs.copyFileSync(path.join(REPO_ROOT, f), path.join(tmp, f));
    }
    assert.equal(chartPatternsVersion(tmp), CHART_PATTERNS_VERSION, 'the same files give the same identity wherever they are');
    for (const f of files) {                                       // a change of any file it reads: another identity
      const before = fs.readFileSync(path.join(tmp, f));
      fs.appendFileSync(path.join(tmp, f), ' ');
      assert.notEqual(chartPatternsVersion(tmp), CHART_PATTERNS_VERSION, `${f}: a byte added`);
      const same = Buffer.from(before);
      same[same.length - 2] = same[same.length - 2] === 0x20 ? 0x09 : 0x20;   // one byte changed, the length kept
      fs.writeFileSync(path.join(tmp, f), same);
      assert.notEqual(chartPatternsVersion(tmp), CHART_PATTERNS_VERSION, `${f}: a byte changed`);
      fs.writeFileSync(path.join(tmp, f), before);
    }
    assert.equal(chartPatternsVersion(tmp), CHART_PATTERNS_VERSION);
    // a new file of the folder (any name, in a subfolder too) and a renamed one: derived from the folder, never a list
    for (const extra of [`${CHART_PATTERNS_DIR}/extra.ts`, `${CHART_PATTERNS_DIR}/notes.json`, `${CHART_PATTERNS_DIR}/sub/more.ts`]) {
      fs.mkdirSync(path.dirname(path.join(tmp, extra)), { recursive: true });
      fs.writeFileSync(path.join(tmp, extra), 'export const x = 1;\n');
      assert.notEqual(chartPatternsVersion(tmp), CHART_PATTERNS_VERSION, extra);
      fs.rmSync(path.join(tmp, extra));
    }
    fs.rmSync(path.join(tmp, CHART_PATTERNS_DIR, 'sub'), { recursive: true });
    assert.equal(chartPatternsVersion(tmp), CHART_PATTERNS_VERSION);
    const notes = path.join(tmp, CHART_PATTERNS_DIR, 'notes.md');
    fs.writeFileSync(notes, 'x');
    const named = chartPatternsVersion(tmp);
    fs.renameSync(notes, `${notes}.old`);
    assert.notEqual(chartPatternsVersion(tmp), named, 'the same bytes under another name');
    fs.rmSync(`${notes}.old`);
    // a module the engine loads that is not there: the identity refuses, naming it (the worker stops at its start)
    fs.rmSync(path.join(tmp, 'apps/edge-bff/terminal/src/calc/indicators.ts'));
    assert.throws(() => chartPatternsVersion(tmp), /imports \.\.\/\.\.\/terminal\/src\/calc\/indicators\.ts, which is no file/);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
});

test('CP71 A: the image holds every file the chart pattern identity reads (it reads them with fs when the worker starts)', () => {
  const { copies } = imageOf('apps/pattern-worker/Dockerfile');
  const missing = chartPatternsFiles().filter(f => !copies.some((c: string) => f === c || f.startsWith(`${c}/`)));
  assert.deepEqual(missing, [], `not copied into the pattern-worker image: ${missing.join(', ')}`);
});
