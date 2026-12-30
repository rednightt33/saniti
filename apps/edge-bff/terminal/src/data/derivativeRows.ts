/* A coin's perpetual contract in rows of one length (EXEC-ASSET-DERIVATIVES), the pure part of data/derivatives.ts: the published rows,
   the live 5 minutes laid over them, and the figures on given candles. No page, no network, and no TypeScript that Node cannot strip, so a
   worker reads the contract by the page's own rules (apps/asset-indicator-worker) instead of a copy of them. */
export const COLUMNS = ['c', 'f', 'fu', 's', 'su', 'oi', 'ls', 'fr', 'lo', 'sh', 'tp', 'fv', 'sv', 'xl', 'xs', 'yl', 'ys', 'tl', 'ts', 'el', 'es'] as const;
type Name = typeof COLUMNS[number];
export type Row = (number | null)[];
type Col = (number | null)[];
/** a reading at the candle's end keeps the last one known; every other figure is summed */
const READING = new Set<Name>(['c', 'oi', 'ls', 'fr', 'tp', 'tl', 'ts', 'el', 'es']), IS_READING = COLUMNS.map(n => READING.has(n)), TOP = COLUMNS.indexOf('tp'), OI = COLUMNS.indexOf('oi'), LS = COLUMNS.indexOf('ls'), NET = COLUMNS.indexOf('f'), FLOW = COLUMNS.indexOf('xl'), HELD = COLUMNS.indexOf('tl'), FROM_FILE = [TOP, HELD, HELD + 1, HELD + 2, HELD + 3];
export const DAY = 86400, STEP = 300;
/** open interest and the accounts follow a candle by up to a minute; a live candle whose last reading is older than this many of the newest 5 minutes has none: what was open hours ago is not
    what is open now, and who opened since is not known (check round 2026-12-30, B3-1: today's candle said "Long unwinding" where open interest had stopped coming and the truth was a buildup) */
export const OLD_STEPS = 3;
export const SECONDS: Record<string, number> = { '5m':300, '15m':900, '30m':1800, '1h':3600, '4h':14400 };
/** the length of the rows a timeframe is read in: its own, a day for D, W and M */
export const rowSeconds = (tf: string) => SECONDS[tf] ?? DAY;

/** who bought and who sold is not known of a candle filled from another source (TradingView gives a contract's price and volume alone, until Binance's file of the day comes): the
    candle has a price and no taker figure. What is summed from one like it is not known either: never the sum of the others under the whole candle's name (ERRORS M1521) */
const BY_TAKER = new Set<Name>(['f', 'fu', 'fv', 'xl', 'xs', 'yl', 'ys']), IS_BY_TAKER = COLUMNS.map(n => BY_TAKER.has(n));
const SPOT = COLUMNS.indexOf('s'), SPOTS = [SPOT, COLUMNS.indexOf('su'), COLUMNS.indexOf('sv')], IS_SUM = COLUMNS.map(n => !READING.has(n));
const unknown = (r: Row) => r[0] !== null && r[NET] === null, LO = COLUMNS.indexOf('lo'), SH = COLUMNS.indexOf('sh');
/** rows of one candle, oldest first, as one row */
export function sumRows(rows: readonly Row[]): Row {
  const part = rows.some(unknown), forced = rows.some(r => r[0] !== null && r[LO] === null);     // the same of the liquidations: none is 0, not written down is empty
  return COLUMNS.map((_, k) => {
    if (part && IS_BY_TAKER[k] || forced && (k === LO || k === SH)) return null;
    let out: number | null = null;
    for (const r of rows) { const v = r[k]; if (v !== null) out = IS_READING[k] ? v : (out ?? 0) + v }
    return out;
  });
}
/** who opened and who closed in 5 minutes, [longs opened, shorts opened, longs closed, shorts closed] in coins: the rule of apps/asset-publisher/derivatives.py (xl, xs, yl,
    ys), for the candles that are not in the files yet */
