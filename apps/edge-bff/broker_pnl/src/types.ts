/* EXEC-BROKER-PNL P5: the shapes the page reads (verification/broker_pnl/CONTRACT.md sections 3 and 5): the publisher's
   files of the family broker_pnl (columnar: `columns` + `rows`), terminal-api's aggregate and custom answers relayed by
   edge-bff, and edge-bff's answer for one stock (app/broker_pnl.py: price, Regular-board broker rows, broker basis). */
export type N = number | null;
export interface FileEntry { sha256: string; bytes: number; rows: number; as_of: string | null }
export interface PageIndex { finished_at: string | null; files: Record<string, FileEntry> }
/** CONTRACT.md section 3: one array per row, in the order of `columns` */
export interface Columnar { columns: string[]; rows: unknown[][] }
export interface MetaPeriod { key: string; from: string; sessions: number }
export interface MetaStock { t: string; name: string | null; sector: string | null; industry: string | null }
export interface Meta {
  schema_version: number;
  as_of: string;                         // the newest broker date (the periods' last session, UD121)
  /** the newest final daily close of a publication before UD129 (2026-12-06); since then the returns file's */
  prices_through?: string | null;
  periods: MetaPeriod[];                 // 20D, 1M, 3M, 6M, YTD
  sessions: string[];                    // the trading dates from 2025-01-02 to as_of
  stocks: MetaStock[];
  brokers: string[];                     // broker codes
  /** UD162: each broker's name and class (IDX_Broker_Profile), in the order of `brokers`; absent in a publication before
      it (the picker then lists codes only, without the class chips) */
  broker_profile?: { name: (string | null)[]; cls: (string | null)[] } | null;
  /** UD165 b: per period key the broker-sides with a row in that period's sides file ("AK-D"); absent before it. The page
      reads it no more since UD188 (the greyed switches undone; M.activeSides reads the rows themselves) */
  period_sides?: Record<string, string[]> | null;
  notes?: string[] | string | null;
  /** the index lists (the user 2026-12-06: "filter ... by index"; publisher broker_pnl.py from the Terminal's stock lists):
      {as_of, columns: [code, name, as_of, tickers], rows}, each list's members among `stocks`; null or absent in a
      publication before it, or when the lists could not be read */
  lists?: ({ as_of: string | null } & Columnar) | null;
  /** the publisher's broker-basis decisions ({columns: [t, ex, type, factor, status, decided], rows}): the page names the
      stocks whose basis is pending or unresolved (check C1207-G04; model.ts openBasis) */
  basis?: Columnar | null;
}
/** broker_pnl-stocks-<period>: per stock, for every (investor_key all|D|F, show_key all|uw|pf) */
export interface StocksFile extends Columnar { schema_version?: number; as_of?: string; period?: string; from?: string }
/** broker_pnl-returns (UD129, CONTRACT.md section 3): per common stock its price return over each horizon, ending at the
    newest price date (not the broker date). The horizons are the publisher's (broker_pnl.py RETURNS): the page derives
    its columns, their labels and their count from `horizons` only */
export interface ReturnHorizon { key: string; sessions: number | null; from: string | null; column: string }
export interface ReturnsFile extends Columnar {
  schema_version?: number; as_of?: string;
  prices_through: string | null;         // the newest final daily close of the market: the date the returns end on
  broker_through?: string | null;        // the broker date the other figures end on
  horizons: ReturnHorizon[];
  notes?: string[] | null;
}
/** broker_pnl-sides-<period>: per broker-side (the Position table without daily_net_value) */
export interface SidesFile extends Columnar { schema_version?: number; as_of?: string; period?: string; from?: string }
/** POST /api/v1/broker_pnl/aggregate: the per-stock figures of one filter (the stocks file's columns) */
export interface AggregateAnswer extends Columnar { as_of?: string; period?: string }
/** POST /api/v1/broker_pnl_lab/custom: every broker-side of every stock over [from, to] (Position columns with
    daily_net_value, one value per session), and per stock its closes and traded value per session (`stocks`) */
export interface CustomAnswer extends Columnar { from: string; to: string; sessions: string[]; stocks?: Columnar | null }
export interface AggregateAsk { period: string; investor: string; show: string; brokers: string[]; behaviour: string }
/** GET /api/v1/broker_pnl/stock/<TICKER> (app/broker_pnl.py) */
export interface StockBundle {
  ticker: string;
  site: 'beta' | 'live';
  from: string;
  through: { price: string | null; broker: string | null };
  price: { columns: string[]; d: string[]; o: N[]; h: N[]; l: N[]; c: number[] };
  broker: { columns: string[]; d: string[]; b: string[]; i: ('D' | 'F')[]; bv: number[]; sv: number[]; bl: number[]; sl: number[] };
  basis: ({ columns: string[]; ex: string[]; type: string[]; factor: number[]; status: string[] } & Record<string, unknown[]>) | null;
  basis_locked?: boolean;
}
/** GET /api/v1/broker_pnl/criteria (app/broker_pnl.py, catalog/broker_pnl_criteria.json): the Accumulation criteria the
    principal holds, in file order; a criterion held back carries its stage as `release` */
/** `reads_group_net`: the figure reads the group's own buying and selling, about 0 with every broker-side in the group
    (UD152: a criterion naming one is off there, model.ts accOff) */
export interface Figure { id: string; unit: 'share' | 'number' | 'count'; means: string; reads_group_net?: boolean }
export interface Cond { figure: string; op: '>=' | '>' | '<=' | '<'; param?: string; value?: number }
export interface Criterion { id: string; label: string; tip: string; params: Record<string, number>; logic: 'all' | 'any'; when: Cond[]; why: string; release?: 'lab' | 'preview' }
export interface CriteriaAnswer { figures: Figure[]; criteria: Criterion[] }
export interface PnlApi {
  index(): Promise<PageIndex>;
  /** the Accumulation criteria (the page builds the buttons, their tooltips and the row test from this answer only) */
  criteria(): Promise<CriteriaAnswer>;
  file<T>(name: string, sha: string): Promise<T>;
  aggregate(ask: AggregateAsk, signal?: AbortSignal): Promise<AggregateAnswer>;
  stock(ticker: string): Promise<StockBundle>;
  custom(from: string, to: string): Promise<CustomAnswer>;
  /** whether the session holds a capability (broker_pnl_lab.custom: the main page's Custom periods, the beta's only) */
  can(capability: string): Promise<boolean>;
  /** open another page of EDGE through the shell (Open in Terminal) */
  nav(route: string, ticker?: string): void;
  /** the Terminal's issuer logos (ticker -> version), {} when they cannot be read (shared/issuer-logos.ts) */
  logos?(): Promise<Record<string, string>>;
  /** the image URL of a ticker's logo at a version (on this origin) */
  logoSrc?(ticker: string, version: string): string;
}
