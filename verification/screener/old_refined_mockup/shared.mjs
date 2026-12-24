/* What both mockups' builds share (interactive/build.mjs: option B; option_a/build.mjs: option A): the repository's own
   sources bundled as they are, on the page's own test fixture moved to the mockup's dates, without lab items. */
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import { createRequire } from 'node:module';
export const here = path.dirname(fileURLToPath(import.meta.url)), R = path.resolve(here, '../../..'), E = path.join(R, 'apps/edge-bff'), DS = path.join(R, '.claude/skills/edge-design-system/assets');
export const esbuild = createRequire(path.join(E, 'screener/package.json'))('esbuild');
export const rd = f => fs.readFileSync(f, 'utf8');
export const swap = (s, a, b) => { if (s.split(a).length !== 2) throw new Error(`build: found ${s.split(a).length - 1} times, not once: ${a}`); return s.replace(a, () => b) };
// the fixture's market moved to the mockup's dates (prices to 23 Dec, broker data to 15 Dec: six sessions behind)
export const dates = { name: 'dates', setup(b) {
  b.onLoad({ filter: /tests\/fixture\/data\.ts$/ }, a => ({ loader: 'ts', contents: swap(rd(a.path), 'Date.UTC(2026, 9, 23)', 'Date.UTC(2026, 11, 23)') }));
  b.onLoad({ filter: /tests\/fixture\/broker\.ts$/ }, a => ({ loader: 'ts', contents: swap(rd(a.path), 'DAYS.slice(DAYS.length - 1 - BROKER_SESSIONS, DAYS.length - 1)', 'DAYS.slice(DAYS.length - 6 - BROKER_SESSIONS, DAYS.length - 6)') }));
} };
// items at the lab stage stay out, names and formulas alike: the project's own filter of a public build
const { filtered, readStages, REGISTRIES } = await import(pathToFileURL(path.join(E, 'shared/release-filter.mjs')).href), stages = readStages(), specs = new Map(REGISTRIES.map(x => [path.join(E, x.file), x]));
export const labIds = [...stages].filter(([, v]) => v === 'lab').map(([k]) => k.split('\t')[1]);
// the registries' notes to ourselves (decisions, record ids) stay out of the page
const RECORD = /\buser 20\d\d-|\bEXEC-[A-Z]|\bERRORS M\d|\bUD\d+|\bverification\/|\bTARGET ARCH/, record = (k, v) => typeof v === 'string' && RECORD.test(v) ? 'internal record' : v;
export const release = { name: 'release', setup(b) { b.onLoad({ filter: /\.json$/ }, a => { const doc = JSON.parse(rd(a.path)); return { loader: 'json', contents: JSON.stringify(specs.has(a.path) ? filtered(specs.get(a.path), doc, { lab: false, stages }) : doc, record) } }) } };
/** a script or data block that stands inside an HTML <script> */
export const inline = s => s.replace(/<\/script/g, '<\\/script');
export const minCss = async t => (await esbuild.transform(t, { loader: 'css', minify: true })).code;
export const fontCss = () => `@font-face{font-family:Inter;font-style:normal;font-weight:100 900;font-display:block;src:url(data:font/woff2;base64,${fs.readFileSync(path.join(E, 'static/fonts/inter-latin-wght-normal.woff2')).toString('base64')}) format('woff2')}`;
// a timeframe can be picked on every card that can read one; the screen's own timeframe follows the shortest card (both
// options; edits to the page's src/timeframes.ts, in the bundle only)
export const tfEdits = [
  ['title="${esc(`This condition reads ${d.why}, so it reads the daily bars.`)}">Daily</span>`;\n  const cur', 'title="${esc(`This condition reads ${d.why}, so it reads the daily bars.`)}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 7.5h8v5.5H4zM5.5 7.5V5.5a2.5 2.5 0 0 1 5 0v2"/></svg>Daily</span>`;\n  const cur'],
  ["  const list = offered().filter(tf => !longer(base, tf));\n  return `<select class=\"sel ctf\"", "  const list = offered();\n  return `<select class=\"sel ctf\""],
  ["The bars this condition reads: the screen's timeframe (${tfName(base)}) or a higher one.`)}\">${options(list, cur, tf => capOk(base", "The bars this condition reads.`)}\">${options(list, cur, tf => capOk(base"],
  ["  const list = offered().filter(tf => !longer(base, tf));\n  return `<span class=\"tf-add\">", "  const list = offered();\n  return `<span class=\"tf-add\">"],
  ["cur = testTf(test, d ? undefined : ownTf(own)), base", "cur = testTf(test, d ? undefined : own), base"],
  ["  const own = ownTf(tf);\n  if (own === c.tf) return;\n  if (own) c.tf = own; else delete c.tf;\n", "  if (cardTf(c) === tf) return;\n  c.tf = tf; rebase();\n"],
  ["  delete S.errors[c.id]?.tf;\n  ui.markDirty(); ui.refresh('conds');", "  delete S.errors[c.id]?.tf;\n  ui.markDirty(); ui.refresh('all');"],
  ['/** a card\'s timeframe: the base clears its own */', `/** the screen's timeframe becomes the shortest one its cards read; every card keeps the timeframe it shows */
export function rebase() {
  const free = S.cards.filter(c => !dailyOnlyOf(c)); if (!free.length) return;
  const now = free.map(c => [c, cardTf(c)] as const), base = now.map(x => x[1]).reduce((a, b) => longer(a, b) ? b : a);
  S.timeframe = base;
  for (const [c, tf] of now) if (tf === base) delete c.tf; else c.tf = tf;
}
/** a card's timeframe: the base clears its own */`],
];
export const cardTf = { name: 'card-tf', setup(b) { b.onLoad({ filter: /screener\/src\/timeframes\.ts$/ }, a => ({ loader: 'ts', contents: tfEdits.reduce((s, [x, y]) => swap(s, x, y), rd(a.path)) })) } };
// the Add window keeps the timeframe picked on a row, whichever is shorter (both options)
export const addEdits = [
    ['import { capAllowsAdd,', 'import { rebase, capAllowsAdd,'],
    ['  const own = ownTf(r.tf);\n  if (own && !dailyOnlyOf(c)) c.tf = own;', '  if (r.tf && r.tf !== S.timeframe && !dailyOnlyOf(c)) c.tf = r.tf;'],
    ["own = ownTf(el.value); if (own) r.tf = own; else delete r.tf }", "own = el.value; if (own) r.tf = own }"],
    ['    S.cards.push(c);\n  }', '    S.cards.push(c); const was = S.timeframe; rebase(); if (S.timeframe !== was) ui.refresh("all");\n  }'],
];
