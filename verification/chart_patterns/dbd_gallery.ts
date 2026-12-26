/* EXEC-CHART-PATTERNS CP236: a gallery of drop-base-drop as the user described it (2026-12-26: "kotak pakai sideways, pole pakai pole
   merah"): a sideways box the engine shows (Strict) that breaks down, with a fall before it. No rule of the engine names it yet; the
   pictures ask which falls count as its pole.
   The pole is the continuation's red one (wave.ts `boxPole`, CP188), read on the box's first bottom: the lowest price of the box's
   first turn at its lower line, no later than 40 % into the box. Taken are poles at least as high as the box; the pictures are drawn in
   equal parts from three classes of the pole's height against the box's (1 to 1.5, 1.5 to 2.5, 2.5 and more), so the answers can
   place a limit. Cut at the breakout bar; no name, date or price. Stocks of the engine's sideways galleries are left out in the
   timeframe they were drawn in.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/dbd_gallery.ts --out verification/chart_patterns/out/gallery_DBD1.html [--tag DBD1] [--seed 5] [--n 24] [--main 16]

   --eye E9 (CP237, the user 2026-12-26: "get back to me dengan galeri yang pertama-tama kamu sort dengan mata dulu"): the pictures are
   the drop-base-drops the agent marked by eye on plain charts (labels/eye_dbd_<tag>.txt, windows of sideways_eye.ts), committed before
   the engine was read on them; --sure of them the ones the agent is sure of, the rest its doubts, spread over the base's length against
   the pole's, which is what the user asked about. A pole's ends move to the extreme wick within two bars of the mark, the lines to a
   close a hair past them (sideways_eye.ts `snapped`); a mark no close under the lower line ends within eight bars is left out and named. --list prints every mark's figures. */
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
const EYE = opt('--eye'), V = 'verification/chart_patterns/', pt = (index: number, price: number) => ({ role: 'box', index, price, kind: 'H', knownAt: index });
interface Shown { key: Record<string, unknown> & { id: string; set: string; base: number }; svg: string; note: string }
const comma = (x: number, d = 1) => x.toFixed(d).replace('.', ','), shuffle = <T>(a: T[]) => { for(let k = a.length - 1; k > 0; k--){ const j = Math.floor(r() * (k + 1)); [a[k], a[j]] = [a[j], a[k]] } return a };
const draw = (s: Stock, d: { from: number; to: number; high: number; low: number; start: number; t: number; up: number; dn: number }, turns: { i: number; p: number }[]) => renderSvg(s, { type: 'support_breakdown', dir: -1, times: { confirmed: d.t, proposed: d.t, outcome: null }, levels: { breakout: d.dn, target: d.dn, invalidation: d.up }, flags: {}, anchors: [pt(d.from, d.high), pt(d.to, d.low), ...turns.map(q => pt(q.i, q.p))],
  lines: [{ role: 'upper', a: pt(d.start, d.up), b: pt(d.t, d.up), slope: 0 }, { role: 'lower', a: pt(d.start, d.dn), b: pt(d.t, d.dn), slope: 0 }, { role: 'pole', a: pt(d.from, d.high), b: pt(d.to, d.low), slope: (d.low - d.high) / (d.to - d.from) }], fingerprint: {} } as never,
  { lines: true, poleColor: '#e5484d', hideAfter: d.t, before: Math.max(30, Math.round(0.5 * (d.t - d.from))), after: 8, width: 640, height: 380 });
