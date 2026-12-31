/* The page's pure words and figures: how a time, a dollar amount and a trade are written, and the orders a paper trade stands for. */
import { MINUS, num } from '../../shared/fmt.ts';
import type { CondRow, Counted, End, Row, Side, Skip, State, Trade } from './types.ts';

const WIB = 7 * 3600, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const hhmm = (t: number) => new Date((t + WIB) * 1000).toISOString().slice(11, 16);
export const day = (t: number) => { const d = new Date((t + WIB) * 1000); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}` };
export const stamp = (t: number) => `${day(t)} ${hhmm(t)}`;
export const sg = (v: number, d = 2) => (Number(v.toFixed(d)) > 0 ? '+' : '') + num(v, d);
export const usd = (v: number, d = 2) => (v < 0 && Number(v.toFixed(d)) !== 0 ? MINUS : '') + '$' + num(Math.abs(v), d);
export const usdSigned = (v: number, d = 2) => (Number(v.toFixed(d)) > 0 ? '+' : '') + usd(v, d);
/** a dollar amount as the messages in Telegram write it (app/strategy.py dollars): cents under $100, unless there are none */
export const usdShort = (v: number) => usd(v, Math.abs(v) >= 100 || Number(v.toFixed(2)) === Math.round(v) ? 0 : 2);
/** the average win over the average loss of a count; null: it has none of one */
export const ratio = (all: Counted['all']): number | null => all[2] !== null && all[3] ? all[2] / -all[3] : null;
export const ud = (v: number) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
/** minutes left: "8h 10m", "24m" */
export const left = (s: number | null) => { if (s === null) return '—'; const m = Math.max(0, Math.round(s / 60)); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m` };
export const ENDS: Record<End, string> = { target: 'Take profit', stop: 'Stop loss', time: 'Time limit', emergency: 'Emergency stop' };
const SKIPS: Record<Skip, string> = { signals_only: 'Signal only', stop_too_far: 'Skipped, stop', already_open: 'Skipped, already open', max_open: 'Skipped, trade limit', day_loss: 'Skipped, daily loss', paused: 'Skipped, paused', late: 'Skipped, seen late', not_watched: 'Skipped, setup taken off', coin_held: 'Skipped, coin held', taken_back: 'Skipped, taken back', no_price: 'Skipped, no price' };
export const ended = (t: Trade) => t.status === 'skipped' ? SKIPS[t.skipped_for!] + (t.skipped_for === 'stop_too_far' ? ` ${overFar(t.dist_pct)}%` : '') : t.ended_by ? ENDS[t.ended_by] : '';
/** a number as people type it: spaces and $ left out, and of two separators the last one is the decimal point. `thousands`: in this field a separator before three
    digits is a thousands separator (10,000 and 10.000 are ten thousand); elsewhere 1,125 is 1.125. NaN when it is no number. */
export function typed(text: string, thousands: boolean): number {
  let s = text.replace(/[\s$]/g, ''); const dot = s.lastIndexOf('.'), comma = s.lastIndexOf(','), both = dot >= 0 && comma >= 0, one = comma >= 0 ? ',' : '.', many = s.split(one).length > 2;
  if (both) { const dec = dot > comma ? '.' : ',', t = dec === '.' ? ',' : '.'; if (!new RegExp(`^-?\\d{1,3}(\\${t}\\d{3})+\\${dec}\\d+$`).test(s)) return NaN; s = s.split(t).join('').replace(dec, '.') }
  else if (many || (thousands && new RegExp(`^-?[1-9]\\d{0,2}\\${one}\\d{3}$`).test(s))) { if (!new RegExp(`^-?\\d{1,3}(\\${one}\\d{3})+$`).test(s)) return NaN; s = s.split(one).join('') } else s = s.replace(',', '.');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : NaN;
}
/** a distance over its limit: rounded up, so 2.0047% does not read as the 2% that is allowed */
export const overFar = (d: number): string => num(Math.ceil(d * 100 - 1e-9) / 100, 2);
/** why a signal was not bought, as a sentence */
export const whyNot = (why: Skip, dist: number, side: Side = 'long'): string => { const s = ({ signals_only: 'Not bought: its trade was switched off', stop_too_far: `Not bought: the stop was ${overFar(dist)}% away, farther than this setup allows`, already_open: 'Not bought: this strategy still had an open trade on this coin', coin_held: 'Not bought: its AI trader keeps one trade a coin, and another strategy of it had one open on this coin', max_open: 'Not bought: the most open trades was reached',
  day_loss: 'Not bought: the daily loss limit was reached', paused: 'Not bought: new trades were paused', late: 'Not bought: it was read more than 10 minutes late', taken_back: 'Not bought: the candles were corrected and no longer gave this signal', no_price: 'Not bought: nobody traded the coin after its signal', not_watched: 'Not bought: the setup was taken off or changed before the entry' })[why]; return side === 'long' ? s : s.replace('Not bought', 'Not sold') };
