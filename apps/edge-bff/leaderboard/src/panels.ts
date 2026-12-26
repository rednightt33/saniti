/* EXEC-LEADERBOARD: the 20 panels of the three tabs (the prototype's CARDS, WHO_RENDER and BLK_RENDER; AUDIT.md 1.3):
   for each one its words, its control, what it computes from the parts that have arrived (ctx.ts) and how its card body
   and its expand window draw. A panel whose data is missing draws "Waiting for data" with the reason (decision 7), never
   a made-up figure. */
import { S, baseGroup, type Tab } from './state.ts';
import * as C from './ctx.ts';
import { buyDays, endIdx, f5Scores, nrKeep, nrOwn, nrVal, nrPerSession, nrPerStock, nrFNet, nrPrem, nrPx, nrStockSeries, ownAvgRatio, pctlOwn, sellDays, sides, streak, sumRange, tbLevel, type Ranked } from './model.ts';
import { cls, dShort, esc, fin, int, num, pctNz, price, rp, snum, times } from './fmt.ts';
import { levelTag, listCol, symlog, symTicks, unsymlog, linTicks, logTicks, type Dot, type ListRow } from './charts.ts';
import type { Col } from './table.ts';
import type { NonReg, NRRow, Num, Stock } from './types.ts';
import { W, WLAB } from './words.ts';
import type { Who } from './state.ts';

export type Ctl = { label: string; opts: [string, string][] };
export interface Item { s: Stock; v: number; txt: string; tag?: string; tagCls?: string; x: Record<string, number | string | null> }
/** a ranked panel's items over the universe, or the wait text */
export type Items = Item[] | string;
export interface Panel {
  id: string; tab: Tab;
  title(): string; sub(): string; foot(): string; read: string;
  /** the "How to read" of the panel as it stands, where it is not always `read` */
  readNow?(): string;
  ex?(it: Item): string;
  /** D16: the panel's terms behind an ⓘ beside its title, where its body has no column heads (with `foot` empty) */
  info?(): [string, string][];
  notes?(): string[];
  ctl?: Ctl; views?: [string, string][];
  /** the ranked panels: their items and how they split into two lists */
  rank?: { /** D15 (the user 2026-12-23: "penjelasannya di buat maks 1 kalimat, dengan warna lain"): what the bar, or the map's tile, is */ bar(): string; tile?(): string; items(w: string): Items; split: 'sign' | 'ratio' | 'top'; log?: boolean; sideHead: [string, string]; sideSub: [string, string]; cols(w: string): Col<Item>[]; dist(it: Item): number; distFmt(v: number): string; distLog: boolean; counts: [string, string] };
}
export const wOf = (id: string) => S.w[id];
const gDesc = () => C.groupDesc();
const gateTxt = () => W.bar.gate[S.gate] ?? '';
/** a panel's wait, or (a final text: a refusal of the request or a range the panel cannot answer, ctx.final) its answer
    "Not available" with the reason and no "Try again", which would give the same answer (C1207-C02/F02/F04) */
export const waitHtml = (t: string, retry = false) => { const na = C.isFinal(t); return `<div class="wait${na ? ' na' : ''}" role="status"><b>${esc(na ? W.wait.na : W.wait.prefix)}</b><span>${esc(t)}</span>${retry && !na ? `<button type="button" class="btn sm" data-retry>${esc(W.retry)}</button>` : ''}</div>` };
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
const tipOf = (s: Stock, extra = '') => `<b>${esc(s.t)}</b> · ${esc(s.name)}<br>${esc(W.tip.sector(s.sector, s.industry))}${extra ? `<br>${extra}` : ''}`;
const WIN: Ctl = { label: W.win.label, opts: [['1', '1D'], ['5', '5D'], ['20', '1M'], ['c', W.win.custom]] };

/* ---------------- the shared columns of a window's table (`cut`: a name or a sector may be cut, a figure never: C1207-D01) ---------------- */
export const colT: Col<Item> = { k: 't', label: W.table.t, l: true, text: true, cut: true, w: 156, get: r => r.s.t, html: r => `<td class="l"><span class="sym">${esc(r.s.t)}</span><span class="sub">${esc(r.s.name)}</span></td>` };
export const colS: Col<Item> = { k: 'ss', label: W.table.s, l: true, text: true, cut: true, w: 104, get: r => r.s.sector, html: r => `<td class="l"><span class="secn">${esc(r.s.sector)}</span></td>` };
/** the close at the broker date, named so beside a window's figures (C1207-F07: "Close" next to a premium over several days
    read as the close of those days) */
export const colClose = (w = 72): Col<Item> => ({ k: 'close', label: W.table.closeAt(C.base().brokerDate), tip: W.table.closeTip(C.base().brokerDate), w, get: r => r.s.close, html: r => `<td>${price(r.s.close)}</td>` });
const colR = (w: string): Col<Item> => ({ k: 'r', label: w === '20' ? '1M' : w === '1' ? '1D' : '5D', tip: W.table.r(w === '20' ? '1M' : w === '1' ? '1D' : '5D'), w: 60, get: r => (w === '20' ? r.s.r20 : w === '1' ? r.s.r1 : r.s.r5), html: r => { const v = w === '20' ? r.s.r20 : w === '1' ? r.s.r1 : r.s.r5; return `<td class="${cls(v)}">${pctNz(v)}</td>` } });
/** the ranked measure itself, under its own name (it read "Value" over a net, a ratio and a score: ERRORS M1097) */
const colV = (label: string): Col<Item> => ({ k: 'v', label, w: 96, get: r => r.v, html: r => `<td class="${cls(r.v)}"><b>${esc(r.txt)}</b></td>` });
const colX = (k: string, label: string, f: (v: any) => string, w = 96, colour = false, tip?: string): Col<Item> => ({ k, label, w, tip, get: r => r.x[k] as any, html: r => `<td class="${colour ? cls(r.x[k] as Num) : ''}">${esc(f(r.x[k]))}</td>` });
const colTag: Col<Item> = { k: 'tag', label: W.table.tag, w: 100, text: true, get: r => r.tag ?? null, html: r => `<td>${r.tag ? `<span class="tg ${r.tagCls ?? ''}">${esc(r.tag)}</span>` : '—'}</td>` };

