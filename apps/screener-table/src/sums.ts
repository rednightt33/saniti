/* What a net buying figure adds up (UD987, UD988): the names of the rows of the broker sums (flows.ts keeps them), which of them a figure of the catalog is with its settings, and the settings only the sums have.
   No file is read here: the catalog the page and the mock-up are given is made with it too. */
export const SIDES = ['D', 'F'] as const; export type Side = (typeof SIDES)[number];
/** the two markets a figure is of, as the catalog's settings write them, and which boards (broker.ts BOARDS) they hold */
export const MARKETS = { Regular: [0], 'Regular,Nego,Cash': [0, 1, 2] } as const;
export type Market = keyof typeof MARKETS;
/** the three markets apart, for a figure of one of them or of two (net.ts); a broker by its name is kept of the regular market alone */
export const BOARDS_KEPT = ['Regular', 'Nego', 'Cash'] as const; export type Board = (typeof BOARDS_KEPT)[number];
/** a row: a broker's own clients ("YP D"), or a group of a market ("Regular|F", "Regular|Retail-heavy D"); ALL is everything bought there, what a percent is of */
export const ALL = 'all', rowOf = (m: Market | Board, group: string): string => `${m}|${group}`, /** of a broker by its code, or of a class of brokers by its name */ sideOf = (whose: string, s: Side): string => `${whose} ${s}`;
/** what one kind of clients bought in a market: what a percent of theirs is of */
export const buyOf = (m: Board, s: Side): string => `${m}|buy ${s}`;
/** the shortest stretch one named broker is told of across the market: day by day for many stocks is the broker summary itself, which is not given out (the user 2026-12-28; CONTRACT.md "Broker data given out") */
export const LEAST_DAYS = 5;
/** the change of a price over days: between two of them it is counted from the close before the first */
export const CHANGED = 'I17';
/** candles of more than a day, made of the day's: what a year has of them. The week or month that runs is its last candle, as on any chart */
export const LONG: Record<string, { per_year: number; every: 'week' | 'month' }> = { weekly: { per_year: 52, every: 'week' }, monthly: { per_year: 12, every: 'month' } };
/** the setting that parts a broker's, or a type of broker's, trades by whose they are ("asing lewat broker institusi", UD988): it is no part of the table's figures, it is read from the sums */
export const CLIENTS = 'clients';
/** the brokers of a figure of one broker: more than one are added up as one ("AK+BK+RX") */
export const codesOf = (br: string): string[] => br.split('+').filter(Boolean), MOST_TOGETHER = 10;
/** what a net buying figure of the catalog adds up, with the settings it has: the rows, and what a percent is of. Null: it is not such a sum (the top buyers change by the day; foreigners are somebody's clients already), or its market is not kept for one broker.
    tests/flows.test.ts holds each against the catalog's own figure of the last 5, 20 and 50 days */
