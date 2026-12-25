/* EXEC-CHART-PATTERNS CP221: a gallery of the sideways breaks the engine shows (Strict), for the user's eye: drawn at random
   from them, on stocks no by-eye gallery used (out/eye/windows-*.json, so none the limits were derived from), one a stock,
   a third each of daily, 4 hours and 1 hour. --main of them are boxes of the chart's own timeframe, the rest the engine
   marks as a lower one's (not told on the page: the key knows, the answer F says). Cut at the breakout bar; no name, date or
   price. Gallery SW1 (CP218, the engine before) was drawn by this file as of 10128a530.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/sideways_gallery.ts --out verification/chart_patterns/out/gallery_SM1.html [--tag SM1] [--seed 21] [--n 24] [--main 14] [--fat 6]
   --fat: that many of them at least half as high as the range around them (gallery SE8: "ini bisa jadi fat sideways").
   From SM4 on a stock may come back in a timeframe no gallery drew it in (by then nearly every stock has been used once), and
   the legs are drawn with their bars. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { FLAG_V0, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { loadFrom, type Stock } from './replay.ts';
import { legNote, turnsOf } from './sideways_legs.ts';
import { page, TF } from './sideways_page.ts';
const opt = (n: string, d = '') => { const k = process.argv.indexOf(n); return k > 0 ? process.argv[k + 1] : d }, TAG = opt('--tag', 'SM1'), target = opt('--out'), r = rng(Number(opt('--seed', '21'))), N = Number(opt('--n', '24')), MAIN = Number(opt('--main', '14')), LETTER = opt('--letter', 'n'), FAT = Number(opt('--fat', '0')), LATE = Number(TAG.slice(2)) >= 4, name = (set: string, ticker: string) => LATE ? `${set}/${ticker}` : ticker, fat = (p: Pattern) => Number(p.fingerprint.box_height_to_range) >= 0.5;
if(!target) throw new Error('sideways_gallery: --out <file.html>');
const V = 'verification/chart_patterns/', used = new Set<string>(), SETS = ['idx_1d_300', 'idx_4h_300', 'idx_1h_300'], picked: { set: string; ticker: string; s: Stock; p: Pattern }[] = [];
for(const f of fs.readdirSync(V + 'out/eye')) if(/^windows-.*\.json$/.test(f)) for(const w of JSON.parse(fs.readFileSync(V + 'out/eye/' + f, 'utf8')).windows) used.add(name(w.set, w.ticker));
for(const f of fs.readdirSync(V + 'out')) if(/^key-SM.*\.json$/.test(f) && f !== `key-${TAG}.json`) for(const k of JSON.parse(fs.readFileSync(V + 'out/' + f, 'utf8')).items) used.add(name(k.set, k.ticker));
const names = SETS.map(set => fs.readdirSync(V + 'datasets/' + set).filter(f => f.endsWith('.json') && f !== 'manifest.json').map(f => f.slice(0, -5)).filter(t => !used.has(name(set, t))).sort());
let bars = 0, shown = 0, tries = 0;
while(picked.length < N && tries++ < 2000){
  const k = picked.length % SETS.length, low = picked.filter(x => !x.p.flags.lowerTimeframe).length >= MAIN || (picked.filter(x => x.p.flags.lowerTimeframe).length < N - MAIN && r() < (N - MAIN) / N), ticker = names[k][Math.floor(r() * names[k].length)];
  if(used.has(name(SETS[k], ticker)) || picked.some(x => x.ticker === ticker)) continue;
  const w = loadFrom(V + 'datasets/' + SETS[k], ticker), a = Math.max(0, w.C.length - 1500), s = Object.fromEntries((['T', 'O', 'H', 'L', 'C', 'V'] as const).map(c => [c, w[c].slice(a)])) as unknown as Stock;
  const ps = (scanPatterns(s as never, { ...FLAG_V0, families: ['sideways'] }).patterns as Pattern[]).filter(p => !p.duplicateOf && p.times.confirmed !== null); bars += s.C.length; shown += ps.length;
  const of = ps.filter(p => (p.flags.lowerTimeframe === true) === low && s.H.slice(p.anchors[0].index, p.times.confirmed!).filter((h, i) => h === s.L[p.anchors[0].index + i]).length <= 0.15 * Number(p.fingerprint.box_bars) && (low || !FAT || fat(p) === (picked.filter(x => fat(x.p)).length < FAT))); if(!of.length) continue;
  used.add(name(SETS[k], ticker)); picked.push({ set: SETS[k], ticker, s, p: of[Math.floor(r() * of.length)] });
}
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const key = picked.map((c, i) => ({ id: LETTER + String(i + 1).padStart(2, '0'), set: c.set, ticker: c.ticker, patternId: c.p.id, dir: c.p.dir, low: c.p.flags.lowerTimeframe === true, start: c.s.T[c.p.anchors[0].index], breakout: c.s.T[c.p.times.confirmed!], fingerprint: c.p.fingerprint }));
const legs = picked.map(c => turnsOf(c.s, c.p.anchors[0].index, c.p.times.confirmed!).map(t => ({ ...c.p.anchors[0], index: t.i, price: t.p })));
const svgs = picked.map((c, i) => renderSvg(c.s, { ...c.p, anchors: LATE && legs[i].length > 1 ? legs[i] : c.p.anchors.slice(0, 1) }, { lines: true, counts: LATE, hideAfter: c.p.times.confirmed!, before: Math.max(LATE ? 60 : 45, Math.round(1.1 * Number(c.p.fingerprint.box_bars))), after: 8, width: 640, height: 380 }));
fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(path.join(path.dirname(target), `key-${TAG}.json`), JSON.stringify({ tag: TAG, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), tab = await browser.newPage({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 2 }), imgs: string[] = [];
for(const x of svgs){ await tab.setContent(`<body style="margin:0"><div id="g" style="display:inline-block;line-height:0">${x}</div></body>`); imgs.push((await tab.locator('#g').screenshot({ type: 'jpeg', quality: 82 })).toString('base64')) }
await browser.close();
fs.writeFileSync(target, page(TAG, `Sideways dari mesin baru (${TAG})`, `${key.length} kotak yang ditemukan mesin baru, dipilih acak dari harga saham asli tanpa nama dan tanggal. Dua garis hitam = batas atas dan bawah menurut mesin; ${LATE ? 'titik biru = titik balik, angka oranye = berapa candle dari satu garis ke garis lawannya' : 'titik biru = awal kotak'}; segitiga ungu = candle breakout. Ekor candle boleh keluar dari garis, badan candle tidak. Nilai bentuk kotaknya, bukan hasilnya.`,
  key.map((k, i) => ({ id: k.id, tf: TF[k.set.slice(4, 6)], n: Number(k.fingerprint.box_bars), d: k.dir, a: imgs[i], note: LATE ? legNote(picked[i].s, picked[i].p.anchors[0].index, picked[i].p.times.confirmed!) : undefined }))));
console.log(JSON.stringify({ tag: TAG, items: key.length, main: key.filter(k => !k.low).length, fat: key.filter(k => Number(k.fingerprint.box_height_to_range) >= 0.5).length, per_1000_bars: +(1000 * shown / bars).toFixed(1) }));