export function positions(moved: number | null, net: number | null): Row {
  if (moved === null || (net === null && moved !== 0)) return [null, null, null, null];
  const n = net ?? 0, side = moved > 0 ? (n > 0 ? 0 : n < 0 ? 1 : -1) : moved < 0 ? (n < 0 ? 2 : n > 0 ? 3 : -1) : -1;
  return [0, 1, 2, 3].map(k => k === side ? Math.abs(moved) : 0);
}
/** what is left of the longs and shorts opened in 3 days, at the end of each 5 minutes of `rows` (oldest first; `moved`: the change of open interest, `net`: taker buy minus taker
    sell; `over`: the change over candles without a reading, where nobody knows who moved it) -> [longs at a loss, shorts at a loss, the longs' mean price, the shorts'], the rule of apps/asset-publisher/derivatives.py `trapped`; null until 3 days are known, and
    while more than UNKNOWN_MOST of what open interest moved in them is of candles whose buyers and sellers are not known; and before `from`, where nobody asks */
export const HELD_BARS = 864, UNKNOWN_MOST = .02;
export function trapped(rows: { t: number; c: number | null; moved: number | null; over?: number | null; before: number | null; net: number | null }[], from = -Infinity): (Row | null)[] {
  const lots: [number, number, number, number][][] = [[], []], kept = [0, 0], first = rows[0]?.t ?? 0, all: [number, number, number][] = [], sum = [0, 0]; let old = 0;
  return rows.map(({ t, c, moved, over, before, net }) => {
    const a = Math.abs(moved ?? over ?? 0); if (a) { const u = moved === null || net === null ? a : 0; all.push([t, a, u]); sum[0] += a; sum[1] += u }
    while (old < all.length && all[old][0] <= t - HELD_BARS * STEP) { sum[0] -= all[old][1]; sum[1] -= all[old++][2] }
    if (moved && net && before && c !== null) {
      const side = (moved > 0) === (net > 0) ? 0 : 1;        // opened: buyers are longs; closed: sellers were longs
      if (moved > 0) lots[side].push([t, c, moved, kept[side]]); else kept[side] += Math.log1p(-Math.min(-moved / before, .999));
    }
    if (t < from || c === null || t - first < (HELD_BARS - 1) * STEP || sum[1] > UNKNOWN_MOST * sum[0]) return null;
    const [l, s] = [1, -1].map((sign, side) => {
      const held = lots[side]; while (held.length && held[0][0] <= t - HELD_BARS * STEP) held.shift();
      let loss = 0, value = 0, coins = 0;
      for (const [, p, n, k] of held) { const left = n * Math.exp(kept[side] - k); coins += left; value += left * p; if ((p - c) * sign > 0) loss += left * p }
      return [loss, coins ? value / coins : null];
    });
    return [l[0], s[0], l[1], s[1]];
  });
}
/** a candle's start from its key ('2026-12-27' or '2026-12-27 08:05', the coin's clock: UTC) */
export const startOf = (key: string) => Date.parse(key.length > 10 ? `${key.slice(0, 10)}T${key.slice(11, 16)}:00Z` : `${key}T00:00:00Z`) / 1000;

/** a row by the names of its columns, in the order of COLUMNS (derivatives.test.ts). Written out: 17,000 of them made from pairs of name and value took 40 ms at every new figure (ERRORS M1703) */
const named = (t: number, r: Row): Record<Name, number | null> & { t: number } => ({ c:r[0], f:r[1], fu:r[2], s:r[3], su:r[4], oi:r[5], ls:r[6], fr:r[7], lo:r[8], sh:r[9], tp:r[10], fv:r[11], sv:r[12], xl:r[13], xs:r[14], yl:r[15], ys:r[16], tl:r[17], ts:r[18], el:r[19], es:r[20], t });

