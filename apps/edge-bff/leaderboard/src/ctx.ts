/* EXEC-LEADERBOARD: the figures of the chosen group and window, read from the parts that have arrived (state.ts) and
   asked for when missing. Foreign or Domestic with every broker and class read the publisher's files (leaderboard-day,
   overview-stocks; Domestic = − foreign, its gross and percentile its own, CONTRACT.md 2); any other group, and any
   Custom range of the gross, top-3, concentration and institution figures, is the worker's (decisions 6, 7). A figure
   whose part is missing is null, and the panel says what it waits for (decision 7). */
import { classPick } from '../../shared/broker-picker.ts';
import { byCode } from '../../shared/broker-picker.ts';
import { S, baseGroup, hooks, type Part, type Who } from './state.ts';
import type { Base, BrokerFigs, ClassFigs, Custom, Group, NonReg, Num, RangeFigs, Series, Stock, Wait } from './types.ts';
import { groupKey, DataError, type GroupAsk } from './data.ts';
import { warmDelay } from '../../shared/warming.ts';
import { liquid, netPerValue, picked, snapRange, sumRange, aligned, winOn } from './model.ts';
import { dShort, fin } from './fmt.ts';
import { W, WLAB } from './words.ts';

export const okOf = <T>(p: Part<T>): T | null => (p && 'ok' in p ? p.ok : null);
export const waitOf = (p: Part<unknown>): string | null => (p === null ? W.loading : 'wait' in p ? p.wait : 'err' in p ? p.err : null);
/* the texts that are a final answer, not a wait (C1207-C02/F02/F03/F04): a refusal the worker gives to the request itself,
   or a range a panel cannot answer with the data the page holds. The panel shows them under "Not available", with no
   "Try again" (asking again gives the same answer) */
const FINAL = new Set<string>();
export const final = (t: string) => { FINAL.add(t); return t };
export const isFinal = (t: string) => FINAL.has(t);
const isFinalPart = (p: Part<unknown>) => !!p && 'err' in p && !!p.final;
const errPart = (e: unknown) => ({ err: e instanceof DataError ? e.message : W.err.unavailable, final: e instanceof DataError && e.final });

/* ---------------- loading ---------------- */
function load<T>(set: (p: Part<T>) => void, f: () => Promise<T | Wait>) {
  f().then(v => set(v && typeof v === 'object' && 'wait' in (v as object) ? (v as Wait) : { ok: v as T }))
    .catch(e => set(errPart(e)))
    .finally(() => hooks.redraw());
}
let asked = new Set<string>();
/** ask for a part once (a Retry clears the asks) */
function ask(k: string, f: () => void) { if (!asked.has(k)) { asked.add(k); f() } }
export function retryAll() { asked = new Set(); S.src.reset(); S.daily = null; S.investor = null; S.nonreg = null; S.nonregFull = null; S.groups.clear(); S.shorts.clear(); S.customs.clear() }
export const needDaily = () => ask('daily', () => load(p => { S.daily = p }, () => S.src.daily()));
export const needInvestor = () => ask('investor', () => load(p => { S.investor = p }, () => S.src.investor()));
export const needNonreg = () => ask('nonreg', () => load(p => { S.nonreg = p }, () => S.src.nonregRecent()));
export const needNonregFull = () => ask('nonregFull', () => load(p => { S.nonregFull = p }, () => S.src.nonreg()));
/** the group a Who asks the worker for: a class chosen in the box (its investor types: both is every investor of the
    class), the brokers chosen with their own types, or Foreign or Domestic through every broker or a class (UD162, UD165) */
export function askOf(w: Who): GroupAsk {
  const k = w.brk === 'sel' ? classPick(w.bcl) : null;
  if (k?.cls) return { inv: k.sides.length === 2 ? 'all' : k.sides[0], brokers: [], cls: k.cls };
  return { inv: w.inv, brokers: w.brk === 'sel' ? w.sel : [], cls: w.cls };
}
/** a worker's answer kept under `k` in `map` (UD203, ERRORS M656): while the worker answers "warming" (it slept when idle,
    or loads the page's data on its first ask; shared/warming.ts) the part waits with words that say so and is asked again
    after the wait, unless a Retry or a newer ask replaced it */
