/* The new Screener on the template of option B (the user 2026-12-25: "pake template yang ini, coba edit dulu"). What differs
   from the current Screener, all of it here: every figure is prepared once per publication and the browser compares, so
   - the list follows each change at once (no Screen now);
   - nothing is typed: a setting is picked from the values that are prepared (the common lengths; param_mockup/gen.py), a
     limit from a list too (lists.ts);
   - a condition can start from a ready choice (ready.json, the choices of param_catalog.json);
   - the seven Radar filters stand beside the other filters. Their hits here are invented, as every figure of the page. */
import type { Entry } from '../../../../apps/edge-bff/screener/src/entries.ts';
import * as St from '../../../../apps/edge-bff/screener/src/state.ts';
import type { Card } from '../../../../apps/edge-bff/screener/src/forms.ts';
import READY from './ready.json';
declare const __NEW__: boolean;
export const NEW = typeof __NEW__ !== 'undefined' && __NEW__;

/* ---- settings ---- */
const P3 = [10, 20, 50], LISTS: Record<string, Record<string, number[]>> = {
  I01: { length: [5, 10, 20, 50, 100, 150, 200] }, I02: { length: [5, 9, 12, 20, 21, 26, 50, 100, 200] }, I13: { length: [7, 9, 14, 21, 28] },
  I03: { length: P3 }, I04: { length: [9, 21, 55] }, I05: { length: [10, 20] }, I09: { atr_length: [7, 10], factor: [2, 3] }, I10: { length: [20, 55] }, I15: { k_length: [5, 14] }, I17: { length: [1, 5, 9, 21, 63, 126, 252] }, I27: { length: [20, 50], std_dev: [2, 2.5, 3] },
  I33: { length: [20, 60] }, I35: { length: P3 }, I36: { length: P3 }, I37: { length: P3 }, I39: { length: [10, 20] }, I42: { length: P3 }, I65: { sma_length: [20, 50, 200], band_pct: [1, 2, 3] } };
const KEYS: Record<string, number[]> = { window: [1, 5, 10, 20, 40], top: [1, 3, 5, 10], anchor_sessions: [10, 20, 40, 59], baseline: [20, 40, 60], lookback: [5, 10, 20, 40], length: [20, 60, 252] };
/** the settings a card offers: a list of prepared values, or none (the setting stays at its standard) */
export function restrict(entries: Entry[]) {
  for (const e of entries) for (const p of e.params as any[]) {
    if (p.pinned || p.key === 'inst' || p.key === 'retail' || p.type === 'boolean' && !e.flow || p.type === 'enum' && !e.flow && !(e.key === 'I43' && p.key === 'anchor')) { p.pinned = true; continue }
    if (p.type !== 'integer' && p.type !== 'number') { if (p.type === 'brokers' && p.count) p.count = { ...p.count, max: 1 }; continue }
    const xs = LISTS[e.key]?.[p.key] ?? (e.kind === 'indicator' ? undefined : KEYS[p.key]), ok = xs?.filter(x => (p.min == null || x >= p.min) && (p.max == null || x <= p.max));
    if (!ok || ok.length < 2) { p.pinned = true; continue }
    p.options = [...new Set([...ok, p.default])].sort((a, b) => a - b);
  }
}
/** a value a ready screen brings that the list does not hold joins it */
export const admit = (e: Entry | undefined, c: Card) => { for (const p of (e?.params ?? []) as any[]) if (typeof p.options?.[0] === 'number') for (const v of [c.params[p.key], c.second?.[p.key]]) if (typeof v === 'number' && !p.options.includes(v)) p.options = [...p.options, v].sort((a: number, b: number) => a - b) };

