/* EXEC-CHART-PATTERNS CP236: a gallery of drop-base-drop as the user described it (2026-12-26: "kotak pakai sideways, pole pakai pole
   merah"): a sideways box the engine shows (Strict) that breaks down, with a fall before it. No rule of the engine names it yet; the
   pictures ask which falls count as its pole.
   The pole is the continuation's red one (wave.ts `boxPole`, CP188), read on the box's first bottom: the lowest price of the box's
   first turn at its lower line, no later than 40 % into the box. Taken are poles at least as high as the box; the pictures are drawn in
   equal parts from three classes of the pole's height against the box's (1 to 1.5, 1.5 to 2.5, 2.5 and more), so the answers can
   place a limit. Cut at the breakout bar; no name, date or price. Stocks of the engine's sideways galleries are left out in the
   timeframe they were drawn in.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/dbd_gallery.ts --out verification/chart_patterns/out/gallery_DBD1.html [--tag DBD1] [--seed 5] [--n 24] [--main 16] */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { FLAG_V0, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { boxPole } from '../../apps/edge-bff/chartpatterns/src/wave.ts';
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { rng } from './items.ts';
import { renderSvg } from './render.ts';
import { loadFrom, type Stock } from './replay.ts';
import { turnsOf } from './sideways_legs.ts';
import { page, TF } from './sideways_page.ts';
const opt = (n: string, d = '') => { const k = process.argv.indexOf(n); return k > 0 ? process.argv[k + 1] : d }, TAG = opt('--tag', 'DBD1'), target = opt('--out'), r = rng(Number(opt('--seed', '5'))), N = Number(opt('--n', '24')), MAIN = Number(opt('--main', '16'));
if(!target) throw new Error('dbd_gallery: --out <file.html>');
export interface Dbd { set: string; ticker: string; s: Stock; p: Pattern; pole: { from: number; to: number; high: number; low: number; atr: number; prior: number | null }; ratio: number; low: boolean; continuation: boolean }
/** the drop-base-drops among a stock's shown sideways boxes */
export function dropsOf(s: Stock): Omit<Dbd, 'set' | 'ticker' | 's'>[] {
  const all = (scanPatterns(s as never, { ...FLAG_V0, families: ['sideways', 'wave'] }).patterns as Pattern[]).filter(p => !p.duplicateOf && p.times.confirmed !== null), on = all.filter(p => p.type === 'continuation_down').map(p => p.times.confirmed!), atr = F.atr(s as never, { length: 14 }).atr as (number | null)[], neg = (x: ArrayLike<number>) => Array.from(x, q => -q);
  const v = { d: -1, hi: neg(s.L), lo: neg(s.H), cl: neg(s.C), op: neg(s.O) }, env = { config: FLAG_V0, atr };
  return all.filter(p => p.type === 'support_breakdown').flatMap(p => {
    const a = p.anchors[0].index, t = p.times.confirmed!, first = turnsOf(s, a, t, 0.5).find(q => q.k === -1); if(!first || first.i - a > 0.4 * (t - a)) return [];
    let to = first.i; for(const i of [first.i - 1, first.i + 1]) if(i >= a && s.L[i] < s.L[to]) to = i;
    const q = boxPole(env as never, v as never, { index: to, price: -s.L[to] }); if('refused' in q || q.checks.some(c => !c.pass)) return [];
    const up = p.lines.find(l => l.role === 'upper')!.a.price, dn = p.lines.find(l => l.role === 'lower')!.a.price, ratio = q.P / (up - dn); if(ratio < 1) return [];
    return [{ p, pole: { from: q.l0.index, to, high: -q.l0.price, low: s.L[to], atr: q.P / (atr[q.l0.index] ?? NaN), prior: (q.checks.find(c => c.rule === 'prior_move')?.value ?? null) as number | null }, ratio, low: p.flags.lowerTimeframe === true, continuation: on.some(x => Math.abs(x - t) <= 3) }];
  });
}
const V = 'verification/chart_patterns/', SETS = ['idx_1d_300', 'idx_4h_300', 'idx_1h_300'], used = new Set<string>(), CLASS = (x: number) => x < 1.5 ? 0 : x < 2.5 ? 1 : 2, picked: Dbd[] = [], seen = [0, 0, 0]; let tries = 0, boxes = 0, named = 0;
for(const f of fs.readdirSync(V + 'out')) if(/^key-(SM|DBD).*\.json$/.test(f) && f !== `key-${TAG}.json`) for(const k of JSON.parse(fs.readFileSync(V + 'out/' + f, 'utf8')).items) used.add(`${k.set}/${k.ticker}`);
const names = SETS.map(set => fs.readdirSync(V + 'datasets/' + set).filter(f => f.endsWith('.json') && f !== 'manifest.json').map(f => f.slice(0, -5)).filter(t => !used.has(`${set}/${t}`)).sort());
while(picked.length < N && tries++ < 2500){
  const k = picked.length % SETS.length, ticker = names[k][Math.floor(r() * names[k].length)]; if(used.has(`${SETS[k]}/${ticker}`) || picked.some(x => x.ticker === ticker)) continue;
  const w = loadFrom(V + 'datasets/' + SETS[k], ticker), a = Math.max(0, w.C.length - 1500), s = Object.fromEntries((['T', 'O', 'H', 'L', 'C', 'V'] as const).map(c => [c, w[c].slice(a)])) as unknown as Stock, all = dropsOf(s); boxes += all.length; named += all.filter(x => x.continuation).length; for(const x of all) seen[CLASS(x.ratio)]++;
  const main = picked.filter(x => !x.low).length, low = picked.length - main >= N - MAIN ? false : main >= MAIN ? true : r() < (N - MAIN) / N, cls = [0, 1, 2].map(c => picked.filter(x => CLASS(x.ratio) === c).length), want = cls.indexOf(Math.min(...cls));
  const of = all.filter(x => x.low === low && CLASS(x.ratio) === want && x.pole.from > 12); if(!of.length) continue;
  used.add(`${SETS[k]}/${ticker}`); picked.push({ set: SETS[k], ticker, s, ...of[Math.floor(r() * of.length)] });
}
for(let k = picked.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [picked[k], picked[j]] = [picked[j], picked[k]] }
const key = picked.map((c, i) => ({ id: 'd' + String(i + 1).padStart(2, '0'), set: c.set, ticker: c.ticker, start: c.s.T[c.p.anchors[0].index], breakout: c.s.T[c.p.times.confirmed!], pole_from: c.s.T[c.pole.from], pole_to: c.s.T[c.pole.to], pole_bars: c.pole.to - c.pole.from, pole_atr: +c.pole.atr.toFixed(2), pole_prior: c.pole.prior === null ? null : +c.pole.prior.toFixed(3), ratio: +c.ratio.toFixed(3), base: Number(c.p.fingerprint.box_bars), low: c.low, continuation: c.continuation, fingerprint: c.p.fingerprint }));
const pt = (index: number, price: number) => ({ role: 'box', index, price, kind: 'H', knownAt: index });
const svgs = picked.map(c => { const T = turnsOf(c.s, c.p.anchors[0].index, c.p.times.confirmed!, 0.5).filter(q => q.i > c.pole.to); return renderSvg(c.s, { ...c.p, anchors: [pt(c.pole.from, c.pole.high), pt(c.pole.to, c.pole.low), ...T.map(q => pt(q.i, q.p))], lines: [...c.p.lines, { role: 'pole', a: pt(c.pole.from, c.pole.high), b: pt(c.pole.to, c.pole.low), slope: (c.pole.low - c.pole.high) / (c.pole.to - c.pole.from) }] } as never, { lines: true, poleColor: '#e5484d', hideAfter: c.p.times.confirmed!, before: Math.max(30, Math.round(0.5 * (c.p.times.confirmed! - c.pole.from))), after: 8, width: 640, height: 380 }) });
fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(path.join(path.dirname(target), `key-${TAG}.json`), JSON.stringify({ tag: TAG, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), tab = await browser.newPage({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 2 }), imgs: string[] = [];
for(const x of svgs){ await tab.setContent(`<body style="margin:0"><div id="g" style="display:inline-block;line-height:0">${x}</div></body>`); imgs.push((await tab.locator('#g').screenshot({ type: 'jpeg', quality: 82 })).toString('base64')) }
await browser.close();
const BTN: [string, string][] = [['Y', 'Benar: drop-base-drop'], ['F', 'Benar, tapi Lower TF'], ['T', 'Bukan: awal atau ujung tiang salah'], ['P', 'Bukan: tiang terlalu pendek atau kecil'], ['K', 'Bukan: base terlalu panjang'], ['B', 'Bukan: kotaknya salah'], ['N', 'Bukan, alasan lain'], ['R', 'Ragu']];
fs.writeFileSync(target, page(TAG, `Drop-base-drop dengan kotak Sideways (${TAG})`, `${key.length} bentuk turun, kotak, lalu tembus ke bawah, dipilih acak dari harga saham asli tanpa nama dan tanggal. Garis merah = tiang (drop pertama); dua garis hitam = base, yaitu kotak Sideways dari mesin apa adanya; titik biru = titik baliknya; segitiga ungu = candle breakout (drop kedua). Panjang tiangnya sengaja bervariasi, supaya jawaban Anda menunjukkan tiang mana yang pantas. Nilai bentuknya, bukan hasilnya.`,
  key.map((k, i) => ({ id: k.id, tf: TF[k.set.slice(4, 6)], n: k.base, d: -1, a: imgs[i], note: `tiang ${k.pole_bars} candle, tingginya ${k.ratio.toFixed(1).replace('.', ',')}× tinggi kotak · base ${k.base} candle` })), BTN, '', 'Apakah ini drop-base-drop yang benar?', 'Drop-base-drop'));
console.log(JSON.stringify({ tag: TAG, items: key.length, main: key.filter(k => !k.low).length, by_class: [0, 1, 2].map(c => key.filter(k => CLASS(k.ratio) === c).length), named_continuation: key.filter(k => k.continuation).length, seen_boxes: boxes, seen_by_class: seen, seen_continuation: named, tries }));
