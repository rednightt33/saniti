/* Chart patterns in the Screener (UD929; the user 2026-12-27: "result dari pattern scan diturunkan dalam bentuk table. Nah, table itu dibuat visible ke AI"). Pattern Scan finds them and
   keeps its newest scan of each timeframe; edge-bff hands those rows over (PUT /v1/patterns) and they are kept here as a small file of their own, beside the table: a scan has its own hour.
   Each type of the engine is one more indicator of the catalog, its stage the choice, so a condition reads it as any other. Names, stages and types are the page's own
   (pattern_scan/src/model.ts): a type the engine adds is here by itself. No pattern is computed here, and no file is read (scans-file.ts): the Screener's mockup runs
   screen.ts in a browser. */
import { withPayers } from './payers.ts';
import { withClients } from './sums.ts';
import { withPast } from './with-past.ts';
import { PATTERNS, STAGES } from '../../edge-bff/pattern_scan/src/model.ts';
import { DAY } from './keys.ts';

export const GROUP = 'Chart patterns', ACTIVE = 'active';
/** a pattern of a stock; `st`: forming, awaiting, confirmed (broken out), reached; `b`, `g`: the breakout price and the target; `to`: from the scan's close to the breakout in %, before it only */
export interface Pattern { t: string; k: string; d: 1 | -1; st: string; b: number | null; g: number | null; to: number | null; age: number }
export interface Scan { /** the bars it read (Pattern Scan's data_version), its newest bar and when it finished */ version: string; as_of: string; finished_at: string; rows: Pattern[]; /** the shape of each row, in their order; a file from before UD957 has none */ shapes?: (Shape | null)[] }
/** What a pattern looks like on the chart (UD957): its first bar, the bar it broke out on, and its lines, each [role, bar, price, bar, price] */
export interface Shape { from: string; broke: string | null; lines: [string, string, number, string, number][] }
/** the newest scan of each timeframe, by the Screener's names of them ("daily", "4h", ...) */
export type Scans = Record<string, Scan>;

const twice = new Set(PATTERNS.map(p => p.n).filter((n, k, a) => a.indexOf(n) !== k)), KEPT = ['forming', 'awaiting', 'confirmed', 'reached'] as const;
const NAMED = PATTERNS.map(p => ({ id: `cp_${p.k}`, n: twice.has(p.n) ? `${p.n}, ${p.d === 1 ? 'up' : 'down'}` : p.n, d: p.d, one: p.k as string | null })), ANY = ([[1, 'bullish'], [-1, 'bearish']] as const).map(([d, w]) => ({ id: `cp_any_${w}`, n: `Any ${w} pattern`, d, one: null as string | null }));
/** what an indicator of this group asks: one type, or every type of a direction */
const WHAT = new Map([...NAMED, ...ANY].map(x => [x.id, x]));
export const isPattern = (id: string) => WHAT.has(id);
/** a type and a stage as they are called on the pages */
export const nameOfPattern = (k: string): string => WHAT.get(`cp_${k}`)?.n ?? k, stageOf = (st: string): string => STAGES[st as keyof typeof STAGES]?.n ?? st;
/** Every candlestick pattern as one ("pola candle apa saja"; EXEC UD1173): twenty columns are more than a table has room for. Like the chart patterns it stands in no file: the screen reads it from the twenty (screen.ts) */
export const ANY_CANDLE = 'candle_any', CANDLES = 'Candlestick patterns';
/** what each shape looks like, for a question of what it means (explain.ts): [its up type, its down type, the line a close breaks, what the target is measured by], from the engine's own rules (CHART_PATTERNS.md section 4) */
const POLE = '80% of the height of that first move', HIGH = 'as far again as the pattern is high', DEEP = 'as far again as the cup is deep', LINES = ['the upper line', 'the lower line'], NECK = ['the high between them (the neckline)', 'the low between them (the neckline)'], RIM = ["the cup's right rim", "the cup's right rim"];
const LOOKS: Record<string, [string, string, string[], string]> = {
  flag: ['A steep rise (the pole), then a short drift down or sideways between two near-parallel lines.', 'A steep fall (the pole), then a short drift up or sideways between two near-parallel lines.', LINES, POLE], pen: ['A steep rise (the pole), then a pause between two lines that come together.', 'A steep fall (the pole), then a pause between two lines that come together.', LINES, POLE],
  tfl: ['A steep rise (the pole), then one short pullback without a second high.', 'A steep fall (the pole), then one short bounce without a second low.', ['the falling edge of the pullback', 'the rising edge of the bounce'], POLE], cw: ['A strong rise, then a pause in which the price gives a part of it back inside a box.', 'A strong fall, then a pause in which the price takes a part of it back inside a box.', ["the box's highest high", "the box's lowest low"], POLE],
  sw: ['The price goes back and forth between a level ceiling and a level floor, then leaves through the ceiling.', 'The price goes back and forth between a level ceiling and a level floor, then leaves through the floor.', LINES, HIGH], asc: ['Highs at about one level and lows that keep rising.', 'Highs at about one level and lows that keep rising, but the price leaves downwards.', LINES, HIGH],
  desc: ['Highs that keep falling and lows at about one level, but the price leaves upwards.', 'Highs that keep falling and lows at about one level.', LINES, HIGH], sym: ['Highs that fall and lows that rise, so the two lines come together; the price leaves upwards.', 'Highs that fall and lows that rise, so the two lines come together; the price leaves downwards.', LINES, HIGH],
  rect: ['Highs at one level and lows at one level; the price leaves upwards.', 'Highs at one level and lows at one level; the price leaves downwards.', LINES, HIGH], wedge: ['Highs and lows both falling, with the two lines coming together.', 'Highs and lows both rising, with the two lines coming together.', ['the last high', 'the last low'], HIGH],
  dbl: ['After a fall, two bottoms at about the same level with a high between them.', 'After a rise, two tops at about the same level with a low between them.', NECK, HIGH], tpl: ['After a fall, three bottoms at about the same level with highs between them.', 'After a rise, three tops at about the same level with lows between them.', ['the highs between them (the neckline)', 'the lows between them (the neckline)'], HIGH],
  hs: ['After a fall, three bottoms of which the middle one (the head) is clearly the lowest.', 'After a rise, three tops of which the middle one (the head) is clearly the highest.', ['the highs between them (the neckline)', 'the lows between them (the neckline)'], HIGH],
  ch: ['A round bottom between two rims at about the same level (the cup), then a small pullback of 10 candles or more (the handle).', 'A round top between two rims at about the same level (the cup upside down), then a small bounce of 10 candles or more (the handle).', RIM, DEEP],
  cb: ['A round bottom between two rims at about the same level (the cup), with hardly a handle after it.', 'A round top between two rims at about the same level (the cup upside down), with hardly a handle after it.', RIM, DEEP], csh: ['A round bottom between two rims at about the same level (the cup), then a pullback of 6 to 9 candles (a short handle).', 'A round top between two rims at about the same level (the cup upside down), then a bounce of 6 to 9 candles (a short handle).', RIM, DEEP] };
