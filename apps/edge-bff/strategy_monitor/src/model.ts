/* The page's pure words and figures: how a time, a dollar amount and a trade are written, and the orders a paper trade stands for. */
import { MINUS, num } from '../../shared/fmt.ts';
import type { CondRow, End, Skip, State, Trade } from './types.ts';

const WIB = 7 * 3600, MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const hhmm = (t: number) => new Date((t + WIB) * 1000).toISOString().slice(11, 16);
export const day = (t: number) => { const d = new Date((t + WIB) * 1000); return `${d.getUTCDate()} ${MON[d.getUTCMonth()]}` };
export const stamp = (t: number) => `${day(t)} ${hhmm(t)}`;
export const sg = (v: number, d = 2) => (Number(v.toFixed(d)) > 0 ? '+' : '') + num(v, d);
export const usd = (v: number, d = 2) => (v < 0 && Number(v.toFixed(d)) !== 0 ? MINUS : '') + '$' + num(Math.abs(v), d);
export const usdSigned = (v: number, d = 2) => (Number(v.toFixed(d)) > 0 ? '+' : '') + usd(v, d);
export const ud = (v: number) => (v > 0 ? 'up' : v < 0 ? 'dn' : '');
/** minutes left: "8h 10m", "24m" */
export const left = (s: number | null) => { if (s === null) return '—'; const m = Math.max(0, Math.round(s / 60)); return m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m` };
export const ENDS: Record<End, string> = { target: 'Take profit', stop: 'Stop loss', time: 'Time limit', emergency: 'Emergency stop' };
const SKIPS: Record<Skip, string> = { signals_only: 'Signal only', stop_too_far: 'Skipped, stop', already_open: 'Skipped, already open', max_open: 'Skipped, trade limit', day_loss: 'Skipped, daily loss', paused: 'Skipped, paused', late: 'Skipped, seen late', not_watched: 'Skipped, setup taken off' };
export const ended = (t: Trade) => t.status === 'skipped' ? SKIPS[t.skipped_for!] + (t.skipped_for === 'stop_too_far' ? ` ${num(t.dist_pct, 1)}%` : '') : t.ended_by ? ENDS[t.ended_by] : '';
/** why a skipped signal was not bought, as a sentence */
export const whySkipped = (t: Trade): string => ({ signals_only: 'Not bought: this signal is set to signals only', stop_too_far: `Not bought: the stop was ${num(t.dist_pct, 1)}% away, farther than this setup allows`, already_open: 'Not bought: this signal already had an open trade', max_open: 'Not bought: the most open trades was reached',
  day_loss: 'Not bought: the daily loss limit was reached', paused: 'Not bought: orders were paused', late: 'Not bought: the engine read it too late', not_watched: 'Not bought: the setup was taken off before the entry' })[t.skipped_for!];
/** a condition that is not met yet: against the coin's own last 30 days; one of several parts says which are done, and the figure is the next part's */
export const howNear = (c: Pick<CondRow, 'near' | 'part'>): string => c.part ? `${c.part.done} of ${c.part.of} done, the next nearer than on ${Math.round(c.part.next * 100)}% of the last 30 days` : `Nearer than on ${Math.round(c.near * 100)}% of the last 30 days`;
/** the size a signal takes now: risk over the distance of the stop and its overshoot, at most the leverage (app/strategy.py sized) */
export const leverageAt = (risk: number, max: number, dist: number, overshoot: number) => Math.min(risk / (dist * overshoot), max);

/** the paper orders of the trades, newest first: nothing of them is sent anywhere */
export interface Order { id: string; t: number; at: number; trade: Trade; order: string; type: string; price: number; status: 'Sending' | 'Filled' | 'Waiting' | 'Cancelled' }
export function ordersOf(trades: readonly Trade[], most = 40): Order[] {
  return trades.filter(t => t.status !== 'skipped').flatMap(t => {
    const buy = t.side === 'long' ? 'Buy' : 'Sell', out: Order[] = [], add = (n: number, at: number, order: string, type: string, price: number, status: Order['status']) => out.push({ id: `${t.id}-${n}`, t: at * 10 + n, at, trade: t, order, type, price, status });
    if (t.status === 'entering') { add(0, t.signal_t + 300, buy, 'Market', t.close, 'Sending'); return out }
    const rest = (by: End): Order['status'] => t.status === 'open' ? 'Waiting' : t.ended_by === by ? 'Filled' : 'Cancelled';
    add(0, t.entry_t!, buy, 'Market', t.entry!, 'Filled');
    if (t.target !== null) add(1, t.entry_t!, 'Take profit', 'Limit, reduce only', t.target, rest('target'));
    if (t.emergency !== null) add(2, t.entry_t!, 'Emergency stop', 'Stop, reduce only', t.emergency, rest('emergency'));
    if (t.ended_by === 'stop' || t.ended_by === 'time') add(3, t.ended_t!, t.ended_by === 'stop' ? 'Close: 1h close under stop' : 'Close: time limit', 'Market, reduce only', t.exit!, 'Filled');
    return out;
  }).sort((a, b) => b.t - a.t).slice(0, most);
}
/** the engine's health for the pill: the ticker whose candle is the oldest */
export function health(s: State): { ok: boolean; candle: number | null } {
  const c = s.tickers.map(t => t.candle_t).filter((t): t is number => t !== null); return { ok: s.tickers.every(t => !t.stopped) && c.length > 0, candle: c.length ? Math.min(...c) : null };
}