/** a condition that is not met yet: against the coin's own last 30 days; one of several parts says which are done, and the figure is the next part's */
export const howNear = (c: Pick<CondRow, 'near' | 'part'>): string => c.part ? `${c.part.done} of ${c.part.of} so far, the next nearer than on ${Math.round(c.part.next * 100)}% of the last 30 days` : `Nearer than on ${Math.round(c.near * 100)}% of the last 30 days`;
/** the size a signal takes now: risk over the distance of the stop (with the fees its 1R counts) and its overshoot, at most the leverage (app/strategy.py sized) */
export const leverageAt = (risk: number, max: number, dist: number, overshoot: number, fees = 0) => Math.min(risk / ((dist + fees) * overshoot), max);

/** the paper orders of the trades, newest first: nothing of them is sent anywhere */
export interface Order { id: string; t: number; at: number; trade: Trade; order: string; type: string; price: number; status: 'Sending' | 'Filled' | 'Waiting' | 'Cancelled' }
export function ordersOf(trades: readonly Trade[], most = 40): Order[] {
  return trades.filter(t => t.status !== 'skipped').flatMap(t => {
    const buy = t.side === 'long' ? 'Buy' : 'Sell', out: Order[] = [], add = (n: number, at: number, order: string, type: string, price: number, status: Order['status']) => out.push({ id: `${t.id}-${n}`, t: at * 10 + n, at, trade: t, order, type, price, status });
    if (t.status === 'entering') { add(0, t.due ?? t.signal_t + 300, buy, 'Market', t.close, 'Sending'); return out }
    const rest = (by: End): Order['status'] => t.status === 'open' ? 'Waiting' : t.ended_by === by ? 'Filled' : 'Cancelled';
    /** the price of an order that ends the trade: once filled the one it was filled at, which a jump of the price puts beyond the order's own (ERRORS M1894) */
    const at = (by: End, own: number) => rest(by) === 'Filled' ? t.exit ?? own : own;
    add(0, t.entry_t!, buy, 'Market', t.entry!, 'Filled');
    if (t.target !== null) add(1, t.entry_t!, 'Take profit', 'Limit, reduce only', at('target', t.target), rest('target'));
    if (t.emergency !== null) add(2, t.entry_t!, 'Emergency stop', 'Stop, reduce only', at('emergency', t.emergency), rest('emergency'));
    if (t.close_tf === 'touch' && t.stop !== null) add(2, t.entry_t!, 'Stop loss', 'Stop, reduce only', at('stop', t.stop), rest('stop'));       // a stop that ends the trade at its price stands as an order
    if (t.ended_by === 'stop' && t.close_tf !== 'touch' || t.ended_by === 'time') add(3, t.ended_t!, t.ended_by === 'stop' ? 'Close: 1h close under stop' : 'Close: time limit', 'Market, reduce only', t.exit!, 'Filled');
    return out;
  }).sort((a, b) => b.t - a.t).slice(0, most);
}
/** the engine's health for the pill: the ticker whose candle is the oldest; `late`: it runs, but something it reads does not answer */
export function health(s: State): { ok: boolean; candle: number | null; late: string; /** only the figures of a contract do not come */ futures: boolean } {
  const c = s.tickers.map(t => t.candle_t).filter((t): t is number => t !== null); 
  const sick = s.tickers.filter(t => t.error), dull = s.tickers.filter(t => !t.live), old = s.futures_late, un = s.unread ?? [], of = (l: State['tickers']) => l.map(t => t.symbol).join(', ');
  const candles = !s.reachable ? `The engine of ${s.silent?.length ? s.silent.join(' and ') : 'the setups'} does not answer right now` : sick.length ? sick.map(t => `${t.symbol}: ${t.error}`).join('; ') : dull.length ? `The live candles of ${of(dull)} do not come in right now` : un.length ? `${un.join(', ')} cannot be read right now, so ${un.length > 1 ? 'they give' : 'it gives'} no signal` : '';
  return { ok: s.tickers.every(t => !t.stopped) && !s.behind?.length && c.length > 0, candle: c.length ? Math.min(...c) : null, late: candles || (old ? `The futures figures of ${old.coins.join(', ')} came last ${hhmm(old.since)} WIB. The strategies that read them give no signal until they come again` : ''), futures: !candles && !!old };
}
/** the score's colours by its value (UD990, the user 2026-12-28: "kalau <30 misalkan hitam .. spt conditional formatting kalau di excel"); every condition of four is
    worth 25, so 50 is two met and 75 three. The colours stand in page.css, for both themes */
export const SCORE_BANDS = [{ from: 0, c: '--sc0' }, { from: 30, c: '--sc1' }, { from: 50, c: '--sc2' }, { from: 75, c: '--sc3' }] as const;
export const bandOf = (v: number): number => { let k = 0; while (k + 1 < SCORE_BANDS.length && v >= SCORE_BANDS[k + 1].from) k++; return k };
/** "Waits for 2": the condition holds now, but an earlier one is not met yet, so it does not count ('' otherwise) */
export const waits = (r: Row, c: CondRow): string => r.order === 'sequence' && !c.met && !c.turn && c.holds ? `Waits for ${r.stage + 1}` : '';
