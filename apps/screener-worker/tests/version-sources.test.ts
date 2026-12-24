/* ERRORS M838: screener_engine covers every module the start command loads that decides a number of an answer. The
   list of sources in src/version.ts (ENGINE_SOURCES) is checked against the modules derived from the Dockerfile's start
   command (scripts/engine_version_coverage.mjs), so a formula that imports a module outside it (the chart-pattern engine
   of the lab indicator I68, shared/broker-entries.ts of the flow indicators) cannot change an answer while
   screener_engine, and every cache keyed on it, stays the same. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENGINE_SOURCES } from '../src/version.ts';
import { versionCoverage } from '../../../scripts/engine_version_coverage.mjs';

test('every module the start command loads is a source of screener_engine or decides no number', () => {
  const r = versionCoverage('apps/screener-worker/Dockerfile', ENGINE_SOURCES);
  assert.ok(r.files.includes('apps/edge-bff/chartpatterns/src/engine.ts'), 'the lab indicator I68 loads the chart-pattern engine');
  assert.ok(r.files.includes('apps/edge-bff/shared/broker-entries.ts'), 'the flow indicators load the broker-list rule');
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.uncovered, [], `not covered by ENGINE_SOURCES (add the folder, or name it in NOT_ANSWERS with why it decides no number): ${r.uncovered.join(', ')}`);
  assert.deepEqual(r.stale, []);
});
