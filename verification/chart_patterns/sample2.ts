/* EXEC-CHART-PATTERNS, the combined verification round (the user 2026-12-15, CP20 "B": 24 pictures a type, two
   verifiers on every picture, 4 scouts): the round's material for EVERY pattern type the engine has.

     CP_DATASET=idx_1d_300 node --experimental-strip-types --no-warnings=ExperimentalWarning --import ./apps/backtest-worker/loader/register.mjs \
       verification/chart_patterns/sample2.ts [--round 2] [--per 24] [--windows 160] [--seed 20261215]

   Training set only. Per type: `--per` confirmed breakouts drawn at random from the strict profile (the pole and the
   rules as the user judged them); a type with too few there is drawn from the loose profile (noted in the key). Per
   type two TRAPS (a real candidate's lines moved along its stock: lines that fit nothing), and twelve CONTROLS (clean
   synthetic flags). Every picture is cut at the breakout bar. Plain windows of 120 bars for the scouts. Writes
   out/round<N>/ (outside Git): verify/<id>-plain.png and -lines.png, scout/<id>.png, key.json, batches. It REPLACES
   that folder: never run it for a round whose answers are in. */
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { F } from '../../apps/edge-bff/terminal/src/calc/indicators.ts';
import { FLAG_V0, PATTERN_TYPES, scanPatterns, type Pattern } from '../../apps/edge-bff/chartpatterns/src/index.ts';
import { rng, synthetic, transplant } from './items.ts';
import { renderSvg, renderWindow } from './render.ts';
import { DATA_DIR, load, type Stock } from './replay.ts';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, 'out');
const opt = (name: string, d: string) => { const k = process.argv.indexOf(name); return k > 0 ? process.argv[k + 1] : d };
const ROUND = opt('--round', '2'), PER = Number(opt('--per', '24')), WINDOWS = Number(opt('--windows', '160')), SEED = Number(opt('--seed', '20261215'));
const BATCH = 53, SCOUT_BATCHES = 4, WIN = 120, CONTROLS = 6;
if(ROUND === '1') throw new Error('sample2: round 1 is the flag pilot (sample.ts); its answers are in');
const R = rng(SEED + Number(ROUND) * 7919);
const shuffle = <T>(a: T[]): T[] => { for(let i = a.length - 1; i > 0; i--){ const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
const manifest = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'manifest.json'), 'utf8')), testFrom: string = manifest.split.test_from;
type Row = Pattern & { ticker: string; set: string; refDate: string };
const pool = (profile: string): Row[] => { const rows: Row[] = JSON.parse(fs.readFileSync(path.join(OUT, `candidates-${manifest.snapshot_id}-${profile}-train.json`), 'utf8')).patterns;
  if(rows.some(p => p.set !== 'train' || p.refDate >= testFrom)) throw new Error('sample2: a pattern outside the training set reached the pool');
  return rows.filter(p => p.times.confirmed !== null && !p.duplicateOf) };
const strict = pool('flag-v0-uncalibrated'), loose = pool('flag-v0-loose-uncalibrated');
const stocks = new Map<string, Stock>(), stock = (t: string) => { if(!stocks.has(t)) stocks.set(t, load(t)); return stocks.get(t)! };

interface Item { kind: 'candidate' | 'trap' | 'control'; type: string; profile: string; ticker: string; patternId: string; s: Stock; p: Pattern }
const items: Item[] = [];
for(const type of PATTERN_TYPES){
  let src = shuffle(strict.filter(p => p.type === type)), profile = 'strict';
  if(src.length < PER + 6) { src = shuffle(loose.filter(p => p.type === type)); profile = 'loose' }
  if(src.length < PER) throw new Error(`sample2: only ${src.length} breakouts of ${type}`);
  for(const p of src.slice(0, PER)) items.push({ kind: 'candidate', type, profile, ticker: p.ticker, patternId: p.id, s: stock(p.ticker), p });
  let made = 0;
  for(const p of src.slice(PER).concat(src.slice(0, PER))){
    if(made >= 2) break;
    const s = stock(p.ticker), shift = (R() < 0.5 ? -1 : 1) * (60 + Math.floor(R() * 90));
    const lo = p.anchors[0].index + shift, hi = (p.times.confirmed as number) + shift;
    if(lo < 60 || hi >= s.C.length || s.T[hi] >= testFrom) continue;
    items.push({ kind: 'trap', type, profile, ticker: p.ticker, patternId: p.id + '@' + shift, s, p: transplant(p, s, shift) }); made++;
  }
}
for(const dir of [1, -1] as const){
  let made = 0;
  for(let seed = 1; seed < 600 && made < CONTROLS; seed++){
    const s = synthetic(SEED + seed * (dir === 1 ? 3 : 5), dir);
    const p = scanPatterns(s, { ...FLAG_V0, families: ['flag'] }).patterns.find(x => x.times.confirmed !== null && !x.duplicateOf && x.dir === dir);
    if(!p) continue;
    items.push({ kind: 'control', type: p.type, profile: 'synthetic', ticker: 'SYNTHETIC', patternId: 'synthetic-' + seed, s, p }); made++;
  }
}
shuffle(items);

