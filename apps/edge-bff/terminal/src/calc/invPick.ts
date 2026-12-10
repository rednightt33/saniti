/* EXEC-TERMINAL-INV-UI (EXEC-INV-AUTO; user 2026-12-07, "B, B", then "Opsi B: FL23 juga diubah"): the rule that chooses
   Broker Inventory's default brokers, one implementation for every caller: the Terminal's right panel and FL52 (through
   data/invPick.ts pickInventory), FL23 (calc/flow.ts autoInventoryBrokers, the token `auto_c`) and the Backtest's
   point-in-time FL23 (apps/backtest-worker/src/pit/compute.ts, chosen again on each day from the start to that day).
   Pure, no imports (it is a calc module: the Backtest's engine_version reads it and the worker images copy it, ERRORS M405).

   "3 penggerak + 2 penjual" (the user 2026-12-07: "coba kita set defaultnya 5", "1A OK"; was 4 + 3), over a period of
   sessions on one investor and board choice:
   - the pool: the POOL (20) brokers with the largest gross activity, buy value + sell value, of the period;
   - each pool broker's Corr. over the period, the Broker P&L page's definition (UD142 definition A,
     BROKER_PNL_FORMULAS.md section 6b; apps/edge-bff/broker_pnl/src/model.ts `daily`): the Pearson correlation of x = the
     session's close return (its close over the previous price session's close, minus 1) with y = the broker's net value
     that session over the stock's traded value that session, on every session of the period with a traded value and a
     close before it (a session the broker did not trade counts with y = 0); NaN under 20 such sessions or without
     variation. The broker's net value of a session is the sum over its investor sides of net lots x the net side's
     average price x 100, in model.ts's own arithmetic (`prepareStock`'s px = value / (lots x 100), then `walk`'s `gnet`
     = n x px x 100: the shorter net x (value / lots) rounds differently in about 4 sessions of 10, C1207-I01); the
     traded value is the buy value of every broker row of the chosen boards, all investors (model.ts `prepareStock`
     `tv`); a broker side's rows are summed over the chosen boards first;
   - the choice: the MOVERS (3) pool brokers with the highest positive Corr. that bought on net over the period (net
     value > 0), then the SELLERS (2) largest net sellers (value) of the pool; no broker twice; when fewer qualify, the
     pool's next largest net buyers fill the places (after the movers); at most PICK_MAX (5). Every broker of the choice
     comes from the pool (UD150, the user 2026-12-07: "20 broker teraktif saja"; the sellers and the fill came from
     every broker before). Ties by broker code A-Z.
   A list grows past one choice (the auto brokers the view adds, data/invPick.ts growList) up to its own cap: LIST_MAX (7)
   for the right panel and FL23, FL52's registry maximum (10); a computation draws at most LIST_MAX brokers at a time.

   The sums are kept session by session (`InvPick`): a caller adds the sessions in date order and may ask for the choice
   after any of them, which is the choice of the period from its first session to that one. The Corr. sums are the ones
   `corrDaily` makes over the same sessions, in the same order, and each session's net value is `walk`'s, so a broker's
   Corr. is Broker P&L's to the bit on the Regular board (tests/data/inv_pick.test.ts runs Broker P&L's prepareStock,
   walk and daily on the same rows). One exception: across a split, bonus share or rights issue the Broker P&L page
   multiplies the earlier lots by the basis factor f and divides their price by f ((n x f) x (px / f) x 100), which
   rounds differently in the last bits when f is not a power of 2; the Terminal's broker rows carry no basis factor
   (the same value, not the same bits). Nothing of a later session is read before it is added: the Backtest's value on day t
   uses the data up to t only (the look-ahead gate, apps/backtest-worker/tests/lookahead.test.ts and pit.test.ts). */

export const POOL = 20, MOVERS = 3, SELLERS = 2, PICK_MAX = MOVERS + SELLERS, LIST_MAX = 7;

/** Broker P&L's Corr. (model.ts `daily`, its `corr`), line for line: gd[d - s0] the group's net value of session d,
    close[d] its close (close[d - 1] the session before), tv[d] its traded value, over the sessions s0 <= d < E */
export function corrDaily(gd: ArrayLike<number>, close: ArrayLike<number>, tv: ArrayLike<number>, s0: number, E: number): number {
  let n = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
  for (let d = s0; d < E; d++) {
    if (!(tv[d] > 0) || !(close[d - 1] > 0)) continue;
    const x = close[d] / close[d - 1] - 1, y = gd[d - s0] / tv[d];
    n++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y;
  }
  return corrOf(n, sx, sy, sxx, syy, sxy);
}
/** the end of corrDaily on its sums */
function corrOf(n: number, sx: number, sy: number, sxx: number, syy: number, sxy: number): number {
  const vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
  return n >= 20 && vx > 0 && vy > 0 ? (sxy - (sx * sy) / n) / Math.sqrt(vx * vy) : NaN;
}

export interface PoolRow { b: string; gross: number; net: number; corr: number }
export interface PickResult {
  /** the brokers chosen: movers, then fill, then sellers */
  codes: string[]; movers: string[]; fill: string[]; sellers: string[]; pool: PoolRow[];
  /** the sessions the Corr. read; `ids` the codes as indices of the constructor's broker list */
  sessions: number; ids: number[];
}
export interface PickOptions { max?: number; pool?: number; movers?: number; sellers?: number }

