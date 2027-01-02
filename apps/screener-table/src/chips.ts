/* The questions offered under a table, each with what the program that offers it knows it to mean: the form the model would have had to write (EXEC UD1140). Pressed, or typed word for word, it is read from here and no model is asked: no cost, no wait, the
   same each time ("Tampilkan sahamnya" gave the table above once more, ERRORS M1863). The form goes the way of every answer (chat.ts `question`), so what is refused there is refused here, and then the model is asked after all.
   Words and meaning stand side by side: a chip without its form does not compile. */
import { BULAN, MONTH } from '../../edge-bff/ai_screener/src/table-words.ts';
import type { Said, TableAsk } from './chat.ts';
import { isHeld, isTimeRow, type FreeAsk } from './free-parts.ts';
import { AVERAGE } from './average.ts';
import { DAY } from './keys.ts';
import { LEADS, type Lead } from './recap-parts.ts';
import { TOPS } from './top-brokers.ts';
import { INDEX } from './prices.ts';
import type { Ask } from './screen.ts';

export interface Chip { id: string; en: string; go: Partial<Said>; /** what the form has no word for, put into the table that was read */ then?: (t: TableAsk) => TableAsk }
/** the table above in the words of the form (chat.ts tellTable): worked out for a chip that is pressed, not for one that is shown */
type Above = () => Partial<Said>;
const TABLE = { shape: 'groups', by: null, and: null, figures: [], first: null, order: 'highest', sort: null, month: null, above: null, below: null };
const chip = (id: string, en: string, go: () => Partial<Said>, then?: Chip['then']): Chip => ({ id, en, get go() { return go() }, ...(then ? { then } : {}) });
/** the table above gone on from, with this of it put otherwise */
const on = (table: object = {}, more: object = {}) => (): Partial<Said> => ({ answer: 'table', same: true, table: { ...TABLE, ...table }, ...more }) as Partial<Said>;
/** the whole form of the table above, with this of it put otherwise */
const whole = (above: Above, table: object, stocks: object = {}) => (): Partial<Said> => { const x = above(); return { ...x, same: false, stocks: { ...x.stocks, ...stocks }, table: { ...TABLE, ...x.table, ...table } } as Partial<Said> };
/** what "likuid" is in the rules of the form: so many billions of rupiah traded a day */
const LIQUID = 10;
const bySector = (go: () => Partial<Said>) => chip('Kalau per sektor?', 'And by sector?', go), byIndustry = (go: () => Partial<Said>) => chip('Kalau per industri?', 'And by industry?', go);
const inStocks = chip('Di saham apa saja?', 'In which stocks?', on({ by: 'broker', and: 'stock' }));
const banks = (above: Above) => chip('Yang bank saja', 'Banks only', () => { const x = above(); return { ...x, same: false, stocks: { ...x.stocks, industries: ['Banks'] } } as Partial<Said> }), noBanks = (a: Ask) => !a.uni.ind.includes('Banks') && !a.uni.only.length;
const trend = (t: string) => chip(`Trennya gimana di ${t}?`, `How is the trend of ${t}?`, () => ({ answer: 'screen', stocks: { only: [t] }, topics: [{ name: 'trend', is: [] }] }) as unknown as Partial<Said>);

const levelsOf = (t: string) => chip(`Support dan resistance ${t} di berapa?`, `Where are the support and resistance of ${t}?`, () => ({ answer: 'stock', stock: t, part: 'levels' }));