interface Win { ticker: string; i0: number; how: 'random' | 'impulse' }
const wins: Win[] = [], tickers: string[] = manifest.tickers.map((t: { ticker: string }) => t.ticker);
const trainEnd = (s: Stock) => { let n = s.T.length; while(n > 0 && s.T[n - 1] >= testFrom) n--; return n };
let guard = 0;
while(wins.length < WINDOWS && guard++ < 200000){
  const t = tickers[Math.floor(R() * tickers.length)], s = stock(t), n = trainEnd(s);
  if(n < WIN + 80) continue;
  const how: Win['how'] = wins.length % 2 ? 'impulse' : 'random';
  let i0 = 60 + Math.floor(R() * (n - WIN - 60));
  if(how === 'impulse'){
    const atr = F.atr(s, {}).atr; let at = -1;
    for(let k = 0; k < 400 && at < 0; k++){ const j = 80 + Math.floor(R() * (n - 120)); const a = atr[j - 10]; if(typeof a === 'number' && a > 0 && Math.abs(s.C[j] - s.C[j - 10]) >= 4 * a) at = j }
    if(at < 0) continue;
    i0 = Math.max(60, Math.min(n - WIN, at - 45 - Math.floor(R() * 25)));
  }
  let still = 0; for(let i = i0; i < i0 + WIN; i++) if(s.H[i] === s.L[i]) still++;
  if(still > WIN * 0.2) continue;
  if(wins.some(w => w.ticker === t && Math.abs(w.i0 - i0) < WIN)) continue;
  wins.push({ ticker: t, i0, how });
}
shuffle(wins);

const dir = path.join(OUT, `round${ROUND}`);
if(fs.existsSync(path.join(dir, 'judged.json'))) throw new Error(`sample2: out/round${ROUND} already has its answers`);
fs.rmSync(dir, { recursive: true, force: true });
fs.mkdirSync(path.join(dir, 'verify'), { recursive: true }); fs.mkdirSync(path.join(dir, 'scout'), { recursive: true });
const svgs: { file: string; svg: string }[] = [], key: Record<string, unknown> = {}, claims: Record<string, string> = {};
const pad = (k: number) => String(k + 1).padStart(3, '0');
items.forEach((it, k) => {
  const id = 'w' + pad(k), cut = it.p.times.confirmed as number;
  svgs.push({ file: `verify/${id}-plain.png`, svg: renderSvg(it.s, it.p, { lines: false, hideAfter: cut, width: 640, height: 380 }) });
  svgs.push({ file: `verify/${id}-lines.png`, svg: renderSvg(it.s, it.p, { lines: true, hideAfter: cut, width: 640, height: 380 }) });
  claims[id] = it.type;
  key[id] = { kind: it.kind, type: it.type, profile: it.profile, ticker: it.ticker, patternId: it.patternId, breakout: it.s.T[cut], dir: it.p.dir,
    fingerprint: it.kind === 'candidate' ? it.p.fingerprint : undefined, stage: it.kind === 'candidate' ? it.p.stage : undefined, textbook: it.p.flags.textbook };
});
wins.forEach((w, k) => {
  const id = 's' + pad(k), s = stock(w.ticker);
  svgs.push({ file: `scout/${id}.png`, svg: renderWindow(s, w.i0, WIN) });
  key[id] = { kind: 'window', how: w.how, ticker: w.ticker, i0: w.i0, first: s.T[w.i0], last: s.T[w.i0 + WIN - 1] };
});
const vIds = items.map((_, k) => 'w' + pad(k)), sIds = wins.map((_, k) => 's' + pad(k)), nb = Math.ceil(vIds.length / BATCH);
const split = (ids: string[], n: number) => Array.from({ length: n }, (_, b) => ids.filter((_, i) => i % n === b));
fs.writeFileSync(path.join(dir, 'key.json'), JSON.stringify({ round: ROUND, seed: SEED, snapshot_id: manifest.snapshot_id, dataset: process.env.CP_DATASET ?? 'pilot', test_from: testFrom, items: key }, null, 1));
/* what a verifier may read: the id and the type the program claims, nothing else */
fs.writeFileSync(path.join(dir, 'verify-batches.json'), JSON.stringify(split(vIds, nb).map(b => b.map(id => ({ id, type: claims[id] })))));
fs.writeFileSync(path.join(dir, 'scout-batches.json'), JSON.stringify(split(sIds, SCOUT_BATCHES)));
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 1 });
for(let k = 0; k < svgs.length; k += 40){
  const part = svgs.slice(k, k + 40);
  await page.setContent('<body style="margin:0">' + part.map((x, i) => `<div id="g${i}" style="display:inline-block;line-height:0">${x.svg}</div>`).join('') + '</body>');
  for(let i = 0; i < part.length; i++) await page.locator(`#g${i}`).screenshot({ path: path.join(dir, part[i].file) });
}
await browser.close();
const kinds: Record<string, number> = {}; for(const it of items) kinds[`${it.kind} ${it.profile}`] = (kinds[`${it.kind} ${it.profile}`] ?? 0) + 1;
console.log(JSON.stringify({ round: ROUND, verify_items: items.length, verify_batches: nb, kinds, scout_windows: wins.length, pictures: svgs.length }));
