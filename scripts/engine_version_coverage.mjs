/* ERRORS M838 (2026-12-17): a worker's engine version is a hash over the files its version.ts lists, and the list was
   written by hand. A formula that imported a module outside it (the lab indicator I68 the chart-pattern engine in
   apps/edge-bff/chartpatterns; the flow indicators shared/broker-entries.ts, ERRORS M764) changed an answer while the
   version, and every cache keyed on it, stayed the same. This derives the modules the image's start command loads
   (check_image_imports.mjs, from the Dockerfile) and returns those no version source covers and that are not named, with
   the reason, among the modules that decide no number. A new import is covered without a list here; the workers' tests
   (backtest-worker tests/version.test.ts, screener-worker tests/version-sources.test.ts) fail on what this returns. */
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkImage } from './check_image_imports.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Modules a worker's start command loads that decide no number of an answer, each with why. */
export const NOT_ANSWERS = {
  'apps/backtest-worker/loader/register.mjs': 'the module resolution hook of the start command (--import): it maps specifiers to files',
  'apps/backtest-worker/scripts/build-registry.mjs': "the start-up check of the registry artifact (registryVersion); the artifact it checks, backtest-registry.json, is a source",
  'apps/edge-bff/terminal/src/data/indRegistry.json': 'covered by registry_version, which every answer carries beside the engine version (build-registry.mjs hashes it with calc/indicators.ts)',
};

/** Whether a version source [entry, file-name pattern] covers a file (an entry that is a file covers itself). */
const covers = ([entry, pattern], file) => file === entry || (file.startsWith(`${entry}/`) && pattern.test(file.split('/').pop()));

/** The coverage of `sources` over the modules the Dockerfile's start command loads: `uncovered` (neither a source nor in
    NOT_ANSWERS), `stale` (a NOT_ANSWERS entry that no longer exists, or one a source covers after all). */
export function versionCoverage(dockerfile, sources) {
  const { files, missing } = checkImage(dockerfile);
  const covered = f => sources.some(s => covers(s, f));
  return {
    files,
    missing,
    uncovered: files.filter(f => !covered(f) && !NOT_ANSWERS[f]),
    stale: Object.keys(NOT_ANSWERS).filter(f => !existsSync(join(ROOT, f)) || covered(f)),
  };
}
