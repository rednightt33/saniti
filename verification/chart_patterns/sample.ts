/* EXEC-CHART-PATTERNS F1 steps 1.4 and 1.5: one review round's material, from the TRAINING set only.

     node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/sample.ts --round 1 [--per 100] [--windows 120] [--seed 20261214]

   Written under out/round<N>/ (ignored by Git):
   - verify/<id>-plain.png and <id>-lines.png: each item cut at its breakout bar (nothing after it is drawn), under an
     opaque id in a shuffled order. Items: `per` engine candidates of each direction (breakout confirmed, the loose
     profile, duplicates on one pole left out, drawn at random), TRAPS (a real candidate's lines laid over another
     stretch of the same stock: lines that fit no swing; a reviewer who calls these eligible is too lenient) and
     CONTROLS (clean synthetic flags the engine confirms under FLAG_V0: a reviewer who refuses these is too strict;
     synthetic, so never counted as accuracy);
   - scout/<id>.png: plain windows of 120 bars with a bar ruler, half drawn at random, half around a strong move (a
     close-to-close move of at least 4 ATR within 10 bars: a trigger that is not the engine's flag rule), for the
     recall check;
   - key.json: what each id is (the reviewers never read it), verify-batches.json and scout-batches.json. */
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { FLAG_V0, scanFlags, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { load, type Stock } from './replay.ts';
import { renderSvg, renderWindow } from './render.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DATA = path.join(HERE, 'data'), OUT = path.join(HERE, 'out');
const opt = (name: string, d: string) => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const ROUND = opt('--round', '1'), PER = Number(opt('--per', '100')), WINDOWS = Number(opt('--windows', '120')), SEED = Number(opt('--seed', '20261214'));
const TRAPS = Math.round(PER * 0.12), CONTROLS = 6, VERIFY_BATCHES = 3, SCOUT_BATCHES = 2, WIN = 120;
function rng(seed: number) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
const R = rng(SEED + Number(ROUND) * 7919);
const shuffle = <T>(a: T[]): T[] => { for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };

const manifest = JSON.parse(fs.readFileSync(path.join(DATA, 'manifest.json'), 'utf8'));
const testFrom: string = manifest.split.test_from;
const candFile = fs.readdirSync(OUT).find(f => f === `candidates-${manifest.snapshot_id}-flag-v0-loose-uncalibrated-train.json`);
if(!candFile) throw new Error('sample: run replay.ts --profile loose first');
type Row = Pattern & { ticker: string; set: string; refDate: string };
const rows: Row[] = JSON.parse(fs.readFileSync(path.join(OUT, candFile), 'utf8')).patterns;
const stocks = new Map<string, Stock>(), stock = (t: string) => { if(!stocks.has(t)) stocks.set(t, load(t)); return stocks.get(t)! };
const train = rows.filter(p => p.set === 'train' && p.times.confirmed !== null);
if(rows.some(p => p.set !== 'train') || train.some(p => p.refDate >= testFrom)) throw new Error('sample: a pattern outside the training set reached the pool');

interface Item { kind: 'candidate' | 'trap' | 'control'; type: string; ticker: string; patternId: string; s: Stock; p: Pattern }
const items: Item[] = [];
const used = new Set<string>();
for(const type of ['bullish_flag', 'bearish_flag']){
  const pool = shuffle(train.filter(p => p.type === type));
  for(const p of pool.slice(0, PER)) { items.push({ kind: 'candidate', type, ticker: p.ticker, patternId: p.id, s: stock(p.ticker), p }); used.add(p.ticker + p.id) }
  /* traps: another candidate's lines, moved along its own stock by 60 to 150 bars and rescaled to the closes there */
  let made = 0;
  for(const p of pool.slice(PER)){
    if(made >= TRAPS / 2) break;
    const s = stock(p.ticker), x1 = p.anchors[1].index, shift = (R() < 0.5 ? -1 : 1) * (60 + Math.floor(R() * 90));
    const lo = p.anchors[0].index + shift, hi = (p.times.confirmed as number) + shift;
    if(lo < 60 || hi >= s.C.length || s.T[hi] >= testFrom) continue;
    const k = s.C[x1 + shift] / s.C[x1], mv = (i: number) => i + shift;
    const q: Pattern = { ...p, anchors: p.anchors.map(a => ({ ...a, index: mv(a.index), price: a.price * k })),
      lines: p.lines.map(l => ({ ...l, slope: l.slope * k, a: { index: mv(l.a.index), price: l.a.price * k }, b: { index: mv(l.b.index), price: l.b.price * k } })),
      levels: { ...p.levels, breakout: p.levels.breakout * k },
      times: { ...p.times, start: mv(p.times.start), confirmed: hi } };
    items.push({ kind: 'trap', type, ticker: p.ticker, patternId: p.id + '@' + shift, s, p: q }); made++;
  }
}
/* controls: clean synthetic flags (not market data, not evidence) */
function synthetic(seed: number, dir: 1 | -1): Stock {
  const r = rng(seed), c: number[] = []; let p = 1000;
  for(let i = 0; i < 70; i++) { p += (r() - 0.5) * 8; c.push(p) }
  for(let i = 0; i < 3; i++) { p -= 4 + r() * 3; c.push(p) }
  const pole = 6 + Math.floor(r() * 5); for(let i = 0; i < pole; i++) { p += 22 + r() * 10; c.push(p) }
  const top = p, legs = [[-1, 3 + Math.floor(r() * 2)], [1, 3], [-1, 3 + Math.floor(r() * 2)]];
  for(const [sg, n] of legs) for(let i = 0; i < n; i++) { p += sg * (sg < 0 ? 9 + r() * 4 : 6 + r() * 3); c.push(p) }
  for(let i = 0; i < 4; i++) { p += 16 + r() * 8; c.push(p) }
  void top;
  const closes = dir === 1 ? c : c.map(v => 2600 - v);
  const s: Stock = { ticker: 'SYNTHETIC', T: [], O: [], H: [], L: [], C: [], V: [], dropped: 0 };
  closes.forEach((v, i) => { const o = i ? closes[i - 1] : v, w = 2 + r() * 3; s.T.push('s' + String(i).padStart(4, '0')); s.O.push(o); s.C.push(v); s.H.push(Math.max(o, v) + w); s.L.push(Math.min(o, v) - w); s.V.push(1000) });
  return s;
}
for(const dir of [1, -1] as const){
  let made = 0;
  for(let seed = 1; seed < 400 && made < CONTROLS; seed++){
    const s = synthetic(SEED + seed * (dir === 1 ? 3 : 5), dir), r = scanFlags(s, FLAG_V0);
    const p = r.patterns.find(x => x.times.confirmed !== null && !x.duplicateOf && x.type === (dir === 1 ? 'bullish_flag' : 'bearish_flag'));
    if(!p) continue;
    items.push({ kind: 'control', type: p.type, ticker: 'SYNTHETIC', patternId: 'synthetic-' + seed, s, p }); made++;
  }
}
shuffle(items);

/* scout windows: training bars only */
interface Win { ticker: string; i0: number; how: 'random' | 'impulse' }
const wins: Win[] = [], tickers: string[] = manifest.tickers.map((t: { ticker: string }) => t.ticker);
const trainEnd = (s: Stock) => { let n = s.T.length; while(n > 0 && s.T[n - 1] >= testFrom) n--; return n };
let guard = 0;
while(wins.length < WINDOWS && guard++ < 100000){
  const t = tickers[Math.floor(R() * tickers.length)], s = stock(t), n = trainEnd(s);
  if(n < WIN + 80) continue;
  const how: Win['how'] = wins.length % 2 ? 'impulse' : 'random';
  let i0 = 60 + Math.floor(R() * (n - WIN - 60));
  if(how === 'impulse'){
    const atr = F.atr(s, {}).atr; let at = -1;
    for(let k = 0; k < 400 && at < 0; k++){ const j = 80 + Math.floor(R() * (n - 120)); const a = atr[j - 10]; if(typeof a === 'number' && a > 0 && Math.abs(s.C[j] - s.C[j - 10]) >= 4 * a) at = j }
    if(at < 0) continue;
    i0 = Math.max(60, Math.min(n - WIN, at - 45 - Math.floor(R() * 25)));   // the move ends 45 to 70 bars into the window
  }
  let still = 0; for(let i = i0; i < i0 + WIN; i++) if(s.H[i] === s.L[i]) still++;
  if(still > WIN * 0.2) continue;                                       // a stretch of bars without a range (no trading) is no chart to read
  if(wins.some(w => w.ticker === t && Math.abs(w.i0 - i0) < WIN)) continue;
  wins.push({ ticker: t, i0, how });
}
shuffle(wins);

/* ---- write ---- */
const dir = path.join(OUT, `round${ROUND}`);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(path.join(dir, 'verify'), { recursive: true }); fs.mkdirSync(path.join(dir, 'scout'), { recursive: true });
const svgs: { file: string; svg: string }[] = [], key: Record<string, unknown> = {};
items.forEach((it, k) => {
  const id = 'v' + String(k + 1).padStart(3, '0'), cut = it.p.times.confirmed as number;
  svgs.push({ file: `verify/${id}-plain.png`, svg: renderSvg(it.s, it.p, { lines: false, hideAfter: cut, width: 640, height: 380 }) });
  svgs.push({ file: `verify/${id}-lines.png`, svg: renderSvg(it.s, it.p, { lines: true, hideAfter: cut, width: 640, height: 380 }) });
  key[id] = { kind: it.kind, type: it.type, ticker: it.ticker, patternId: it.patternId, breakout: it.s.T[cut],
    fingerprint: it.kind === 'candidate' ? it.p.fingerprint : undefined, scales: it.p.scales, stage: it.kind === 'candidate' ? it.p.stage : undefined };
});
wins.forEach((w, k) => {
  const id = 's' + String(k + 1).padStart(3, '0'), s = stock(w.ticker);
  svgs.push({ file: `scout/${id}.png`, svg: renderWindow(s, w.i0, WIN) });
  key[id] = { kind: 'window', how: w.how, ticker: w.ticker, i0: w.i0, first: s.T[w.i0], last: s.T[w.i0 + WIN - 1] };
});
const split = (ids: string[], n: number) => Array.from({ length: n }, (_, b) => ids.filter((_, i) => i % n === b));
const vIds = items.map((_, k) => 'v' + String(k + 1).padStart(3, '0')), sIds = wins.map((_, k) => 's' + String(k + 1).padStart(3, '0'));
fs.writeFileSync(path.join(dir, 'key.json'), JSON.stringify({ round: ROUND, seed: SEED, snapshot_id: manifest.snapshot_id, profile: 'flag-v0-loose-uncalibrated', test_from: testFrom, items: key }, null, 1));
fs.writeFileSync(path.join(dir, 'verify-batches.json'), JSON.stringify(split(vIds, VERIFY_BATCHES)));
fs.writeFileSync(path.join(dir, 'scout-batches.json'), JSON.stringify(split(sIds, SCOUT_BATCHES)));

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 1 });
for(let k = 0; k < svgs.length; k += 40){
  const part = svgs.slice(k, k + 40);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:inline-block;line-height:0">${x.svg}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) await page.locator(`#g${i}`).screenshot({ path: path.join(dir, part[i].file) });
}
await browser.close();
const kinds: Record<string, number> = {}; for(const it of items) kinds[`${it.kind} ${it.type}`] = (kinds[`${it.kind} ${it.type}`] ?? 0) + 1;
console.log(JSON.stringify({ round: ROUND, dir: `out/round${ROUND}`, training_pool: train.length, verify_items: items.length, kinds, scout_windows: wins.length, pictures: svgs.length }));