function askWorker<T>(map: Map<string, Part<T>>, k: string, send: () => Promise<T>, waited = 0) {
  send().then(v => { map.set(k, { ok: v }) }, e => {
    const wait = e instanceof DataError ? warmDelay(e.code, e.retryAfter, waited) : null;
    if (wait === null) { map.set(k, errPart(e)); return }
    const part: Part<T> = { wait: W.err.warming };
    map.set(k, part);
    setTimeout(() => { if (map.get(k) === part) askWorker(map, k, send, waited + wait) }, wait);
  }).finally(() => hooks.redraw());
}
/** a group's part. Every stock's daily net is nine tenths of the answer (UD951), so only what reads it asks for the whole
    answer (`daily`: the Participants tab and its windows, f1 over a Custom range); the Flow tab asks for the short one. A
    whole answer that is there serves both, and while it is on its way the short one goes on serving what it can. */
export function needGroup(w: Who, daily = S.tab === 'who'): Part<Group> {
  const g = askOf(w), k = groupKey(g), at = (m: Map<string, Part<Group>>, whole: boolean) => {
    if (!m.has(k)) { m.set(k, null); askWorker(m, k, () => S.src.group(g, whole)) }
    return m.get(k) ?? null;
  };
  if (daily || okOf(S.groups.get(k) ?? null)) return at(S.groups, true);
  return at(S.shorts, false);
}
export const needCustom = (withGroup: boolean, w: Who = S.who): Part<Custom> => needRange(withGroup && !baseGroup(w) ? askOf(w) : undefined);
/** the Custom range's figures, with those of the group `g` when one is named */
function needRange(g: GroupAsk | undefined): Part<Custom> {
  const { from, to } = custDates();
  if (!from || !to) return { wait: W.wait.custom('') };
  const k = `${from}:${to}:${g ? groupKey(g) : ''}`;
  if (!S.customs.has(k)) {
    S.customs.set(k, null);
    askWorker(S.customs, k, () => S.src.custom(from, to, g));
  }
  return S.customs.get(k) ?? null;
}

/* ---------------- dates and the Custom range ---------------- */
export const base = () => okOf(S.base) as Base;
/** the broker dates the Custom range picks from: the daily series' when it is in, else the 20 sessions of leaderboard-day */
export function brokerDates(): string[] {
  // the Nego + Cash tab picks from the non-regular sessions (312 broker dates): a range before the recent file's rows
  // reads the year's rows (CONTRACT.md 3.1)
  const nr = S.tab === 'blk' ? okOf(S.nonreg) : null; if (nr && nr.sessions.length) return nr.sessions.filter(x => x <= base().brokerDate);
  const d = okOf(S.daily); if (d) return d.fnet.dates.filter(x => x <= base().brokerDate);
  return base().sessions;
}
export function custDates(): { from: string; to: string; n: number } {
  const ds = brokerDates(); if (!ds.length) return { from: '', to: '', n: 0 };
  if (!S.cust.to) { S.cust.to = ds[ds.length - 1]; S.cust.from = ds[Math.max(0, ds.length - 10)] }
  const r = snapRange(ds, S.cust.from, S.cust.to);
  return { from: ds[r.a], to: ds[r.b], n: r.b - r.a + 1 };
}
/** the Custom range's label: "6 Nov – 9 Nov", one session "6 Nov" (C1207-D12: never "6 Nov – 6 Nov") */
export const custLabel = () => { const c = custDates(); return !c.from ? W.win.custom : c.from === c.to ? dShort(c.from) : `${dShort(c.from)} – ${dShort(c.to)}` };
/** a window's sessions: 1, 5, 10, 20 or the Custom range's count */
export const nOf = (w: string) => (w === 'c' ? custDates().n : +w || 0);
export const wLabel = (w: string) => (w === 'c' ? custLabel() : WLAB[w] ?? `${w}D`);
/** a window as model.winOn takes it: the Custom range by its dates, else n sessions ending at the broker date */
export const winSpec = (w: string) => (w === 'c' ? custDates() : { n: +w || 0, end: base().brokerDate });
/** the window [a, E] of `w` on a series' own dates (C1207-E01: the indexes of one date list are never used on another) */
export const winOf = (dates: string[], w: string) => winOn(dates, winSpec(w));

