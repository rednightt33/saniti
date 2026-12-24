// node build.mjs [out.html]: the interactive mockup as one file (no outside request). See README.md.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url'; import os from 'node:os';
import { cardTf, dates, DS, E, esbuild, fontCss, inline, labIds as lab, minCss, rd, release } from '../shared.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const common = { bundle: true, write: false, logLevel: 'warning', plugins: [cardTf, dates, release], loader: { '.json': 'json', '.css': 'empty' } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'scr-mock-')), pre = path.join(tmp, 'pre.mjs');
fs.writeFileSync(pre, (await esbuild.build({ ...common, entryPoints: [path.join(here, 'pre.ts')], platform: 'node', format: 'esm' })).outputFiles[0].text);
const boot = await (await import(pathToFileURL(pre).href)).boot(); fs.rmSync(tmp, { recursive: true });
if (process.argv.includes('--counts')) { console.log(boot.catalog.presets.map(p => [p.id, p.availability, p.match_count, p.near_count, p.ms].join(' ')).join('\n')); process.exit() }
const js = inline((await esbuild.build({ ...common, entryPoints: [path.join(here, 'app.ts')], platform: 'browser', format: 'iife', target: 'es2022', minify: !process.argv.includes('--plain') })).outputFiles[0].text);
for (const id of lab) if (JSON.stringify(boot).includes(`"${id}"`)) throw new Error('build.mjs: a lab item in the page data: ' + id);
const term = rd(path.join(E, 'terminal/src/styles/terminal.css')), scr = rd(path.join(E, 'screener/src/styles/screener.css'));
let im = term.slice(term.indexOf('.im{position:fixed'), term.indexOf('/* EDGE Design Spec v1.2 (user 2026-11-01')); if (im.lastIndexOf('/*') > im.lastIndexOf('*/')) im = im.slice(0, im.lastIndexOf('/*'));            // the Terminal window's own rules
const bpk = scr.split('\n').filter(l => /^(div)?\.(bpk|seg\.bpk)/.test(l)).map(l => l.replace(/\/\*(?!.*\*\/).*$/, '')).join('\n');                                       // the broker picker's
if (!im.includes('.im-rz-c') || !bpk.includes('.bpk-pop')) throw new Error('build.mjs: the Terminal window or the broker picker moved in its stylesheet');
const pick = (re, n) => { const x = scr.split('\n').filter(l => re.test(l)); if (x.length < n) throw new Error('build.mjs: rules moved in screener.css: ' + re); return x.join('\n') };
const perf = pick(/^\.(pcard|pplot|pax-|perf-|axchip(\.|\{|-))/, 20) + '\n' + pick(/^  font-size:10\.5px;font-weight:var\(--fw-medium\);white-space:nowrap;pointer-events/, 1);     // "Stock vs IHSG" (layout/perf.ts)
const css = []; for (const t of [rd(path.join(DS, 'spec-v1.2.css')), rd(path.join(DS, 'edge-canonical.css')), im, bpk, perf.replace(/^\.axchip\{([^}]*)\n/m, '.axchip{$1'), rd(path.join(E, 'shared/legend.css')), rd(path.join(E, 'shared/broker-row.css')), rd(path.join(here, '../refined.css')), rd(path.join(here, 'page.css'))]) css.push(await minCss(t));
// the action icons of the page itself (24-unit drawings; the stroke scaled to the sprite's 1.6 px at 16 px), and a play mark
const src = rd(path.join(E, 'screener/src/icons.ts')), own = n => { const m = src.match(new RegExp(`\\b${n}:'([^']+)'`)); if (!m) throw new Error('build.mjs: no icon ' + n); return m[1] };
const acts = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>${[...['copy', 'terminal', 'reset', 'save', 'export', 'plus', 'check', 'trend', 'star', 'dup', 'trash', 'send', 'gear'].map(n => [n, own(n)]), ['play', '<path d="M7 4.5v15l12-7.5Z"/>']].map(([n, d]) => `<symbol id="i-a-${n}" viewBox="0 0 24 24"><g stroke-width="2.2">${d}</g></symbol>`).join('')}</defs></svg>`;
const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Screener opsi B · tata letak ringkas (data buatan)</title>
<meta name="claude:search" content="Interactive mockup, option B, of a stock screener page, on made-up data. A person combines indicators and filters, presses Screen now, sorts the results, and reads why a stock passed. Light and dark look. Also called: stock scanner, screener mockup.">
<style>${fontCss()}</style>${css.map(c => `<style>${c}</style>`).join('')}</head><body>
${rd(path.join(DS, 'icons.svg'))}${acts}
<div class="mock" lang="id"><span><b>Opsi B.</b> Tata letak HTML sebelumnya, ditambah semua fitur Screener asli. Semua angka data buatan, bukan data pasar.</span><span id="thm"></span></div>
<div class="board" id="app"><main class="pg"><header class="head" id="head"></header><div class="g3" id="g3"><section class="card bl" id="bld" aria-label="Screen builder"></section><section class="card tb" id="bar" aria-label="Filters and presets"></section><section class="card rs" id="res" aria-label="Results"></section><aside class="card dt" id="det" aria-label="Stock detail"></aside></div></main></div>
<div id="layer" hidden></div><div id="pop"></div><div id="toast"></div><div id="live" class="vh" aria-live="polite"></div>
<script type="application/json" id="boot">${JSON.stringify(boot).replace(/</g, '\\u003c')}</script><script>${js}</script></body></html>`;
const out = process.argv.slice(2).find(a => !a.startsWith('--')) || path.join(here, 'screener_old_refined_interactive.html'); fs.writeFileSync(out, html);
console.log(out, (html.length / 1024 | 0) + ' KB', 'script', (js.length / 1024 | 0) + ' KB');