/** What the figures of the one table allow; left out, everything that could stand under it */
export interface Allows { /** a figure of it is no price and no sum of its own, so stocks can be put together in it */ joins: boolean; /** nothing but how many stocks there are */ counts: boolean; of: number }
export function freeChips(t: FreeAsk, a: Ask, x: Allows = { joins: true, counts: false, of: Infinity }): Chip[] {
  const flip = t.low ? chip('Urutkan dari yang tertinggi', 'The highest first', on({ order: 'highest' })) : chip('Urutkan dari yang terendah', 'The lowest first', on({ order: 'lowest' }));
  if (isTimeRow(t.by)) { const month = t.by !== 'day' && t.by !== 'month'; return [month ? chip('Kalau per bulan?', 'And by month?', on({ by: 'month' })) : chip('Kalau per minggu?', 'And by week?', on({ by: 'week' })), flip] }
  // of several stocks: each of these brokers in each of them
  const each = t.by === 'broker' && !t.and && !(a.uni.only.length === 1 && !a.conds.length) ? [inStocks] : [];
  // of what they hold the other end is the other side: those in profit after those at a loss (the words say it, held-said.ts `onSide`)
  const held = t.by === 'broker' && t.cols[t.sort ?? 0]; if (held && isHeld(held) && (held.br === 'floating' || held.br === 'floating_pct')) return [...each, t.clients ? chip('Kalau semua investor?', 'And all clients?', on()) : chip('Kalau investor asing saja?', 'And foreign clients alone?', on()), t.low ? chip('Broker mana yang paling untung?', 'Which brokers are most in profit?', on()) : chip('Broker mana yang paling rugi?', 'Which brokers are deepest in loss?', on())];
  if (t.by === 'broker') return [...each, t.clients ? chip('Kalau semua investor?', 'And all clients?', on()) : chip('Kalau investor asing saja?', 'And foreign clients alone?', on()), flip];
  const stocks = chip('Tampilkan sahamnya', 'Show the stocks', on({ by: 'stock' })), rows = (by: string) => on({ by, and: t.and && t.and !== by ? t.and : null /* its second grouping stays */ }), figs = t.cols.filter(c => !('n' in c)), way = (how: string) => on({ figures: [{ i: 'all', f: '', set: [], broker: null, last: null, every: null, how }] });
  if (t.by === 'case') return [stocks, ...(t.and === 'sector' ? [] : [bySector(on({ by: 'sector' }))])];
  if (t.by === 'stock') return [...(t.cases && !figs.some(c => !('own' in c)) ? [bySector(on({ by: 'sector' }))] /* each stock's kind alone: words have no lowest */ : []), ...(x.joins && x.of > 5 && !a.uni.sec.length && !a.uni.ind.length ? [chip('Kelompokkan per sektor', 'Group them by sector', on({ by: 'sector' }))] : []), ...(x.joins && x.of > 1 ? [chip('Rata-rata semuanya', 'The average of all', on({ by: 'all' }))] : []), ...(t.cases && !figs.some(c => !('own' in c)) ? [] : [flip])];
  if (t.by === 'all') return [bySector(on({ by: 'sector' })), chip('Kalau per saham?', 'And by stock?', on({ by: 'stock' }))];
  return [t.by === 'sector' ? byIndustry(rows('industry')) : bySector(rows('sector')), ...(x.counts || !figs.length ? [] : figs.every(c => c.how === 'median') ? [chip('Pakai rata-rata', 'Use the average', way('average'))] : [chip('Pakai median', 'Use the median', way('median'))]), flip];
}
/** its chart with remarks on it */
export const REMARK = { id: 'Kasih remark di chart', en: 'Add remarks to the chart' };
/** Under the chart of one stock */
export const drawnChips = (t: string, daily: boolean, levels: boolean, above: Above, /** its chart has no remarks yet */ bare = false): Chip[] => [
  ...(bare ? [chip(REMARK.id, REMARK.en, () => ({}))] /* answered from the chart above (ask.ts offered) */ : []),
  chip(`Kalau di candle ${daily ? '1 jam' : 'harian'}?`, `And on ${daily ? '1-hour' : 'daily'} candles?`, () => { const x = above(); return whole(() => x, { figures: x.table!.figures.map(f => ({ ...f, tf: daily ? '1h' : DAY })) })() }),
  levels ? trend(t) : levelsOf(t)];