/* ============================== Flow ============================== */
const flowWord = () => { const g = C.group(); return g.word };
function f1Items(w: string): Items {
  const g = C.group(); if (g.wait) return g.wait;
  if (w === 'c') { const d = g.daily(); if (typeof d === 'string') return d }
  const out: Item[] = [];
  for (const s of C.uniStocks()) {
    const v = g.net(s, w); if (!fin(v)) continue;
    const nv = g.nv(s, w);
    out.push({ s, v, txt: rp(v, true), tag: fin(nv) ? `${pctNz(nv, 1, false)} of value` : undefined, x: { nv, v5: s.v5, size: s.size } });
  }
  return out;
}
function f2Items(w: string): Items {
  const g = C.group(); if (g.wait) return g.wait;
  const out: Item[] = []; let wait: string | null = null;
  for (const s of C.uniStocks()) {
    const gr = g.gross(s, w); if (typeof gr === 'string') { wait = gr; break }
    if (!fin(gr.b) || !fin(gr.s) || gr.b + gr.s < 1e9 || !(gr.s > 0)) continue;
    const v = gr.b / gr.s, net = gr.b - gr.s;
    out.push({ s, v, txt: times(v), tag: rp(net, true), tagCls: cls(net) === 'up' ? 'pos' : 'neg', x: { b: gr.b, sl: gr.s, net, v5: s.v5 } });
  }
  return wait ?? out;
}
/* f3, f5 and f6 count every investor and broker, or the toolbar's group (ctx.ts brokerFigs) */
function f3Items(w: string): Items {
  const figs = C.brokerFigs('f3', w); if (typeof figs === 'string') return figs;
  const out: Item[] = [], all = !C.follows('f3');
  for (const s of C.uniStocks()) {
    const f = figs(s); if (!f || !fin(f.tb)) continue;
    const lv = all ? tbLevel(f.tb) : null;                 // the FL24 levels are set for every investor's trades
    out.push({ s, v: f.tb, txt: snum(f.tb), tag: lv ? (W.f3.levels as Record<string, string>)[lv] : undefined, tagCls: lv === 'bigAcc' || lv === 'acc' ? 'pos' : lv === 'bigDist' || lv === 'dist' ? 'neg' : '', x: { b3: f.top3b.join(', ') || '—', s3: f.top3s.join(', ') || '—', v5: s.v5 } });
  }
  return out;
}
function f5Items(w: string): Items {
  const figs = C.brokerFigs('f5', w); if (typeof figs === 'string') return figs;
  const uni = C.uniStocks();
  const sc = f5Scores(uni.map(s => { const f = figs(s); return { t: s.t, k: f?.k ?? null, cr3: f?.cr3 ?? null } }));
  if (!sc.size && uni.length && C.follows('f5')) return C.final(W.f5.none(C.wLabel(w)));
  const out: Item[] = [];
  for (const s of uni) { const o = sc.get(s.t); if (!o) continue; out.push({ s, v: o.e, txt: num(o.e, 2), tag: fin(o.p) ? `Pctl ${Math.round(o.p)}` : undefined, x: { k: o.k, cr3: o.cr3 * 100, p: o.p, fn5: s.fn5, v5: s.v5 } }) }
  return out;
}
/** how many stocks f5 has to rank when the toolbar's group leaves fewer than its card shows (20): said on the card and in its
    window, or a short list would read as a page that failed */
export function f5Few(): string[] {
  if (!C.follows('f5')) return [];
  const x = f5Items(wOf('f5')); return typeof x !== 'string' && x.length && x.length < 20 ? [W.f5.few(x.length, C.uniStocks().length)] : [];
}
function f6Items(w: string): Items {
  const figs = C.brokerFigs('f6', w); if (typeof figs === 'string') return figs;
  const out: Item[] = [];
  for (const s of C.uniStocks()) {
    const f = figs(s); if (!f || !fin(f.ir)) continue;
    out.push({ s, v: f.ir, txt: snum(f.ir), x: { inst: f.instTop ?? '—', share: f.instShare, v5: s.v5 } });
  }
  return out;
}
const colV5: Col<Item> = { k: 'v5', label: 'Value 5D', w: 88, get: r => r.s.v5, html: r => `<td>${rp(r.s.v5)}</td>` };

/* ============================== Participants ============================== */
function p4Items(w: string): Items {
  const g = C.group(); if (g.wait) return g.wait;
  if (w === 'c') { const d = g.daily(); if (typeof d === 'string') return d }
  const d = g.daily(), out: Item[] = [];
  const r = typeof d === 'string' ? null : C.winOf(d.dates, w);       // the window on the series' own dates (C1207-E01)
  for (const s of C.uniStocks()) {
    const v = g.net(s, w); if (!fin(v)) continue;
    const nv = g.nv(s, w);
    let pc: Num = null;
    if (typeof d !== 'string' && r) pc = pctlOwn(d.get(s.t), r[1], r[1] - r[0] + 1);
    out.push({ s, v, txt: rp(v, true), tag: fin(nv) ? `${pctNz(nv, 1, false)} of value` : undefined, x: { nv, pc } });
  }
  return out;
}

/* ============================== Nego + Cash ============================== */
export const boardWord = () => W.bar.boards[S.blk.board];
/** the non-regular rows of the Nego filters (board, brokers, class), and the sessions: the recent file's rows (the newest
    60 broker dates), or with `full` the year's rows (a Custom range before them, a broker filter for b1 and b3) */
