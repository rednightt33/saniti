/* EXEC-BACKTEST-REVAMP P6.1: a small deterministic market for the look-ahead gate (no database, CI-safe). Weekday
   sessions with gaps (a suspension), a random walk with regimes, volume; broker rows on the Regular board with Nego and
   Cash crossings, both investor types, a broker that appears late and one that stops, and transaction counts. Sizes stay
   small (Agent 6: the gate's run time grows with the fixture). Pure functions of their seeds. */
import type { Bars } from '../../../edge-bff/terminal/src/calc/indicators.ts';

export const rng = (seed: number) => { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296 } };

/** `n` weekday sessions from `start`. */
export function sessions(start: string, n: number): string[] {
  const out: string[] = [], d = new Date(`${start}T00:00:00Z`);
  while (out.length < n) {
    const wd = d.getUTCDay();
    if (wd !== 0 && wd !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

export interface Ticker { ticker: string; dates: string[]; bars: Bars & { T: string[] } }

/** A price series on `dates`: a walk whose drift changes every 80 sessions; volume null for an index. */
export function ticker(name: string, seed: number, dates: string[], index = false): Ticker {
  const r = rng(seed), O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [], V: (number | null)[] = [];
  let c = 1000 + Math.floor(r() * 4000), drift = 0;
  for (let i = 0; i < dates.length; i++) {
    if (i % 80 === 0) drift = (r() - 0.5) * 0.004;
    const o = Math.max(50, Math.round(c * (1 + (r() - 0.5) * 0.01)));
    c = Math.max(50, Math.round(o * (1 + drift + (r() - 0.5) * 0.04)));
    const h = Math.max(o, c) + Math.round(r() * c * 0.015), l = Math.max(1, Math.min(o, c) - Math.round(r() * c * 0.015));
    O.push(o); H.push(h); L.push(l); C.push(c); V.push(index ? null : Math.round(1e5 + r() * 5e6));
  }
  return { ticker: name, dates, bars: { O, H, L, C, V: V as number[], T: dates } };
}

export interface Row { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number; bf: number; sf: number }

/** Broker rows of a ticker on its own sessions: about 10 brokers a day on Regular, a Nego crossing on about 1 day in
    10 and a Cash one on 1 in 20; broker LATE trades only from session 200, broker GONE stops after session 350.
    Stage C2 (lens 1 F4): sessions with prices and no broker row at all, one in 29 and the newest two (the broker data
    behind the prices), so a value that reads whether the next session has broker data is caught; the rows are drawn
    as before and then dropped on those sessions. */
export function brokerRows(t: Ticker, seed: number): Row[] {
  const r = rng(seed), codes = ['AA', 'BK', 'CC', 'DX', 'EP', 'FS', 'GR', 'HP', 'IF', 'KZ', 'LG', 'MG', 'NI', 'OD', 'PD', 'RX', 'SQ', 'TP', 'XL', 'YP', 'YU', 'ZP'];
  const out: Row[] = [];
  for (let i = 0; i < t.dates.length; i++) {
    const day = codes.filter(() => r() < 0.45);
    if (i >= 200) day.push('LATE');
    if (i <= 350) day.push('GONE');
    const px = t.bars.C[i] as number, bias = Math.sin(i / 37);
    for (const b of day) {
      const inv = r() < 0.35 ? 'Foreign' : 'Domestic', bl = Math.round(r() * 2000 * (1 + bias)), sl = Math.round(r() * 2000 * (1 - bias));
      out.push({ d: t.dates[i], b, i: inv, m: 'Regular', bv: Math.round(bl * 100 * px * (1 + (r() - 0.5) * 0.01)), sv: Math.round(sl * 100 * px * (1 + (r() - 0.5) * 0.01)),
        bl: Math.max(0, bl), sl: Math.max(0, sl), bf: 1 + Math.floor(r() * 40), sf: 1 + Math.floor(r() * 40) });
    }
    for (const [m, p] of [['Nego', 0.1], ['Cash', 0.05]] as const)
      if (r() < p) { const b = codes[Math.floor(r() * codes.length)], lots = Math.round(r() * 5000);
        out.push({ d: t.dates[i], b, i: 'Domestic', m, bv: Math.round(lots * 100 * px * (1 + (r() - 0.5) * 0.06)), sv: 0, bl: lots, sl: 0, bf: 1, sf: 0 }) }
  }
  const gap = new Set(t.dates.filter((_, i) => i % 29 === 13 || i >= t.dates.length - 2));
  return out.filter(x => !gap.has(x.d)).sort((a, b) => a.d < b.d ? -1 : a.d > b.d ? 1 : a.b < b.b ? -1 : a.b > b.b ? 1 : a.i < b.i ? -1 : a.i > b.i ? 1 : a.m < b.m ? -1 : 1);
}

/** The gate's market: IHSG (no volume) and three stocks, one with a suspension (12 sessions missing). */
/** EXEC-TRADE-FLOW-IND: a made-up trade flow session per bar of a ticker (the aggressive buys and sells: Rupiah, lots at
    slightly different average prices on the two sides, trades), every figure drawn from the seed, so each session
    differs and a value that read a later one would change with the cut. */
export interface TradeRow { d: string; bv: number; sv: number; bl: number; sl: number; bf: number | null; sf: number | null }
export function tradeRows(t: Ticker, seed: number): TradeRow[] {
  const r = rng(seed);
  // the holes of the published data (ERRORS M1418, A2-F4): a start after the prices', sessions without a row, sides without a count
  return t.dates.map((d, k) => {
    const price = Number(t.bars.C[k]) || 1000, bl = Math.round(500 + 4500 * r()), sl = Math.round(500 + 4500 * r());
    return { d, bl, sl, bv: Math.round(bl * 100 * price * (1 + 0.004 * r())), sv: Math.round(sl * 100 * price * (1 - 0.004 * r())), bf: k % 41 === 7 ? null : Math.round(20 + 400 * r()), sf: k % 53 === 9 ? null : Math.round(20 + 400 * r()) };
  }).filter((_, k) => k >= 25 && k % 67 !== 31);
}
export function market() {
  const N = 560, ALL = sessions('2018-01-02', N), skip = new Set(Array.from({ length: 12 }, (_, k) => 300 + k));
  const ihsg = ticker('IHSG', 11, ALL, true);
  const stocks = [ticker('AAAA', 21, ALL), ticker('BBBB', 22, ALL), ticker('SUSP', 23, ALL.filter((_, k) => !skip.has(k)))];
  return { ihsg, stocks, rows: Object.fromEntries(stocks.map((t, k) => [t.ticker, brokerRows(t, 31 + k)])) as Record<string, Row[]> };
}

/** The first `n` sessions of a ticker (the data cut at its session n-1). */
export function head(t: Ticker, n: number): Ticker {
  const k = Math.min(n, t.dates.length), cut = <T,>(a: ArrayLike<T>) => Array.from(a).slice(0, k);
  return { ticker: t.ticker, dates: t.dates.slice(0, k), bars: { O: cut(t.bars.O), H: cut(t.bars.H), L: cut(t.bars.L), C: cut(t.bars.C), V: cut(t.bars.V), T: t.dates.slice(0, k) } as Ticker['bars'] };
}

/** Fixture rows as the published broker columns (datafile.ts brokerColumns' shape; the fixture's Cash board is the files'
    Tunai), for the engine-level cases of the gate. */
export function brokerColumns(rows: readonly Row[]): import('../../../edge-bff/backtest/src/core/datafile.ts').BrokerColumns {
  const dates: string[] = [], brokers: string[] = [], at = new Map<string, number>(), inv = ['Foreign', 'Domestic'], brd = ['Regular', 'Nego', 'Tunai'];
  const D: number[] = [], B: number[] = [], I: number[] = [], Mm: number[] = [], V: number[][] = [[], [], [], [], [], []];
  for (const r of rows) {
    if (dates[dates.length - 1] !== r.d) dates.push(r.d);
    if (!at.has(r.b)) { at.set(r.b, brokers.length); brokers.push(r.b) }
    D.push(dates.length - 1); B.push(at.get(r.b)!); I.push(inv.indexOf(r.i)); Mm.push(brd.indexOf(r.m === 'Cash' ? 'Tunai' : r.m));
    [r.bv, r.sv, r.bl, r.sl, r.bf, r.sf].forEach((x, k) => V[k].push(x));
  }
  const f = (a: number[]) => Float64Array.from(a);
  return { rows: D.length, dates, brokers, investor_types: inv, boards: brd, D: Int32Array.from(D), B: Int32Array.from(B), I: Uint8Array.from(I), M: Uint8Array.from(Mm),
    BV: f(V[0]), SV: f(V[1]), BL: f(V[2]), SL: f(V[3]), BF: f(V[4]), SF: f(V[5]) };
}

/* EXEC-MULTI-TIMEFRAME F2 (user go 2026-12-07): the gate's intraday market. Each session has eight 1h bars opening
   09:00 to 16:00 on the exchange's clock (no break, so a 4h bar ends where its last 1h bar does); the 4h bars (09:00
   and 13:00) and the daily bars are the 1h bars aggregated as the publisher's files hold them (open of the first,
   highest high, lowest low, close of the last, summed volume), and the broker rows are drawn on the daily sessions.
   IHSG and three stocks; SUSP misses five sessions. */
export interface IntradayTicker { ticker: string; h1: Ticker; h4: Ticker; daily: Ticker }
const HOURS = ['09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00'];
function aggregate(name: string, src: Ticker, key: (k: string) => string): Ticker {
  const keys: string[] = [], O: number[] = [], H: number[] = [], L: number[] = [], C: number[] = [], V: (number | null)[] = [];
  src.dates.forEach((k, i) => {
    const g = key(k), last = keys.length - 1, v = src.bars.V[i] as number | null;
    if (keys[last] !== g) { keys.push(g); O.push(src.bars.O[i] as number); H.push(src.bars.H[i] as number); L.push(src.bars.L[i] as number); C.push(src.bars.C[i] as number); V.push(v); return }
    H[last] = Math.max(H[last], src.bars.H[i] as number); L[last] = Math.min(L[last], src.bars.L[i] as number); C[last] = src.bars.C[i] as number;
    V[last] = v === null || V[last] === null ? null : (V[last] as number) + v;
  });
  return { ticker: name, dates: keys, bars: { O, H, L, C, V: V as number[], T: keys } };
}
export function intradayTicker(name: string, seed: number, days: string[], index = false): IntradayTicker {
  const keys = days.flatMap(d => HOURS.map(h => `${d}T${h}`));
  const h1 = { ...ticker(name, seed, keys, index), ticker: name };
  return { ticker: name, h1,
    h4: aggregate(name, h1, k => `${k.slice(0, 11)}${k.slice(11) < '13:00' ? '09:00' : '13:00'}`),
    daily: aggregate(name, h1, k => k.slice(0, 10)) };
}
export function intradayMarket() {
  const N = 120, ALL = sessions('2018-01-02', N), skip = new Set([40, 41, 42, 43, 44]);
  const ihsg = intradayTicker('IHSG', 41, ALL, true);
  const stocks = [intradayTicker('AAAA', 51, ALL), intradayTicker('BBBB', 52, ALL), intradayTicker('SUSP', 53, ALL.filter((_, k) => !skip.has(k)))];
  return { days: ALL, ihsg, stocks, rows: Object.fromEntries(stocks.map((t, k) => [t.ticker, brokerRows(t.daily, 61 + k)])) as Record<string, Row[]> };
}
/** The bars of a series known by `at` (a key): the bars whose last 1h bar is at or before it (a forming bar is not
    published: its file holds completed bars only). `last1h` maps each bar to the key of its last 1h bar. */
export function knownBy(t: Ticker, at: string, last1h: (k: string) => string): Ticker {
  return head(t, t.dates.filter(k => last1h(k) <= at).length);
}