/** the rows of a contract in one length, the live ones laid over the published */
export class Rows {
  readonly rows = new Map<number, Row>();
  readonly paid = new Map<number, number>();
  private covers = new Map<number, number>();                // the hours a settled rate is for, where the source says it (the files do)
  private live = new Map<number, Row>();
  private published = new Map<number, Row>();                // the files' own rows, under the live ones
  private every = { futures: false, spot: false };           // the files say it: traded in every 5 minutes, so one that is missing is a hole
  private told = false;                                      // a file said it at all
  private from = Infinity;                                   // the first live candle: a longer candle that began before it is the file's
  readonly step: number;
  constructor(step: number) { this.step = step }
  addFile(doc: any): void {
    if (doc.every) { this.every = doc.every; this.told = true }
    const cols = COLUMNS.map(n => (doc[n] ?? []) as Col);
    (doc.t as number[]).forEach((t, i) => { const row = cols.map(c => c[i] ?? null); this.rows.set(t, row); this.published.set(t, row) });
    this.settled(doc.paid);
    this.lay([...this.live.keys()]);
  }
  /** -> whether anything changed */
  addLive(rows: (number | null)[][], paid: any): boolean {
    const moved: number[] = [];
    for (const [t, ...given] of rows as [number, ...Row][]) {
      const row = COLUMNS.map((_, k) => given[k] ?? null);     // no top traders: Binance gives them a day later
      this.from = Math.min(this.from, t);
      if (String(this.live.get(t)) !== String(row)) { this.live.set(t, row); moved.push(t) }
    }
    this.lay(moved);
    return this.settled(paid) || moved.length > 0;
  }
  private settled(paid: any): boolean {
    let news = false;
    (paid?.t as number[] ?? []).forEach((t, i) => { if (paid.h?.[i] > 0) this.covers.set(t, paid.h[i]); if (this.paid.get(t) !== paid.rate[i]) { this.paid.set(t, paid.rate[i]); news = true } });
    return news;
  }
  private lay(moved: number[]): void {
    if (!moved.length) return;
    /* what is open is carried from candle to candle, so every live one from the first that moved on is made again */
    const since = Math.min(...moved), all = [...this.live].sort((a, b) => a[0] - b[0]); let known = all.length ? this.before(all[0][0]) : null;
    const lots = trapped(all.map(([t, r]) => { const m = this.moved(t, r), over = m === null && r[OI] !== null && known !== null ? r[OI]! - known : null; known = r[OI] ?? known; return { t, c:r[0], moved:m, over, before:this.before(t), net:r[NET] } }), since - since % this.step);
    const held = new Map(all.map(([t], i) => [t, lots[i]]));
    /* a contract that trades every 5 minutes and lacks some in a candle has a hole there, not a quiet moment: the file's row where there is one, else no sum (audit-3 A3-2; the
       files' rule is apps/asset-publisher/derivatives.py wants_all). The same of spot, whose figures can be missing beside the futures'; not in the 5 minutes just begun, where
       the first spot trade comes after the first futures one */
    const newest = all.length ? all[all.length - 1][0] : 0, lastly = (k: number, end: number) => { for (let i = all.length - 1; i >= 0; i--) if (all[i][0] <= end && all[i][1][k] !== null) return all[i][0]; return null };
    for (const t of new Set(all.filter(([x]) => x >= since).map(([x]) => x - x % this.step))) {
      if (t < this.from) continue;
      const parts: Row[] = []; let noSpot = false;
      for (let x = t; x < t + this.step; x += STEP) { const r = this.live.get(x); if (!r) continue; noSpot ||= r[SPOT] === null && x < newest; parts.push([...r.slice(0, FLOW), ...positions(this.moved(x, r), r[NET]), ...(held.get(x) ?? [null, null, null, null])]) }
      const row = this.step === STEP ? parts[0] : sumRows(parts), due = (Math.min(newest, t + this.step - STEP) - t) / STEP + 1;
      if (this.step > STEP && this.every.futures && parts.length < due) { const file = this.published.get(t); if (file) { this.rows.set(t, file); continue } IS_SUM.forEach((sum, k) => { if (sum) row[k] = null }) }
      else if (this.step > STEP && this.every.spot && noSpot) for (const k of SPOTS) row[k] = null;
      const old = (k: number) => { const end = Math.min(newest, t + this.step - STEP), at = lastly(k, end); return at !== null && end - at > OLD_STEPS * STEP }, oi = old(OI);
      if (oi) for (const k of [OI, FLOW, FLOW + 1, FLOW + 2, FLOW + 3, HELD, HELD + 1, HELD + 2, HELD + 3]) row[k] = null; if (old(LS)) row[LS] = null;
      for (const k of FROM_FILE) if (k === TOP || !oi) row[k] ??= this.rows.get(t)?.[k] ?? null;            // the file's own: never live, or not yet known from the live candles
      this.rows.set(t, row);
    }
  }
  /** open interest at the start of one live candle; before the first of them stands the file's candle that ends there */
  private before(t: number): number | null { return (t === this.from ? this.rows.get(t - this.step) : this.live.get(t - STEP))?.[OI] ?? null }
  private moved(t: number, row: Row): number | null { const now = row[OI], was = this.before(t); return now === null || was === null ? null : now - was }
  /** the figures on the candles that open at `starts` (ascending): a candle's own row, with those since the candle before it that no candle of the chart opens with (a coin that trades little
      has no price in some 5 minutes, and its contract has figures there: CVD Futures of XMR read −7,112 for −5,386; UD1041, ERRORS M1695). With the candle after them, never the one before: what
      a closed candle says must not change later. On a weekly or monthly chart (`fold`): the sum of the days from a candle to the next one. `paid`: the last rate settled before the candle's end, while it is at most a day old */
  /** `until`: on a folded chart, where the last candle of `starts` ends when it is not the newest one: the days from there on are none of its own (ERRORS M1766: an alert on a week that had closed read the days of the running one with it) */
  on(starts: readonly number[], fold: boolean, until = Infinity): Record<Name | More, Col> {
    const n = starts.length, others: Col = new Array(n).fill(0), on: (Row | undefined)[] = new Array(n).fill(undefined);        // filled: `map` passes over a place never written, and a week before the data then read NaN (ERRORS M1693)
    if (!fold) starts.forEach((t, i) => {
      const own = this.rows.get(t); on[i] = own; if (!i || t - starts[i - 1] <= this.step || !own && this.every.futures) return;      // a missing row of a contract that trades in every one is a hole: its sum is not known
      const parts: Row[] = []; for (let x = starts[i - 1] + this.step; x < t; x += this.step) { const r = this.rows.get(x); if (r) parts.push(r) }
      if (parts.length) { on[i] = sumRows(own ? [...parts, own] : parts); others[i] = parts.length }
    });
    else {
      const parts: Row[][] = starts.map(() => []); let i = 0;
      for (const t of [...this.rows.keys()].sort((a, b) => a - b)) { while (i + 1 < n && starts[i + 1] <= t) i++; if (n && t >= starts[i] && t < until) parts[i].push(this.rows.get(t)!) }
      /* a week whose newest day has no reading has none: yesterday's is not its own. The day just begun has it within minutes, and is told apart by `quietSince` */
      const quiet = this.quietSince(), stopped = { [OI]:quiet.oi, [LS]:quiet.ls };
      parts.forEach((p, k) => { if (!p.length) return; const row = sumRows(p); on[k] = row; for (const c of [OI, LS]) if (p[p.length - 1][c] === null && (k < n - 1 || until < Infinity || stopped[c] !== null)) { row[c] = null; if (c === OI) for (let h = HELD; h < HELD + 4; h++) row[h] = null } });
    }
    const out = Object.fromEntries(COLUMNS.map((name, k) => [name, on.map(r => r ? r[k] : null)])) as Record<Name | More, Col>; out.with = others;
    const at = [...this.paid.keys()].sort((a, b) => a - b); let k = -1;
    /* `gap`: the hours the last settled rate is for; where only its time is known (a live one), the hours since the settlement before it, 8 at most. Read from the times alone,
       a settlement missing in Binance's file halved the yearly rate after it (audit-5, F14) */
    out.gap = new Array(n).fill(null);
    /* `due`: the hours of the settlement still to come, which the running rate at the candle's end is for. A contract that goes from every 8 hours to every 4 pays half as much each time and
       the same a year (B3-3: RAY's running rate of a year read 5.5 % for 10.95 % in the hours before). Not known yet: those of the last one */
    out.due = new Array(n).fill(null);
    out.paid = starts.map((t, i) => {
      const end = fold ? starts[i + 1] ?? until : t + this.step;
      while (k + 1 < at.length && at[k + 1] < end) k++;
      const hours = (j: number) => this.covers.get(at[j]) ?? (j > 0 ? Math.min(8, (at[j] - at[j - 1]) / 3600) : null);
      if (k >= 0) out.gap[i] = hours(k); out.due[i] = k + 1 < at.length ? hours(k + 1) ?? out.gap[i] : out.gap[i];
      return k < 0 || t - at[k] > DAY || !on[i] ? null : this.paid.get(at[k])!;
    });
    return out;
  }
  /** markets that do not trade in every short candle: one that is missing had no trade. Of an hour or longer a missing one is a hole for every market */
  quiet() { const q = this.told && this.step < 3600; return { futures: q && !this.every.futures, spot: q && !this.every.spot } }
  /** the account ratio of the rows before `start`, oldest first: what an average needs before the chart's first candle */
  ratiosBefore(start: number): Col { const k = COLUMNS.indexOf('ls'); return [...this.rows.keys()].filter(t => t < start).sort((a, b) => a - b).map(t => this.rows.get(t)![k]) }
  /** the rows that open in [from, to), oldest first, by the names of their columns */
  between(from: number, to: number): (Record<Name, number | null> & { t: number })[] {
    const out: (Record<Name, number | null> & { t: number })[] = [];
    for (const t of this.times()) if (t >= from && t < to) out.push(named(t, this.rows.get(t)!));
    return out;
  }
  /** the first row there is */
  begins(): number { return this.times()[0] ?? Infinity }
  /** when the rows open, oldest first: put in order again only when there is another one */
  private times(): number[] { if (this.inOrder?.length !== this.rows.size) this.inOrder = [...this.rows.keys()].sort((a, b) => a - b); return this.inOrder! }
  private inOrder: number[] | null = null;
  newest(): number { return Math.max(0, ...this.live.keys()) }
  /** since when a reading does not come any more though the candles do (the end of the last candle that has it); null: it comes */
  quietSince(): { oi: number | null; ls: number | null } {
    const newest = this.newest(), of = (k: number) => { const at = Math.max(-1, ...[...this.live].filter(([, r]) => r[k] !== null).map(([t]) => t)); return at >= 0 && newest - at > OLD_STEPS * STEP ? at + STEP : null };
    return { oi:of(OI), ls:of(LS) };
  }
  /** whether the top traders of a day whose rows are there are still to come: Binance's file brings them, never the live candles */
  topsMissing(from: number): boolean { let any = false; for (const [t, r] of this.rows) if (t >= from && t < from + DAY) { if (r[TOP] !== null) return false; any = true } return any }
}

/** the columns on the chart's candles, the length of a candle in seconds, and the account ratio before the first one */
/** `paid` the last settled rate, `gap` the hours it is for, `due` the hours of the settlement to come, `with` the rows without a price candle that are counted with this one */
type More = 'paid' | 'gap' | 'due' | 'with';
export type Figures = Record<Name | More, Col> & { step: number; lsBefore: Col; quiet: { futures: boolean; spot: boolean } };