export function nrRows(full = false): { rows: NRRow[]; sessions: string[]; E: number; nr: NonReg } | string {
  const nr = C.nonreg(full); if (typeof nr === 'string') return nr;
  const f = { board: S.blk.board, brokers: S.blk.brk === 'sel' ? S.blk.sel : [], cls: S.blk.cls, clsOf: C.clsOf() };
  const rows = nr.rows.filter(r => nrKeep(r, f)).map(r => nrOwn(r, f));
  const sessions = nr.sessions.length ? nr.sessions : [...new Set(nr.rows.map(r => r.d))].sort();
  return { rows, sessions, E: endIdx(sessions, C.base().brokerDate), nr };
}
/** a window's session range on the non-regular sessions */
export function nrWin(sessions: string[], E: number, w: string): [number, number] {
  if (w === 'c') { const c = C.custDates(); const a = sessions.findIndex(d => d >= c.from); return [a < 0 ? sessions.length : a, endIdx(sessions, c.to)] }
  return [E - C.nOf(w) + 1, E];
}
/** the per-stock aggregates of a window, within the universe and the per-stock floor */
export function nrStocks(w: string, full = C.custBefore(w)): { m: ReturnType<typeof nrPerStock>; rows: NRRow[]; n: number } | string {
  const r = nrRows(full); if (typeof r === 'string') return r;
  const [a, b] = nrWin(r.sessions, r.E, w); if (a < 0) return C.final(W.range.rows(r.sessions[0] ?? ''));
  const from = r.sessions[a], to = r.sessions[b], uni = new Set(C.uniStocks().map(s => s.t));
  const rows = r.rows.filter(x => x.d >= from && x.d <= to && uni.has(x.t));
  const m = nrPerStock(rows);
  for (const [t, o] of m) if (o.v < S.blk.floor) m.delete(t);
  return { m, rows: rows.filter(x => m.has(x.t)), n: b - a + 1 };
}
/** the regular value of a stock over a window (leaderboard-day value_*; Custom: the worker's) */
export function regValue(s: Stock, w: string): Num {
  if (w === '1') return s.v1; if (w === '5') return s.v5; if (w === '10') return s.v10; if (w === '20') return s.v20;
  return C.custFig(false).c?.byT.get(s.t)?.value ?? null;
}
/** b2's share of value over a Custom range is the worker's: a range the worker refuses is said on the card with the
    worker's reason, never dropped silently (C1207-F02 page side; which dates the picker offers is the user's decision) */
function regNote(id: string): string[] {
  if (wOf(id) !== 'c') return [];
  const why = C.custRefusal();
  return why ? [W.b2.noShare(why)] : [];
}
/** b6 over a Custom range: the Regular foreign net comes from overview-stocks, whose dates start later than the
    non-regular sessions; a range starting before them says so and names the first date it can answer (C1207-F03) */
export function b6Note(): string[] {
  if (wOf('b6') !== 'c') return [];
  const d = C.okOf(S.daily), c = C.custDates(); if (!d || !d.fnet.dates.length || !c.from) return [];
  return c.from < d.fnet.dates[0] ? [W.b6.regFrom(d.fnet.dates[0])] : [];
}
/** the notes of a range a panel answers only in part (the card's header and its window) */
export const rangeNotes = (id: string): string[] => (id === 'b2' ? regNote('b2') : id === 'b6' ? b6Note() : id === 'f5' ? f5Few() : []);
function b2Items(w: string): Items {
  const a = nrStocks(w); if (typeof a === 'string') return a;
  const out: Item[] = [], b = C.base();
  for (const [t, o] of a.m) {
    const s = b.stocks[b.byT.get(t) ?? -1]; if (!s) continue;
    const rv = regValue(s, w), sh = fin(rv) ? (o.v / (o.all + rv)) * 100 : null;
    out.push({ s, v: o.v, txt: rp(o.v), tag: fin(sh) ? `${pctNz(sh, 1, false)} of value` : undefined, x: { rows: o.rows, sh, nego: o.nego, cash: o.cash, prem: nrPrem(o), fnr: nrFNet(o) } });
  }
  return out;
}