async function fromEye(): Promise<Shown[]> {
  const { range, snapped } = await import('./sideways_eye.ts'), wins = Object.fromEntries(JSON.parse(fs.readFileSync(`${V}out/eye/windows-${EYE}.json`, 'utf8')).windows.map((w: { id: string }) => [w.id, w])) as Record<string, { set: string; ticker: string; from: string }>, SURE = Number(opt('--sure', '18')), left: string[] = [];
  /* what the engine (Strict) names there: every pattern shown that breaks down within three bars of the mark's breakout */
  const seen = (s: Stock, t: number) => { const f = Math.max(0, t - 900), q = Object.fromEntries((['T', 'O', 'H', 'L', 'C', 'V'] as const).map(c => [c, s[c].slice(f, Math.min(s.C.length, t + 40))])); return [...new Set((scanPatterns(q as never, FLAG_V0).patterns as Pattern[]).filter(p => !p.duplicateOf && p.dir === -1 && p.times.confirmed !== null && Math.abs(p.times.confirmed + f - t) <= 3).map(p => p.type + (p.flags.lowerTimeframe ? ':ltf' : '')))] };
  const all = fs.readFileSync(`${V}labels/eye_dbd_${EYE}.txt`, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).flatMap((l, k) => {
    const [win, a0, b0, e0, u0, l0, sure] = l.trim().split(/\s+/), w = wins[win], s = loadFrom(`${V}datasets/${w.set}`, w.ticker) as Stock, i0 = s.T.indexOf(w.from), [lo, hi] = range(s, i0, 220), px = (v: string) => lo + (hi - lo) * Number(v) / 100, end = i0 + Number(e0);
    let from = i0 + Number(a0), to = i0 + Number(b0); for(let x = Math.max(0, from - 2), m = Math.min(to - 1, from + 2); x <= m; x++) if(s.H[x] > s.H[from]) from = x; for(let x = Math.max(from + 1, to - 2), m = to + 2; x <= m; x++) if(s.L[x] < s.L[to]) to = x;
    const [up, dn] = snapped(s, to, end, px(u0), px(l0), EYE); let t = -1; for(let x = end - 2; x <= Math.min(s.C.length - 1, end + 8); x++) if(s.C[x] < dn){ t = x; break }
    if(t < 0){ left.push(`${win} ${a0}`); return [] }
    const P = s.H[from] - s.L[to], out = s.C.slice(to + 1, t).filter(c => c > up || c < dn).length; return [{ k, win, w, s, sure, from, to, t, up, dn, bars: to - from, base: t - to, ratio: (t - to) / (to - from), height: (up - dn) / P, back: (up - s.L[to]) / P, out, engine: seen(s, t) }];
  });
  console.log(JSON.stringify({ marks: all.length + left.length, no_breakdown: left, sure: all.filter(x => x.sure === 'P').length }));
  /* spread over the base's length against the pole's: sorted by it, every k-th one */
  const spread = (a: typeof all, n: number) => { const q = [...a].sort((x, y) => x.ratio - y.ratio); return n >= q.length ? q : Array.from({ length: n }, (_, i) => q[Math.round(i * (q.length - 1) / (n - 1))]) };
  const rows = shuffle([...spread(all.filter(x => x.sure === 'P'), SURE), ...spread(all.filter(x => x.sure !== 'P'), N - SURE)]);
  if(process.argv.includes('--list')) for(const x of all) console.log(x.win, x.sure, 'tiang', x.bars, 'base', x.base, 'panjang', x.ratio.toFixed(2), 'tinggi', x.height.toFixed(2), 'balik', x.back.toFixed(2), 'close di luar', x.out, 'mesin', x.engine.join(',') || '-');
  return rows.map((x, i) => ({ key: { id: 'e' + String(i + 1).padStart(2, '0'), mark: x.k, window: x.win, set: x.w.set, ticker: x.w.ticker, sure: x.sure, pole_from: x.s.T[x.from], pole_to: x.s.T[x.to], breakout: x.s.T[x.t], pole_bars: x.bars, base: x.base, length_ratio: +x.ratio.toFixed(3), height_ratio: +x.height.toFixed(3), back: +x.back.toFixed(3), closes_outside: x.out, engine: x.engine },
    svg: draw(x.s, { from: x.from, to: x.to, high: x.s.H[x.from], low: x.s.L[x.to], start: x.to, t: x.t, up: x.up, dn: x.dn }, []), note: `tiang ${x.bars} candle · base ${x.base} candle (${comma(x.ratio)}× panjang tiang) · tinggi base ${Math.round(100 * x.height)}% dari tinggi tiang` }));
}
function fromEngine(): Shown[] {
  const SETS = ['idx_1d_300', 'idx_4h_300', 'idx_1h_300'], used = new Set<string>(), CLASS = (x: number) => x < 1.5 ? 0 : x < 2.5 ? 1 : 2, picked: Dbd[] = [], seen = [0, 0, 0]; let tries = 0, boxes = 0, named = 0;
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
console.log(JSON.stringify({ main: key.filter(k => !k.low).length, by_class: [0, 1, 2].map(c => key.filter(k => CLASS(k.ratio) === c).length), named_continuation: key.filter(k => k.continuation).length, seen_boxes: boxes, seen_by_class: seen, seen_continuation: named, tries }));
  return picked.map((c, i) => ({ key: key[i], svg: draw(c.s, { ...c.pole, start: c.p.lines[0].a.index, t: c.p.times.confirmed!, up: c.p.lines.find(l => l.role === 'upper')!.a.price, dn: c.p.lines.find(l => l.role === 'lower')!.a.price }, turnsOf(c.s, c.p.anchors[0].index, c.p.times.confirmed!, 0.5).filter(q => q.i > c.pole.to)), note: `tiang ${key[i].pole_bars} candle, tingginya ${comma(key[i].ratio)}× tinggi kotak · base ${key[i].base} candle` }));
}
const items = EYE ? await fromEye() : fromEngine(), key = items.map(x => x.key), svgs = items.map(x => x.svg);
fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(path.join(path.dirname(target), `key-${TAG}.json`), JSON.stringify({ tag: TAG, items: key }, null, 1));
const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), tab = await browser.newPage({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 2 }), imgs: string[] = [];
for(const x of svgs){ await tab.setContent(`<body style="margin:0"><div id="g" style="display:inline-block;line-height:0">${x}</div></body>`); imgs.push((await tab.locator('#g').screenshot({ type: 'jpeg', quality: 82 })).toString('base64')) }
await browser.close();
const BTN: [string, string][] = EYE
  ? [['Y', 'Benar: drop-base-drop'], ['K', 'Bukan: base terlalu PENDEK dibanding tiang'], ['J', 'Bukan: base terlalu PANJANG dibanding tiang'], ['T', 'Bukan: awal atau ujung tiang salah'], ['S', 'Bukan: tiang terlalu kecil'], ['B', 'Bukan: kotaknya salah'], ['N', 'Bukan, alasan lain'], ['R', 'Ragu']]
  : [['Y', 'Benar: drop-base-drop'], ['F', 'Benar, tapi Lower TF'], ['T', 'Bukan: awal atau ujung tiang salah'], ['P', 'Bukan: tiang terlalu pendek atau kecil'], ['K', 'Bukan: base terlalu panjang'], ['B', 'Bukan: kotaknya salah'], ['N', 'Bukan, alasan lain'], ['R', 'Ragu']];