/* ---------------- the universe ---------------- */
let memMembers: { lists: unknown; m: Map<string, Set<string>> } | null = null;
export function members(): Map<string, Set<string>> {
  const b = base();
  if (!memMembers || memMembers.lists !== b.lists) memMembers = { lists: b.lists, m: new Map(b.lists.map(l => [l.code, new Set(l.members)])) };
  return memMembers.m;
}
/** the stocks above the liquidity cut (the sector panels show every sector of these) */
export const liqStocks = (): Stock[] => base().stocks.filter(s => liquid(s, S.gate));
/** the stocks of the universe: above the liquidity cut and within the Universe picks */
export const uniStocks = (): Stock[] => { const m = members(); return liqStocks().filter(s => picked(s, S.uni, m)) };

/* ---------------- the group of Flow and Participants ---------------- */
export interface GroupView {
  /** the title word ("foreign", "domestic" or "") and the description of the group */
  word: string; desc: string;
  /** what the group's figures wait for, or null */
  wait: string | null;
  net(s: Stock, w: string): Num;
  nv(s: Stock, w: string): Num;
  gross(s: Stock, w: string): { b: Num; s: Num } | string;
  z(s: Stock): { z: Num; p: Num };
  /** the group's daily net per stock on broker dates (null with its wait text) */
  daily(): { dates: string[]; get(t: string): Num[] | undefined } | string;
  /** the group's net per broker date over the market (p1), with its buy and share */
  market(): { dates: string[]; net: Num[]; buy: Num[]; share: Num[] } | string;
}
const invWord = (w: Who) => { const a = askOf(w); return a.brokers.length ? '' : a.inv === 'F' ? 'foreign' : a.inv === 'D' ? 'domestic' : '' };
export function groupDesc(w: Who = S.who): string {
  const k = w.brk === 'sel' ? classPick(w.bcl) : null;
  if (k?.cls) return `${k.sides.length === 2 ? 'All investors' : k.sides[0] === 'F' ? 'Foreign investors' : 'Domestic investors'} · ${W.bar.clsNames[k.cls].toLowerCase()} brokers only`;
  if (w.brk === 'sel') {
    // UD162: each chosen broker with its own investor types ("brokers BK foreign, DX domestic, AK both +2")
    const by = [...byCode(w.sel)], one = (c: string, s: Set<string>) => `${c} ${s.size === 2 ? 'both' : s.has('F') ? 'foreign' : 'domestic'}`;
    return `Chosen brokers · ${by.slice(0, 4).map(([c, s]) => one(c, s)).join(', ')}${by.length > 4 ? ` +${by.length - 4}` : ''}`;
  }
  const inv = w.inv === 'F' ? 'Foreign investors' : w.inv === 'D' ? 'Domestic investors' : 'All investors';
  const brk = w.cls !== 'all' ? `${W.bar.clsNames[w.cls].toLowerCase()} brokers only` : 'all brokers';
  return `${inv} · ${brk}`;
}
/** a window's sum on a daily series, found on the series' own dates; null when the window starts before the series
    (never the part it has: C1207-E01, F03) */
const sumDaily = (a: Num[] | undefined, dates: string[], w: string): Num => {
  const r = a ? winOf(dates, w) : null;
  return r ? sumRange(a, r[0], r[1]) : null;
};
/** the custom answer's figures when it is in (and the wait text when it is not) */
export const custFig = (withGroup: boolean, w: Who = S.who): { c: Custom | null; wait: string | null } => rangeFig(needCustom(withGroup, w));
function rangeFig(p: Part<Custom>): { c: Custom | null; wait: string | null } {
  const c = okOf(p);
  if (c) return { c, wait: null };
  const t = p === null ? W.loadingCustom : W.wait.custom(waitOf(p) ?? '');
  return { c, wait: isFinalPart(p) ? final(t) : t };
}