/* ============================== the registry ============================== */
const rankCols = (measure: string, extra: (w: string) => Col<Item>[]) => (w: string) => [colT, colS, colClose(76), colR(w), colV(measure), ...extra(w)];
export const PANELS: Record<string, Panel> = {
  f1: {
    id: 'f1', tab: 'flow', title: () => W.f1.title(flowWord()).replace('  ', ' '), sub: () => `${W.f1.short(wOf('f1'), C.custLabel(), cap(flowWord()) || 'Group')}${baseGroup() ? '' : ' · ' + gDesc()}`,
    foot: () => W.f1.foot(flowWord() || 'group'), read: W.f1.read, ctl: WIN, views: [['list', W.f1.views.list], ['tm', W.f1.views.tm]],
    notes: () => (S.who.inv === 'D' && baseGroup() ? [W.domMirror] : []),
    ex: it => W.f1.ex(it.s.t, it.txt, C.wLabel(wOf('f1')), pctNz(it.x.nv as Num, 1, false)),
    rank: { bar: () => W.f1.bar(flowWord() || 'group'), tile: () => W.f1.tile(flowWord() || 'group'), items: f1Items, split: 'sign', sideHead: W.f1.sides as [string, string], sideSub: W.f1.sideSub as [string, string], dist: it => it.v, distFmt: v => rp(v, true), distLog: true, counts: ['buy', 'sell'],
      cols: rankCols('Net', () => [colX('nv', 'Net ÷ value', v => pctNz(v), 92, true), colV5, colTag]) },
  },
  f2: {
    id: 'f2', tab: 'flow', title: () => W.f2.title(cap(flowWord()) || 'Group'), sub: () => `${W.f2.short(wOf('f2'), C.custLabel(), cap(flowWord()) || 'Group')}${baseGroup() ? '' : ' · ' + gDesc()}`,
    foot: () => W.f2.foot, read: W.f2.read, ctl: { label: W.win.label, opts: [['1', '1D'], ['5', '5D'], ['c', W.win.custom]] },
    ex: it => W.f2.ex(it.s.t, rp(it.x.b as Num), rp(it.x.sl as Num), it.txt),
    rank: { bar: () => W.f2.bar, items: f2Items, split: 'ratio', sideHead: W.f2.sides as [string, string], sideSub: W.f2.sideSub as [string, string], dist: it => Math.log10(it.v), distFmt: v => times(Math.pow(10, v)), distLog: false, counts: ['buy > sell', 'sell > buy'],
      cols: rankCols('Buy ÷ sell', () => [colX('b', 'Buy', v => rp(v), 96), colX('sl', 'Sell', v => rp(v), 96), colX('net', 'Net', v => rp(v, true), 96, true), colV5]) },
  },
  f3: {
    id: 'f3', tab: 'flow', title: () => W.f3.title, sub: () => `${W.f3.short(wOf('f3'), C.custLabel())} · ${C.scopeDesc('f3')}`, foot: () => W.f3.foot(!C.follows('f3')), read: W.f3.read, readNow: () => (C.follows('f3') ? W.f3.readBar : W.f3.read),
    ctl: { label: W.win.label, opts: [['1', '1D'], ['5', '5D'], ['10', '10D'], ['c', W.win.custom]] },
    ex: it => W.f3.ex(it.s.t, it.txt, String(it.x.b3)),
    rank: { bar: () => W.f3.bar, items: f3Items, split: 'sign', sideHead: W.f3.sides as [string, string], sideSub: W.f3.sideSub as [string, string], dist: it => it.v, distFmt: v => snum(v), distLog: false, counts: ['acc', 'dist'],
      cols: rankCols('Score', w => [colX('b3', `Top 3 buyers (${C.wLabel(w)})`, v => String(v), 120), colX('s3', `Top 3 sellers (${C.wLabel(w)})`, v => String(v), 120), colTag]) },
  },
  f4: {
    id: 'f4', tab: 'flow', title: () => W.f4.title(flowWord()).replace('  ', ' '), sub: () => `${W.f4.short(flowWord() || 'group')}${baseGroup() ? '' : ' · ' + gDesc()}`, foot: () => W.f4.foot, read: W.f4.read,
  },
  f5: {
    id: 'f5', tab: 'flow', title: () => W.f5.title, sub: () => `${W.f5.short(wOf('f5'), C.custLabel())} · ${C.scopeDesc('f5')}`, foot: () => W.f5.foot, read: W.f5.read, notes: f5Few, ctl: WIN,
    ex: it => W.f5.ex(it.s.t, it.x.k as number, Math.round(it.x.cr3 as number), it.txt),
    rank: { bar: () => W.f5.bar, items: f5Items, split: 'top', sideHead: W.f5.sides as [string, string], sideSub: W.f5.sideSub as [string, string], dist: it => it.v, distFmt: v => num(v, 2), distLog: false, counts: ['', ''],
      cols: rankCols('CR3 − 3/k', () => [colX('k', 'Buyers k', v => int(v), 76), colX('cr3', 'CR3', v => pctNz(v, 0, false), 64), colX('p', 'Pctl', v => int(v), 56), colX('fn5', 'Foreign 5D', v => rp(v, true), 96, true)]) },
  },
  f6: {
    id: 'f6', tab: 'flow', title: () => W.f6.title, sub: () => `${W.f6.short(wOf('f6'), C.custLabel())} · ${C.scopeDesc('f6')}`, foot: () => W.f6.foot(!C.follows('f6')), read: W.f6.read,
    ctl: { label: W.win.label, opts: [['20', '1M'], ['5', '5D'], ['c', W.win.custom]] },
    ex: it => W.f6.ex(it.s.t, it.txt),
    rank: { bar: () => W.f6.bar, items: f6Items, split: 'sign', sideHead: W.f6.sides as [string, string], sideSub: W.f6.sideSub as [string, string], dist: it => it.v, distFmt: v => snum(v), distLog: false, counts: ['inst', 'retail'],
      cols: rankCols('Score', () => [colX('inst', 'Top inst. broker', v => String(v), 100), colX('share', 'Its share', v => pctNz(v, 1, false), 76), colV5]) },
  },
  p1: { id: 'p1', tab: 'who', title: () => W.p1.title, sub: () => `${W.p1.short(+wOf('p1'))} · ${gDesc()}`, foot: () => `${C.uniStocks().length && S.uni.sec.length + S.uni.ind.length + S.uni.idx.length ? W.p1.footUni : ''}${W.p1.foot}`, read: W.p1.read,
    notes: () => [...(S.uni.sec.length + S.uni.ind.length + S.uni.idx.length ? [] : [W.wholeMarket]), ...(S.who.inv === 'D' && baseGroup() ? [W.domMirror] : [])], ctl: { label: W.win.sessions, opts: [['20', '20'], ['60', '60'], ['120', '120']] } },
  p2: { id: 'p2', tab: 'who', title: () => W.p2.title(cap(flowWord()) || 'Group'), sub: () => W.p2.short(wOf('p2'), C.custLabel(), prevLabel(wOf('p2'))), foot: () => W.p2.foot, read: W.p2.read, notes: () => [W.everySector], ctl: WIN },
  p3: { id: 'p3', tab: 'who', title: () => W.p3.title, sub: () => W.p3.short(wOf('p3'), C.custLabel()), foot: () => W.p3.foot, read: W.p3.read, notes: () => [W.everySector], ctl: WIN },
  p4: {
    id: 'p4', tab: 'who', title: () => W.p4.title, sub: () => W.p4.short(wOf('p4'), C.custLabel()), foot: () => W.p4.foot, read: W.p4.read, ctl: WIN,
    ex: it => W.f1.ex(it.s.t, it.txt, C.wLabel(wOf('p4')), pctNz(it.x.nv as Num, 1, false)),
    rank: { bar: () => W.p4.bar, items: p4Items, split: 'sign', sideHead: W.p4.sides as [string, string], sideSub: W.p4.sideSub as [string, string], dist: it => it.v, distFmt: v => rp(v, true), distLog: true, counts: ['buy', 'sell'],
      cols: rankCols('Net', () => [colX('nv', 'Net ÷ value', v => pctNz(v), 92, true), colX('pc', W.table.pctl, v => int(v), 96, false, 'Percentile of this window\'s net among the stock\'s own same-length windows of the previous 252 sessions (at least 60)')]) },
  },
  p5: { id: 'p5', tab: 'who', title: () => W.p5.title, sub: () => W.p5.short(C.wLabel(wOf('p5'))), foot: () => W.p5.foot, read: W.p5.read, ctl: { label: W.win.label, opts: [['5', '5D'], ['10', '10D'], ['20', '1M']] } },
  p6: { id: 'p6', tab: 'who', title: () => W.p6.title, sub: () => W.p6.short, foot: () => W.p6.foot, read: W.p6.read, ctl: { label: W.win.order, opts: [['buy', W.p6.order.buy], ['sell', W.p6.order.sell]] } },
  spnet: { id: 'spnet', tab: 'who', title: () => W.spnet.title, sub: () => '', foot: () => W.spnet.foot, read: W.spnet.read },
  spcons: { id: 'spcons', tab: 'who', title: () => W.spcons.title, sub: () => '', foot: () => W.spcons.foot, read: W.spcons.read },
  b1: { id: 'b1', tab: 'blk', title: () => W.b1.title, sub: () => W.b1.short(boardWord(), +wOf('b1')), foot: () => '', info: () => W.b1.info(boardWord(), C.blkBrokers()), read: W.b1.read, notes: () => [W.b1Note], ctl: { label: W.win.sessions, opts: [['20', '20'], ['60', '60'], ['120', '120']] } },
  b2: {
    id: 'b2', tab: 'blk', title: () => W.b2.title, sub: () => W.b2.short(boardWord(), wOf('b2'), C.custLabel()), foot: () => '', info: () => W.b2.info(boardWord()), read: W.b2.read, ctl: WIN, notes: () => regNote('b2'),
    rank: { bar: () => W.b2.bar(boardWord()), items: b2Items, split: 'top', sideHead: W.b2.sides as [string, string], sideSub: W.b2.sideSub as [string, string], dist: it => it.v, distFmt: v => rp(v), distLog: true, counts: ['', ''],
      cols: rankCols('Value', () => [colX('rows', 'Rows', v => int(v), 56), colX('sh', 'Share of value', v => pctNz(v, 1, false), 96), colX('prem', 'Premium', v => pctNz(v), 84, true), colX('fnr', 'Foreign net (non-reg)', v => rp(v, true), 120, true)]) },
  },
  b4: { id: 'b4', tab: 'blk', info: () => [[W.b4.cols.t, W.b4.info.t], [W.b4.cols.prem, W.b4.info.prem], [W.b4.cols.buy, W.b4.info.buy], [W.b4.cols.sell, W.b4.info.sell]], title: () => W.b4.title, sub: () => W.b4.short(boardWord(), wOf('b4'), C.custLabel()), foot: () => '', read: W.b4.read, ctl: WIN },
  b6: { id: 'b6', tab: 'blk', info: () => [[W.b6.cols.nr, W.b6.info.nr(boardWord())], [W.b6.cols.reg, W.b6.info.reg], [W.b6.cols.tot, W.b6.info.tot], [W.b6.cols.dir, W.b6.info.dir]], title: () => W.b6.title, sub: () => W.b6.short(boardWord(), wOf('b6'), C.custLabel()), foot: () => '', read: W.b6.read, ctl: WIN, notes: () => b6Note() },
  b3: { id: 'b3', tab: 'blk', title: () => W.b3.title, sub: () => W.b3.short(boardWord(), wOf('b3'), C.custLabel()), foot: () => '', info: () => W.b3.info(boardWord()), read: W.b3.read, ctl: { label: W.win.label, opts: [['5', '5D'], ['20', '1M'], ['c', W.win.custom]] } },
  b5: { id: 'b5', tab: 'blk', info: () => [[W.b5.cols.prem, W.b5.info.prem], [W.b5.cols.x, W.b5.info.x]], title: () => W.b5.title, sub: () => W.b5.short(boardWord(), wOf('b5'), C.custLabel()), foot: () => '', read: W.b5.read, ctl: WIN },
};
/* C1207-D12: every card's subtitle (and its window's) names the date its window ends on, the broker date; a Custom window
   names its own range already */