/** Under the inventory of brokers in one stock */
export const inventoryChips = (t: string, remarked: boolean): Chip[] => [...(remarked ? [] : [chip(REMARK.id, REMARK.en, () => ({}))] /* answered from the chart above (ask.ts offered) */), chip(`Siapa 5 broker terbesar di ${t}?`, `Who are the 5 largest brokers in ${t}?`, () => ({ answer: 'stock', stock: t, part: 'brokers' }) as Partial<Said>), trend(t)];
/** Under the brokers of one stock */
export const brokerChips = (t: string, week: boolean, above: Above): Chip[] => { const n = week ? 20 : 5; return [chip(`Kalau ${n} hari?`, `And over ${n} days?`, () => { const x = above(); return whole(() => x, { figures: x.table!.figures.map(f => ({ ...f, dates: null, set: [...(f.set ?? []).filter(s => !/^window=/.test(s)), `window=${n} days`] })) })() }), trend(t)] };

/** Under one stock's flow (recap.ts): the other questions of it, over the same days, and the same over half a year */
export const recapChips = (t: string, lead: Lead | null, y: { days?: number; dates?: { from: string; to: string } }): Chip[] => {
  const over = y.dates ? `${y.dates.from}..${y.dates.to}` : y.days ? String(y.days) : null, ask = (part: Lead, id: string, en: string, days = over) => ({ part, c: chip(id, en, () => ({ answer: 'stock', stock: t, part, over: days }) as Partial<Said>) }), long = (part: Lead) => ask(part, 'Kalau 6 bulan?', 'Over 6 months?', String(HALF_YEAR)).c;
  const all = [ask('buyers', `Siapa yang beli ${t}?`, `Who is buying ${t}?`), ask('paid', 'Mereka beli di harga berapa?', 'What did they pay?'), ask('holding', 'Masih dipegang?', 'Are they still in?'), ask('flow', `Recap flow ${t}`, `Flow recap of ${t}`)], of = (...ps: Lead[]) => ps.map(p => all.find(z => z.part === p)!.c);
  return lead === null ? [...all.map(z => z.c)] : lead === 'buyers' ? of('paid', 'holding') : lead === 'paid' ? [...of('holding'), long('paid')] : lead === 'holding' ? [long('holding'), ...of('flow')] : [...of('buyers'), long('flow')];
};
const HALF_YEAR = 126;
/** Under figures of stocks side by side; `t` is the first of them */
export const figureChips = (t: string, a: Ask, ask: TableAsk, many: boolean, month: boolean, above: Above): Chip[] => {
  const x = ask.tops?.[0], n = month ? 5 : 20, tops = (put: (set: string[]) => string[], more: object = {}) => (): Partial<Said> => { const y = above(); return whole(() => y, { figures: y.table!.figures.map(f => f.i === TOPS ? { ...f, ...more, set: put(f.set ?? []) } : f) })() }, side = (to: string) => tops(set => set.map(s => s.startsWith('side=') ? `side=${to}` : s));
  if (x?.held) return [x.held === 'loss' ? chip('Kalau yang paling untung?', 'And those most in profit?', side('winning')) : chip('Kalau yang paling rugi?', 'And those deepest in loss?', side('losing')), x.clients ? chip('Kalau semua investor?', 'And all clients?', tops(set => set.filter(s => !s.startsWith('clients=')))) : chip('Kalau investor asing saja?', 'And foreign clients alone?', tops(set => [...set, 'clients=Foreign']))];
  if (x) return [x.low ? chip('Kalau pembeli terbesarnya?', 'And the largest buyers?', side('buyers')) : chip('Kalau penjual terbesarnya?', 'And the largest sellers?', side('sellers')), chip(`Kalau ${n} hari?`, `And over ${n} days?`, tops(set => [...set.filter(s => !s.startsWith('window=')), `window=${n} days`], { dates: null }))];
  if (ask.averages?.length) { const y = ask.averages[0], set = [...(y.clients ? [`clients=${y.clients}`] : []), ...(y.days ? [`window=${y.days} days`] : [])], dates = y.dates ? `${y.dates.from}..${y.dates.to}` : null; return [chip(`Broker mana yang paling banyak beli ${t}?`, `Which brokers bought ${t} most?`, () => ({ answer: 'stock', stock: t, part: 'brokers', over: y.dates ? dates : y.days ? String(y.days) : null }) as Partial<Said>), chip(`Average price tiap broker di ${t}`, `Average price of each broker in ${t}`, () => ({ answer: 'table', stocks: { only: [t] }, table: { ...TABLE, shape: 'figures', by: 'broker', figures: [{ i: AVERAGE, f: 'n1', set, broker: null, tf: DAY, dates, last: null, every: null, how: null }] } }) as unknown as Partial<Said>)] }
  return [many ? chip('Trennya gimana mereka?', 'How is their trend?', () => { const y = above(); return { ...y, answer: 'screen', same: false, table: null, topics: [{ name: 'trend', is: [] }] } as unknown as Partial<Said> }) : trend(t), levelsOf(t)];
};
/** the days there are figures of, the first and the newest */
export interface Reach { first: string; last: string }
/** the weeks or months a figure is told of where it was told of its newest days: to the newest day there is, and from none before the first */
const SPAN = { week: 7 * 7, month: 5 * 30.5 }, stretch = ({ first, last }: Reach, every: 'week' | 'month') => { const at = new Date(Date.parse(`${last}T00:00:00Z`) - SPAN[every] * 864e5).toISOString().slice(0, 10), from = every === 'month' ? `${at.slice(0, 7)}-01` : at; return `${from < first ? first : from}..${last}` };

