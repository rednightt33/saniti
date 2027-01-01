/* The indicators that the Terminal has of a share in a list of its own (apps/edge-bff/terminal/src/app/lab/shares/registry.json; EXEC UD1105, the user 2026-12-31: "We need to ensure bahwa 2 indikator ini juga reflected di screener baru, AI dan juga MCP"),
   as series of this Screener. An entry of catalog.json with `from: "terminal"` bears the id of that list; its settings are that list's own, by their names there, and a filter says which reading it is (`o.read`, or `o.now` and `o.on` of an event: the names the
   Terminal's alerts have for them, `*` for the choice). `o.price`: from the prices alone, so known at the close and since 2018. Every filter reads every setting of its indicator, as everywhere in the catalog: a choice that changes nothing is a wrong answer.

   Only the list is read here and no formula is brought in (screen.ts stands where there are none); the figures are worked out by apps/edge-bff/shared/own-bar.ts. tests/own.test.ts holds the entries against the list and the readings, and
   scripts/tests/test_terminal_indicators_decided.py fails for an indicator of the Terminal that has no entry and no reason why. */
import LIST from '../../edge-bff/terminal/src/app/lab/shares/registry.json' with { type: 'json' };
import type { SeriesDef } from './calc.ts';
import { seriesKey, type Ind } from './keys.ts';

export const FROM = 'terminal';
type Reads = { read?: string; now?: string; on?: string; price?: 1; /** settings that make this filter what it is, over those of its indicator and of a chart */ s?: Record<string, unknown> };
export type OwnInd = Ind & { from: typeof FROM; f: (Ind['f'][number] & { o: Reads })[] };
interface Listed { id: string; name: string; tip: string; /** "trade_flow": it reads HAKA/HAKI beside the brokers */ needs?: string; params: { key: string; label: string; default?: unknown; drawn?: true }[] }
/** the list's own entry of an indicator */
export const listed = new Map((LIST as unknown as Listed[]).map(r => [r.id, r]));
/** whether a filter's figure is of what the brokers did, and so of the last day with their files; one of these indicators may have filters of the prices alone, known by the close */
export const byBrokers = (i: { g?: string; f: readonly { k: string }[] } | undefined, f: string): boolean => i?.g === 'Flow' && !(i.f.find(x => x.k === f) as { o?: Reads } | undefined)?.o?.price;
export const ownInds = (cat: { indicators: Ind[] }): OwnInd[] => (cat.indicators as OwnInd[]).filter(i => i.from === FROM);
/** a setting as that list calls it, with its value: "strong from 4 supports", "large flow: above percentile 95" */
export function settingT(id: string, k: string, v: unknown): string | undefined { const l = listed.get(id)?.params.find(q => q.key === k)?.label; if (!l || typeof v !== 'number') return undefined; const [, what, unit = ''] = /^(.*?)(?: \(([^=]*)\)| \(.*\))?$/.exec(l)!; return `${/^[A-Z][a-z]/.test(what) ? what[0].toLowerCase() + what.slice(1) : what} ${v}${unit.startsWith('%') ? unit : unit && ` ${unit}`}` }
/** what the Terminal opens it with: every setting but how it is drawn */
export const startOf = (id: string): Record<string, unknown> => Object.fromEntries((listed.get(id)?.params ?? []).filter(q => !q.drawn && q.default !== undefined).map(q => [q.key, q.default]));
export const WHY = 'worked out from the day’s prices, brokers and trades';
/** the series of these indicators, one for each filter and choice of settings; `same`: the names of those that are another one; `day`: why they have no shorter candles */
export function ownDefs(cat: { indicators: Ind[] }): { series: SeriesDef[]; same: Record<string, string>; day: Record<string, string> } {
  const series: SeriesDef[] = [], same: Record<string, string> = {}, day: Record<string, string> = {}, seen = new Map<string, string>();
  for (const i of ownInds(cat)) { day[i.id] = WHY; const start = startOf(i.id);
    for (const p of i.p.reduce((xs: Record<string, number>[], q) => xs.flatMap(x => q.o.map((_, n) => ({ ...x, [q.k]: n }))), [{}])) for (const f of i.f) for (const pick of f.pick ? f.pick.map(x => x.v) : ['']) {
      const params = Object.assign({}, start, ...i.p.map(q => q.o[p[q.k]].s)), ref = (r: string) => ({ kind: 'own' as const, metric: i.id, reading: r.replace('*', pick), ...(f.o.price ? { price: 1 as const } : {}), params, ...(f.o.s ? { fixed: f.o.s } : {}) }), key = seriesKey(i, { f: f.k, p, ...(pick ? { pick } : {}) });
      const def = { key, group: f.o.price ? 'tech' : listed.get(i.id)?.needs === 'trade_flow' ? 'trade' : 'flow' /* the files it waits for */, ...(f.kind === 'number' ? { kind: 'num', ref: ref(f.o.read!) } : { kind: 'sig', ref: ref((f.o.on ?? f.o.now)!), ...(f.o.now ? { now: ref(f.o.now) } : {}), ...(f.o.on ? { ev: ref(f.o.on) } : {}) }) } as unknown as SeriesDef, { key: _, ...what } = def, had = seen.get(JSON.stringify(what));
      if (had) same[key] = had; else { seen.set(JSON.stringify(what), key); series.push(def) } } }
  return { series, same, day };
}