export interface SumOf { /** of brokers by name */ one: boolean; market: Market; rows: (br: string) => string[]; of: string | null; /** the class of brokers, where it is of one */ cls?: string }
export function sumsOf(id: string, f: string, s: Record<string, unknown>): SumOf | null {
  const only = s[CLIENTS] as Side | undefined, sides = only ? [only] : SIDES, market = (s.boards ?? (id === 'FL56' ? 'Regular,Nego,Cash' : 'Regular')) as Market, sum = (one: boolean, share: boolean, rows: SumOf['rows'], cls?: string): SumOf => ({ one, market, rows, of: share ? rowOf(market, ALL) : null, ...(cls ? { cls } : {}) });
  const all = (side: Side, share: boolean) => only ? null : sum(false, share, () => [rowOf(market, side)]), cls = (c: string, share: boolean) => sum(false, share, () => sides.map(x => rowOf(market, sideOf(c, x))), c), one = (share: boolean) => market === 'Regular' ? sum(true, share, br => codesOf(br).flatMap(b => sides.map(x => sideOf(b, x)))) : null;
  if (id === 'fnet') return all('F', false); if (id === 'FL56') return cls(s.group === 'inst' ? 'Institutional-heavy' : 'Retail-heavy', false); if (id === 'FL23') return f === 'n1' && s.holders === 'selected' ? one(false) : null;
  if (id === 'FL11') return s.investors ? all(s.investors === 'Foreign' ? 'F' : 'D', true) : typeof s.class === 'string' ? cls(s.class, true) : s.scope === 'selected' ? one(true) : null;
  return null;
}
/** the settings of a condition by the names the figures have them under, with a number of its own in place of the choice it is nearest to */
export const settingsIn = (i: { p: readonly { k: string; o: readonly { s: Record<string, unknown> }[] }[] }, c: { p: Record<string, number>; x?: Record<string, number> }): Record<string, unknown> => Object.assign({}, ...i.p.map(q => { const s = q.o[c.p[q.k]].s, n = c.x?.[q.k]; return n === undefined ? s : { ...s, ...Object.fromEntries(Object.entries(s).flatMap(([k, v]) => typeof v === 'number' ? [[k, n]] : [])) } }));
/** over how many broker days a figure is */
export const lengthOf = (s: Record<string, unknown>): number => Number(s.window ?? s.lookback ?? 0);
type Setting = { k: string; l: string; d: number; o: { t: string; s: Record<string, unknown>; b?: 1 }[]; /** read from the sums, not from the table */ sum?: 1; /** for which filters it can be set, and beside which choices of the other settings, each way they can stand */ with?: { f: string[]; p: Record<string, number>[] } };
/** the market of a figure the table holds for all of them only: a crossing in Nego is then not taken for buying */
const BOARD: Setting = { k: 'board', l: 'Market', d: 0, sum: 1, o: [{ t: 'All markets', s: {} }, { t: 'Regular market', s: { boards: 'Regular' } }] };
/** The catalog with that setting on every indicator that has a sum by it: which ones, and with which of their choices, is asked of sumsOf */
export const withClients = <T extends { indicators: any[] }>(cat: T): T => ({ ...cat, indicators: cat.indicators.map(i => {
  const at = i.p.findIndex((q: Setting) => q.k === 'who' || q.k === 'group'); if (at < 0 || i.p.some((q: Setting) => q.k === CLIENTS)) return i;
  // every way the settings that say no length can stand, and the sum it is by whose clients
  const ways = i.p.filter((q: Setting) => !isTime(q)).reduce((xs: Record<string, number>[], q: Setting) => xs.flatMap(x => q.o.map((_, n) => ({ ...x, [q.k]: n }))), [{}]), sum = (f: string, w: Record<string, number>) => sumsOf(i.id, f, { ...Object.assign({}, ...i.p.filter((q: Setting) => q.k in w).map((q: Setting) => q.o[w[q.k]].s)), [CLIENTS]: 'F' }), f = i.f.map((x: any) => x.k).filter((k: string) => ways.some((w: Record<string, number>) => sum(k, w))); if (!f.length) return i;
  const p = ways.filter((w: Record<string, number>) => sum(f[0], w)), wide = !i.p.some((q: Setting) => q.k === 'board') && p.some((w: Record<string, number>) => sum(f[0], w)!.market !== 'Regular');
  const own: Setting = { k: CLIENTS, l: 'Clients', d: 0, sum: 1, with: { f, p }, o: [{ t: 'All clients', s: {} }, { t: 'Foreign clients', s: { [CLIENTS]: 'F' } }, { t: 'Domestic clients', s: { [CLIENTS]: 'D' } }] }; return { ...i, p: [...i.p.slice(0, at + 1), own, ...i.p.slice(at + 1), ...(wide ? [BOARD] : [])] } }) });
/** a setting that says over how long: two days stand in its place */
export const isTime = (p: { o: readonly { s: Record<string, unknown> }[] }): boolean => p.o.some(o => 'window' in o.s || 'lookback' in o.s || 'period' in o.s) && p.o.every(o => Object.keys(o.s).length === 1);