/** Every question that could stand under this table, whatever its figures allow. `q` holds the names a chip may be written with */
export function chipsOf(a: Ask, t: TableAsk, above: Above, days: Reach = { first: '', last: '' }, q = ''): Chip[] {
  if (t.free) return freeChips(t.free, a); const low = t.order === 'lowest', flip = low ? chip('Yang paling tinggi', 'The highest first', whole(above, { order: 'highest' })) : chip('Yang paling rendah', 'The lowest first', whole(above, { order: 'lowest' }));
  // which brokers bought several stocks: whose clients is no part of the form, so it is put in here. Of every broker together a sector's net is 0, so there is no asking by sector
  if (t.shape === 'groups' && t.by === 'broker') { const of = (clients?: TableAsk['clients']) => ({ clients: _, ...x }: TableAsk): TableAsk => ({ ...x, ...(clients ? { clients } : {}) }); return [...(a.uni.only.length === 1 && !a.conds.length ? [] : [inStocks]), t.clients ? chip('Kalau semua investor?', 'And all clients?', whole(above, {}), of()) : chip('Kalau investor asing saja?', 'And foreign clients alone?', whole(above, {}), of('Foreign')), low ? chip('Yang paling tinggi', 'The highest first', whole(above, { order: 'highest' }), of(t.clients)) : chip('Yang paling rendah', 'The lowest first', whole(above, { order: 'lowest' }), of(t.clients))] }
  if (t.shape === 'groups') return [...(t.by === 'sector' ? [byIndustry(whole(above, { by: 'industry' }))] : t.by === 'investor' ? [] : [bySector(whole(above, { by: 'sector' }))]), flip, ...(t.by !== 'investor' && t.figures.length && !t.first ? [chip('Saham apa penyebabnya?', 'Which stocks are behind it?', whole(above, { first: 3 }))] : [])];
  if (t.shape === 'time') { const month = t.figures[0]?.every !== 'month'; return [...(/^(fnet|FL11|FL23|FL56|I17)$/.test(t.figures[0]?.i ?? '') ? [chip(`Kalau per ${month ? 'bulan' : 'minggu'}?`, `And by ${month ? 'month' : 'week'}?`, () => { const x = above(); return whole(() => x, { figures: x.table!.figures.map(f => ({ ...f, last: null, every: month ? 'month' : 'week', dates: f.dates ?? stretch(days, month ? 'month' : 'week') })) })() })] : []), ...(noBanks(a) ? [banks(above)] : [])] }
  if (t.shape === 'unusual') return [...(noBanks(a) ? [banks(above)] : []), ...((a.uni.adv ?? 0) < LIQUID ? [chip('Yang likuid saja', 'Liquid ones only', whole(above, {}, { value_from: LIQUID }))] : [])];
  if (t.shape === 'months') return t.month ? [low ? chip(`Yang biasanya naik di bulan ${BULAN[t.month - 1]}`, `Those that usually rise in ${MONTH[t.month - 1]}`, whole(above, { order: 'highest' })) : chip(`Yang biasanya turun di bulan ${BULAN[t.month - 1]}`, `Those that usually fall in ${MONTH[t.month - 1]}`, whole(above, { order: 'lowest' })), ...(noBanks(a) ? [banks(above)] : [])]
    : [chip('Saham yang biasanya naik di Januari', 'Stocks that usually rise in January', whole(above, { month: 1, order: 'highest' }, { only: [] })), ...(t.index ? [] : [chip('Kalau IHSG saja?', 'And IHSG alone?', whole(above, { month: null }, { only: [INDEX] }))])];
  const names = [...new Set([...a.uni.only, ...q.toUpperCase().match(/\b[A-Z]{4}\b/g) ?? []])], two = [true, false]; if (t.recap) return [...recapChips(a.uni.only[0], null, t.averages?.[0] ?? {}), ...LEADS.flatMap(l => recapChips(a.uni.only[0], l, t.averages?.[0] ?? {}).filter(c => c.en === 'Over 6 months?' && l === t.recap))]; if (t.by === 'broker') return a.uni.only.slice(0, 1).flatMap(x => two.flatMap(w => brokerChips(x, w, above)));
  if (t.inventory) return inventoryChips(a.uni.only[0], true);
  return [...(a.uni.only.length === 1 ? two.flatMap(daily => two.flatMap(lv => drawnChips(a.uni.only[0], daily, lv, above))) : []), ...(names.length ? names : ['']).flatMap(x => two.flatMap(many => two.flatMap(w => figureChips(x, a, t, many, w, above))))];
}
export const wordsOf = (xs: readonly Chip[]): Record<'id' | 'en', string[]> => ({ id: xs.map(c => c.id), en: xs.map(c => c.en) });
const plain = (q: string) => q.toLowerCase().replace(/\s+/g, ' ').replace(/[\s?.!]+$/, '').trim();
/** what a form says where a chip says nothing of it */
const BLANK = { answer: 'table', stock: null, part: 'all', over: null, what: [], note: '', logic: 'all', need: 1, where: null, conditions: [], stocks: {}, rank: null, table: null, measure: null, like: null, test: null, as_of: null, topics: [], same: false, columns: [], question: '', choices: [], missing: [] }, STOCKS = { only: [], sectors: [], industries: [], indices: [], groups: [], without: [], cap_from: null, cap_to: null, value_from: null, price_from: null, radar: [], radar_min: null };
/** The whole form of the chip these words are, in its language, and what is put in after it; null where they are none of this table's */
export function formOf(q: string, a: Ask, t: TableAsk, above: Above, days: Reach): { form: object; then?: Chip['then'] } | null {
  const w = plain(q); for (const c of chipsOf(a, t, above, days, q)) for (const l of ['id', 'en'] as const) if (plain(c[l]) === w) { const go = c.go; return { form: { ...BLANK, ...go, stocks: { ...STOCKS, ...go.stocks }, language: l }, then: c.then } } return null;
}
