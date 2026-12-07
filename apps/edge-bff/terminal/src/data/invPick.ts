/* EXEC-INV-AUTO (user 2026-12-07, "B, B"): Broker inventory's default brokers, the right panel's list and FL52's (Broker
   Inventory on the price chart). The user: the lines must "represent ... siapa yang beli untuk naikin harga pada selected
   period dan yang jual pada selected period paling banyak. Saat ini total ada 5 by default, but we can make it 7."

   Q1 = B, "4 penggerak + 3 penjual", for a period (the sessions `days`) on one investor and board choice:
   - the pool: the POOL (20) brokers with the largest gross activity, buy value + sell value, of the period;
   - each pool broker's Corr. over the period, the Broker P&L page's definition (UD142 definition A,
     BROKER_PNL_FORMULAS.md section 6b; apps/edge-bff/broker_pnl/src/model.ts `daily`, called by `sideCorr`): the Pearson
     correlation of x = the session's close return (its close over the previous price session's close, minus 1) with
     y = the broker's net value that session over the stock's traded value that session, on every session of the
     period with a traded value and a close before it (a session the broker did not trade counts with y = 0); NaN under
     20 such sessions or without variation. The broker's net value of a session is the sum over its investor sides of
     net lots x the net side's average price x 100 (model.ts `walk`'s `gnet`: bought on net, the buy price; sold on net,
     the sell price); the traded value is the buy value of every broker row of the chosen boards, all investors
     (model.ts `prep` `tv`). Broker P&L reads the Regular board only; with another board choice the rows of each
     broker side are summed over the chosen boards first;
   - the default: the MOVERS (4) pool brokers with the highest positive Corr. that bought on net over the period (net
     value > 0), "yang beli untuk naikin harga", then the SELLERS (3) largest net sellers (value) of the period, "yang jual
     paling banyak"; no broker twice; when fewer qualify, the next largest net buyers fill the places (after the movers).
     Ties by broker code A-Z.
   Pure: the Terminal's right panel (app/broker.ts) and FL52 (app/flowIndicators.ts) call it with their own period and
   choice; tests/data/inv_pick.test.ts compares `corrDaily` with Broker P&L's `daily` on the same input. */
import type { BrokerRow } from './types';
import { viewFollower, type FollowOptions } from '../app/viewFollow';

export const POOL = 20, MOVERS = 4, SELLERS = 3;

/** Broker P&L's Corr. (model.ts `daily`, its `corr`), line for line: gd[d - s0] the group's net value of session d,
    close[d] its close (close[d - 1] the session before), tv[d] its traded value, over the sessions s0 <= d < E */
export function corrDaily(gd: ArrayLike<number>, close: ArrayLike<number>, tv: ArrayLike<number>, s0: number, E: number): number {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let d = s0; d < E; d++) {
    if (!(tv[d] > 0) || !(close[d - 1] > 0)) continue;
    const x = close[d] / close[d - 1] - 1, y = gd[d - s0] / tv[d];
    n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
  }
  const vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
  return n >= 20 && vx > 0 && vy > 0 ? (sxy - (sx * sy) / n) / Math.sqrt(vx * vy) : NaN;
}

/** the daily price sessions, oldest first (the closes the Corr. reads) */
export interface PriceDays { d: string[]; c: number[] }
/** one broker session of the period: its date and its rows [broker, investor, board, bv, sv, bl, sl] */
export interface PickDay { date: string; rows: BrokerRow[] }
/** the investor types and boards counted; null = every one */
export interface PickChoice { investors: readonly string[] | null; boards: readonly string[] | null }
export interface PoolRow { b: string; gross: number; net: number; corr: number }
export interface PickResult { codes: string[]; movers: string[]; fill: string[]; sellers: string[]; pool: PoolRow[]; sessions: number }

const byCode = (a: { b: string }, c: { b: string }) => (a.b < c.b ? -1 : a.b > c.b ? 1 : 0);

/** the default brokers of the period `days` (Q1 = B); `max` places (7), `price` the daily closes (none: no Corr., so the
    largest net buyers fill the movers' places) */