for (const p of Object.values(PANELS)) { const own = p.sub; p.sub = () => { const t = own(); return t && S.w[p.id] !== 'c' ? `${t} · ${W.win.to9(C.base().brokerDate)}` : t } }
export const ORDER: Record<Tab, string[]> = { flow: ['f1', 'f2', 'f4', 'f3', 'f5', 'f6'], who: ['p1', 'p2', 'p4', 'p5', 'p3', 'p6'], blk: ['b1', 'b2', 'b4', 'b6', 'b3', 'b5'] };
export const SIDE_TABLES = ['spnet', 'spcons'];

/** a ranked panel's two lists of n each (sign: positive / negative; ratio: above / below 1; top: ranks 1..n, n+1..2n) */
export function splitItems(p: Panel, items: Item[], n: number): [Item[], Item[]] {
  const r = p.rank!; const rk: Ranked<Item>[] = items.map(x => ({ t: x.s.t, v: x.v, x }));
  if (r.split === 'top') { const all = rk.sort((a, b) => b.v - a.v || (a.t < b.t ? -1 : 1)).map(x => x.x); return [all.slice(0, n), all.slice(n, 2 * n)] }
  const [a, b] = sides(rk, n, r.split === 'ratio' ? 1 : 0);
  return [a.map(x => x.x), b.map(x => x.x)];
}
export const toListRow = (p: Panel, it: Item, sideIx: number, tile = false): ListRow => ({
  t: it.s.t, v: it.v, txt: it.txt, tag: it.tag, tagCls: it.tagCls, tip: tipOf(it.s, `${esc(p.rank ? it.txt : '')}${it.tag ? ' · ' + esc(it.tag) : ''}`) + `<div class="tipb">${esc(tile && p.rank!.tile ? p.rank!.tile() : p.rank!.bar())}</div>`,
  tone: p.rank!.split === 'top' ? 'nv' : sideIx === 0 ? 'up' : 'down', bar: p.rank!.split === 'ratio' ? Math.log10(it.v) : undefined,
});
/** the two columns' heads and lines. A panel with one order in two columns (`top`: its words name the measure) says the
    ranks its columns hold, `n` a side: "Rank 1–20" and "Rank 21–40" in the window, not the card's 1–10 and 11–20 */
