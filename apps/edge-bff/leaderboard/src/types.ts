/* EXEC-LEADERBOARD: the page's own shapes. The published files and the worker's answers arrive in their wire shapes
   (verification/leaderboard/CONTRACT.md) and are read into these by src/data.ts only (one module touches field names, so
   a rename at merge touches one file). Every amount is rupiah, every percentage in points, a missing value null (never
   0). Every flow figure is the Regular board over broker dates ending at the broker date (CONTRACT.md 4.1). */
export type Inv = 'all' | 'F' | 'D';
/** the four broker classes of IDX_Broker_Profile (EXEC-LEADERBOARD decision 5) */
export type Cls = 'all' | 'inst' | 'ret' | 'mixed' | 'niche';
export type Num = number | null;

/** one stock of leaderboard-day at the broker date (CONTRACT.md section 2) */
export interface Stock extends BrokerFigs, ClassFigs {
  t: string; name: string; sector: string; industry: string | null;
  /** close and returns over 1, 5, 20 price sessions ending on the broker date (decision 2, D-01) */
  close: Num; r1: Num; r5: Num; r20: Num;
  /** the 20-session average value traded at the broker date (Rp) */
  size: Num;
  /** the value traded over 1, 5, 10, 20 broker dates (Rp) */
  v1: Num; v5: Num; v10: Num; v20: Num;
  /** foreign-client net over 1, 5, 20 broker dates, and its net ÷ value over 5 and 20 (%) */
  fn1: Num; fn5: Num; fn20: Num; fnv5: Num; fnv20: Num;
  /** foreign and domestic gross buy and sell over 1 and 5 broker dates */
  fb1: Num; fs1: Num; fb5: Num; fs5: Num; db1: Num; ds1: Num; db5: Num; ds5: Num;
  /** the 5-session z and percentiles (foreign; domestic percentile), the comparators used */
  z5: Num; p5: Num; dp5: Num; z5n: Num;
}
/** the figures of f3, f5 and f6 per window, counted on the trades of every investor and broker (leaderboard-day), of one
    client investor type (leaderboard-investor) or of a broker group (the worker's answers) */
export interface BrokerFigs {
  /** the top-3 score per window and its brokers */
  tb: Record<'1' | '5' | '10', Num>;
  top3: Record<'1' | '5' | '10', { b: string[]; s: string[] }>;
  /** buyers k and CR3 per window */
  conc: Record<'1' | '5' | '20', { k: Num; cr3: Num }>;
}
export interface ClassFigs {
  /** institution − retail score, the top institutional broker and its share, per window */
  ir: Record<'5' | '20', Num>;
  inst: Record<'5' | '20', { t: string | null; share: Num }>;
}
/** leaderboard-investor (CONTRACT.md 2.1): those figures for the foreign and the domestic clients' trades alone */
export type InvestorFigs = Record<'F' | 'D', Map<string, BrokerFigs & ClassFigs>>;
export interface IndexList { code: string; name: string; members: string[] }
export interface Base {
  /** the newest broker date and the newest price date (the header's two pills) */
  brokerDate: string; pricesThrough: string;
  /** the 20 newest broker dates and each window's own dates (leaderboard-day) */
  sessions: string[];
  stocks: Stock[]; byT: Map<string, number>;
  sectors: string[];
  lists: IndexList[]; listsAsOf: string | null;
  /** the market's Regular flow per broker date (IHSG, overview-series): foreign buy, foreign sell, value traded */
  flow: { dates: string[]; buy: Num[]; sell: Num[]; turnover: Num[] };
  /** IHSG closes per price date */
  ihsg: { dates: string[]; close: Num[] };
  brokers: Brokers | null;
  notes: string[];
}
/** a series per stock on a list of dates (oldest first) */
export interface Series { dates: string[]; byT: Map<string, Num[]> }

export interface Brokers { code: string[]; name: (string | null)[]; type: ('F' | 'D' | null)[]; cls: Cls[] }

/** one side's broker on a non-regular row: its code, its client investor type, its value */
export interface Side { b: string; f: 'F' | 'D' | null; v: Num }
/** one non-regular row: one stock, one day, one board (EXEC-LEADERBOARD decision 3, CONTRACT.md section 3) */
export interface NRRow {
  d: string; t: string; board: 'nego' | 'cash'; v: number;
  /** the board's average price, that day's close and the premium against it (%) */
  px: Num; close: Num; prem: Num;
  /** foreign-client gross buy and sell on this board (Rp) */
  fb: Num; fs: Num;
  buyers: Side[]; sellers: Side[];
  /** under a broker pick or a class: the picked brokers' part of the row (model.ts nrOwn); absent: the row is every broker's */
  own?: { v: number; fb: number; fs: number };
  /** one buy and one sell transaction: the row is exactly one crossing (null: no transaction counts) */
  single: boolean | null;
}
export interface NonReg {
  sessions: string[]; rows: NRRow[]; notes: string[];
  /** the first date `rows` hold: leaderboard-nonreg-recent's newest 60 broker dates, the full file's first session */
  from: string;
  /** leaderboard-nonreg-recent's series over every date of `sessions` (CONTRACT.md 3.1): the market's value per board and
      session (b1) and each stock's (b3); null in the full file, whose rows give them */
  market: { nego: number[]; cash: number[] } | null;
  daily: { nego: Map<string, number[]>; cash: Map<string, number[]> } | null;
}

/** one broker group's figures from the worker (CONTRACT.md 5.1) */
export interface GroupStock { n1: Num; n5: Num; n20: Num; b1: Num; s1: Num; b5: Num; s5: Num; nv5: Num; nv20: Num; z5: Num; p5: Num;
  /** f3 and f5 of the group's brokers ("Follow toolbar"); null in an answer without them (a worker before 2026-12-27) */
  figs: BrokerFigs | null }
export interface Group {
  key: string; asOf: string | null;
  market: { dates: string[]; net: Num[]; buy: Num[]; sell: Num[]; turnover: Num[]; share: Num[] };
  stocks: Map<string, GroupStock>;
  daily: Series | null;
}
/** the worker's exact figures over a Custom range (CONTRACT.md 5.2) */
export interface CustomFig {
  value: Num; fb: Num; fs: Num; db: Num; ds: Num; fn: Num; tb: Num; top3b: string[]; top3s: string[]; k: Num; cr3: Num;
  ir: Num; instTop: string | null; instShare: Num; gb: Num; gs: Num; gn: Num;
  /** the range's f3, f5 and f6 on the group's trades alone; null without a group (or in an older worker's answer) */
  g: RangeFigs | null;
}
/** f3, f5 and f6 of one stock over one window */
export interface RangeFigs { tb: Num; top3b: string[]; top3s: string[]; k: Num; cr3: Num; ir: Num; instTop: string | null; instShare: Num }
export interface Custom { from: string; to: string; sessions: number; byT: Map<string, CustomFig> }

/** what a part of the page waits for, in words (decision 7: never a made-up figure) */
export type Wait = { wait: string };
export const isWait = (x: unknown): x is Wait => !!x && typeof x === 'object' && 'wait' in (x as object);
