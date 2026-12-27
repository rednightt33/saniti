/* EXEC-LEADERBOARD: the page's state (all in memory, as the prototype's: no browser storage, so no key in
   shared/edge-session.ts STORAGE) and the data parts as they arrive. Global across tabs: Liquidity, Universe, the Custom
   range and the selected stock; Investor, Brokers and Broker class are shared by Flow and Participants; Nego + Cash has its
   own Board, Per stock at least, Brokers and Broker class (the prototype's LB-I07..LB-I16). */
import type { Base, Cls, Custom, Group, Inv, InvestorFigs, NonReg, Series, Wait } from './types.ts';
import type { Source } from './data.ts';
import type { SortKey, Uni } from './model.ts';

export type Tab = 'flow' | 'who' | 'blk';
/** null: loading; `err` with `final`: a refusal that asking again cannot change (C1207-C02/F02: no "Try again" for it) */
export type Part<T> = { ok: T } | Wait | { err: string; final?: boolean } | null;
/** `inv` Foreign or Domestic (UD162: no All on the toolbar) for every broker or a class; `sel` the chosen broker-sides
    ("BK-F", "DX-D") while `brk` is sel, each broker with its own investor types (the user 2026-12-08: "OK") */
export interface Who { inv: Inv; brk: 'all' | 'sel'; sel: string[]; cls: Cls;
  /** UD165 a (the user 2026-12-08): a whole class picked in the Chosen box with its investor types ("niche:DF"), while
      `brk` is sel; empty otherwise (the toolbar's Broker class stays All meanwhile) */
  bcl?: string }
export interface Blk { board: 'all' | 'nego' | 'cash'; floor: number; brk: 'all' | 'sel'; sel: string[]; cls: Cls }

/** each card's window (the prototype's defaults) */
export const W0: Record<string, string> = {
  f1: '1', f2: '1', f3: '5', f5: '1', f6: '20',
  p1: '60', p2: '5', p3: '5', p4: '5', p5: '5', p6: 'buy',
  b1: '60', b2: '5', b3: '5', b4: '5', b5: '5', b6: '5',
};
export type Scope = 'all' | 'bar';
/* f5 has the switch since 2026-12-27 (UD950 A). A group leaves it few stocks (Foreign over 1D: 1 of 376 has the 10 net buyers
   it needs, broker data to 2026-12-23), so its card counts them when they are fewer than it shows (panels.ts f5Few) */
export const SCOPE0: Record<string, Scope> = { f3: 'all', f5: 'all', f6: 'all' };
export const S = {
  src: null as unknown as Source,
  base: null as Part<Base>,
  daily: null as Part<{ fnet: Series; close: Series }>,
  nonreg: null as Part<NonReg>,                       // leaderboard-nonreg-recent (the tab's first read)
  nonregFull: null as Part<NonReg>,                   // leaderboard-nonreg (the year's rows), read on demand
  investor: null as Part<InvestorFigs>,               // leaderboard-investor, read when a panel follows the toolbar
  /** the worker's groups by key: whole answers, and those without the daily nets (UD951: the Flow tab's) */
  groups: new Map<string, Part<Group>>(),
  shorts: new Map<string, Part<Group>>(),
  customs: new Map<string, Part<Custom>>(),
  tab: 'flow' as Tab,
  gate: 5e8,
  uni: { sec: [], ind: [], idx: [] } as Uni,
  who: { inv: 'F', brk: 'all', sel: [], cls: 'all', bcl: '' } as Who,
  blk: { board: 'all', floor: 1e9, brk: 'all', sel: [], cls: 'all' } as Blk,
  w: { ...W0 },
  /** whose trades f3, f5 and f6 count (the user 2026-12-26: "B, bangun keduanya"): `all` every investor and broker, whatever
      the toolbar says; `bar` the toolbar's group, as far as the panel can take it. A panel named here has the switch */
  scope: { ...SCOPE0 } as Record<string, Scope>,
  view: { f1: 'tm' } as Record<string, string>,
  /** the Custom range, broker dates (D-09: one meaning on every tab) */
  cust: { from: '', to: '', fixed: false },
  sel: null as string | null,
  /** the sector selected on the p2 and p3 cards (EXEC-UI-CONSISTENCY 3A: a click selects and marks it; the card's window
      opens on it) */
  secSel: {} as Record<string, string | null>,
  /** the tables' own sorts and searches, by table id */
  sorts: new Map<string, SortKey[]>(),
  q: new Map<string, string>(),
  /** an open expand window: its panel id */
  win: null as string | null,
};
/** whether the Flow/Participants group is Foreign or Domestic with every broker and class (read from the files) */
export const baseGroup = (w: Who = S.who) => w.inv !== 'all' && w.brk === 'all' && w.cls === 'all';
/** the hooks the page sets (app.ts): draw again after data arrives, a light selection update */
export const hooks = { redraw: () => {}, select: (_t: string | null) => {} };
