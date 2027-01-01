/* The limits of every indicator: when a figure is called extreme, and what is normal for it (EXEC UD1052; the user 2026-12-30: "ini harus ada mappingannya setiap indikator? ... RSI = extreme bisa <30 >70 unless user stated", "kita samakan saja unless
   user state yang lain ... ketika bar keluar dari default STD band"). Read off the Terminal's own registries wherever they say it, so a new indicator has its row by itself (tests/states.test.ts tries every one of them): first the line or band the person has on
   the chart, then the indicator's own two levels, then its own band, then the Terminal's usual band, one standard deviation of the 120 candles before. A figure drawn on the prices, or one that adds up without end, is read by how far it stands from its line. */
import FLOW from '../../edge-bff/terminal/src/data/flowRegistry.json' with { type: 'json' };
import IND from '../../edge-bff/terminal/src/data/indRegistry.json' with { type: 'json' };
import { listed } from './own.ts';
import { refOf } from '../../edge-bff/terminal/src/calc/flow.ts';
import { BY_ID, resolveParams } from '../../edge-bff/backtest/src/core/registry.ts';
import { flowEntry, outputKind } from '../../edge-bff/screener/src/core/flowmetrics.ts';
import type { Limits } from '../../edge-bff/shared/states.ts';
import type { SeriesDef } from './calc.ts';
import type { Ind } from './keys.ts';

type Params = Record<string, unknown>; type Reg = { id: string; unit?: string; guides?: number[]; params: { k?: string; key?: string; def?: unknown; default?: unknown }[]; outs?: { k: string }[]; outputs?: string[] };
const list = (x: unknown): Reg[] => (Array.isArray(x) ? x : (x as { indicators: Reg[] }).indicators) as Reg[]; export const REG: ReadonlyMap<string, Reg> = new Map([...list(IND), ...list(FLOW), ...list([...listed.values()])].map(r => [r.id, r]));
/** what the Terminal opens an indicator with */
export const defaultsOf = (id: string): Params => Object.fromEntries((REG.get(id)?.params ?? []).flatMap(q => { const v = q.def ?? q.default; return v === undefined || v === null ? [] : [[q.k ?? q.key!, v]] }));
/** what the Terminal calls a choice of a setting ("Top gross buyers"), by its registry */
export const choiceOf = (id: string, key: string, v: unknown): string | undefined => (REG.get(id)?.params.find(q => (q.k ?? q.key) === key) as { options?: [unknown, string][] } | undefined)?.options?.find(o => Array.isArray(o) && o[0] === v)?.[1];
/** the usual band where an indicator has nothing of its own */
export const USUAL = { kind: 'sd' as const, n: 120, q: 0, k: 1 };
/** levels traders read that no line of the chart shows: ADX, Aroon, Chande Momentum */
const KNOWN: Record<string, Limits> = { I07: { lo: 20, hi: 25 }, I08: { lo: 30, hi: 70, mid: 50 }, I20: { lo: -50, hi: 50, mid: 0 } };
/** lines of its own that a figure leaves: by the names of its outputs, or of the filters that hold the price against them */
const BESIDE: Record<string, { lo: string; hi: string }> = { I54: { lo: 'lower_z', hi: 'upper_z' }, I59: { lo: 'lower_extreme', hi: 'upper_extreme' }, I10: { lo: 'l3', hi: 'l1' }, I11: { lo: 'l3', hi: 'l1' }, I27: { lo: 'l3', hi: 'l1' }, I65: { lo: 'l3', hi: 'l2' } };
/** of an indicator without a number of its own the output its lines are held against */
const MAIN: Record<string, string> = { I59: 'bdo' };
/** those whose extreme is a mark of their own: a day of a big trade */
const MARKED: Record<string, string> = { I62: 's1', FL54: 's1' };
const n = (v: unknown): number | undefined => typeof v === 'number' && Number.isFinite(v) ? v : undefined;
export interface Row extends Limits { /** where the limits come from: a line the person put on the chart, the indicator's own levels or band, the usual band, one asked for by its number; a signal has none */ from: 'chart' | 'own' | 'usual' | 'asked' | 'signal'; /** the lines it leaves, as series */ lines?: { lo: SeriesDef; hi: SeriesDef }; /** its extreme is this filter of the catalog */ sign?: string }
/** The limits of an indicator with these settings. `at`: the series of another filter of it with the same settings */
export function limitsOf(i: Ind, params: Params, at: (f: string) => SeriesDef | undefined): Row {
  const r = REG.get(i.id), p = { ...defaultsOf(i.id), ...params }, own = i.f.filter(f => f.kind !== 'signal'); if (MARKED[i.id]) return { from: 'signal', sign: MARKED[i.id] }; if (!own.length && !MAIN[i.id]) return { from: 'signal' };
  const lined = refOf(p), levels = String(p.levels ?? '').split(',').map(x => x.trim()).filter(Boolean).map(Number).filter(Number.isFinite), one = levels.length === 1 ? levels[0] : undefined, g = r?.guides ?? [], mid = one === 0 || one === 1 ? { mid: one } : g.length === 1 ? { mid: g[0] } : {};
  if (lined && lined.kind !== 'avg') return { from: 'chart', ref: lined, ...mid }; /* an average is a middle and no limit: over or under it is every day */ if (KNOWN[i.id]) return { from: 'own', ...KNOWN[i.id] };
  if (n(p.ob_level) !== undefined && n(p.os_level) !== undefined) return { from: 'own', lo: n(p.os_level), hi: n(p.ob_level), mid: 0 }; if (n(p.upper_band) !== undefined && n(p.lower_band) !== undefined) return { from: 'own', lo: n(p.lower_band), hi: n(p.upper_band), mid: 50 };
  const unit = unitIn(i.id, p) ?? r?.unit; if (unit === '0-100') { const top = Math.min(100, Math.max(50, n(p.limit) ?? 90)) /* where its full colour begins, if it has that setting */; return { from: 'own', lo: 100 - top, hi: top, mid: 50 } } if (n(p.level) !== undefined && unit === 'sd') return { from: 'own', lo: -n(p.level)!, hi: n(p.level), mid: 0 };
  if (levels.length > 1) { const lo = Math.min(...levels), hi = Math.max(...levels), at0 = levels.includes(1) ? 1 : 0; return { from: 'own', lo, hi, mid: at0 } } if (one !== undefined && one !== 0 && one !== 1) return { from: 'own', hi: one, mid: 1 };
  if (g.length === 2) return { from: 'own', lo: Math.min(...g), hi: Math.max(...g), mid: (g[0] + g[1]) / 2 };
  const b = BESIDE[i.id]; if (b) { const lines = i.f.some(f => f.k === b.lo) ? { lo: at(b.lo), hi: at(b.hi) } : { lo: outOf(i, params, b.lo), hi: outOf(i, params, b.hi) }; if (lines.lo && lines.hi) return { from: 'own', beside: 1, lines: lines as Row['lines'], ...mid } }
  if (n(p.sd_len) !== undefined && r?.outputs?.includes('band')) return { from: 'own', ref: { kind: 'sd', n: n(p.sd_len)!, q: 0, k: 1 }, ...mid };
  return { from: 'usual', ref: USUAL, ...mid };
}
/** the unit of a flow indicator's figure with these settings, by its registry: some have another with another setting (a percentile, a Z-score) */
export function unitIn(id: string, p: Params, out?: string): string | null { if (!/^FL/.test(id)) return null; try { const e = flowEntry(id, id); return outputKind(e, out ?? e.outputs[0].key, { ...defaultsOf(id), ...p } as never).unit } catch { return null } }
/** an output of a technical indicator that no filter reads, as a series */
const outOf = (i: Ind, params: Params, out: string): SeriesDef => ({ key: `${i.id}.${out}`, group: 'tech', kind: 'num', ref: { kind: 'indicator', indicator: i.id, params: known(i.id, params), output: out } });
/** the output such an indicator's lines are held against, as a series */
export const mainOf = (i: Ind, params: Params): SeriesDef | null => MAIN[i.id] ? outOf(i, params, MAIN[i.id]) : null;

