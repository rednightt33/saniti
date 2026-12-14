/* EXEC-CHART-PATTERNS F1 step 1.9: the user's review gallery of a round, two steps a picture (the user 2026-12-14, CP16:
   "Dua langkah per gambar"): first the chart cut at the breakout bar (ONGOING: what the Screener shows when the pattern
   is flagged), then the bars after it revealed (FORMED: with the target and the invalidation level). One answer each;
   the accuracy figure reads the first, the second measures what seeing the result changes. The verdicts of the
   verifiers are not shown. One self-contained HTML file (pictures inlined), written outside Git.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/gallery.ts --round 1 --out <file.html> [--after 30]

   The items and their order are out/round<N>/user_sample_key.json (written when the sample was drawn). The bars shown
   after a breakout stop before the final-test period. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { FLAG_V0, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { load, type Stock } from './replay.ts';
import { renderSvg } from './render.ts';
import { synthetic, transplant } from './items.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DATA = path.join(HERE, 'data'), OUT = path.join(HERE, 'out');
const opt = (name: string, d = '') => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const ROUND = opt('--round', '1'), AFTER = Number(opt('--after', '30')), dir = path.join(OUT, `round${ROUND}`), target = opt('--out');
if(!target) throw new Error('gallery: --out <file.html>');
const manifest = JSON.parse(fs.readFileSync(path.join(DATA, 'manifest.json'), 'utf8')), testFrom: string = manifest.split.test_from;
const keyDoc = JSON.parse(fs.readFileSync(path.join(dir, 'key.json'), 'utf8')), key = keyDoc.items as Record<string, any>;
const order = JSON.parse(fs.readFileSync(path.join(dir, 'user_sample_key.json'), 'utf8')) as { id: string }[];
const cands = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-${keyDoc.profile}-train.json`), 'utf8')).patterns as (Pattern & { ticker: string })[];
const stocks = new Map<string, Stock>(), stock = (t: string) => { if(!stocks.has(t)) stocks.set(t, load(t)); return stocks.get(t)! };

function itemOf(id: string): { s: Stock; p: Pattern } {
  const k = key[id];
  if(k.kind === 'control'){
    const seed = Number(String(k.patternId).split('-')[1]), d = k.type === 'bullish_flag' ? 1 : -1;
    const s = synthetic(keyDoc.seed + seed * (d === 1 ? 3 : 5), d), p = scanPatterns(s, FLAG_V0).patterns.find(x => x.times.confirmed !== null && !x.duplicateOf && x.type === k.type);
    if(!p) throw new Error(`gallery: control ${id} is no longer confirmed`);
    return { s, p };
  }
  const [pid, shift] = k.kind === 'trap' ? [String(k.patternId).slice(0, String(k.patternId).lastIndexOf('@')), Number(String(k.patternId).slice(String(k.patternId).lastIndexOf('@') + 1))] : [k.patternId, 0];
  const p = cands.find(x => x.ticker === k.ticker && x.id === pid);
  if(!p) throw new Error(`gallery: ${id} (${k.ticker} ${pid}) is not among the training candidates`);
  const s = stock(k.ticker);
  return { s, p: k.kind === 'trap' ? transplant(p, s, shift) : p };
}

const shots: { name: string; svg: string }[] = [], items: { id: string; dir: string; after: number }[] = [];
for(const { id } of order){
  const { s, p } = itemOf(id), cut = p.times.confirmed as number;
  let end = Math.min(s.C.length - 1, cut + AFTER);
  while(end > cut && s.T[end] >= testFrom) end--;                          // never a bar of the final-test period
  const size = { width: 640, height: 380 };
  shots.push({ name: `${id}-plain`, svg: renderSvg(s, p, { ...size, lines: false, hideAfter: cut, after: AFTER + 12 }) });
  shots.push({ name: `${id}-lines`, svg: renderSvg(s, p, { ...size, lines: true, hideAfter: cut, after: AFTER + 12 }) });
  shots.push({ name: `${id}-formed`, svg: renderSvg(s, p, { ...size, lines: true, hideAfter: end, after: AFTER + 12 - (end - cut), levels: true }) });
  items.push({ id, dir: p.type === 'bullish_flag' ? 'Bullish Flag' : 'Bearish Flag', after: end - cut });
}
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });
const png: Record<string, string> = {};
for(let k = 0; k < shots.length; k += 30){
  const part = shots.slice(k, k + 30);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:inline-block;line-height:0">${x.svg}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) png[part[i].name] = (await page.locator(`#g${i}`).screenshot({ type: 'jpeg', quality: 82 })).toString('base64');
}
await browser.close();
const data = items.map(it => ({ ...it, plain: png[`${it.id}-plain`], lines: png[`${it.id}-lines`], formed: png[`${it.id}-formed`] }));
const html = fs.readFileSync(path.join(HERE, 'gallery.template.html'), 'utf8').replaceAll('__ROUND__', ROUND).replaceAll('__N__', String(items.length)).replace('__ITEMS__', JSON.stringify(data));
fs.writeFileSync(target, html);
console.log(JSON.stringify({ round: ROUND, items: items.length, file: target, kb: Math.round(html.length / 1024) }));