export function sideWords(p: Panel, n: number): { head: [string, string]; sub: [string, string] } {
  const { split, sideHead: h, sideSub: s } = p.rank!;
  return split !== 'top' ? { head: h, sub: s } : { head: [`Rank 1–${n}`, `Rank ${n + 1}–${2 * n}`], sub: [`${h[0]} · ${s[0]}`, `${h[1]} · ${s[1]} ${n}`] };
}
/** the two list columns of a ranked panel (card: 10 per side; window: 20) */
export function rankLists(p: Panel, items: Item[], n: number): string {
  const [a, b] = splitItems(p, items, n), r = p.rank!, w = sideWords(p, n), A = a.map(x => toListRow(p, x, 0)), B = b.map(x => toListRow(p, x, 1));
  // one order in two columns has one scale: rank 11's bar is its size against rank 1's (it was drawn against its own column)
  const max = r.split === 'top' ? Math.max(0, ...A.map(x => Math.abs(x.bar ?? x.v))) : undefined;
  return `<div class="lbb">${listCol(w.head[0], w.sub[0], A, { sel: S.sel })}${listCol(w.head[1], w.sub[1], B, { sel: S.sel, start: r.split === 'top' ? n : 0, max, empty: r.split === 'top' && A.length ? W.noMore : undefined })}</div>`;
}
/** the stock tooltip of a row (D-31: the figures too) */
export { tipOf };

/* ============================== the Participants' group series ============================== */
/** the group's per-session net (p1): the market's, or (with a Universe pick) the sum of the picked stocks by date */
export function p1Series(): { dates: string[]; net: Num[]; buy: Num[]; share: Num[]; uni: boolean } | string {
  const g = C.group(); if (g.wait) return g.wait;
  const uniOn = S.uni.sec.length + S.uni.ind.length + S.uni.idx.length > 0;
  if (!uniOn) { const m = g.market(); if (typeof m === 'string') return m; const E = endIdx(m.dates, C.base().brokerDate); return { dates: m.dates.slice(0, E + 1), net: m.net.slice(0, E + 1), buy: m.buy.slice(0, E + 1), share: m.share.slice(0, E + 1), uni: false } }
  const d = g.daily(); if (typeof d === 'string') return d;
  // a session where no picked stock has a value has no figure (null, never a made-up 0: C1207-A05)
  const E = endIdx(d.dates, C.base().brokerDate), dates = d.dates.slice(0, E + 1), net: Num[] = dates.map(() => null);
  for (const s of C.uniStocks()) { const a = d.get(s.t); if (!a) continue; dates.forEach((_, i) => { const v = a[i]; if (fin(v)) net[i] = (net[i] ?? 0) + v }) }
  return { dates, net, buy: dates.map(() => null), share: dates.map(() => null), uni: true };
}
/** the sector sums of the group (p2, p3): every sector of the liquidity universe; the Universe picks highlighted */
export function sectorSums(w: string): { rows: { sec: string; n: number; last: Num; prev: Num; val: Num; pc: Num; picked: boolean }[] } | string {
  const g = C.group(); if (g.wait) return g.wait;
  const d = g.daily(); if (typeof d === 'string') return d;
  // the window on the series' own dates (C1207-E01); a range the series does not reach is said, not cut (C1207-F03)
  const r = C.winOf(d.dates, w); if (!r) return C.final(W.range.series(d.dates[0] ?? ''));
  const E = r[1], n = E - r[0] + 1;
  const by = new Map<string, Stock[]>();
  for (const s of C.liqStocks()) { if (!by.has(s.sector)) by.set(s.sector, []); by.get(s.sector)!.push(s) }
  const rows = [...by].map(([sec, st]) => {
    const series: Num[] = d.dates.map(() => null);                      // no stock with a value: no figure (C1207-A05)
    for (const s of st) { const a = d.get(s.t); if (!a) continue; for (let i = 0; i <= E; i++) { const v = a[i]; if (fin(v)) series[i] = (series[i] ?? 0) + v } }
    // a stock that did not trade in the window has no value and adds nothing; no value at all = not known (ERRORS M1097)
    const vals = st.map(s => (w === 'c' ? C.custFig(false).c?.byT.get(s.t)?.value ?? null : regValue(s, w)));
    return { sec, n: st.length, last: sumRange(series, E - n + 1, E), prev: sumRange(series, E - 2 * n + 1, E - n), val: vals.some(fin) ? (vals as Num[]).reduce<number>((a, b) => a + (fin(b) ? b : 0), 0) : null, pc: pctlOwn(series, E, n), picked: S.uni.sec.includes(sec) };
  });
  return { rows };
}
/** the window before the chosen one, by name: the same words for a preset ("5D"), its own dates for a Custom range (the
    chosen range's stood for both, ERRORS M1097) */