/* ---- the settings it has on the chart ---- */
/** the settings a formula takes, of all that the chart keeps: how it is drawn is none of them */
export function known(id: string, p: Params): Params {
  const r = (BY_ID as Record<string, { params: { key: string }[] } | undefined>)[id]; let keys: string[]; const its = listed.get(id); if (r) keys = r.params.map(q => q.key); else if (its) keys = its.params.filter(q => !q.drawn).map(q => q.key); else try { keys = flowEntry(id, id).params.filter(q => q.condition && q.default !== undefined && !(q as { screener?: unknown }).screener && q.key !== 'ref' && !('ref' in ((q as { when?: object }).when ?? {}))).map(q => q.key) } catch { return {} }
  const out: Params = {}; for (const k of keys) if (p[k] !== undefined && p[k] !== null) { if (r) try { resolveParams(r as never, { [k]: p[k] }) } catch { continue } out[k] = p[k] } return out;
}
/** indicators read from a day the person picks: the chat reads them from so many days before each day, not from that one */
export const anchored = (id: string): boolean => !!REG.get(id)?.params.some(q => (q.k ?? q.key) === 'anchor' && (q as { kind?: string }).kind === 'date');
/** A series with an indicator's settings as they are on the chart, but for those named (`not`): every place in it where the indicator is read */
export function drawnAs(def: SeriesDef, id: string, params: Params, not: ReadonlySet<string> = new Set()): SeriesDef {
  const own = Object.fromEntries(Object.entries(known(id, params)).filter(([k]) => !not.has(k))); if (!Object.keys(own).length) return def; const out = structuredClone(def) as any, outs = (REG.get(id)?.outputs ?? []) as string[];
  const walk = (x: any): void => { if (!x || typeof x !== 'object') return; if (x.kind === 'indicator' && x.indicator === id || (x.kind === 'flow' || x.kind === 'own') && x.metric === id) { x.params = { ...x.params, ...own }; if (outs.includes(own.side as string) && outs.includes(x.output)) x.output = own.side /* the selling of a figure that has both is another line of it */ } Object.values(x).forEach(walk) }; walk(out); return { ...out, key: `${def.key} ${JSON.stringify(own)}` };
}
const UNITS: Record<string, string> = { IDR: 'Rp B', lot: 'lots', '%': '%', brokers: 'brokers', sd: 'SD', x: '×' };
/** the same of a figure in a list, by the settings it has beside its choices: 47 brokers stood there as "47%" (ERRORS M1747) */
export function unitAs(id: string, f: object, p: Params, as: Params, unit: string): string { const out = /^flow\|(\w+)\|/.exec((f as { o?: { val?: string } }).o?.val ?? '')?.[1], a = out && unitIn(id, { ...p, ...as }, out), b = out && unitIn(id, p, out); return !a || !b || a === b ? unit : UNITS[a] ?? '' }
/** the unit of a figure read with the settings of the chart, where these give it another than the catalog's: lots in place of rupiah */
export function unitDrawn(def: SeriesDef, was: SeriesDef | undefined, unit: string): string {
  const at = (d: SeriesDef | undefined) => { const r = (d as any)?.ref; return r?.kind === 'flow' ? unitIn(r.metric, r.params ?? {}, r.output) : null }, a = at(def), b = at(was); return !a || a === b || b === null ? unit : UNITS[a] ?? '';
}
