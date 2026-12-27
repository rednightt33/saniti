/* EXEC-CHART-PATTERNS F3: the shapes the page reads, as verification/pattern_scan/CONTRACT.md section 2 writes them (the
   pattern-worker's answers, stored and answered by edge-bff's /api/pattern-scan/v1 routes, section 3). The page computes no
   pattern. */
/** PS-R3 (CP63, the user 2026-12-18: "15"): 15m beside 1h, 4h and 1D */
import type { CandlePack } from '../../shared/candle-pack.ts';

export type Tf = '1D' | '4h' | '1h' | '15m';
export type Profile = 'strict' | 'loose';
export type Stage = 'forming' | 'awaiting' | 'confirmed' | 'reached' | 'failed' | 'expired';
export type Dir = 1 | -1;
/** CP83: reached; failed or expired after the breakout; not broken out when it ended before it (CONTRACT.md `end_kind`) */
export type EndKind = 'reached' | 'failed' | 'expired' | 'no_breakout';

export interface Anchor { role: string; t: string; price: number; kind: 'H' | 'L'; provisional: boolean }
export interface Line { role: string; a: { t: string; price: number }; b: { t: string; price: number } }

/** one pattern (the engine's first of each group) */
export interface Row {
  ticker: string; name: string | null; sector: string | null; tf: Tf; id: string;
  type: string; dir: Dir; stage: Stage;
  textbook: boolean; lower_tf: boolean; box_bars: number | null; vol_ratio: number | null;
  t_start: string | null; t_seen: string | null; t_complete: string | null; t_confirmed: string | null; t_outcome: string | null;
  close: number; breakout: number; target: number | null; invalidation: number | null; height: number;
  /** CP83: how a closed pattern ended and why, in plain words (null while active; absent from a row of an older worker) */
  end_kind?: EndKind | null; end_reason?: string | null;
  to_breakout: number | null; to_target: number | null; progress: number | null; rr: number | null; age_bars: number;
  anchors: Anchor[]; lines: Line[];
  value20: number | null; rvol: number | null;
}
/** a timeframe's facts; data_version and finished_at (CP56): the data the scan read and when it ended */
export interface TfFacts { as_of: string; stocks: number; scanned: number; skipped: { reason: string; count: number }[]; data_version?: string; finished_at?: string | null }
export interface Result {
  profile: Profile; engine: string; published_at: string;
  timeframes: Partial<Record<Tf, TfFacts>>;
  patterns: Row[];
}
/** GET /stored (CP56, PS-R12): the stored result and the timeframes asked whose stored scan is not of the newest data
    (edge-bff's `fresh` false) or has none: a Screen would bring them up to date */
export interface Stored { result: Result; stale: Tf[] }
/** POST /scan and GET /scan/{key}: done with its result, or running with the share of the stocks scanned */
export type ScanAnswer = { state: 'done'; key: string; result: Result } | { state: 'running'; key: string; progress: number; timeframes?: Shares };
/** CP246: each timeframe's share of its stocks scanned, 0 to 1 (1: finished and stored); the server's 202 names them */
export type Shares = Partial<Record<Tf, number>>;
/** the chart's bars of one stock (api.ts barsOf, from the stock's published files, CP70 B): about one year (or, for a pattern
    that starts at `from`, as far back as its first view needs, D5, api.ts windowRows), the newest
    last (1D a date; 4h, 1h, 15m "YYYY-MM-DD HH:MM" WIB, the bar's open time) */
export interface Bars { ticker: string; tf: Tf; t: string[]; o: number[]; h: number[]; l: number[]; c: number[]; v: (number | null)[];
  /** the bars the data holds of this timeframe (the chart draws the newest window of them, CHART_BARS) */
  held?: number }

/** GET /candles: the packs by timeframe, and the data version of the scan they are of (a timeframe's TfFacts.data_version) */
export interface KeptCandles { versions?: Partial<Record<Tf, string>>; candles: Partial<Record<Tf, Record<string, CandlePack>>> }

export interface PatternScanApi {
  scan(timeframes: Tf[], profile: Profile): Promise<ScanAnswer>;
  /** CP56: the stored results of these timeframes as they are (the scheduled scans' at 11:00, 15:00 and 20:30 WIB, or an earlier
      screen's), null when none is stored; the page shows them when it opens and screens only on the Screen button or Alt+S
      (PS-R12) */
  stored(timeframes: Tf[], profile: Profile): Promise<Stored | null>;
  poll(key: string): Promise<ScanAnswer>;
  bars(ticker: string, tf: Tf, from?: string | null): Promise<Bars>;
  /** CP241: the candles kept since the scan of the stocks asked by timeframe (ahead.ts), those that have them */
  candles(profile: Profile, asked: Partial<Record<Tf, string[]>>): Promise<KeptCandles>;
  /** the Terminal's issuer logo list (ticker -> version); {} when it cannot be read (monograms) */
  logos(): Promise<Record<string, string>>;
  logoSrc(ticker: string, version: string): string;
  /** opens another page of the shell (the Terminal on a ticker) */
  nav(route: string, ticker?: string): void;
}