export function prevLabel(w: string): string {
  const g = C.group(), d = g.wait ? null : g.daily(), r = w === 'c' && d && typeof d !== 'string' ? C.winOf(d.dates, w) : null;
  if (!r || typeof d === 'string' || !d) return C.wLabel(w);
  const n = r[1] - r[0] + 1, a = r[0] - n, b = r[0] - 1;
  return b < 0 ? '—' : `${dShort(d.dates[Math.max(0, a)])}${n > 1 ? ` – ${dShort(d.dates[b])}` : ''}`;
}
/** the per-stock day figures of the group from its daily series (p5, p6, sp-net, sp-cons), with the dates of that series:
    a chart of a stock reads `a`, `E` and `dates` from one object, so its bars, dates and closes always belong to one group
    (C1207-E01: the window's group's series was drawn on the page's group's dates) */
export interface DayFig { s: Stock; a: Num[] | undefined; E: number; dates: string[]; b5: number | null; b20: number | null; b60: number | null; s20: number | null; streak: number; n1: Num; n5: Num; n20: Num; nv5: Num; nv20: Num }
export function dayFigs(w: Who = S.who): DayFig[] | string {
  const g = C.group(w); if (g.wait) return g.wait;
  const d = g.daily(); if (typeof d === 'string') return d;
  const E = endIdx(d.dates, C.base().brokerDate), dates = d.dates;
  return C.uniStocks().map(s => { const a = d.get(s.t); return { s, a, E, dates, b5: buyDays(a, E - 4, E), b20: buyDays(a, E - 19, E), b60: buyDays(a, E - 59, E), s20: sellDays(a, E - 19, E), streak: streak(a, E), n1: g.net(s, '1'), n5: g.net(s, '5'), n20: g.net(s, '20'), nv5: g.nv(s, '5'), nv20: g.nv(s, '20') } });
}

/* ============================== the scatters' specs ============================== */
/** an axis span that leaves out the 1% at each end (a stock beyond it is drawn at the edge, its tooltip keeps its value):
    one outlier no longer flattens every other dot (the real file: one 5-day return above +100%) */
export function span(v: number[]): [number, number] {
  const s = v.slice().sort((a, b) => a - b), q = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
  return s.length >= 50 ? [q(0.01), q(0.99)] : [s[0], s[s.length - 1]];
}
export function f4Dots(): { dots: Dot[]; F: { x0: number; x1: number; y0: number; y1: number } } | string {
  const g = C.group(); if (g.wait) return g.wait;
  const pts = C.uniStocks().map(s => ({ s, n: g.net(s, '5'), r: s.r5 })).filter(o => fin(o.n) && fin(o.r)) as { s: Stock; n: number; r: number }[];
  if (!pts.length) return W.noRows;
  const byN = pts.slice().sort((a, b) => b.n - a.n), top = new Set(byN.slice(0, 20).map(o => o.s.t)), bot = new Set(byN.slice(-20).map(o => o.s.t));
  const lab = new Set([...byN.slice(0, 6), ...byN.slice(-6)].map(o => o.s.t));
  const dots: Dot[] = pts.map(o => {
    const z = g.z(o.s), zt = fin(z.z) ? `z ${snum(z.z, 2)} · pctl ${int(z.p)}` : '';
    return { t: o.s.t, x: symlog(o.n), y: o.r, r: Math.max(2.4, Math.min(12, 2.4 + Math.sqrt((o.s.size ?? 0) / 1e9) * 0.9)), tone: top.has(o.s.t) ? 'up' : bot.has(o.s.t) ? 'down' : 'mute', label: lab.has(o.s.t),
      tip: `<span class="d">${esc(o.s.t)} · ${esc(o.s.name)}</span><div class="r"><span>Net 5D</span><b class="${cls(o.n)}">${rp(o.n, true)}</b></div><div class="r"><span>Return 5D</span><b class="${cls(o.r)}">${pctNz(o.r)}</b></div>${zt ? `<div class="r"><span>5-session net</span><b>${esc(zt)}</b></div>` : ''}` };
  });
  const xs = dots.map(d => d.x), xr = Math.max(...xs.map(Math.abs)) * 1.06 || 1, [y0, y1] = span(dots.map(d => d.y)), py = (y1 - y0 || 1) * 0.06;
  return { dots, F: { x0: -xr, x1: xr, y0: y0 - py, y1: y1 + py } };
}
export function p5Dots(): { dots: Dot[]; F: { x0: number; x1: number; y0: number; y1: number }; n: number } | string {
  const g = C.group(); if (g.wait) return g.wait;
  const d = g.daily(); if (typeof d === 'string') return d;
  const n = +wOf('p5'), E = endIdx(d.dates, C.base().brokerDate), dots: Dot[] = [];
  for (const s of C.uniStocks()) {
    const a = d.get(s.t), k = buyDays(a, E - n + 1, E), nv = g.nv(s, String(n)), net = g.net(s, String(n));
    if (k === null || !fin(nv)) continue;
    const j = ((s.t.charCodeAt(0) * 7 + s.t.charCodeAt(s.t.length - 1) * 13) % 100) / 100 - 0.5;    // a fixed jitter per ticker (no randomness)
    dots.push({ t: s.t, x: k + j * 0.5, y: nv, r: 3.2, tone: nv > 0 && k > n / 2 ? 'up' : nv < 0 && k < n / 2 ? 'down' : 'mute', label: false,
      tip: `<span class="d">${esc(s.t)} · ${esc(s.name)}</span><div class="r"><span>${esc(W.p5.tip(k, n))}</span></div><div class="r"><span>Net ${n}D</span><b class="${cls(net)}">${rp(net, true)} (${pctNz(nv)} of value)</b></div>` });
  }
  if (!dots.length) return W.noRows;
  const byY = dots.slice().sort((a, b) => b.y - a.y); for (const x of [...byY.slice(0, 5), ...byY.slice(-5)]) x.label = true;
  const [y0, y1] = span(dots.map(x => x.y)), py = (y1 - y0 || 1) * 0.06;
  return { dots, F: { x0: -0.5, x1: n + 0.5, y0: y0 - py, y1: y1 + py }, n };
}
/** b3 compares a window with the stock's previous 252 same-length windows (D-20, model.ownAvgRatio) */
export const B3_BACK = 252;
/** whether b3 can answer window `w`: its start needs 252 sessions before it. The recent file lists every session of the
    year, so a window that starts too early is said before the year's rows are asked for (C1207-F04: the full 1.66 MB file
    was loaded, then "No stock in this window"; its old condition compared the file's length, never the window's start) */