/** a chart pattern in the program's words, or null: "any bullish pattern" has no shape of its own */
export function lookOf(id: string): string[] | null { const p = PATTERNS.find(p => `cp_${p.k}` === id), x = p && LOOKS[p.s]; if (!x) return null; const k = p.d === 1 ? 0 : 1; return [x[k] as string, `It breaks out with a close ${k ? 'below' : 'above'} ${x[2][k]}; the target from there is ${x[3]}, ${k ? 'downwards' : 'upwards'}.`] }
/** the catalog with the chart patterns in it, and whose clients a net buying is of; what the page, the table's questions and the AI's dictionary read. `payers` false: without the settings of whose average price it is, for a page that has no card for them yet (payers.ts) */
export function withPatterns<T extends { indicators: any[] }>(file: T, payers = true): T {
  const catalog = (payers ? withPayers : <X>(x: X): X => x)(withClients(withPast(file)));
  const pick = [...KEPT.map(v => ({ v, t: STAGES[v].n })), { v: ACTIVE, t: 'Any active stage' }];
  return { ...catalog, indicators: [...catalog.indicators, ...[...WHAT.values()].map(x => ({ id: x.id, h: x.n, n: x.n, s: x.n, y: ['pattern', 'pola', x.d === 1 ? 'bullish' : 'bearish'], g: GROUP, sub: GROUP, desc: x.one ? `A ${x.d === 1 ? 'bullish' : 'bearish'} shape on the chart, found by Pattern Scan.` : `Every ${x.d === 1 ? 'bullish' : 'bearish'} shape Pattern Scan finds.`,
    how: 'Forming: still taking shape. Awaiting: complete, waiting for a close beyond the breakout price. In play: broken out, on its way to the target. Active is the three together. Pattern Scan reads the market at its own hours; its day stands beside the result.', d: 's1', p: [], f: [{ k: 's1', kind: 'signal', l: 'Stage is', o: {}, pick, st: 1 }] })), ...(catalog.indicators.some(i => i.g === CANDLES) ? [{ id: ANY_CANDLE, h: 'Any candlestick pattern', n: 'Any candlestick pattern', s: 'Candle pattern', y: ['candlestick', 'pola candle'], g: CANDLES, sub: CANDLES, desc: 'Any one of the candlestick patterns here.', how: 'It tells which one came last, and how many days ago.', d: 's1', p: [], f: [{ k: 's1', kind: 'signal', l: 'Any candlestick pattern', o: {} }], fix: '' }] : [])] };
}
const RANK = ['awaiting', 'forming', 'confirmed', 'reached'];
/** the patterns of each stock an indicator asks for, the one nearest its breakout first */
/** `within`: broken out, or first seen, on one of the newest so many candles (`age` counts from there) */
export function found(scan: Scan | undefined, id: string, stage: string, within = Infinity, /** not newer than so many candles */ ago = 0): Map<string, Pattern[]> {
  const x = WHAT.get(id), out = new Map<string, Pattern[]>(); if (!scan || !x) return out;
  for (const r of scan.rows) if ((x.one ? r.k === x.one : r.d === x.d) && (stage === ACTIVE ? r.st !== 'reached' : r.st === stage) && r.age < within && r.age >= ago) { const y = out.get(r.t); if (y) y.push(r); else out.set(r.t, [r]) }
  for (const y of out.values()) y.sort((a, b) => RANK.indexOf(a.st) - RANK.indexOf(b.st) || Math.abs(a.to ?? 99) - Math.abs(b.to ?? 99)); return out;
}

