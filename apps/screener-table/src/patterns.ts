/* Chart patterns in the Screener (UD929; the user 2026-12-27: "result dari pattern scan diturunkan dalam bentuk table. Nah, table itu dibuat visible ke AI"). Pattern Scan finds them and
   keeps its newest scan of each timeframe; edge-bff hands those rows over (PUT /v1/patterns) and they are kept here as a small file of their own, beside the table: a scan has its own hour.
   Each type of the engine is one more indicator of the catalog, its stage the choice, so a condition reads it as any other. Names, stages and types are the page's own
   (pattern_scan/src/model.ts): a type the engine adds is here by itself. No pattern is computed here. */
import fs from 'node:fs';
import path from 'node:path';
import { PATTERNS, STAGES } from '../../edge-bff/pattern_scan/src/model.ts';
import { DAY } from './keys.ts';

export const GROUP = 'Chart patterns', ACTIVE = 'active';
/** a pattern of a stock; `st`: forming, awaiting, confirmed (broken out), reached; `b`, `g`: the breakout price and the target; `to`: from the scan's close to the breakout in %, before it only */
export interface Pattern { t: string; k: string; d: 1 | -1; st: string; b: number | null; g: number | null; to: number | null; age: number }
export interface Scan { /** the bars it read (Pattern Scan's data_version), its newest bar and when it finished */ version: string; as_of: string; finished_at: string; rows: Pattern[] }
/** the newest scan of each timeframe, by the Screener's names of them ("daily", "4h", ...) */
export type Scans = Record<string, Scan>;

const twice = new Set(PATTERNS.map(p => p.n).filter((n, k, a) => a.indexOf(n) !== k)), KEPT = ['forming', 'awaiting', 'confirmed', 'reached'] as const;
const NAMED = PATTERNS.map(p => ({ id: `cp_${p.k}`, n: twice.has(p.n) ? `${p.n}, ${p.d === 1 ? 'up' : 'down'}` : p.n, d: p.d, one: p.k as string | null })), ANY = ([[1, 'bullish'], [-1, 'bearish']] as const).map(([d, w]) => ({ id: `cp_any_${w}`, n: `Any ${w} pattern`, d, one: null as string | null }));
/** what an indicator of this group asks: one type, or every type of a direction */
const WHAT = new Map([...NAMED, ...ANY].map(x => [x.id, x]));
export const isPattern = (id: string) => WHAT.has(id);
/** the catalog with the chart patterns in it; what the page, the table's questions and the AI's dictionary read */
export function withPatterns<T extends { indicators: any[] }>(catalog: T): T {
  const pick = [...KEPT.map(v => ({ v, t: STAGES[v].n })), { v: ACTIVE, t: 'Any active stage' }];
  return { ...catalog, indicators: [...catalog.indicators, ...[...WHAT.values()].map(x => ({ id: x.id, h: x.n, n: x.n, s: x.n, y: ['pattern', 'pola', x.d === 1 ? 'bullish' : 'bearish'], g: GROUP, sub: GROUP, desc: x.one ? `A ${x.d === 1 ? 'bullish' : 'bearish'} shape on the chart, found by Pattern Scan.` : `Every ${x.d === 1 ? 'bullish' : 'bearish'} shape Pattern Scan finds.`,
    how: 'Forming: still taking shape. Awaiting: complete, waiting for a close beyond the breakout price. In play: broken out, on its way to the target. Active is the three together. Pattern Scan reads the market at its own hours; its day stands beside the result.', d: 's1', p: [], f: [{ k: 's1', kind: 'signal', l: 'Stage is', o: {}, pick, st: 1 }] }))] };
}
const RANK = ['awaiting', 'forming', 'confirmed', 'reached'];
/** the patterns of each stock an indicator asks for, the one nearest its breakout first */
export function found(scan: Scan | undefined, id: string, stage: string): Map<string, Pattern[]> {
  const x = WHAT.get(id), out = new Map<string, Pattern[]>(); if (!scan || !x) return out;
  for (const r of scan.rows) if ((x.one ? r.k === x.one : r.d === x.d) && (stage === ACTIVE ? r.st !== 'reached' : r.st === stage)) { const y = out.get(r.t); if (y) y.push(r); else out.set(r.t, [r]) }
  for (const y of out.values()) y.sort((a, b) => RANK.indexOf(a.st) - RANK.indexOf(b.st) || Math.abs(a.to ?? 99) - Math.abs(b.to ?? 99)); return out;
}

export class BadScan extends Error { readonly field: string; constructor(field: string, message: string) { super(message); this.field = field } }
const TF = /^(1D|4h|1h|15m)$/;
/** What edge-bff sends: {"4h": {version, as_of, finished_at, rows: [[ticker, type, stage, breakout, target, to_breakout, age], ...]}}, Pattern Scan's names of the timeframes; a stage not kept here is left out */
export function readScans(body: any): Scans {
  const no = (f: string, m: string): never => { throw new BadScan(f, m) }, num = (x: unknown) => typeof x === 'number' && Number.isFinite(x) ? x : null, dir = new Map(PATTERNS.map(p => [p.k, p.d])); if (!body || typeof body !== 'object' || Array.isArray(body)) no('body', 'Send {"4h": {"version", "as_of", "finished_at", "rows"}}.');
  return Object.fromEntries(Object.entries(body).map(([tf, x]: [string, any]) => { if (!TF.test(tf)) no(tf, `There is no timeframe ${tf} here. Use 1D, 4h, 1h or 15m.`); for (const k of ['version', 'as_of', 'finished_at']) if (typeof x?.[k] !== 'string' || !x[k]) no(`${tf}.${k}`, `${k} must be a text.`); if (!Array.isArray(x.rows)) no(`${tf}.rows`, 'rows must be a list of [ticker, type, stage, breakout, target, to_breakout, age].');
    const rows = x.rows.flatMap((r: any, k: number): Pattern[] => { if (!Array.isArray(r) || typeof r[0] !== 'string' || typeof r[1] !== 'string') return no(`${tf}.rows[${k}]`, 'A row is [ticker, type, stage, breakout, target, to_breakout, age].'); const d = dir.get(r[1]); return d && (KEPT as readonly string[]).includes(r[2]) ? [{ t: r[0], k: r[1], d, st: r[2], b: num(r[3]), g: num(r[4]), to: num(r[5]) === null ? null : num(r[5])! * 100, age: num(r[6]) ?? 0 }] : [] });
    return [tf === '1D' ? DAY : tf, { version: x.version, as_of: x.as_of, finished_at: x.finished_at, rows }] }));
}
const fileOf = (dir: string) => path.join(dir, 'patterns.json');
export function loadScans(dir: string): Scans { try { return JSON.parse(fs.readFileSync(fileOf(dir), 'utf8')) } catch { return {} } }
export function saveScans(dir: string, s: Scans): void { const f = fileOf(dir); fs.writeFileSync(`${f}.tmp`, JSON.stringify(s)); fs.renameSync(`${f}.tmp`, f) }
