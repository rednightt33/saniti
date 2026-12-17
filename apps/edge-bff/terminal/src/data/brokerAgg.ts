/* EXEC-TERMINAL-POPOUT W1 + I2 (user 2026-10-27: "Yes, diperbesar dan ditambahkan fungsi-fungsi lain yang lebih
   detail"; "tanpa frekuensi dulu."): the sums behind the panel windows, from the published broker summary rows
   [broker, investor, board, buyValue, sellValue, buyLots, sellLots] of each session. One lot is 100 shares, so an
   average price is value / (lots × 100). */
import type { BrokerRow } from './types';
import { GROUPS, entryLabel, entryString, parseEntry, typeOfInvestors } from '../../../shared/broker-entries';

export type RowsOf = (d: number) => BrokerRow[];
/** one broker's sums over a period: buy and sell value (Rp), buy and sell lots */
export interface Agg { b: string; bv: number; sv: number; bl: number; sl: number }

const pass = (r: BrokerRow, inv: string, board: string) => (inv === 'All' || r[1] === inv) && (board === 'All' || r[2] === board);

/** sessions f..t (inclusive) summed per broker, for one investor type and board ('All' = every one) */
export function aggregate(rowsOf: RowsOf, f: number, t: number, inv = 'All', board = 'All'): Agg[] {
  const m = new Map<string, Agg>();
  for (let d = f; d <= t; d++) for (const r of rowsOf(d)) {
    if (!pass(r, inv, board)) continue;
    const o = m.get(r[0]) || { b:r[0], bv:0, sv:0, bl:0, sl:0 };
    o.bv += r[3]; o.sv += r[4]; o.bl += r[5]; o.sl += r[6]; m.set(r[0], o);
  }
  return [...m.values()];
}

/** the average price of a value over lots; null when no lot was traded */
export const avgPrice = (value: number, lots: number): number | null => lots ? value / (lots * 100) : null;

/** the broker sessions inside a date span: the first on or after `from`, the last on or before `to`; null when none */
export function sessionSpan(dates: string[], from: string, to: string): [number, number] | null {
  let f = -1, t = -1;
  for (let i = 0; i < dates.length; i++) { if (f < 0 && dates[i] >= from) f = i; if (dates[i] <= to) t = i }
  return f < 0 || t < 0 || f > t ? null : [f, t];
}

/* ---- Broker summary table ---- */
export type SumKey = 'b' | 'bl' | 'bv' | 'ba' | 'sl' | 'sv' | 'sa' | 'nv' | 'nl' | 'share';
export interface SumRow extends Agg { ba: number | null; sa: number | null; nv: number; nl: number; share: number }
export interface SumSide { rows: SumRow[]; count: number; total: SumRow }
export interface SumSides { left: SumSide; right: SumSide; total: SumRow }

const sumRow = (b: string, list: Agg[], gross: number): SumRow => {
  const s = (k: 'bv' | 'sv' | 'bl' | 'sl') => list.reduce((t, x) => t + x[k], 0);
  const bv = s('bv'), sv = s('sv'), bl = s('bl'), sl = s('sl');
  return { b, bv, sv, bl, sl, ba:avgPrice(bv, bl), sa:avgPrice(sv, sl), nv:bv - sv, nl:bl - sl, share:gross ? (bv + sv) / gross * 100 : 0 };
};

/** EXEC-TERMINAL-BS-SIDE (user 2026-10-28: "dijajarin aja kiri dan kanan. Kalau semakin scroll down, ya berarti
    value-nya semakin kecil"): the two sides of the Broker summary window, largest first. Net: the net buyers by net
    value (left) and the net sellers by how much they sold net (right); a broker with no net stays on neither side.
    Gross: the buyers by buy value (left) and the sellers by sell value (right); a broker who bought and sold is on
    both. `share` is the broker's buy plus sell value over the period's (the shares of all brokers sum to 100%). Each
    side keeps its first `limit` rows (null: all) of those matching `search`; its `count` and `total` cover every
    matching broker of that side, `total` (outside the sides) every broker of the period. */
