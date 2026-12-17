/* ERRORS M838's rule for the pattern-worker (CP55 B): its engine version covers every module the image's start command
   loads that decides a number of an answer. ENGINE_SOURCES (src/version.ts) is checked against the modules derived from
   the Dockerfile's start command (scripts/engine_version_coverage.mjs), so a module imported later outside the list
   cannot change an answer while the version, and every result keyed on it, stays the same. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { ENGINE_SOURCES, ENGINE_VERSION, REPO_ROOT, engineVersion } from '../src/version.ts';
import { versionCoverage } from '../../../scripts/engine_version_coverage.mjs';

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