/* ---- ready choices ---- */
type Choice = { t: string; test: any; own?: boolean };   // own: it differs from another choice in its settings only, so it brings them
let by: Map<string, Choice[]> | null = null; export const skipped: string[] = [];
const wire = (c: Card) => { try { return St.canonical(St.definitionOf({ ...St.S, cards: [{ ...c, on: true }] } as any).conditions[0]?.test) } catch { return '' } };
const cardOf = (test: any, id = 'r') => St.stateOfDefinition({ universe: {}, conditions: [{ id, enabled: true, test }], logic: 'all' } as any).cards[0];
export function choices(key: string): Choice[] {
  if (!by) { by = new Map(); for (const [f, xs] of Object.entries(READY as unknown as Record<string, [string, any][]>)) for (const [t, test] of xs) { let c: Card | undefined; try { c = cardOf(test) } catch { /* not a card */ }
    if (!c || c.raw || !St.entryOf(c)) { skipped.push(f + ': ' + t); continue } const k = c.entry; if (k !== f && k in READY) { skipped.push(f + ': ' + t); continue } if (!by.has(k)) by.set(k, []); by.get(k)!.push({ t, test }) }
    for (const xs of by.values()) { const bare = xs.map(x => { const c = cardOf(x.test), e = St.entryOf(c)!; return wire({ ...c, params: Object.fromEntries(e.params.map(p => [p.key, p.default])) } as Card) }); xs.forEach((x, i) => { x.own = bare.some((w, j) => j !== i && w === bare[i]) }) } }
  return by.get(key) ?? [];
}
/** the card with a ready choice: the settings a person chose stay, unless the choice names its own */
export function withChoice(e: Entry, c: Card, i: number): Card {
  const x = choices(e.key)[i], n = cardOf(x.test, c.id), std = (k: string) => e.params.find(p => p.key === k)?.default;
  if (!x.own) for (const k of Object.keys(n.params)) if (String(n.params[k]) === String(std(k)) && c.params[k] !== undefined && !e.params.find(p => p.key === k)?.pinned) n.params[k] = c.params[k];
  return { ...n, id: c.id, on: c.on, ...(c.tf ? { tf: c.tf } : {}) } as Card;
}
export const choiceCards = (key: string) => choices(key).map(x => cardOf(x.test));
export const chosen = (e: Entry, c: Card) => { const w = wire(c); return choices(e.key).findIndex((_, i) => { try { return wire(withChoice(e, c, i)) === w } catch { return false } }) };

/* ---- Radar ---- */
const L3 = ['Loose', 'Standard', 'Strict'];
export const RADAR: [string, string, string[], string][] = [
  ['S1', 'Heavy foreign accumulation', L3, 'Foreign investors net buy unusually heavily for this stock.'], ['S2', 'Strengthening foreign flow', L3, 'Foreign buying grows faster than in most stocks.'],
  ['S3', 'Concentrated net buying', L3, 'Net buying sits with a few brokers, whoever they are.'], ['S6', 'Foreign accumulation (5D)', L3, 'Five days of foreign net buying, high for this stock.'],
  ['S6D', 'Foreign accumulation, strengthening', L3, 'Foreign net buying that grew over the last five days.'], ['S7', 'Institutions in, retail out', L3, 'Institutional brokers take shares from retail.'], ['S8', 'One-day foreign buying spike', ['Standard'], 'One day of foreign buying far above an average day.']];
export const radar = { on: {} as Record<string, string>, liquid: false };
export const radarOn = () => RADAR.filter(r => radar.on[r[0]]);
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296 };
/** invented: a stock's place in a filter is drawn from its name; each stricter level is a part of the one before it */
type U = { ticker: string; adv20_idr: number | null };
const SHARE: Record<string, number> = { Loose: .34, Standard: .2, Strict: .09 }, LIQUID = 1e10;
export const radarPass = (id: string, level: string, r: U) => hash(r.ticker + (id === 'S6D' ? 'S6' : id)) < SHARE[level] * (id === 'S8' ? .5 : id === 'S6D' ? .7 : 1) && (!radar.liquid || (r.adv20_idr ?? 0) >= LIQUID);
export const radarSet = (rows: U[]) => { const on = radarOn(); return on.length ? rows.filter(r => on.every(f => radarPass(f[0], radar.on[f[0]], r))).map(r => r.ticker) : null };
export const radarKey = () => JSON.stringify([Object.entries(radar.on).sort(), radar.liquid]);
export const radarCopy = () => ({ on: { ...radar.on }, liquid: radar.liquid });
export const radarLoad = (x?: { on: Record<string, string>; liquid: boolean }) => { radar.on = { ...x?.on }; radar.liquid = !!x?.liquid };
