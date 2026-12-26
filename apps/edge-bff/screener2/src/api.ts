/* What the page asks of its server, and nothing else (apps/screener-table/CONTRACT.md): live.ts sends it through edge-bff, the mockup's
   dummy.ts (verification/screener/new_screener) answers it on invented data. The browser receives the stocks that pass and those one
   condition short, never the whole table. */
export type Opt = { t: string; s: Record<string, any>; b?: 1; u?: string };
export type Param = { k: string; l: string; d: number; /** how far back the indicator looks: it stands with the value (page.ts `lens`) */ len?: 1; o: Opt[] };
export type Filter = { k: string; kind: 'number' | 'line' | 'signal'; l: string; u?: string; ch?: boolean; x?: boolean; v?: number; op?: string; a?: string; b?: string; two?: 1; st?: 1; pick?: { v: string; t: string }[]; o: Record<string, string> };
export type Ind = { id: string; h: string; n: string; s: string; y: string[]; g: string; sub: string; desc: string; /** how to read it, in a hint */ how?: string; d: string; p: Param[]; f: Filter[]; fix: string; beta?: 1 };
/** one condition. op: number gt lt bt no xu xd, line ab be xu xd, signal in. n: within the last n days. sh: 0 the value, 5 or 10 its change */
export type Cond = { id: string; i: string; f: string; op: string; v: number | null; v2: number | null; n: number; p: Record<string, number>; sh: 0 | 5 | 10; br: string; two: number; pick: string; /** 'daily', or the shorter candles it reads */ tf: string; on: boolean; /** a signal looked for today only (the page's own; the server reads n) */ td?: boolean };
export type Uni = { idx: string[]; sec: string[]; ind: string[]; grp: string[]; cap: [number | null, number | null]; adv: number | null; price: number | null; stale: boolean; brk: boolean; radar: Record<string, string>; liquid: boolean };
export type Stock = { t: string; name: string; sector: string; industry: string; last: number; chg: number | null; adv: number | null; cap: number | null; /** the change over 5 days and over the days of `line`, %; today's volume over that of the 20 days before; the newest closes as a line (line.ts) */ d5?: number | null; d30?: number | null; vol?: number | null; line?: string; note: string };
export type Cell = { ok: boolean; v: number | null; ago: number | null; na?: 1 };
export type Row = Stock & { met: number; near: boolean; cells: Record<string, Cell>; radar: Record<string, boolean> };
export type Ask = { logic: 'all' | 'any' | 'some'; need: number; conds: Cond[]; uni: Uni };
export type Answer = { rows: Row[]; match: number; near: number; eligible: number; total: number; pass: Record<string, number>; need: number; /** the table it was answered from */ table?: string };
export type Meta = { /** the table and the catalog these are of */ table?: string; catalog?: string; /** the timeframes there are figures of, the day first, and what is kept of the shorter ones */ timeframes: string[]; frames: Record<string, { through: string; per_year: number; window: number }>; /** the indicators read by the day only, with the reason */ day_only: Record<string, string>; price: string; broker: string; trade: string; published: string; total: number; idx: [string, number][]; grp: [string, number][]; sec: [string, number][]; ind: [string, number][]; brokers: { code: string; name: string; cls: string | null }[]; stale: number; brk: number; radar: Record<string, Record<string, number>> };
/** a failure in words for the person, with what to do; any other error is told as a lost connection */
/** `code`, `after`: the server's own word for it and the seconds it asks to wait (a service still preparing its figures, shared/warming.ts) */
export class Said extends Error { code?: string; after?: number | null; constructor(m: string, code?: string, after?: number | null) { super(m); this.code = code; this.after = after } }
/** `u`: the filters a ready-made screen brings with it, over the page's own */
export type Pre = { id: string; n: string; cat: string; why: string; u?: Partial<Uni>; c: any[] };
export type Catalog = { id?: string; timeframes: string[]; indicators: Ind[]; presets: Pre[]; radar: { id: string; n: string; why: string; lv: [string, string][] }[]; missing: [string, string][] };
/** What of EDGE stands around the page: the account's watchlist, the Terminal, the companies' logos. The mockup has none of it. */
export interface Edge { watched(): Promise<string[]>; watch(tickers: string[], on: boolean): Promise<void>; terminal(ticker: string): void; logos(): Promise<Record<string, string>>; logoSrc(ticker: string, version: string): string }
export interface Api { meta(liquid: boolean): Promise<Meta>; screen(a: Ask): Promise<Answer>; /** how many stocks pass each of these screens (the presets, the saved screens), in one question */ counts(xs: Ask[]): Promise<number[]>; why(t: string, a: Ask): Promise<Row | null>; find(q: string): Promise<[string, string][]> }