export function pickInventory(days: readonly PickDay[], price: PriceDays | null, o: PickChoice & { max?: number; pool?: number; movers?: number; sellers?: number }): PickResult {
  const max = o.max ?? MOVERS + SELLERS, nPool = o.pool ?? POOL, nMov = Math.min(o.movers ?? MOVERS, max), nSel = Math.min(o.sellers ?? SELLERS, max - nMov);
  const inv = o.investors ? new Set(o.investors) : null, brd = o.boards ? new Set(o.boards) : null;
  const sum = new Map<string, { b: string; gross: number; net: number }>();
  for (const day of days) for (const r of day.rows) {
    if ((brd && !brd.has(r[2])) || (inv && !inv.has(r[1]))) continue;
    const x = sum.get(r[0]) || { b:r[0], gross:0, net:0 };
    x.gross += r[3] + r[4]; x.net += r[3] - r[4]; sum.set(r[0], x);
  }
  const all = [...sum.values()];
  const pool = all.filter(x => x.gross > 0).sort((a, c) => c.gross - a.gross || byCode(a, c)).slice(0, nPool);
  /* the Corr. of each pool broker: the price sessions of the period, model.ts `prep` and `walk` on them */
  const corr = new Map<string, number>(); let sessions = 0;
  if (price && days.length && pool.length) {
    const from = days[0].date, to = days[days.length - 1].date, rowsOn = new Map(days.map(x => [x.date, x.rows]));
    let s0 = 0; while (s0 < price.d.length && price.d[s0] < from) s0++;
    let E = s0; while (E < price.d.length && price.d[E] <= to) E++;
    const W = E - s0, tv = new Float64Array(price.d.length), close = Float64Array.from(price.c, v => (Number.isFinite(v) ? v : NaN));
    const want = new Map(pool.map((x, k) => [x.b, k])), gd = pool.map(() => new Float64Array(W));
    /* a session's sums per broker side (pool index x investor type): bv, sv, bl, sl; the sides touched are reset after it */
    const invAt = new Map<string, number>(), side = new Float64Array(pool.length * 8 * 4), touched: number[] = [];
    for (let d = s0; d < E; d++) {
      const rows = rowsOn.get(price.d[d]); if (!rows) continue;
      for (const r of rows) {
        if (brd && !brd.has(r[2])) continue;
        tv[d] += r[3];
        const k = want.get(r[0]); if (k === undefined || (inv && !inv.has(r[1]))) continue;
        let v = invAt.get(r[1]); if (v === undefined) { v = invAt.size; invAt.set(r[1], v) }
        if (v >= 8) continue;                                            // the files hold two investor types
        const o = (k * 8 + v) * 4; if (!side[o] && !side[o + 1] && !side[o + 2] && !side[o + 3]) touched.push(o);
        side[o] += r[3]; side[o + 1] += r[4]; side[o + 2] += r[5]; side[o + 3] += r[6];
      }
      for (const o of touched) {
        const bv = side[o], sv = side[o + 1], bl = side[o + 2], sl = side[o + 3], net = bl - sl;
        if (net) gd[(o / 32) | 0][d - s0] += net > 0 ? net * (bv / bl) : net * (sv / sl);   // net lots x (value / (lots x 100)) x 100
        side[o] = side[o + 1] = side[o + 2] = side[o + 3] = 0;
      }
      touched.length = 0;
    }
    for (let d = s0; d < E; d++) if (tv[d] > 0 && close[d - 1] > 0) sessions++;
    pool.forEach((x, k) => corr.set(x.b, corrDaily(gd[k], close, tv, s0, E)));
  }
  const corrOf = (b: string) => corr.get(b) ?? NaN;
  const movers = pool.filter(x => x.net > 0 && corrOf(x.b) > 0).sort((a, c) => corrOf(c.b) - corrOf(a.b) || byCode(a, c)).slice(0, nMov).map(x => x.b);
  const sellers = all.filter(x => x.net < 0).sort((a, c) => a.net - c.net || byCode(a, c)).slice(0, nSel).map(x => x.b);
  const taken = new Set([...movers, ...sellers]);
  const fill = all.filter(x => x.net > 0 && !taken.has(x.b)).sort((a, c) => c.net - a.net || byCode(a, c)).slice(0, Math.max(0, max - movers.length - sellers.length)).map(x => x.b);
  return { codes:[...movers, ...fill, ...sellers], movers, fill, sellers, pool:pool.map(x => ({ ...x, corr:corrOf(x.b) })), sessions };
}

/** the period's broker sessions: the broker dates from `from` to `to` (inclusive) with their rows */
export function pickDays(dates: readonly string[], rowsOf: (k: number) => BrokerRow[], from: string, to: string): PickDay[] {
  const out: PickDay[] = [];
  for (let k = 0; k < dates.length; k++) if (dates[k] >= from && dates[k] <= to) out.push({ date:dates[k], rows:rowsOf(k) });
  return out;
}

/** EXEC-INV-AUTO Q2 = B ("Ikut otomatis sampai pengguna mengubah daftar"): a list chosen again by the rule each time the
    chart's view settles, while the user has not changed it. `moved` (the visible range changed) arms the choice `quiet`
    ms later (500: it does not flicker while the chart moves), never while a pointer is held (app/viewFollow.ts, as the
    indicators that follow the view); `edit` (the user added, removed or picked a broker and the list changed) stops it;
    `resume` (the Auto control) starts it again and chooses at once. `apply` chooses the list (the caller compares and
    redraws). */
export function autoList(apply: () => void, { quiet = 500, hold = 1000, timers }: FollowOptions = {}) {
  let on = true;
  const f = viewFollower(() => { if (on) apply() }, { quiet, hold, timers });
  return {
    get on() { return on },
    set(v: boolean) { on = v },
    edit() { on = false },
    resume() { on = true; apply() },
    moved: () => f.moved(), down: () => f.down(), up: () => f.up(),
    get pending() { return f.pending },
  };
}
export type AutoList = ReturnType<typeof autoList>;
/** two lists with the same codes in the same order */
export const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, k) => x === b[k]);