/* ---------------- f3, f5 and f6: every investor and broker, or the toolbar's group ("Follow toolbar") ---------------- */
/** whether panel `id` counts the toolbar's group (S.scope: the panels that have the switch) */
export const follows = (id: string) => S.scope[id] === 'bar';
/** the brokers f5 needs in a group at least (f5Scores counts a stock from 10 net buyers) */
export const F5_MIN = 10;
/** whose trades panel `id` counts, in words (the card's subtitle) */
export function scopeDesc(id: string): string {
  if (!follows(id)) return W.scope.everyone;
  // f6 compares two broker classes, so it takes the investor type alone
  if (id === 'f6' && S.who.brk !== 'sel') return W.scope.f6(S.who.inv === 'D' ? W.bar.domestic : W.bar.foreign, S.who.cls !== 'all');
  return groupDesc().replace(' · ', ', ');
}
const windowFigs = (f: BrokerFigs & Partial<ClassFigs>, w: string): RangeFigs => {
  const c = f.conc[w as '5'], l = f.top3[w as '5'], i = f.inst?.[w as '5'];
  return { tb: f.tb[w as '5'] ?? null, top3b: l?.b ?? [], top3s: l?.s ?? [], k: c?.k ?? null, cr3: c?.cr3 ?? null, ir: f.ir?.[w as '5'] ?? null, instTop: i?.t ?? null, instShare: i?.share ?? null };
};
/** the figures of f3, f5 or f6 (`id`) over window `w` per stock, or the text the panel shows instead. Every investor and
    broker: leaderboard-day. The toolbar's group: foreign or domestic through every broker, leaderboard-investor (no
    worker); a class or chosen brokers, the group answer f1, f2 and f4 already ask for (no request of its own). A Custom
    range is always the worker's, one answer per range and group. A group the panel cannot take says so and is never
    replaced by another group's figures. */
export function brokerFigs(id: 'f3' | 'f5' | 'f6', w: string): ((s: Stock) => RangeFigs | undefined) | string {
  if (!follows(id)) {
    if (w !== 'c') return s => windowFigs(s, w);
    const { c, wait } = custFig(false); return c ? s => c.byT.get(s.t) : wait as string;
  }
  const chosen = S.who.brk === 'sel', all = askOf(S.who), g: GroupAsk = id === 'f6' ? { inv: S.who.inv, brokers: [], cls: 'all' } : all;
  if (id === 'f6' && chosen) return final(W.scope.f6Chosen);
  if (id === 'f5' && all.brokers.length) { const n = byCode(all.brokers).size; if (n < F5_MIN) return final(W.scope.f5Few(n)) }
  if (w === 'c') {
    const { c, wait } = rangeFig(needRange(g)); if (!c) return wait as string;
    const any = c.byT.values().next().value; if (any && !any.g) return W.wait.field(W.scope.figs);
    return s => c.byT.get(s.t)?.g ?? undefined;
  }
  if (!g.brokers.length && g.cls === 'all' && g.inv !== 'all') {
    needInvestor(); const f = okOf(S.investor); if (!f) return waitOf(S.investor) as string;
    const m = f[g.inv]; return s => { const x = m.get(s.t); return x && windowFigs(x, w) };
  }
  const p = needGroup(S.who), a = okOf(p);
  if (!a) return group().wait as string;
  const any = a.stocks.values().next().value; if (any && !any.figs) return W.wait.field(W.scope.figs);
  return s => { const x = a.stocks.get(s.t)?.figs; return x ? windowFigs(x, w) : undefined };
}
/** the worker's own words when it refused the Custom range (a final refusal), else null */
export function custRefusal(): string | null { const p = needCustom(false); return isFinalPart(p) ? waitOf(p) : null }
/** the view of a group: the page's (S.who) unless a window asks for its own (C1207-E01: the window's figures and its
    chart's dates come from one view, never the page's dates with the window's series) */
