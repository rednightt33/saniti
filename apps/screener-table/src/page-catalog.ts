/* What the page is given of catalog.json (GET /v1/catalog, and the mockup's build): the names, filters, settings, units, presets, Radar and what waits
   for data; not the current Screener's names of a filter (o) and of a choice (s, but where the page reads it: a period's own start, its number of
   candles on a shorter timeframe, or the types of brokers it stands for), nor the fixed settings (fix), the page a figure is taken from (from) and the notes to ourselves. `say`: the words of the sentence that tells what a condition looks for (say.json). */
import crypto from 'node:crypto';
import SAY from './say.json' with { type: 'json' };
const choice = ({ s, ...o }: any) => s?.anchor || s?.of || /month|week|year/i.test(o.t) ? { ...o, s } : o;
export function pageCatalog(cat: any): any {
  const c = { timeframes: cat.timeframes, presets: cat.presets, radar: cat.radar, missing: cat.missing, say: { w: SAY.w, f: SAY.f, past: SAY.past }, indicators: cat.indicators.map(({ fix, from, card, ...i }: any) => ({ ...i, ...(card ? { desc: card } : {}), p: i.p.map((p: any) => ({ ...p, o: p.o.map(choice) })), f: i.f.map(({ o, ...f }: any) => f) })) };
  // `shape`: what the place of a setting's choice, a filter and an indicator mean, whatever they are called: a page or a table made with another one does not read this one's places
  const sha = (x: unknown) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 16), shape = sha(cat.indicators.map((i: any) => [i.id, i.f.map((f: any) => [f.k, f.kind, f.pick?.map((p: any) => p.v)]), i.p.map((p: any) => [p.k, p.o.map((o: any) => o.s)])]));
  return { id: sha(c), shape, ...c };
}
