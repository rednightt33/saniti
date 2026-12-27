/* Writes src/series.json (run by build-series.mjs): every figure the table holds, as the current Screener's own tests, from catalog.json.
   One series per indicator, filter and setting; a setting "One broker" makes a series that calc.ts computes for each
   broker of a stock; one of a class of brokers names the class, and calc.ts puts its brokers there. The tests come from the Screener page's card builder, so the new Screener asks what the old one asks. */
import fs from 'node:fs';
import * as St from '../../edge-bff/screener/src/state.ts';
import * as En from '../../edge-bff/screener/src/entries.ts';
import * as Fo from '../../edge-bff/screener/src/forms.ts';
import { fixtureApi } from '../../edge-bff/screener/tests/fixture/api.ts';
import catalog from '../catalog.json' with { type: 'json' };
import reg from '../../edge-bff/screener/src/core/screener-registry.json' with { type: 'json' };
import { readsFrames } from '../../edge-bff/backtest/src/core/registry.ts';
import { dailyOnlyRef } from '../../edge-bff/screener/src/core/dailyonly.ts';
import { BROKER, CLASS, seriesKey } from '../src/keys.ts';
import { pastOf } from '../src/past.ts';
const api: any = fixtureApi({ mcap: true } as any), cat: any = (await api.catalog()).body, { ctx } = St as any;
ctx.catalog = cat; ctx.universe = (await api.universe()).body; ctx.entries = En.entriesOf(cat); ctx.byKey = new Map(ctx.entries.map((e: any) => [e.key, e]));
const flows: any[] = Array.isArray((reg as any).flows) ? (reg as any).flows : Object.values((reg as any).flows), flowOf = new Map(flows.map(x => [x.id, x]));
/** the Terminal's own default of every setting the catalog does not offer, never one lowered to the days a publication holds (FL61's baseline of 60) */
const defaults = (id: string) => Object.fromEntries((flowOf.get(id)?.params ?? []).filter((q: any) => scalar(id, q.key) && q.default !== undefined && q.default !== null).map((q: any) => [q.key, q.default]));
const scalar = (id: string, k: string) => !!flowOf.get(id)?.params.some((p: any) => p.key === k && ['int', 'num', 'select', 'bool'].includes(p.kind) && !p.terminal_only);
const out: any[] = [], same: Record<string, string> = {}, seen = new Map<string, string>(), refused: string[] = [];
/** the indicators that read the day's candles only, with the reason: the current Screener's own rule (dailyonly.ts), and those that name their timeframes themselves */
const day: Record<string, string> = {}, look = (id: string, ...tests: any[]) => { const own = tests.some(t => t && readsFrames(t)), r = dailyOnlyRef(tests, 'test'); if (own || r) day[id] = r?.why ?? 'an indicator that reads several timeframes of its own' };
const put = (x: any) => { look(x.key.split('.')[0], x.ref, x.lhs, x.rhs, x.now, x.ev); if ([x.ref, x.lhs, x.rhs, x.now, x.ev].some(r => r && readsFrames(r))) x.group = 'mtf'; const id = JSON.stringify([x.kind, x.ref, x.lhs, x.rhs, x.now, x.ev]), was = seen.get(id); if (was) { same[x.key] = was; return } seen.set(id, x.key); out.push(x) };
for (const i of (catalog as any).indicators) {
  if (i.from) continue;   // another page's figures: no formula, taken from that page's files (src/pages.ts)
  const e = ctx.byKey.get(i.id); if (!e) { refused.push(`${i.id}: the registry has no such entry`); continue }
  const combos: Record<string, number>[] = i.p.reduce((xs: any[], q: any) => xs.flatMap(x => q.o.map((_: any, n: number) => ({ ...x, [q.k]: n }))), [{}]);
  const group = i.g !== 'Flow' ? 'tech' : flowOf.get(i.id)?.needs === 'trade_flow' ? 'trade' : 'flow';
  for (const f of i.f) for (const p of combos) {
    const set: any = {}; let len = 0, broker = false, cls = ''; for (const q of i.p) { const o = q.o[p[q.k]]; for (const [k, v] of Object.entries(o.s)) k === '~length' ? len = v as number : k === 'class' ? cls = v as string : set[k] = v; if (cls) set.brokers = BROKER; if (o.b) { set[i.id === 'FL46' ? 'num_brokers' : 'brokers'] = BROKER; broker = true } }
    // whose trades are counted is said by the choice, never left to the Terminal's own start: "Top 3 buyers" once counted foreign trades only, because the Terminal opens so and shows it there (ERRORS M1258)
    const people = flowOf.get(i.id)?.params.find((q: any) => q.key === 'investors'); if (people && !('investors' in set) && !['Foreign', 'Domestic'].every(x => [people.default].flat().join().includes(x))) { refused.push(`${i.id} ${JSON.stringify(p)}: its choice does not say whose trades it counts, and the Terminal's own start is ${people.default}; add investors to the choice`); continue }
    /** a test of the current Screener with these settings, every one written out: one equal to its default is left out of a definition, and a flow default follows how many days are loaded */
    const mk = (opt: string | null | undefined, over: any = {}) => { if (!opt) return null; const card = Fo.newCard(e, [], { opt: set.side ? opt.replace('|buy|', `|${set.side}|`) : opt } as any) as any; card.params = { ...card.params, ...Object.fromEntries(Object.entries(defaults(i.id)).filter(([k]) => k in card.params && !k.startsWith('ref_'))), ...set }; Object.assign(card, over);
      const t: any = St.definitionOf({ ...St.S, cards: [{ ...card, on: true }], logic: 'all' } as any).conditions[0].test, whole = (o: any) => { if (!o || typeof o !== 'object') return; if (o.kind === 'flow' && o.metric === i.id) o.params = { ...Object.fromEntries(Object.entries(card.params).filter(([k, v]) => v !== undefined && v !== null && !/^ref/.test(k) && scalar(i.id, k))), ...o.params }; Object.values(o).forEach(whole) };
      whole(t); if (cls) return JSON.parse(JSON.stringify(t).replace(`"brokers":["${BROKER}"]`, `"brokers":["${CLASS}${cls}"]`)); return len ? JSON.parse(JSON.stringify(t).replace(/"length":252/g, `"length":${len}`)) : t };
    const at = (extra: any = {}) => ({ key: seriesKey(i, { f: f.k, p, ...extra }), group, ...(broker ? { broker: 1 } : {}) });
    if (f.kind === 'number') { const t = mk(f.o.val, { value: 0 }); if (!t?.metric) { refused.push(at().key); continue } /* one figure of today per stock, not a series: build.ts ownFigures */ if (t.metric.kind === 'universe' || t.metric.kind === 'xsection') { look(i.id, t.metric); continue } put({ ...at(), kind: 'num', ref: t.metric }) }
    else if (f.kind === 'line') for (const two of f.two ? i.p[0].o.map((_: any, n: number) => n) : [-1]) {
      if (f.two && i.p[0].o[two].s.length === set.length) continue; const over = f.two ? { second: { length: i.p[0].o[two].s.length } } : {}, t = mk(f.o.ab ?? f.o.up ?? f.o.be, { within: 20, ...over }), s = t?.signal ?? t, key = at(f.two ? { two } : {});
      if (!s?.lhs) { refused.push(key.key); continue } put({ ...key, kind: 'line', ...(/^(Price|Volume|Fast )/.test(f.a) ? { pct: 1 } : {}), lhs: s.lhs, rhs: s.rhs }) }
    else for (const pick of f.pick ? f.pick.map((x: any) => x.v) : [null]) { const over = pick ? { pick } : {}, now = mk(f.o.now ?? f.o.flag, { value: f.o.flag ? .5 : 0, ...over }), seen = mk(f.o.ev, { within: 20, ...over }),
      // "at any time in the last 20 days" is asked day by day here: the test inside it
      ev = seen?.kind === 'window' && seen.mode === 'ever' ? seen.test : seen, key = at(pick ? { pick } : {}); if (!now && !ev) { refused.push(key.key); continue } put({ ...key, kind: 'sig', now, ev }) }
  }
}
// an entry of the current Screener is in the catalog, waits for its data (missing) or is left out with a reason: a new one asks for that decision here
for (const e of ctx.entries as any[]) if (!(catalog as any).indicators.some((i: any) => i.id === e.key) && !(catalog as any).missing.some((m: any) => m[0] === e.label) && !(catalog as any).left_out.some((m: any) => m[0] === e.key)) refused.push(`${e.key} (${e.label}): not in catalog.json; add it to indicators, or to missing or left_out with the reason`);
if (refused.length) throw new Error(`${refused.length} entries cannot be made: ${refused.slice(0, 12).join('; ')}`);
fs.writeFileSync(process.argv[2], JSON.stringify({ note: 'Generated by scripts/build-series.mjs from catalog.json and the Screener page\'s card builder; never edited by hand.', day, same, series: out }) + '\n');
fs.writeFileSync(process.argv[3], JSON.stringify(pastOf(catalog as any)) + '\n');
console.log(`${out.length} series (${out.filter(x => x.broker).length} for each broker), ${Object.keys(same).length} more keys that name one of them, ${Object.keys(day).length} indicators on the day's candles only`);
