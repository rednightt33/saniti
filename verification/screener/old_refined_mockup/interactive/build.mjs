// node build.mjs [out.html]: the interactive mockup as one file (no outside request). See README.md.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import os from 'node:os';
import { addEdits, cardTf, dates, DS, E, esbuild, fontCss, inline, labIds as lab, minCss, rd, release, swap } from '../shared.mjs';
import { patchCss } from '../option_a/patches.mjs';
import { scope, tokenNames } from './scope.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
// the page's two windows as they are (oldwin.ts). Their toast and popover get their own boxes, so they do not write into
// the mockup's; a row's timeframe is kept as it is picked (shared.mjs)
const edits = { 'add-condition.ts': s => addEdits.reduce((t, [a, b]) => swap(t, a, b), s), 'universe-ui.ts': s => each(s, "$('pop')", "$('rpop')"), 'dialogs.ts': s => each(s, "$('toast')", "$('rtoast')") };
const each = (s, a, b) => { if (!s.includes(a)) throw new Error('build.mjs: not in the page any more: ' + a); return s.split(a).join(b) };
const windows = { name: 'windows', setup(b) { b.onLoad({ filter: /screener\/src\/(add-condition|universe-ui|dialogs)\.ts$/ }, a => ({ loader: 'ts', contents: edits[path.basename(a.path)](rd(a.path)) })) } };
const isNew = process.argv.includes('--new');
// the new Screener: no general operator tool, and a list of prepared values gives numbers
if (isNew) addEdits.push(["(typeof r.value === 'number' ? r.value : 0) : e.def.value2;", "(typeof r.value === 'number' ? r.value : 0) : e.def.value2; (globalThis as any).__fit(e, r);"], ...['${l.f}', '${f.k}'].map(k => [`data-af="${k}" data-ai="\${i}" value`, `data-af="${k}" data-ai="\${i}" data-ent="\${esc(e.key)}" data-opt="\${esc(c.opt ?? '')}" value`]), ['data-ao="${f}" data-ai="${i}" value', 'data-ao="${f}" data-ai="${i}" data-ent="${esc(e.key)}" data-ms="${esc(op.measure)}" value']);
const newEdits = { name: 'new', setup(b) { if (!isNew) return;
  b.onLoad({ filter: /screener\/src\/operators\.ts$/ }, a => ({ loader: 'ts', contents: swap(rd(a.path), '  !!ops && !!e && ((', '  !!ops && !!e && !e.opts.some(o => !o.disabled && !o.pin) && ((') }));
  b.onLoad({ filter: /screener\/src\/param-fields\.ts$/ }, a => ({ loader: 'ts', contents: swap(rd(a.path), "p.options || p.type === 'enum' ? el.value", "p.options && typeof p.options[0] === 'number' ? Number(el.value) : p.options || p.type === 'enum' ? el.value") }));
} };
const common = { define: { __NEW__: String(isNew) }, bundle: true, write: false, logLevel: 'warning', plugins: [cardTf, windows, dates, release, newEdits], loader: { '.json': 'json', '.css': 'empty' } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scr-mock-')), pre = path.join(tmp, 'pre.mjs');
fs.writeFileSync(pre, (await esbuild.build({ ...common, entryPoints: [path.join(here, 'pre.ts')], platform: 'node', format: 'esm' })).outputFiles[0].text);
const boot = await (await import(pathToFileURL(pre).href)).boot(); fs.rmSync(tmp, { recursive: true });
if (process.argv.includes('--counts')) { console.log(boot.catalog.presets.map(p => [p.id, p.availability, p.match_count, p.near_count, p.ms].join(' ')).join('\n')); process.exit() }
const js = inline((await esbuild.build({ ...common, entryPoints: [path.join(here, 'app.ts')], platform: 'browser', format: 'iife', target: 'es2022', minify: !process.argv.includes('--plain') })).outputFiles[0].text);
for (const id of lab) if (JSON.stringify(boot).includes(`"${id}"`)) throw new Error('build.mjs: a lab item in the page data: ' + id);
const scr = rd(path.join(E, 'screener/src/styles/screener.css'));
const bpk = scr.split('\n').filter(l => /^(div)?\.(bpk|seg\.bpk)/.test(l)).map(l => l.replace(/\/\*(?!.*\*\/).*$/, '')).join('\n');                                       // the broker picker's
if (!bpk.includes('.bpk-pop')) throw new Error('build.mjs: the broker picker moved in its stylesheet');
const look = [rd(path.join(DS, 'spec-v1.2.css')), rd(path.join(DS, 'edge-canonical.css')), bpk, rd(path.join(E, 'shared/broker-row.css')), rd(path.join(here, '../refined.css')), rd(path.join(here, 'page.css')), rd(path.join(here, 'bars.css'))];
// The mockup's own look is one cascade layer; inside the page's two windows every property of it is taken back first, then
// the page's own sheet (scope.mjs) styles them, with the mockup's tokens (fonts, colours).
const css = []; for (const t of look) css.push(await minCss(`@layer mock{${t}}`));
css.push(':where(.oldwin,.oldwin *:not(svg,svg *)){all:revert}');
css.push(await minCss(`.oldwin{font:var(--fw-regular) var(--fs-base)/var(--lh-base) var(--sans);color:var(--text);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}.oldwin *{box-sizing:border-box}
${scope(patchCss(scr), '.oldwin', tokenNames(look))}
${scope(rd(path.join(E, 'terminal/src/styles/spin.css')), '.oldwin', tokenNames(look))}`));
// the action icons of the page itself (24-unit drawings; the stroke scaled to the sprite's 1.6 px at 16 px), and a play mark
const src = rd(path.join(E, 'screener/src/icons.ts')), own = n => { const m = src.match(new RegExp(`\\b${n}:'([^']+)'`)); if (!m) throw new Error('build.mjs: no icon ' + n); return m[1] };
const acts = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[...['copy', 'terminal', 'reset', 'save', 'export', 'plus', 'check', 'trend', 'star', 'dup', 'trash', 'send', 'gear'].map(n => [n, own(n)]), ['play', '<path d="M7 4.5v15l12-7.5Z"/>']].map(([n, d]) => `<symbol id="i-a-${n}" viewBox="0 0 24 24"><g stroke-width="2.2">${d}</g></symbol>`).join('')}<symbol id="i-why" viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M8 4.8v4M8 11v.1"/></symbol></defs></svg>`;
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${isNew ? 'Screener baru di template opsi B (data buatan)' : 'Screener opsi B · tata letak ringkas (data buatan)'}</title>
<meta name="claude:search" content="Interactive mockup, option B, of a stock screener page, on made-up data. A person combines indicators and filters, ${isNew ? '' : 'presses Screen now, '}sorts the results, and reads why a stock passed. Light and dark look. Also called: stock scanner, screener mockup.">
<style>${fontCss()}</style>${css.map(c => `<style>${c}</style>`).join('')}</head><body>
${rd(path.join(DS, 'icons.svg'))}${acts}
<div class="mock" lang="id"><span><b>${isNew ? 'Screener baru.' : 'Opsi B.'}</b> Data buatan, bukan data pasar.</span><span id="thm"></span></div>
<div class="board" id="app"><main class="pg"><header class="head" id="head"></header><div class="g3" id="g3"><section class="card bl" id="bld" aria-label="Screen builder"></section><section class="card tb" id="bar" aria-label="Filters and presets"></section><section class="card rs" id="res" aria-label="Results"></section><aside class="card dt" id="det" aria-label="Stock detail"></aside></div></main></div>
<div id="layer" hidden></div><div class="oldwin"><div id="drawerHost"></div><div class="pop" id="rpop" hidden></div><div id="overlay" hidden></div><div class="toast" id="rtoast" role="status" aria-live="polite" hidden></div><div hidden><span id="uQf"></span><span id="uChips"></span><span id="uCount"></span><span id="uN"></span></div></div><div id="pop"></div><div id="toast"></div><div id="live" class="vh" aria-live="polite"></div>
<script type="application/json" id="boot">${JSON.stringify(boot).replace(/</g, '\\u003c')}</script><script>${js}</script></body></html>`;
const out = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(here, 'screener_old_refined_interactive.html'); fs.writeFileSync(out, html);
console.log(out, (html.length / 1024 | 0) + ' KB', 'script', (js.length / 1024 | 0) + ' KB');