/** The period's sums, one session at a time. A session: `begin()`, then `row()` for each broker row of the chosen boards
    and investor types, `traded()` with the buy value of each row of the chosen boards (every investor type), then
    `end(x)` with the session's close return (null: no close before it, or not a price session: the session counts in
    the gross and net values, not in the Corr.). `pick()` gives the choice of the sessions added so far. */
export class InvPick {
  private readonly B: number; private readonly brokers: readonly string[]; private readonly o: PickOptions;
  private gross: Float64Array; private net: Float64Array; private seen: Uint8Array;
  private sy: Float64Array; private syy: Float64Array; private sxy: Float64Array;
  private n = 0; private sx = 0; private sxx = 0;
  /* the session's sides (broker x investor type): bv, sv, bl, sl, in the order first touched */
  private side = new Map<number, number[]>(); private tv = 0;
  constructor(brokers: readonly string[], o: PickOptions = {}) {
    this.brokers = brokers; this.o = o;
    const B = this.B = brokers.length;
    this.gross = new Float64Array(B); this.net = new Float64Array(B); this.seen = new Uint8Array(B);
    this.sy = new Float64Array(B); this.syy = new Float64Array(B); this.sxy = new Float64Array(B);
  }
  begin(): void { this.side.clear(); this.tv = 0 }
  /** a row of broker `b` (an index of the list), investor type `inv` (a small integer) */
  row(b: number, inv: number, bv: number, sv: number, bl: number, sl: number): void {
    this.gross[b] += bv + sv; this.net[b] += bv - sv; this.seen[b] = 1;
    const k = b * 16 + inv; let s = this.side.get(k);
    if (!s) this.side.set(k, s = [0, 0, 0, 0]);
    s[0] += bv; s[1] += sv; s[2] += bl; s[3] += sl;
  }
  traded(bv: number): void { this.tv += bv }
  end(x: number | null): void {
    const tv = this.tv;
    if (x === null || !(tv > 0)) return;
    /* each broker's net value of the session, its sides in the order touched, in Broker P&L's arithmetic (C1207-I01):
       the net side's price per share as model.ts prepareStock keeps it, then walk's gnet, n x px x 100. A side's sum
       over two investor types does not depend on the order (0 + a + b) */
    const gd = new Map<number, number>();
    for (const [k, [bv, sv, bl, sl]] of this.side) {
      const net = bl - sl; if (!net) continue;
      const b = (k / 16) | 0, px = net > 0 ? bv / (bl * 100) : sv / (sl * 100);
      gd.set(b, (gd.get(b) ?? 0) + net * px * 100);
    }
    this.n++; this.sx += x; this.sxx += x * x;
    for (const [b, g] of gd) { const y = g / tv; this.sy[b] += y; this.syy[b] += y * y; this.sxy[b] += x * y }
  }
  /** the Corr. of broker b over the sessions added (corrDaily's) */
  corr(b: number): number { return corrOf(this.n, this.sx, this.sy[b], this.sxx, this.syy[b], this.sxy[b]) }
  pick(): PickResult {
    const o = this.o, max = o.max ?? PICK_MAX, nMov = Math.min(o.movers ?? MOVERS, max), nSel = Math.min(o.sellers ?? SELLERS, max - nMov);
    const code = this.brokers, by = (a: number, c: number) => (code[a] < code[c] ? -1 : code[a] > code[c] ? 1 : 0);
    const all: number[] = []; for (let b = 0; b < this.B; b++) if (this.seen[b]) all.push(b);
    const pool = all.filter(b => this.gross[b] > 0).sort((a, c) => this.gross[c] - this.gross[a] || by(a, c)).slice(0, o.pool ?? POOL);
    const corr = new Map(pool.map(b => [b, this.n ? this.corr(b) : NaN]));
    const cOf = (b: number) => corr.get(b) ?? NaN;
    const movers = pool.filter(b => this.net[b] > 0 && cOf(b) > 0).sort((a, c) => cOf(c) - cOf(a) || by(a, c)).slice(0, nMov);
    const sellers = pool.filter(b => this.net[b] < 0).sort((a, c) => this.net[a] - this.net[c] || by(a, c)).slice(0, nSel);
    const taken = new Set([...movers, ...sellers]);
    const fill = pool.filter(b => this.net[b] > 0 && !taken.has(b)).sort((a, c) => this.net[c] - this.net[a] || by(a, c))
      .slice(0, Math.max(0, max - movers.length - sellers.length));
    const ids = [...movers, ...fill, ...sellers], name = (xs: number[]) => xs.map(b => code[b]);
    return { codes:name(ids), movers:name(movers), fill:name(fill), sellers:name(sellers), ids, sessions:this.n,
      pool:pool.map(b => ({ b:code[b], gross:this.gross[b], net:this.net[b], corr:cOf(b) })) };
  }
}

/** a session's close return for the Corr.: the close over the previous price session's close, minus 1; null when there is
    no positive close before it (a close that is missing on the session itself gives NaN, as in corrDaily) */
export const closeReturn = (c: number | null | undefined, prev: number | null | undefined): number | null =>
  typeof prev === 'number' && prev > 0 ? (typeof c === 'number' && Number.isFinite(c) ? c : NaN) / prev - 1 : null;