export function group(w: Who = S.who): GroupView {
  const b = base();
  const dailyBase = (): ReturnType<GroupView['daily']> => {
    needDaily(); const d = okOf(S.daily); if (!d) return S.daily === null ? W.loading : (waitOf(S.daily) as string);
    const sign = w.inv === 'D' ? -1 : 1;
    return { dates: d.fnet.dates, get: t => aligned(d.fnet, t, d.fnet.dates, sign) };
  };
  const valOf = (s: Stock, wd: string): Num => {
    if (wd === '1') return s.v1; if (wd === '5') return s.v5; if (wd === '10') return s.v10; if (wd === '20') return s.v20;
    if (wd === 'c') { const c = custFig(false, w).c?.byT.get(s.t); return c?.value ?? null }
    return null;
  };
  if (baseGroup(w)) {
    const sg = w.inv === 'D' ? -1 : 1;
    const neg = (v: Num) => (fin(v) ? v * sg : null);
    const view: GroupView = {
      word: invWord(w), desc: groupDesc(w), wait: null,
      net: (s, wd) => (wd === '1' ? neg(s.fn1) : wd === '5' ? neg(s.fn5) : wd === '20' ? neg(s.fn20) : (() => { const d = dailyBase(); return typeof d === 'string' ? null : sumDaily(d.get(s.t), d.dates, wd) })()),
      nv: (s, wd) => (wd === '5' ? neg(s.fnv5) : wd === '20' ? neg(s.fnv20) : (() => { const n = view.net(s, wd), v = valOf(s, wd); return fin(n) && fin(v) && v > 0 ? (n / v) * 100 : null })()),
      gross: (s, wd) => {
        if (wd === 'c') { const { c, wait } = custFig(false, w); if (!c) return wait as string; const f = c.byT.get(s.t); return w.inv === 'F' ? { b: f?.fb ?? null, s: f?.fs ?? null } : { b: f?.db ?? null, s: f?.ds ?? null } }
        return w.inv === 'F' ? { b: wd === '1' ? s.fb1 : s.fb5, s: wd === '1' ? s.fs1 : s.fs5 } : { b: wd === '1' ? s.db1 : s.db5, s: wd === '1' ? s.ds1 : s.ds5 };
      },
      z: s => (w.inv === 'F' ? { z: s.z5, p: s.p5 } : { z: fin(s.z5) ? -s.z5 : null, p: s.dp5 }),
      daily: dailyBase,
      market: () => {
        const f = b.flow, net = f.dates.map((_, i) => (fin(f.buy[i]) && fin(f.sell[i]) ? ((f.buy[i] as number) - (f.sell[i] as number)) * sg : null));
        const tot = f.dates.map((_, i) => (w.inv === 'F' ? f.buy[i] : fin(f.turnover[i]) && fin(f.buy[i]) ? (f.turnover[i] as number) - (f.buy[i] as number) : null));
        const share = f.dates.map((_, i) => { const t = f.turnover[i]; if (!fin(t) || !t) return null; const bb = f.buy[i], ss = f.sell[i]; if (!fin(bb) || !fin(ss)) return null; return w.inv === 'F' ? ((bb + ss) / (2 * t)) * 100 : ((2 * t - bb - ss) / (2 * t)) * 100 });
        return { dates: f.dates, net, buy: tot, share };
      },
    };
    return view;
  }
  if (w.inv === 'all' && w.brk === 'all' && w.cls === 'all') {
    // "All investors through all brokers nets to zero" (the bar never offers it; a state that reaches it waits)
    const z = () => null;
    return { word: '', desc: groupDesc(w), wait: W.bar.allOffTip, net: z, nv: z, gross: () => W.bar.allOffTip, z: () => ({ z: null, p: null }), daily: () => W.bar.allOffTip, market: () => W.bar.allOffTip };
  }
  const gp = needGroup(w), g = okOf(gp);
  const said = (p: Part<Group>) => (p === null ? W.loadingGroup : isFinalPart(p) ? final(W.wait.group(waitOf(p) ?? '')) : W.wait.group(waitOf(p) ?? ''));
  const wait = g ? null : said(gp);
  const gs = (s: Stock) => g?.stocks.get(s.t);
  const dailyG = (): ReturnType<GroupView['daily']> => {
    if (!g) return wait as string;
    const p = g.daily ? null : needGroup(w, true), d = g.daily ?? okOf(p)?.daily;        // a short answer: the whole one now
    return d ? { dates: d.dates, get: t => d.byT.get(t) } : okOf(p) ? W.wait.field('the group\'s daily net') : said(p);
  };
  const view: GroupView = {
    word: invWord(w), desc: groupDesc(w), wait,
    net: (s, wd) => { const x = gs(s); if (!x) return null; if (wd === '1') return x.n1; if (wd === '5') return x.n5; if (wd === '20') return x.n20; const d = dailyG(); return typeof d === 'string' ? null : sumDaily(d.get(s.t), d.dates, wd) },
    nv: (s, wd) => { const x = gs(s); if (wd === '5') return x?.nv5 ?? null; if (wd === '20') return x?.nv20 ?? null; const n = view.net(s, wd), v = valOf(s, wd); return fin(n) && fin(v) && v > 0 ? (n / v) * 100 : null },
    gross: (s, wd) => {
      if (!g) return wait as string;
      if (wd === 'c') { const { c, wait: cw } = custFig(true, w); if (!c) return cw as string; const f = c.byT.get(s.t); return { b: f?.gb ?? null, s: f?.gs ?? null } }
      const x = gs(s); return { b: (wd === '1' ? x?.b1 : x?.b5) ?? null, s: (wd === '1' ? x?.s1 : x?.s5) ?? null };
    },
    z: s => ({ z: gs(s)?.z5 ?? null, p: gs(s)?.p5 ?? null }),
    daily: dailyG,
    market: () => (g ? { dates: g.market.dates, net: g.market.net, buy: g.market.buy, share: g.market.share } : (wait as string)),
  };
  return view;
}
/** the daily series of a group view as numbers per broker date, or its wait text */
export const dailyOf = (g: GroupView) => g.daily();

