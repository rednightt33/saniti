/* What the page asks of its server, and nothing else (the contract of the plan, EXEC.md EXEC-SCREENER-SIMPLE). In this
   mockup dummy.ts answers on invented data; the real page sends the same questions over HTTP. The browser receives the
   stocks that pass and those one condition short, never the whole table. */
export type Opt = { t: string; s: Record<string, any>; b?: 1; u?: string };
export type Param = { k: string; l: string; d: number; o: Opt[] };
export type Filter = { k: string; kind: 'number' | 'line' | 'signal'; l: string; u?: string; ch?: boolean; x?: boolean; v?: number; op?: string; a?: string; b?: string; two?: 1; st?: 1; pick?: { v: string; t: string }[]; o: Record<string, string> };
export type Ind = { id: string; h: string; n: string; s: string; y: string[]; g: string; sub: string; desc: string; /** how to read it, in a hint */ how?: string; d: string; p: Param[]; f: Filter[]; fix: string; beta?: 1 };
/** one condition. op: number gt lt bt no xu xd, line ab be xu xd, signal in. n: within the last n days. sh: 0 the value, 5 or 10 its change */
export type Cond = { id: string; i: string; f: string; op: string; v: number | null; v2: number | null; n: number; p: Record<string, number>; sh: 0 | 5 | 10; br: string; two: number; pick: string; /** 'daily', or the shorter candles it reads */ tf: string; on: boolean; /** a signal looked for today only (the page's own; the server reads n) */ td?: boolean };
export type Uni = { idx: string[]; sec: string[]; ind: string[]; grp: string[]; cap: [number | null, number | null]; adv: number | null; price: number | null; stale: boolean; brk: boolean; radar: Record<string, string>; liquid: boolean };
export type Stock = { t: string; name: string; sector: string; industry: string; last: number; chg: number | null; adv: number | null; cap: number | null; note: string };
export type Cell = { ok: boolean; v: number | null; ago: number | null; na?: 1 };
export type Row = Stock & { met: number; near: boolean; cells: Record<string, Cell>; radar: Record<string, boolean> };
export type Ask = { logic: 'all' | 'any' | 'some'; need: number; conds: Cond[]; uni: Uni };
export type Answer = { rows: Row[]; match: number; near: number; eligible: number; total: number; pass: Record<string, number>; need: number };
export type Meta = { /** the timeframes there are figures of, the day first, and what is kept of the shorter ones */ timeframes: string[]; frames: Record<string, { through: string; per_year: number; window: number }>; /** the indicators read by the day only, with the reason */ day_only: Record<string, string>; price: string; broker: string; trade: string; published: string; total: number; idx: [string, number][]; grp: [string, number][]; sec: [string, number][]; ind: [string, number][]; brokers: { code: string; name: string; cls: string | null }[]; stale: number; brk: number; radar: Record<string, Record<string, number>> };
export interface Api { meta(liquid: boolean): Promise<Meta>; screen(a: Ask): Promise<Answer>; /** how many stocks pass each of these screens (the presets, the saved screens), in one question */ counts(xs: Ask[]): Promise<number[]>; why(t: string, a: Ask): Promise<Row | null>; find(q: string): Promise<[string, string][]> }
