/* Which brokers bought and sold some stocks most, put together: "broker mana yang paling banyak beli saham sektor energi bulan ini" (ERRORS M1785). The rows are the brokers, by their net buying in the regular market over all those stocks, each with the stocks
   it is mostly of. Of one stock the brokers stand with their average prices (figures.ts); of several an average price would mix the prices of different companies, and is told as what it is not.

   The AI Screener's page and the Terminal's chat have it; no route of the connector has (the user 2026-12-28: "Saya tidak mau data raw broker summary bisa ditarik melalui konektor."; tests/by-broker.test.ts holds that). */
import type { GroupRow, Groups } from './groups.ts';
import { Refused, type Ask, type Cond, type Screener } from './screen.ts';
import { isTime, lengthOf, settingsIn, sideOf, type Side } from './sums.ts';
import { spanOf } from './words.ts';

export type Clients = 'Foreign' | 'Domestic';
export interface BrokerRow extends GroupRow { /** what it is called, as the table of one stock's brokers calls it */ full?: string }
const short = (x: number): number => Number(x.toPrecision(7)), FIRST = 3, no = (f: string, m: string): never => { throw new Refused(f, m) };
/** what says the days: net buying, of everybody */
export function daysOf(S: Screener, c: Cond | undefined): { r: { from: string; to: string }; last: number; text: string } {
  const how = 'It takes one figure, net buying for its days alone: {"i": "fnet", "set": ["window=5 days"]}, or with dates.'; if (!c) return no('figures', `By broker nothing says over which days. ${how}`); const i = S.ind(c.i) as any;
  if (!S.summed(c) || c.with || c.sh || !c.dates && !i.p.some((q: any) => isTime(q))) no('figures[0].i', `By broker is told of net buying, and ${i.n} is none. ${how}`); if (c.br) no('figures[0].broker', `Every broker is a row of its own: leave broker ${c.br} out. For ${c.br} alone take a rank or a condition of FL23.`);
  const W = S.flows ?? no('by', 'The broker data is being prepared here. Ask again in a few minutes.') as never, n = c.dates ? 0 : lengthOf(settingsIn(i, c)), r = c.dates ?? W.ending(0, n) ?? no('figures', `There are not ${n} days of broker data yet: it starts on ${W.first}.`) as never; return { r, last: n, text: c.dates ? spanOf(c.dates) : `${n} ${n === 1 ? 'day' : 'days'}` };
}
export function byBroker(S: Screener, a: Ask, c: Cond | undefined, low: boolean, clients?: Clients): Omit<Groups, 'rows'> & { rows: BrokerRow[] } {
  const { r, last, text } = daysOf(S, c), { hit, inside, gone } = S.matching(a, []), ks = Array.from(hit.keys()).filter(k => hit[k]), eligible = inside.reduce((n, x) => n + +!!x, 0), names = new Map<string, string>(((S.table.file.meta as any).brokers ?? []).map((b: any) => [b.code, String(b.name ?? '').replace(/(?: and)? Sekuritas(?: Indonesia$)?/i, '').replace(/ Tbk\.?$/i, '').trim()])), sides: Side[] = clients ? [clients === 'Foreign' ? 'F' : 'D'] : ['F', 'D'], way = low ? 1 : -1;
  if (!ks.length) no('conds', 'No stock is left to tell the brokers of.');
  const codes = S.flows!.codes(), nets = S.netsOf(codes.map(code => sides.map(x => sideOf(code, x) /* a broker's own rows are of the regular market alone (flows.ts) */)), r, last, ks), rows = codes.flatMap((code, q): BrokerRow[] => { const net = nets[q], of = ks.filter(k => net[k]); if (!of.length) return []; const all = of.reduce((s, k) => s + net[k], 0) / 1e9;
    return [{ name: code, ...(names.get(code) ? { full: names.get(code)! } : {}), of: of.length, stocks: of.filter(k => net[k] > 0).length, v: [short(all)], first: of.sort((x, y) => (net[x] - net[y]) * (all < 0 ? 1 : -1)).slice(0, FIRST).map(k => [S.stock(k).ticker, short(net[k] / 1e9)]) }] }).sort((x, y) => (x.v[0]! - y.v[0]!) * way || (x.name < y.name ? -1 : 1));
  return { by: ['broker'] as unknown as Groups['by'], match: ks.length, eligible, ...(gone.length ? { aside: gone } : {}), cols: [{ text: `Net buying${clients ? `, ${clients.toLowerCase()} clients` : ''} (${text}, Regular market)`, unit: 'Rp B' }], rows };
}