export function sidesTable(list: Agg[], o: { mode: 'net' | 'gross'; limit: number | null; search?: string }): SumSides {
  const gross = list.reduce((s, x) => s + x.bv + x.sv, 0);
  const q = (o.search || '').trim().toUpperCase();
  const all = list.filter(x => !q || x.b.includes(q)).map(x => sumRow(x.b, [x], gross));
  const net = o.mode === 'net';
  const key = (r: SumRow, left: boolean) => net ? (left ? r.nv : -r.nv) : (left ? r.bv : r.sv);
  /* EXEC-QA5-FIX (QA 2026-11-07, S-05): in Gross a side's share is of its own side, the buyers' buy value over the period's
     buy value and the sellers' sell value over its sell value (each side sums to 100%); "buy + sell over buy + sell" put
     every broker on both sides and the two totals added up to 199.8% */
  const sideTot = (left: boolean) => list.reduce((t, x) => t + (left ? x.bv : x.sv), 0);
  const side = (left: boolean): SumSide => {
    const rows = all.filter(r => key(r, left) > 0).sort((a, b) => key(b, left) - key(a, left) || a.b.localeCompare(b.b));
    const tot = sideTot(left), own = (r: SumRow): SumRow => net ? r : { ...r, share:tot ? (left ? r.bv : r.sv) / tot * 100 : 0 };
    const kept = (o.limit == null ? rows : rows.slice(0, o.limit)).map(own);
    return { rows:kept, count:rows.length, total:own(sumRow('Total', rows, gross)) };
  };
  return { left:side(true), right:side(false), total:sumRow('Total', list, gross) };
}

/* ---- Broker inventory ---- */
export interface InvSeries { b: string; daily: number[]; cum: number[]; agg: Agg }
export interface InvStats { end: number; hi: number; lo: number }

/** each broker's net per session f..t (lots or value) and its running sum from 0, with its period sums */
export function inventory(rowsOf: RowsOf, f: number, t: number, brokers: string[], inv = 'All', board = 'All', unit: 'lot' | 'value' = 'lot'): InvSeries[] {
  const out = brokers.map(b => ({ b, daily:[] as number[], cum:[] as number[], agg:{ b, bv:0, sv:0, bl:0, sl:0 } }));
  const at = new Map(out.map((s, k) => [s.b, k]));
  for (let d = f; d <= t; d++) {
    const day = out.map(() => 0);
    for (const r of rowsOf(d)) {
      const k = at.get(r[0]);
      if (k === undefined || !pass(r, inv, board)) continue;
      const a = out[k].agg; a.bv += r[3]; a.sv += r[4]; a.bl += r[5]; a.sl += r[6];
      day[k] += unit === 'lot' ? r[5] - r[6] : r[3] - r[4];
    }
    out.forEach((s, k) => { s.daily.push(day[k]); s.cum.push((s.cum.at(-1) ?? 0) + day[k]) });
  }
  return out;
}

/* ---- EXEC-FEATURE-ADD-17DEC FA4 and FA5 (the user 2026-12-17: "FA4 benar", "FA5 setuju", UD412 "Pakai B4";
   CHART_INTERACTIONS.md C20): a broker inventory line split by investor type, and its group by the sign of its net. Pure,
   for every place that splits a broker's position by its clients (Broker Inventory on the price chart; the Broker
   inventory panel and window read the same rule) ---- */

/** one line of a split list: `entry` the typed entry drawn ("AK:F"), `from` the list's own entry it comes from (its colour,
    its Keep and its ×), `side` the investor side of a split line (null for a line of every client) */
export interface SplitLine { entry: string; from: string; side: 'F' | 'D' | null }
/** Each entry of a broker list (shared/broker-entries.ts forms) as the lines it draws. Split off: the entry itself, side
    null. Split on: one line per investor type the entry covers, Foreign first ("AK" with both types on the Investor type
    row: "AK:F" and "AK:D"; "AK:FD" the same; "AK:F" stays one Foreign line; a group "@inst:FD" splits as a broker).
    An entry that is not one of the forms is kept as it is. */