export function b3Range(sessions: string[], E: number, w: string): string | null {
  const [w0] = nrWin(sessions, E, w);
  return w0 >= B3_BACK ? null : C.final(W.b3.history(sessions[0] ?? '', sessions[B3_BACK] ?? null));
}
export function b3Dots(): { dots: Dot[]; F: { x0: number; x1: number; y0: number; y1: number } } | string {
  const w = wOf('b3');
  const rec = nrRows(false); if (typeof rec === 'string') return rec;
  const no = b3Range(rec.sessions, rec.E, w); if (no) return no;
  const full = C.blkBrokers() || C.custBefore(w);
  const r = nrRows(full); if (typeof r === 'string') return r;
  const a = nrStocks(w, full); if (typeof a === 'string') return a;
  if (w === 'c' && !C.custFig(false).c) return C.custFig(false).wait as string;
  const [w0, w1] = nrWin(r.sessions, r.E, w), n = w1 - w0 + 1, b = C.base(), dots: Dot[] = [];
  // each stock's value per session: the recent file's series, or the rows' sums under a broker filter (the same numbers
  // without one: tests/split.test.ts)
  const per = C.blkBrokers() ? (() => { const m = new Map<string, number[]>(), at = new Map(r.sessions.map((d, i) => [d, i]));
    for (const x of r.rows) { if (!a.m.has(x.t)) continue; let p = m.get(x.t); if (!p) m.set(x.t, (p = r.sessions.map(() => 0))); const i = at.get(x.d); if (i !== undefined) p[i] += nrVal(x) }
    return m })() : nrStockSeries(r.nr, a.m.keys(), S.blk.board);
  for (const [t, o] of a.m) {
    const s = b.stocks[b.byT.get(t) ?? -1]; if (!s) continue;
    const rv = regValue(s, w), sh = fin(rv) ? (o.v / (o.all + rv)) * 100 : null, ratio = ownAvgRatio(per.get(t) ?? [], w1, n, 0, B3_BACK);
    if (!fin(sh) || !fin(ratio) || ratio <= 0) continue;
    const y = Math.log10(ratio);
    dots.push({ t, x: sh, y, r: 3.4, tone: ratio >= 5 ? 'nv' : 'mute', label: ratio >= 5, tip: `<span class="d">${esc(t)} · ${esc(s.name)}</span><div class="r"><span>${esc(boardWord())}</span><b>${rp(o.v)}</b></div><div class="r"><span>Share of its value</span><b>${pctNz(sh, 1, false)}</b></div><div class="r"><span>× own 1Y average</span><b>${times(ratio)}</b></div>` });
  }
  if (!dots.length) return W.noRows;
  const ys = dots.map(x => x.y), y0 = Math.min(-0.5, ...ys), y1 = Math.max(1, ...ys);
  return { dots, F: { x0: 0, x1: Math.min(100, Math.max(...dots.map(x => x.x)) * 1.08 || 1), y0: y0 - 0.1, y1: y1 + 0.1 } };
}
export const SC = {
  f4: { xTitle: W.f4.x, yTitle: W.f4.y, xChip: (u: number) => rp(unsymlog(u), true), yChip: (v: number) => pctNz(v, 1), ticks: (F: { x0: number; x1: number; y0: number; y1: number }) => ({ x: symTicks(F.x0, F.x1), y: linTicks(F.y0, F.y1, v => pctNz(v, 0)) }) },
  p5: { yTitle: W.p5.y, xChip: (v: number) => String(Math.round(v)), yChip: (v: number) => pctNz(v, 1), ticks: (F: { x0: number; x1: number; y0: number; y1: number }) => ({ x: Array.from({ length: Math.round(F.x1 - 0.5) + 1 }, (_, i) => [i, String(i)] as [number, string]).filter((_, i, a) => a.length <= 11 || i % 5 === 0), y: linTicks(F.y0, F.y1, v => pctNz(v, 0)) }) },
  b3: { yTitle: W.b3.y, xChip: (v: number) => pctNz(v, 1, false), yChip: (v: number) => times(Math.pow(10, v)), ticks: (F: { x0: number; x1: number; y0: number; y1: number }) => ({ x: linTicks(F.x0, F.x1, v => pctNz(v, 0, false)), y: logTicks(F.y0, F.y1) }) },
};
export { levelTag, dShort };