/* ---------------- Nego + Cash ---------------- */
/** the non-regular data: the recent file (its rows from `from`, the year's series); with `full`, the year's rows, asked
    for when first needed (CONTRACT.md 3.1). While they load, the panels that need them wait with W.loadingYear. */
export function nonreg(full = false): NonReg | string {
  needNonreg(); const n = okOf(S.nonreg);
  if (!n) return S.nonreg === null ? W.loading : (waitOf(S.nonreg) as string);
  if (!full || !n.market) return n;                  // a file without series is the full file already
  needNonregFull(); const f = okOf(S.nonregFull);
  return f ?? (S.nonregFull === null ? W.loadingYear : (waitOf(S.nonregFull) as string));
}
/** a broker filter other than every broker on the Nego + Cash tab (Chosen or a class): b1 and b3 need the year's rows */
export const blkBrokers = () => (S.blk.brk === 'sel' && S.blk.sel.length > 0) || S.blk.cls !== 'all';
/** a Custom window starting before the recent rows: that window needs the year's rows */
export function custBefore(w: string): boolean {
  if (w !== 'c') return false;
  const n = okOf(S.nonreg); if (!n) return false;
  return custDates().from < n.from;
}
/** the class of each broker code (leaderboard-day brokers) */
export function clsOf(): Map<string, string> {
  const br = base().brokers; return new Map(br ? br.code.map((c, i) => [c, br.cls[i]]) : []);
}
/** the closes of a stock on the dates `dates` (overview-stocks closes, matched by date), or undefined while they load */
export function closesOn(t: string, dates: string[]): Num[] | undefined {
  needDaily(); const d = okOf(S.daily); if (!d) return undefined;
  return aligned(d.close, t, dates);
}
export type { Series };
export { netPerValue };
