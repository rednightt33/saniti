/* The pattern-worker's configuration (src/config.ts): every limit required with no default, an error names the variable
   and never its value, the optional variables and their defaults, the README's table lists exactly the variables read. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_IDLE_POLL_S, DEFAULT_PORT, VARIABLES, describeConfig, loadConfig } from '../src/config.ts';
import { KEY, PROXY, envFor } from './helpers.ts';

const TERMINAL = 'http://terminal-api.railway.internal:8080';

test('every required variable is required, named in the error, its value never shown', () => {
  const required = VARIABLES.filter(([, r]) => r).map(([n]) => n);
  assert.ok(required.length >= 15);
  for (const name of required) {
    const env = envFor(TERMINAL); delete env[name];
    assert.throws(() => loadConfig(env), new RegExp(`^Error: ${name} is required\\.$`), name);
  }
  for (const [name, value] of [['PATTERN_WORKER_KEY', 'short'], ['TERMINAL_PROXY_KEY', 'short']]) {
    const err = (() => { try { loadConfig({ ...envFor(TERMINAL), [name]: value }); return null } catch (e) { return e as Error } })();
    assert.ok(err && err.message.startsWith(name) && !err.message.includes(value), name);
  }
  for (const [name, value] of [['PATTERN_THREADS', '0'], ['PATTERN_THREAD_HEAP_MB', '10'], ['PATTERN_DEADLINE_MS', '1.5'], ['PORT', '70000'], ['PATTERN_SCANS_KEEP', 'x']])
    assert.throws(() => loadConfig({ ...envFor(TERMINAL), [name]: value }), new RegExp(name), name);
  assert.throws(() => loadConfig({ ...envFor(TERMINAL), TERMINAL_URL: 'http://u:p@terminal' }), /user name or password/);
  assert.throws(() => loadConfig({ ...envFor(TERMINAL), TERMINAL_URL: 'http://terminal/path' }), /without a path/);
  assert.throws(() => loadConfig({ ...envFor(TERMINAL), PATTERN_FILE_ORIGIN: 'not an origin' }), /PATTERN_FILE_ORIGIN/);
  assert.throws(() => loadConfig({ ...envFor(TERMINAL), PATTERN_CACHE_DIR: '/tmp/x' }), /PATTERN_CACHE_DIR_BYTES is required/);
});

test('the optional variables and their defaults; what is logged holds no key', () => {
  const c = loadConfig(envFor(TERMINAL));
  assert.equal(c.port, DEFAULT_PORT); assert.equal(c.idlePollS, DEFAULT_IDLE_POLL_S); assert.equal(c.terminal.cacheDir, undefined);
  assert.equal(loadConfig({ ...envFor(TERMINAL), PATTERN_IDLE_POLL_S: '0' }).idlePollS, 0);
  assert.equal(loadConfig({ ...envFor(TERMINAL), PATTERN_CACHE_DIR: '/tmp/x', PATTERN_CACHE_DIR_BYTES: '1000' }).terminal.cacheDirBytes, 1000);
  assert.equal(c.terminal.maxFileBytes, c.limits.max_inflated_bytes);
  const logged = JSON.stringify(describeConfig(c));
  assert.ok(!logged.includes(KEY) && !logged.includes(PROXY), 'no key in the start line');
});

test('README.md "Configuration" lists exactly the variables loadConfig reads, required ones as required', () => {
  const readme = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  const section = readme.split('## Configuration')[1].split('\n## ')[0];
  const rows = [...section.matchAll(/^\| `([A-Z_]+)` \| (required|optional)/gm)].map(m => [m[1], m[2] === 'required'] as [string, boolean]);
  assert.deepEqual(rows, VARIABLES.map(([n, r]) => [n, r]));
});