/** the shape of a pattern as an answer names it: the stock, the kind, the stage and the breakout price */
export function shapeOf(scan: Scan | undefined, t: string, k: string, st: string, b: number | null): Shape | null { const j = scan?.rows.findIndex(r => r.t === t && r.k === k && r.st === st && r.b === b) ?? -1; return j < 0 ? null : scan!.shapes?.[j] ?? null }
/** how a scan is named to edge-bff, which sends what is not held under its name: one held without a single shape asks to be sent again, a file from before UD957 as well as rows an edge-bff from before it sent while the new one was being deployed (ERRORS M1540) */
export const heldAs = (x: Scan): string => !x.rows.length || x.shapes?.some(y => y) ? x.version : `${x.version} without shapes`;
export class BadScan extends Error { readonly field: string; constructor(field: string, message: string) { super(message); this.field = field } }
const TF = /^(1D|4h|1h|15m)$/;
/** What edge-bff sends: {"4h": {version, as_of, finished_at, rows: [[ticker, type, stage, breakout, target, to_breakout, age, shape], ...]}}, Pattern Scan's names of the timeframes; a stage not kept here is left out. The shape, [first bar, breakout's bar or null, [[role, bar, price, bar, price], ...]], may be missing */
export function readScans(body: any): Scans {
  const no = (f: string, m: string): never => { throw new BadScan(f, m) }, num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? x : null, dir = new Map(PATTERNS.map(p => [p.k, p.d])); if (!body || typeof body !== 'object' || Array.isArray(body)) no('body', 'Send {"4h": {"version", "as_of", "finished_at", "rows"}}.');
  return Object.fromEntries(Object.entries(body).map(([tf, x]: [string, any]) => { if (!TF.test(tf)) no(tf, `There is no timeframe ${tf} here. Use 1D, 4h, 1h or 15m.`); for (const k of ['version', 'as_of', 'finished_at']) if (typeof x?.[k] !== 'string' || !x[k]) no(`${tf}.${k}`, `${k} must be a text.`); if (!Array.isArray(x.rows)) no(`${tf}.rows`, 'rows must be a list of [ticker, type, stage, breakout, target, to_breakout, age].');
    const shapes: (Shape | null)[] = [], bar = (y: unknown) => typeof y === 'string' && /^\d{4}-\d\d-\d\d( \d\d:\d\d)?$/.test(y), drawn = (y: any): Shape | null => Array.isArray(y) && bar(y[0]) && Array.isArray(y[2]) ? { from: y[0], broke: bar(y[1]) ? y[1] : null, lines: y[2].filter((l: any) => Array.isArray(l) && /^[a-z_]{1,20}$/.test(l[0]) && bar(l[1]) && num(l[2]) !== null && bar(l[3]) && num(l[4]) !== null).slice(0, 6) } : null;
    const rows = x.rows.flatMap((r: any, k: number): Pattern[] => { if (!Array.isArray(r) || typeof r[0] !== 'string' || typeof r[1] !== 'string') return no(`${tf}.rows[${k}]`, 'A row is [ticker, type, stage, breakout, target, to_breakout, age].'); const d = dir.get(r[1]); return d && (KEPT as readonly string[]).includes(r[2]) ? (shapes.push(drawn(r[7])), [{ t: r[0], k: r[1], d, st: r[2], b: num(r[3]), g: num(r[4]), to: num(r[5]) === null ? null : num(r[5])! * 100, age: num(r[6]) ?? 0 }]) : [] });
    return [tf === '1D' ? DAY : tf, { version: x.version, as_of: x.as_of, finished_at: x.finished_at, rows, shapes }] }));
}