const INTRO = EYE
  ? `${key.length} drop-base-drop yang saya tandai dengan mata di chart polos, bukan oleh mesin, dari harga saham asli tanpa nama dan tanggal. Garis merah = tiang (drop pertama); dua garis hitam = base, dari ujung tiang sampai breakout; segitiga ungu = candle breakout (drop kedua). Panjang base dibanding panjang tiang sengaja bervariasi: lihat angkanya di bawah tiap gambar. Nilai bentuknya, bukan hasilnya.`
  : `${key.length} bentuk turun, kotak, lalu tembus ke bawah, dipilih acak dari harga saham asli tanpa nama dan tanggal. Garis merah = tiang (drop pertama); dua garis hitam = base, yaitu kotak Sideways dari mesin apa adanya; titik biru = titik baliknya; segitiga ungu = candle breakout (drop kedua). Panjang tiangnya sengaja bervariasi, supaya jawaban Anda menunjukkan tiang mana yang pantas. Nilai bentuknya, bukan hasilnya.`;
fs.writeFileSync(target, page(TAG, EYE ? `Drop-base-drop menurut mata saya (${TAG})` : `Drop-base-drop dengan kotak Sideways (${TAG})`, INTRO, items.map((x, i) => ({ id: x.key.id, tf: TF[x.key.set.slice(4, 6)], n: x.key.base, d: -1, a: imgs[i], note: x.note })), BTN, '', 'Apakah ini drop-base-drop yang benar?', 'Drop-base-drop'));
console.log(JSON.stringify({ tag: TAG, items: key.length }));