export function splitEntries(list: readonly string[], investors: unknown, split: boolean): SplitLine[] {
  return list.flatMap(from => {
    const e = parseEntry(from);
    if (!split || !e) return [{ entry:from, from, side:null }];
    const t = e.type ?? typeOfInvestors(investors), sides = t === 'FD' ? (['F', 'D'] as const) : [t];
    return sides.map(side => ({ entry:entryString({ ...e, type:side }), from, side }));
  });
}
/** a split line's words on the page and its badge: "AK·F", "AK·D"; a line of every client its entry's words */
export const splitName = (l: SplitLine) => {
  if (!l.side) return entryLabel(l.entry);
  const e = parseEntry(l.entry); return `${e?.group ? GROUPS[e.group].label : e?.code ?? l.entry}·${l.side}`;
};

const rgbOf = (hex: string): [number, number, number] => { const h = hex.replace('#', ''), f = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [0, 2, 4].map(k => parseInt(f.slice(k, k + 2), 16)) as [number, number, number] };
const hexOf = (c: number[]) => '#' + c.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
/** WCAG relative luminance of a #rrggbb colour */
export function luminance(hex: string): number {
  const [r, g, b] = rgbOf(hex).map(v => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4 });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
/** WCAG contrast ratio of two #rrggbb colours (1 to 21) */
export function contrast(a: string, b: string): number {
  const x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
/** the dark text of a light badge (the design system's ink, --text) */
export const SPLIT_INK = '#171717';
/** the light text of a dark badge */
export const BADGE_WHITE = '#ffffff';
/** UD427 A (the user 2026-12-17, the table of UD421-UD432): the text of a line's end badge (C20) on its fill, chosen by
    contrast: white on a dark fill, the ink (SPLIT_INK) on a light one, whichever reads the higher (the one that reads 4.5:1
    or more, design system decision 12, where either does: no colour lets both). Before, every Foreign or Both badge had
    white text, about 2:1 on the amber palette colour #f5a623. A Domestic badge's lighter shade (splitShade) always takes
    the ink. The one rule of every C20 badge (KS-23): the price chart's axis badges and line tags (app/indicators.ts
    EndLabels: FL23, FL51, FL52) and the Broker inventory window's (app/invWindow.ts). A fill that is not a #rgb or #rrggbb
    colour keeps white, as before */
export function badgeInk(fill: string): string {
  if (!/^#(?:[0-9a-f]{3}){1,2}$/i.test(fill)) return BADGE_WHITE;
  return contrast(fill, BADGE_WHITE) >= contrast(fill, SPLIT_INK) ? BADGE_WHITE : SPLIT_INK;
}
/** C20 (UD412 B4): the Domestic line's colour, a lighter shade of its broker's colour: the colour mixed with white, from
    60 % colour, lightened until the dark text on its badge reads at 4.5:1 or more (design system decision 12) and it stands
    at least 48 (RGB distance) from every other colour of the chart (`others`). The one rule of the shade: the price chart's
    Loaders / Broker Inventory box (FA5) and the Broker inventory window (FA6, data/invWindow.ts) both read it (KS-23) */
export function splitShade(hex: string, others: readonly string[] = []): string {
  const c = rgbOf(hex);
  for (let w = 0.4; w <= 0.951; w += 0.05) {
    const s = hexOf(c.map(v => v + (255 - v) * w)), m = rgbOf(s);
    const far = others.every(o => o.toLowerCase() === hex.toLowerCase() || Math.hypot(...rgbOf(o).map((v, k) => v - m[k])) >= 48);
    if (contrast(s, SPLIT_INK) >= 4.5 && far) return s;
  }
  return hexOf(c.map(v => v + (255 - v) * 0.95));
}

/** FA4 (UD409): a line's group by its net over the period (its last value): above 0 "accum", below 0 "dist", 0 or none "flat" */
export type NetGroup = 'accum' | 'dist' | 'flat';
export const netGroup = (net: number | null | undefined): NetGroup => net == null || !Number.isFinite(net) || net === 0 ? 'flat' : net > 0 ? 'accum' : 'dist';
/** whether a line of that group is shown with the box's two checkboxes: Net accum shows the lines above 0, Net dist those
    below 0; a line at 0 (or with no value) is neither, so it shows only while both are on (the list as before FA4) */
export const netShown = (g: NetGroup, accum: boolean, dist: boolean) => g === 'accum' ? accum : g === 'dist' ? dist : accum && dist;
/** the box's rows in their groups: Net accum, then Net dist, then the flat ones, each from its largest net (by size) */
export function netGroups<T extends { net: number | null }>(rows: readonly T[]): { group: NetGroup; rows: T[] }[] {
  const by = (g: NetGroup) => rows.filter(r => netGroup(r.net) === g).sort((a, b) => Math.abs(b.net ?? 0) - Math.abs(a.net ?? 0));
  return (['accum', 'dist', 'flat'] as const).map(group => ({ group, rows:by(group) })).filter(x => x.rows.length);
}

/** the last, highest and lowest value of a series (0 for an empty one) */
export function invStats(v: number[]): InvStats {
  return v.length ? { end:v[v.length - 1], hi:Math.max(...v), lo:Math.min(...v) } : { end:0, hi:0, lo:0 };
}

/** CSV text: a header line and one line per row; a cell with a comma, quote or line break is quoted */
/* EXEC-QA5-FIX (S-07): a number keeps at most 6 decimals, so a sum of fractional lots reads 418352.84, not
   418352.83999999997; a context line (what the table is: ticker, period, filters) may lead the header */
export function toCsv(head: string[], rows: (string | number | null)[][], context?: string): string {
  const cell = (v: string | number | null) => { const s = v == null ? '' : typeof v === 'number' ? String(+v.toFixed(6)) : String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s };
  return [...(context ? [[context]] : []), head, ...rows].map(r => r.map(cell).join(',')).join('\n');
}

/** EXEC-TERMINAL-TOPSPLIT (user 2026-10-29: "pakai versi ini saja, tapi di balik ya, yang tebal = domestic"): the parts of a
    Top brokers bar. The bar's length stays the broker's net; inside it, the investor types that go the net's way, in
    proportion, Domestic first (beside the middle line, solid) then Foreign (faded). A type that went the other way is not
    drawn (the hover says it). */
export function splitParts(foreign: number, domestic: number, side: 'buy' | 'sell'): { k: 'D' | 'F'; share: number }[] {
  const same = ([['D', domestic], ['F', foreign]] as ['D' | 'F', number][]).filter(([, v]) => side === 'buy' ? v > 0 : v < 0);
  const tot = same.reduce((s, [, v]) => s + Math.abs(v), 0);
  return tot ? same.map(([k, v]) => ({ k, share:Math.abs(v) / tot })) : [];
}
/** the bar's fill: `width` % of the track, split as splitParts */
export const splitFill = (width: number, foreign: number, domestic: number, side: 'buy' | 'sell') =>
  `<div class="fill split" style="width:${width.toFixed(1)}%">${splitParts(foreign, domestic, side)
    .map(p => `<i class="${p.k === 'F' ? 'f' : 'd'}" style="width:${(p.share * 100).toFixed(1)}%"></i>`).join('')}</div>`;
export const SPLIT_LEGEND = '<span class="split-leg"><span><i class="d"></i>Domestic</span><span><i class="f"></i>Foreign</span></span>';

/** EXEC-INV-SYNC (user 2026-11-01: "user ngeklik di panel broker, let's say dia klik KZ ... otomatis broker inventory juga
    display broker inventory untuk broker tersebut"): a broker list after a broker is picked, by the panel's own rule (the
    Broker inventory panel, broker.ts pick): a broker already in it changes nothing; otherwise it is added at the end and
    the oldest leaves when the list is past `max`. The same array back when nothing changes. */
export function withPicked(list: string[], code: string, max: number): string[] {
  if (list.includes(code)) return list;
  const out = [...list, code];
  return out.length > max ? out.slice(out.length - max) : out;
}

/* ---- EXEC-BROKER-INV-PANEL (user 2026-11-06: "untuk top brokers bisa pakai HTML terlampir dan tambahkan juga 2x
   domestic foreign map"): the Top N groups split by investor type ---- */
export interface SidePart { t: number; d: number; f: number }
export interface FdSplit { buy: SidePart; sell: SidePart; net: SidePart; total: number; ratio: number; rf: number; rd: number }
/** the Top N buyers' and sellers' net split into domestic and foreign transactions. `buyers` and `sellers` are the codes
    of the Top N groups (all investors, as the verdict), `part` each broker's net by investor type, `total` the period's
    total buy value (the verdict's denominator). buy = the buyers' net (positive = buying), sell = the sellers' net sale
    (positive = selling); net = buy − sell, so net.d + net.f = net.t and rd + rf = the verdict's ratio. */
export function fdSplit(buyers: string[], sellers: string[], part: Map<string, { d: number; f: number }>, total: number): FdSplit {
  const sum = (codes: string[], k: 'd' | 'f') => codes.reduce((s, b) => s + (part.get(b)?.[k] || 0), 0);
  const bd = sum(buyers, 'd'), bf = sum(buyers, 'f'), sd = -sum(sellers, 'd'), sf = -sum(sellers, 'f');
  const buy = { t:bd + bf, d:bd, f:bf }, sell = { t:sd + sf, d:sd, f:sf };
  const net = { t:buy.t - sell.t, d:buy.d - sell.d, f:buy.f - sell.f };
  return { buy, sell, net, total, ratio:total > 0 ? net.t / total : 0, rf:total > 0 ? net.f / total : 0, rd:total > 0 ? net.d / total : 0 };
}
/* The F×D figures as shown and the quadrants moved to calc/fd.ts (one formula for the panel, the window and the Flow
   indicators FL49/FL50; the calc folder is what the worker images copy, ERRORS M405); re-exported here for the panels */
import { FD_DP } from '../calc/fd';
export { FD_DP, FD_FLAT, FD_QUADRANTS, fdQuadrant, fdShown } from '../calc/fd';
/** EXEC-RP-LOOK-2 A1 (user 2026-11-08: "boleh ditambahkan nominal?"): the F×D parts in Rupiah as shown, in one unit for a
    whole table (billions, or millions when every part is under Rp 1B) with FD_DP decimals and thousands separators, so a
    column compares at one precision (Rp 0.60T hid Rp 10B); the verdict is the sum of the shown parts, so a row adds up */
export const FD_NOM_UNITS: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1, '']];
export const fdNomUnit = (vals: number[]): [number, string] => { const m = Math.max(0, ...vals.map(v => Math.abs(v))); return FD_NOM_UNITS.find(([u]) => m >= u) ?? [1, ''] };
const NOM_NF = new Intl.NumberFormat('en-US', { minimumFractionDigits:FD_DP, maximumFractionDigits:FD_DP });
/** a Rupiah amount in the table's unit, without a sign (the total buy value beside the parts) */
export const fdNomText = (v: number, [u, k]: [number, string]) => `Rp ${NOM_NF.format(Math.abs(+(v / u).toFixed(FD_DP)))}${k}`;
export function fdNomShown(nf: number, nd: number, [u, k]: [number, string]) {
  const r = (v: number) => +(v / u).toFixed(FD_DP) || 0, f = r(nf), d = r(nd), v = +(f + d).toFixed(FD_DP) || 0;
  const t = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}Rp ${NOM_NF.format(Math.abs(x))}${k}`;
  return { f, d, v, text:{ f:t(f), d:t(d), v:t(v) } };
}
