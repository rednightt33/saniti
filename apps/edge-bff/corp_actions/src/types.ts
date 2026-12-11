/* EXEC-CORP-ACTION F5: the corp_actions-events file as the publisher writes it (apps/terminal-publisher/corp_actions.py,
   CORP_ACTION_FORMULAS.md). One array per column, row i of every array is one corporate action (newest annotation date
   first); dates are ISO strings, numbers or null. Its two parts (corp_actions-recent, corp_actions-older) have the same
   shape; the older one carries only `schema`, `part` and the columns. */
export type N = number | null;
export type S = string | null;
export interface FileEntry { sha256: string; bytes: number; rows: number; as_of: string | null }
export interface CorpIndex { finished_at: string | null; files: Record<string, FileEntry> }
/** ERRORS M653 item 5: what a part of the file holds. `from` the first annotation date of the recent part (the older part
    holds the rows before it), `set` the whole document's digest (the two parts of one publication name the same),
    `rows` the part's rows, `older_rows` (recent part) the rows the older part holds */
export interface CorpPart { of: 'recent' | 'older'; from: string; set: string; rows: number; older_rows?: number }
export interface CorpDoc {
  schema: number;
  /** absent in the whole file (corp_actions-events) */
  part?: CorpPart;
  events_loaded: S;                      // the newest source_fetched_at of the events (a date)
  prices_through: S;                     // the newest final daily close of the market
  round: { started: S; finished: S } | null;   // the latest Stockbit round that added corporate actions
  /** the latest committed Stockbit round, whether or not it added events (the "Events to" pill; ca-check1 B-1); absent in
      files before it */
  loaded_round?: { started: S; finished: S } | null;
  /** ticker -> [date, close]: the latest final daily close of every stock of EDGE's list (the History header; ca-check1
      I-4); absent in files before it */
  closes?: Record<string, [string, number]>;
  types: string[];                       // the event types present in the data
  statuses: Record<string, number>;      // "<TYPE>.<day|last>.<status>": how many figures each status holds
  stocks: Record<string, [S, S]>;        // ticker -> [company name, sector] (EDGE's stock list)
  outside: string[];                     // tickers with events that are not in EDGE's stock list
  columns: string[];
  means: Record<string, string>;
  t: string[]; type: string[]; ins: S[]; d: string[]; role: S[];
  cum: S[]; ex: S[]; rec: S[]; pay: S[]; st: S[]; en: S[];
  amt: N[]; cur: S[]; ro: N[]; rn: N[]; ef: S[]; ee: S[]; pct: N[]; sh: N[]; time: S[]; venue: S[];
  new: (0 | 1 | null)[];
  day_d: S[]; day_c: N[]; day_v: N[]; day_s: S[];
  last_d: S[]; last_c: N[]; last_v: N[]; last_s: S[];
  bonus: N[];
}
export interface CorpApi {
  index(): Promise<CorpIndex>;
  /** the file by its sha256, or the current one when none is given */
  file<T>(name: string, sha?: string): Promise<T>;
  /** the Terminal's issuer logos (ticker -> version), {} when they cannot be read */
  logos?(): Promise<Record<string, string>>;
  logoSrc?(ticker: string, version: string): string;
}
