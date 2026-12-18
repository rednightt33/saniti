/* Builds static/edge-session.js (the shell's copy of shared/edge-session.ts: one classic script that sets
   window.EdgeSession) with the esbuild of the Terminal page (terminal/node_modules; `npm ci` there first), and
   catalog/storage_sync.json (re-check R1-18): the registry's `sync` keys with the capability each one needs (`cap`, or
   null for a key every tab shares), which app/preferences.py reads (the image copies catalog/ beside app/). A lab tab's
   cap stays out of the shell's copy (CP53 B, below).
   WORKSPACE-TABS (PLAN.md, 2026-12-10): also static/edge-workspace.js, the shell's copy of shared/workspace-tabs.ts and
   the shared modules it imports (window.EdgeWorkspace); its first line names the sha256 of those sources together.
   Usage (from apps/edge-bff):  node shared/build-shell.mjs           writes the three files
                                node shared/build-shell.mjs --check   exit 1 when a file is not this build
   The first line names the sha256 of the source; tests/test_storage_registry.py fails when it is not the source's, and
   when storage_sync.json differs from the registry. */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const SRC = here('./edge-session.ts'), OUT = here('../static/edge-session.js'), SYNC = here('../catalog/storage_sync.json');
/* ERRORS M596: the esbuild of terminal/node_modules at the lockfile's version, never one Node finds further up the
   directory tree (a checkout without terminal/node_modules under another project's folder resolved esbuild 0.28.2 there
   and wrote a different file, CI red on 869818c5) */
const ESBUILD_DIR = here('../terminal/node_modules/esbuild/package.json');
const LOCKED = JSON.parse(readFileSync(here('../terminal/package-lock.json'), 'utf8')).packages?.['node_modules/esbuild']?.version;
if (!existsSync(ESBUILD_DIR)) {
  console.error(`apps/edge-bff/terminal/node_modules/esbuild is missing: the shell copy is built only with the Terminal page's own esbuild (${LOCKED}). Fix: run "npm ci" in apps/edge-bff/terminal, then build again.`);
  process.exit(2);
}
const FOUND = JSON.parse(readFileSync(ESBUILD_DIR, 'utf8')).version;
if (FOUND !== LOCKED) {
  console.error(`apps/edge-bff/terminal/node_modules holds esbuild ${FOUND}, its package-lock.json pins ${LOCKED}: the shell copy would differ from CI's build. Fix: run "npm ci" in apps/edge-bff/terminal, then build again.`);
  process.exit(2);
}
const { buildSync } = createRequire(ESBUILD_DIR)('esbuild');

const source = readFileSync(SRC);
const sha = createHash('sha256').update(source).digest('hex');
const built = buildSync({ entryPoints:[SRC], bundle:true, format:'iife', globalName:'EdgeSession', target:'es2020',
  write:false, charset:'utf8', legalComments:'none' }).outputFiles[0].text;
/* EXEC-CHART-PATTERNS CP53 B: no public file of the shell names a lab tab (tests/test_lab_tabs.py). A sync key of a lab tab's
   page names its tab's view in `cap`, which only the server reads (catalog/storage_sync.json, below, from the whole
   registry); the shell's copy leaves that cap out (the page never reads `cap`), and the build stops when a lab tab's id is
   still in it. At the release the tab leaves catalog/lab_tabs.json and its cap comes into the copy. */
const LAB_TABS = JSON.parse(readFileSync(here('../catalog/lab_tabs.json'), 'utf8')).tabs.map(t => t.id);
let shellBuilt = built;
for (const id of LAB_TABS) shellBuilt = shellBuilt.split(`cap: "${id}.view", `).join('');
for (const id of LAB_TABS) if (shellBuilt.includes(id)) { console.error(`static/edge-session.js would name the lab tab ${id}: keep its id and name out of shared/edge-session.ts but in a sync key's cap (CP53 B)`); process.exit(2) }
const text = `/* generated from apps/edge-bff/shared/edge-session.ts sha256=${sha} by shared/build-shell.mjs; do not edit */\n${shellBuilt}`;

/* WORKSPACE-TABS: the tabs' module with the shared modules it imports (the reference reader, the logo list); the sha256
   is of every input file, in esbuild's order, each as its path, a NUL and its bytes */
const WS_SRC = here('./workspace-tabs.ts'), WS_OUT = here('../static/edge-workspace.js');
const ws = buildSync({ entryPoints:[WS_SRC], bundle:true, format:'iife', globalName:'EdgeWorkspace', target:'es2020',
  write:false, charset:'utf8', legalComments:'none', metafile:true, absWorkingDir:here('..') });
const wsHash = createHash('sha256');
for (const input of Object.keys(ws.metafile.inputs).sort()) wsHash.update(`${input}\0`).update(readFileSync(here(`../${input}`)));
const wsText = `/* generated from apps/edge-bff/shared/workspace-tabs.ts (${Object.keys(ws.metafile.inputs).sort().join(', ')}) sha256=${wsHash.digest('hex')} by shared/build-shell.mjs; do not edit */\n${ws.outputFiles[0].text}`;

/* the registry as the built module holds it (run in an empty context: no storage, no channel, no fetch) */
const context = vm.createContext({});
vm.runInContext(`${built}\nthis.__registry = EdgeSession.STORAGE;`, context);
const keys = {};
for (const e of context.__registry) if (e.sync) keys[e.key] = typeof e.cap === 'string' ? e.cap : null;
const sync = `${JSON.stringify({ note:'generated from apps/edge-bff/shared/edge-session.ts STORAGE (sync keys and their cap) by shared/build-shell.mjs; do not edit', keys }, null, 1)}\n`;

if (process.argv.includes('--check')) {
  const now = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  const held = existsSync(SYNC) ? readFileSync(SYNC, 'utf8') : '';
  if (now !== text) { console.error('static/edge-session.js is not the build of shared/edge-session.ts: run node shared/build-shell.mjs'); process.exit(1) }
  if (held !== sync) { console.error('catalog/storage_sync.json is not the registry of shared/edge-session.ts: run node shared/build-shell.mjs'); process.exit(1) }
  if ((existsSync(WS_OUT) ? readFileSync(WS_OUT, 'utf8') : '') !== wsText) { console.error('static/edge-workspace.js is not the build of shared/workspace-tabs.ts: run node shared/build-shell.mjs'); process.exit(1) }
  console.log('static/edge-session.js and catalog/storage_sync.json match shared/edge-session.ts; static/edge-workspace.js matches shared/workspace-tabs.ts');
} else {
  writeFileSync(OUT, text);
  writeFileSync(SYNC, sync);
  writeFileSync(WS_OUT, wsText);
  console.log(`wrote static/edge-session.js (${text.length} bytes, source sha256 ${sha.slice(0, 12)}), catalog/storage_sync.json (${Object.keys(keys).length} sync keys) and static/edge-workspace.js (${wsText.length} bytes)`);
}
