/* EXEC-TERMINAL-FLOW-IND (user go 2026-10-30), live: the 39 Flow indicators FL01-FL39 as indicator definitions of the
   generic engine (indicators.ts, the same path as the 53 registry indicators: legend row, settings dialog, undo, saved
   list). Everything about an indicator comes from src/data/flowRegistry.json (generated from the agreed spreadsheet by
   scripts/build_flow_registry.py); the numbers come from calc/flow.ts on the raw broker rows the worker sends
   (ctx.flowRows). Rules of the spreadsheet that need the chart: the default anchor and Broker Inventory's start are the
   first visible candle; "days" are the chart's candles (user 2026-10-30: "2-3 OK"). */
import { entryLabel, isTyped, listOfParams } from '../../../shared/broker-entries';
import { A_MARK } from './autoMark';
import { addRefLines, refOutputs } from '../data/refLine';
import { GROUP_COLORS, LOAD_COLORS, MINE_COLORS, SELL_COLORS, SHAPES, SHAPE_LABELS, asOne, combinedRow, groupName, groupsOf, netDays, shapeOf } from '../data/loadersView';
import type { Lv, LvEnt, LvZone } from './loadersPaint';
import { boardIndex, classBrokers, computeFlow, defaultInventoryBrokers, fdParts, flowFacts, investorIndex, flowRows, loadersTable, refKeysOf, tradeFlow, type FlowContext, type FlowRows, type InsiderRow, type LoaderRow, type TradeFlow } from '../calc/flow';
import { fdShown } from '../calc/fd';
import { deviationBands } from '../calc/deviation';
import { FLOW_TEXTS, meaningParas } from '../data/flowMeaning';
import { orderRows, sortClick, sortNote, type SortKey } from '../../../shared/table-sort';
import { FD_QUADRANTS, netGroup, netGroups, netShown, splitEntries, splitName, splitShade, type SplitLine } from '../data/brokerAgg';
import { fdPct } from './fdMap';
import { sideWord } from '../data/sideWord';
import REG from '../data/flowRegistry.json';
import { flowLab } from './flowLab';
import type { Ctx } from './context';
import { nfCompact, rupiah, visibleBars } from './context';
import { longDay } from '../ui/calendar';
import * as spec from '../data/specFormat';
import { INV_COLORS } from './broker';
import { brokerColor } from '../data/brokerColors';
import { autoOn, drawnList, growOf, growParams, holdsBroker, isAuto, isKept, tickBroker } from '../data/invPick';
import { LIST_MAX } from '../calc/invPick';
import { markerOnCandles, onCandles } from '../data/timeframe';
import { followPointer, viewFollower } from './viewFollow';
import { lifeId } from './life';
import { NotPublished } from '../data/notPublished';
import { LockedData } from './locked';
import { rowsOfDays, type DayRows } from '../data/worker';
import FLOW_LOOK from '../data/flowLook.json';
import { tradeSides } from '../data/flowViews';
import { withViews } from './tradeViews';

export interface FlowRegParam { key: string; label: string; kind: string; status: string; default?: any; options?: any[]; min?: number | null; max?: number | null; text?: string }
export interface FlowRegIndicator { id: string; name: string; family: string; place: 'pane' | 'price' | 'marker'; unit: string; needs_frequency: boolean; outputs: string[]; tip: string; params: FlowRegParam[] }
export const FLOW_REG = REG as unknown as { families: string[]; indicators: FlowRegIndicator[] };
/** with those of the lab build (app/flowLab.ts) */
export const flowRegWithLab = () => flowLab.entries ? { ...FLOW_REG, indicators:[...FLOW_REG.indicators, ...flowLab.entries as FlowRegIndicator[]] } : FLOW_REG;
/* EXEC-IHSG-FLOW (user go 2026-11-03: "Sembunyikan. FL28 tetap hitung"): the Flow indicators that read one security's
   lots or its Rupiah-per-share average price. On an index (the market aggregate of every stock) they are hidden
   (data/inputs.ts 'single'): lots of different stocks do not add up (2 Nov: GOTO 43.1 M lots = Rp104 bn, BUMI 38.2 M lots
   = Rp482 bn), a Rupiah-per-share VWAP is not the index level, an index has no volume and no insider. Review in EXEC.md. */
/** EXEC-FLOW-PANE-FILTERS (user go 2026-11-06): the choices shown on a Flow indicator's legend row, in this order, when the
    indicator has them (Broker Inventory 2026-11-06: brokers, boards, investors). FL46's two sides use prefixed keys
    (num_, den_), so it gets none and keeps its settings dialog; the others (window, baseline, unit, levels, Side) stay
    in the dialog. */
export const PANE_FILTER_KEYS = ['scope', 'top', 'rank', 'brokers', 'boards', 'investors'] as const;
/** QA M2: the whole market's cohort (every broker, both investor types). EXEC-QA5-FIX (QA 2026-11-07, agent 5 F4): an
    indicator without a broker choice at all (no scope, no Top N, no brokers: FL32, FL40) reads the whole market too */
export const allBrokersBothSides = (p: any, marketWide = false) => !!p && (p.scope === 'all' || (marketWide && p.scope === undefined))
  && (!Array.isArray(p.investors) || p.investors.length >= 2);
/** a result with no finite non-zero value in any output series (all 0 or empty) */
/** QA round 2 (R2-M1, 2026-11-06): a result that carries nothing: it has values and every value is the same (0 for a net,
    a flat 50 for the percentile of a constant 0). An empty result (too little history) is not this case: it gets the
    history note instead */
export const carriesNothing = (o: any) => {
  const series = Object.values(o || {}).filter(Array.isArray) as any[][];
  let first: number | null = null;
  for (const a of series) for (const v of a) {
    if (v === null || v === undefined || !Number.isFinite(v)) continue;
    if (first === null) first = v; else if (Math.abs(v - first) > 1e-9 * Math.max(1, Math.abs(first))) return false;
  }
  return first !== null;
};
/* two made-up histories, the same for everybody (no market data), that ask a formula what it does instead of listing ids:
   LONG days with trades of six brokers on every board and side, each buy with its seller as on the exchange, and the trade
   flow of the same days */
const LONG = 700;
const madeUp = (() => { const made = new Map<number, FlowContext>(); return (n = LONG): FlowContext => {
  const had = made.get(n); if (had) return had;
  let x = 7; const rnd = () => (x = (x * 16807) % 2147483647) / 2147483647, day = (t: number) => new Date(Date.UTC(2000, 0, 1 + t)).toISOString().slice(0, 10);
  const dates = Array.from({ length:n }, (_, t) => day(t)), at = new Map(dates.map((d, t) => [d, t])), rows: any[] = [], trade: any[] = [];
  let last = 1000; const close = dates.map(() => last = Math.max(100, last * (1 + (rnd() - .5) / 20)));
  dates.forEach((d, t) => {
    for (const m of ['Regular', 'Nego', 'Cash']) {
      const cells = ['AA', 'BB', 'CC', 'DD', 'EE', 'FF'].flatMap(b => ['Foreign', 'Domestic'].map(i => ({ d, b, i, m, bl:0, sl:0, bv:0, sv:0, bf:0, sf:0 })));
      for (let k = 0; k < 14; k++) { const lots = 1 + Math.floor(rnd() * 900), b = cells[Math.floor(rnd() * cells.length)], s = cells[Math.floor(rnd() * cells.length)], v = lots * 100 * Math.round(close[t] * (1 + (rnd() - .5) / 50));
        b.bl += lots; b.bv += v; b.bf++; s.sl += lots; s.sv += v; s.sf++ }
      rows.push(...cells.filter(q => q.bf || q.sf));
    }
    const bl = 100 + Math.floor(rnd() * 900), sl = 100 + Math.floor(rnd() * 900);
    trade.push({ d, bl, sl, bv:bl * 100 * close[t] * (1 + rnd() / 100), sv:sl * 100 * close[t], bf:1 + Math.floor(rnd() * 90), sf:1 + Math.floor(rnd() * 90) });
  });
  const c: FlowContext = { rows:flowRows(rows, n, d => at.get(d) ?? -1), dates, close, volume:dates.map(() => 1000 + Math.floor(rnd() * 9000)), insider:[], classification:{},
    trade:tradeFlow(trade, n, d => at.get(d) ?? -1) };
  made.set(n, c); return c;
} })();
const asked = new Map<string, number | boolean>();
const remember = <T extends number | boolean>(key: string, make: () => T): T => { let v = asked.get(key) as T | undefined; if (v === undefined) { if (asked.size > 200) asked.clear(); asked.set(key, v = make()) } return v };
/** the candles the Flow indicator `id` needs before its first value at the settings p. Asked on LONG days, then on four times as
    many: a baseline may be 1,000 sessions (FL27, B4-F12). 0: no value there either */
export const historyNeed = (id: string, p: any): number => remember(`need|${id}|${JSON.stringify(p)}`, () => {
  const at = (n: number) => firstValueAt(computeFlow(id, madeUp(n), { ...p, ref:'off' })) + 1; return at(LONG) || at(4 * LONG) });
/** whether a reading of every broker over both investor types is one constant by its formula (a net is 0, a share of
    everything 100 %), not by this stock's days: true when it is constant on the made-up history too. FL35 on GOTO read
    70.0 % in every month by chance and was hidden as "always 70.0%" (ERRORS M1407, B4-F10) */
export const alwaysConstant = (id: string, p: any): boolean => remember(`same|${id}|${JSON.stringify(p)}`, () => {
  const c = madeUp(), q = { ...p, ref:'off' };
  for (const k of ['start', 'end', 'anchor']) if (typeof q[k] === 'string') q[k] = c.dates[k === 'end' ? LONG - 1 : 0];
  const o = computeFlow(id, c, q); return firstValueAt(o) < 0 || carriesNothing(o);
});
/** the first candle with a value, or -1: of the indicator's own value where it has one, else of any output. An optional mark
    beside it is no value of its own (FL27's two broker marks have one from the first day, so its missing volume window was
    never explained: ERRORS M1407, B4-F12) */
export const firstValueAt = (o: any) => {
  let f = -1;
  for (const a of (Array.isArray(o?.value) ? [o.value] : Object.values(o || {}).filter(Array.isArray)) as any[][]) {
    const k = a.findIndex(v => v !== null && v !== undefined && Number.isFinite(v));
    if (k >= 0 && (f < 0 || k < f)) f = k;
  }
  return f;
};
/** EXEC-TERMINAL-LOOK-2 (3): a list the user emptied (Clear) draws nothing and says what to choose */
export function emptyChoice(p: any): string {
  if (!p) return '';
  const brokersShown = p.scope === undefined || p.scope === 'selected';
  if (brokersShown && Array.isArray(p.brokers) && !p.brokers.length && 'brokers' in p) return 'Choose at least one broker';
  if (Array.isArray(p.boards) && !p.boards.length) return 'Choose at least one board';
  if (Array.isArray(p.investors) && !p.investors.length) return 'Choose at least one investor';
  return '';
}
export const SINGLE_SECURITY = new Set(['FL01', 'FL03', 'FL05', 'FL06', 'FL07', 'FL08', 'FL09', 'FL13', 'FL14', 'FL15',
  'FL17', 'FL18', 'FL19', 'FL20', 'FL27', 'FL31', 'FL39',
  /* EXEC-TERMINAL-IND-EDIT (user 2026-11-05 "Ok, masukan exec"): the new ones built on a Rupiah-per-share price */
  'FL42', 'FL43', 'FL44', 'FL45',
  /* Loaders: a broker's average price over every stock is no level of an index (ERRORS M1102: IHSG 5,189 against 294.55) */
  'FL51',
  /* lots of different stocks cannot be added (FL23 says so on an index): the frequency of FL53 and FL54 is lots over trades, FL57 is net lots */
  'FL53', 'FL54', 'FL57']);
/** whether an indicator needs one security (never an index): the ids above, and every entry that reads a dataset published
    per stock (the registry's `needs`). The one rule of the chart (`single`) and of the menu: an index was offered the five
    Trade Flow indicators and Add did nothing (ERRORS M1407, C1-F9) */
export const oneSecurity = (r: { id: string; needs?: unknown }): boolean => SINGLE_SECURITY.has(r.id) || !!r.needs;
/** on an index: what the indicator means there (the "bandar" ones: the brokers that drive the market's net flow) */
const INDEX_NOTE: Record<string, string> = {
  FL24:' Pada indeks (IHSG): broker penggerak arus bersih seluruh pasar, bukan bandar satu saham.',
  FL25:' Pada indeks (IHSG): broker penggerak arus bersih seluruh pasar, bukan bandar satu saham.',
  FL29:' Pada indeks (IHSG): broker penggerak arus bersih seluruh pasar, bukan bandar satu saham.',
  FL23:' Pada indeks (IHSG) hanya dalam Rupiah: lot berbagai saham tidak bisa dijumlahkan.',
  FL28:' Pada indeks (IHSG): jumlah nilai beli semua broker per hari, karena indeks tidak punya volume.',
};

const EMPTY = (N: number): FlowRows => ({ n:0, N, t:new Int32Array(0), b:new Uint16Array(0), inv:new Uint8Array(0), brd:new Uint8Array(0),
  bv:new Float64Array(0), sv:new Float64Array(0), bl:new Float64Array(0), sl:new Float64Array(0), bf:new Float64Array(0), sf:new Float64Array(0),
  brokers:[], has:new Uint8Array(N) });
/* broker line slots: FL23 draws up to 7, FL52 up to 10 brokers (user 2026-11-08: "Limitasi naikan jadi 10" for the overlay),
   20 lines with Split Dom / Foreign (EXEC-FEATURE-ADD-17DEC FA5: each broker its Foreign and its Domestic line); FL51 up
   to 15 (FA2: Top 10 loaders and 5 sellers, each with its cost line) */
const SLOTS = Array.from({ length:20 }, (_, j) => `b${j + 1}`);
/** EXEC-FLOW-NEW-3: the Foreign × Domestic quadrants' colours, as the map's dots (terminal.css .fdm-t0 ...): both
    accumulating green, domestic absorbing orange, foreign absorbing blue, both distributing red, a flat part grey */
/* UD185: a bar against its band (calc/flow.ts pastBand): outside it the user's two colours, inside them faded */
export const BAND_PALETTE = ['#089981', '#f23645', '#9fd5cb', '#f8b2b8'];
export const QUAD_COLORS = ['#089981', '#d98a0b', '#0070f3', '#f23645', '#8f8f8f', '#8f8f8f', '#8f8f8f', '#8f8f8f', '#8f8f8f'];
/** FL50's parts in the F×D window's colours (Foreign blue, Domestic orange), the verdict in ink */
const PART_COLORS: Record<string, string> = { foreign:'#0070f3', domestic:'#d98a0b', verdict:'#171717' };
/** FL51's cost lines: colours apart from Broker Inventory's (INV_COLORS), so both can be on the price chart. EXEC-FEATURE-ADD-17DEC
    FA2: the sellers draw their cost lines too (Top 10 and Both: 15 lines), so five more, each as far from the others and
    from INV_COLORS as the first ten are from each other (CIE76 distance 20 or more) and dark enough for the white code on
    its tag (contrast 5:1 or more) */
export const LOADER_COLORS = ['#8b5a2b', '#65a30d', '#475569', '#a16207', '#0f766e', '#9f1239', '#4338ca', '#78716c', '#c2410c', '#15803d',
  '#1e3a8a', '#86198f', '#365314', '#0369a1', '#4d7c0f'];
/** a line output that a bool parameter of the same key turns on (registry 'line': FL50 verdict; FL14 avg until UD186, now its reference line) */
/** The outputs of an indicator whose registry entry says how each is drawn (`draw`, EXEC-ALPHA-INDICATORS): a `state`
    output is not drawn; UD457 (the user 2026-12-18: "setiap garis ... diberi tombol nyala/mati, dan posisinya mati saat
    indikator ditambahkan. Warna batang yang membaca garis itu tetap bekerja walau garisnya disembunyikan"): where the
    indicator draws bars, the lines beside them (an average, a percentile line) start off, each with its switch in the Style
    tab; a line-only indicator keeps its line (it is the indicator). The bars' colours read their own states, never a drawn
    line, so a hidden line changes no bar. */
export function drawnOuts(outputs: readonly string[], draw: Record<string, any>, kind: string) {
  const bars = outputs.some(k => draw[k]?.r === 'histogram');
  return outputs.map(k => ({ k, label:k, r:kind, role:draw[k]?.r === 'state' ? 'internal_state_not_plot' : 'numeric_line', vis:draw[k]?.r !== 'state',
    w:2, rule:'', cond:'', ...(draw[k] || {}), ...(bars && draw[k]?.r === 'line' ? { vis:false } : {}) }));
}
const lineParam = (r: FlowRegIndicator, k: string) => r.params.find(q => q.kind === 'bool' && q.key === k && (q as any).line);
/** FL51's box: one row in HTML (the broker is a button: it joins Broker Inventory) */
const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as any)[c]);
/* the rows carry transaction counts (files published before EXEC-TERMINAL-FLOW-IND S2 have none) */
const counts = new WeakMap<FlowRows, boolean>();
/* the candles with a broker row that has no transaction counts */
const missing = new WeakMap<FlowRows, Uint8Array>();
const missingAt = (R: FlowRows) => {
  let m = missing.get(R);
  if (!m) { m = new Uint8Array(R.N); for (let k = 0; k < R.n; k++) if (Number.isNaN(R.bf[k]) || Number.isNaN(R.sf[k])) m[R.t[k]] = 1; missing.set(R, m) }
  return m;
};
const hasCounts = (R: FlowRows) => {
  let v = counts.get(R);
  if (v === undefined) { v = false; for (let k = 0; k < R.n; k++) if (!Number.isNaN(R.bf[k])) { v = true; break } counts.set(R, v) }
  return v;
};
/** EXEC-INV-AUTO (user 2026-12-07): FL52 is FL23's formula on the price chart, and calc/flow.ts FL23 draws at most
    LIST_MAX (7, EXEC-TERMINAL-INV-UI; was 5) brokers, so a list of 8 to 10 (FL52's registry maximum) is computed 7
    brokers at a time and the lines joined (each broker's line is its own, FL52 has no total). */
export function inventoryInChunks(codes: readonly string[], compute: (part: string[]) => Record<string, any>, per = LIST_MAX): Record<string, any> {
  const out: Record<string, any> = {};
  for (let k = 0; k < codes.length; k += per) Object.assign(out, compute(codes.slice(k, k + per)));
  return out;
}
/** EXEC-INV-AUTO (user 2026-12-07): the boxes' period is one black switch, "Select on chart": off = the candles in view,
    on = a period picked on the chart (turning it on starts the pick, as the earlier "Select on chart" button; off returns
    to In view). A button with role switch, so the box's one click handler acts on it (data-act) */
export const periodSwitch = (inView: boolean, tip: string) => `<button type="button" class="ldb-sw" role="switch" aria-checked="${!inView}" data-act="${inView ? 'pick' : 'view'}" title="${esc(inView ? tip : 'Back to the candles in view')}"><span class="ldb-sw-t" aria-hidden="true"><i></i></span>Select on chart</button>`;
const NF2 = new Intl.NumberFormat('en-US', { minimumFractionDigits:2, maximumFractionDigits:2 });
/** EXEC-FEATURE-ADD-17DEC FA4 (UD409: "two checkboxes Net accum and Net dist, both on by default") and FA5 (UD410: "a
    checkbox Split Dom / Foreign"): FL52's display choices, its box's checkboxes and the same fields in its Settings */
export const INV_VIEW_INPUTS = [
  { key:'accum', label:'Net accum (Auto-pick’s brokers whose net is above 0)', kind:'bool', def:true },
  { key:'dist', label:'Net dist (Auto-pick’s brokers whose net is below 0)', kind:'bool', def:true },
  { key:'split', label:'Split Dom / Foreign (each broker as two lines)', kind:'bool', def:false },
];
/* EXEC-REFINE-23DEC D19 (UD524 "1A 2A 3A", the user 2026-12-23: "kalau saya OLTB [Alt+B], let's say, dari 29 Juli, sampai 29
   Agustus, maka cukup broker overlay line yang di-show di rentan tanggal itu saja. Harus ada opsi, untuk mendisplay seperti
   yang saya sebutkan tadi, atau mendisplay sampai tanggal terakhir di mana data broker inventory ready"; mockup g23/m4/d19):
   a period picked on the chart has an end, and the lines run to that end (the default) or on to the latest broker data. Choices of the
   Terminal, as INV_VIEW_INPUTS: not in flowRegistry.json. A chart saved before D19 holds a start alone (no `end`): its lines
   run to the latest data as before */
/* EXEC-REFINE-23DEC D25 (the user 2026-12-23: "di setiap indikator yang ada VWAP-nya ... deviation band sama seperti Bollinger
   Band"; UD528 A/A, UD529 A, mockups g23/m7/d25_design option A and d_set): two dashed lines around a Flow price line, the
   line plus and minus Std dev times the usual distance of the close from it (calc/deviation.ts, the rule of the alert
   "Above By / Below By X Std dev", so a band touched is that alert's level). Derived: every Flow indicator that is one
   price line on the price chart (FL17, FL18, FL19, FL42, FL43, FL44 today). Display choices of the Terminal, as
   INV_VIEW_INPUTS: not in flowRegistry.json, no condition of the Alerts, the Screener or the Backtest */
export const isPriceLine = (r: { place: string; unit: string; outputs: readonly string[] }) => r.place === 'price' && r.unit === 'price' && r.outputs.length === 1 && r.outputs[0] === 'value';
const bandsOn = (p: any) => p?.bands === true;
export const BAND_INPUTS = [
  { key:'bands', label:'Deviation bands', kind:'bool', def:false, hint:'Two dashed lines around the line: the line plus and minus Std dev times the usual distance of the close from it. The same rule as the alerts Above By and Below By in Std dev.' },
  { key:'band_length', label:'Band length (sessions)', kind:'int', min:2, max:500, def:20, when:bandsOn, hint:'The usual distance is measured over this many sessions before each day; the day itself is not counted.' },
  { key:'band_sd', label:'Std dev', kind:'num', min:0, max:10, minExclusive:true, step:'any', def:2, when:bandsOn, hint:'How many times the usual distance the bands stand from the line.' },
];
const bandOuts = (p?: any) => (['upper', 'lower'] as const).map(k => ({ k, label:k === 'upper' ? 'Upper' : 'Lower', r:'line', role:'numeric_line', vis:true, w:1, rule:'', cond:'', colors:['#171717'], lineStyle:'Dashed', dash:[4, 3], opacity:75, hidden:!bandsOn(p) }));

const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v);
/** the last day of the picked period, or null (the view, or a start alone) */
export const pickedEnd = (p: any): string | null => isDay(p?.start) && isDay(p?.end) ? p.end.slice(0, 10) : null;
/** the lines go on to the latest broker data */
export const untilLatest = (p: any) => p?.until === 'latest';
const UNTIL_LABELS: Record<string, string> = { pick:'End of pick', latest:'Latest data' };
const UNTIL_INPUT = { key:'until', label:'Lines until', kind:'select', options:['pick', 'latest'], labels:UNTIL_LABELS, def:'pick', when:(p: any) => !!pickedEnd(p) };
/* UD658 (the user 2026-12-26: "kita pakai indikator loader saja ... akan ada 4 tab"): Loaders' views. Display choices of the
   Terminal, as INV_VIEW_INPUTS: they choose what of the same rows is drawn and how, so they are not in flowRegistry.json */
export const LOADER_VIEW_INPUTS = [
  { key:'shape', label:'View', kind:'select', options:[...SHAPES], labels:SHAPE_LABELS, def:'lines', hint:'Lines: each broker’s average as it moved. Profile + days: lots per price, and the largest buyer and seller of each day. Profile + zone: lots per price and the cost zones. Zone only: the cost zones.' },
  { key:'names', label:'Broker labels', kind:'bool', def:false, when:(p: any) => shapeOf(p) !== 'lines' },
  { key:'band', label:'Shade the picked period', kind:'bool', def:true, when:(p: any) => !!pickedEnd(p) },
  { key:'loadOn', label:'Loaders on the chart', kind:'bool', def:true, when:() => false },
  { key:'sellOn', label:'Net sellers on the chart', kind:'bool', def:true, when:() => false },
  { key:'groups', label:'Groups', kind:'list', def:[] as any[], when:() => false },
];
const EYE_ON = '<svg viewBox="0 0 16 16" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 8S4 3.7 8 3.7 14.5 8 14.5 8 12 12.3 8 12.3 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="1.9"/>', EYE_OFF = EYE_ON + '<path d="M2.5 13.5l11-11"/></svg>';
export const eyeSvg = (on: boolean) => on ? EYE_ON + '</svg>' : EYE_OFF;
const CHEV = '<svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';
/** the picked period's end on Broker Inventory (Loaders has its own in the registry): set by the pick, not a field of the dialog */
const END_INPUT = { key:'end', label:'End', kind:'date', def:'view', when:() => false };
/* EXEC-ADD-BROKER (UD651; mockup mk25): the brokers the user added to Loaders by hand (the parameter `extra`, kept with the
   chart): each gets its own row and cost line under "Added by you", beside the Top N the rule lists. At most EXTRA_MAX: a
   Loaders with Top 10 and its 5 sellers already uses 15 of the 20 line slots */
export const EXTRA_MAX = 5;
/** kept with the indicator's settings, never a row of its Settings (as END_INPUT) */
const EXTRA_INPUT = { key:'extra', label:'Added brokers', kind:'list', def:[] as string[], when:() => false };
export const extraOf = (p: any): string[] => (Array.isArray(p?.extra) ? [...new Set((p.extra as unknown[]).filter((b): b is string => typeof b === 'string' && !!b))].slice(0, EXTRA_MAX) : []);
/** the list after a tick of the Add broker list: the newest last, a broker once */
export const extraSet = (p: any, code: string, on: boolean): string[] => (on ? [...extraOf(p).filter(b => b !== code), code].slice(-EXTRA_MAX) : extraOf(p).filter(b => b !== code));
/** Loaders' rows with the user's brokers after them. calc/flow.ts lists by rank only (the Screener's and the Backtest's file,
    left as it is), so a broker's row is read from the whole ranking of each side (`ranked`: every net buyer, every net
    seller of the period). A broker already listed by the rule is not listed twice; one whose net is exactly 0 is in neither
    ranking: its row reads 0 lots and no cost, with an empty line of `n` candles */
export function withExtraRows<T extends { rows: LoaderRow[] }>(table: T, extra: readonly string[], ranked: (side: 'load' | 'sell') => LoaderRow[], n: number): T {
  const want = extra.filter(b => !table.rows.some(x => x.b === b)); if (!want.length) return table;
  const all = new Map<string, LoaderRow>(); for (const side of ['load', 'sell'] as const) for (const x of ranked(side)) all.set(x.b, x);
  const none = (b: string): LoaderRow => ({ b, lots:0, cost:null, dist:null, buyDays:0, days:table.rows[0]?.days ?? 0, line:Array.from({ length:n }, () => null) as LoaderRow['line'] });
  return { ...table, rows:[...table.rows, ...want.map(b => all.get(b) ?? none(b))] };
}
/** the brokers the Top N lists by itself, never offered by Add broker: a tick there changed nothing in view and took one of the
    EXTRA_MAX places, with no row of its own to take it off (check round agents_20261226-all-r1 B2-F2). The rule's rows come first (nl loaders,
    ns sellers), the added ones after them */
export const ruledBrokers = (T: { rows: { b: string }[]; nl?: number; ns?: number } | null | undefined): string[] => (T ? T.rows.slice(0, (T.nl ?? 0) + (T.ns ?? 0)).map(x => x.b) : []);
/** the Add broker button of a box (app/indicators.ts paintBox reads data-act="addb") */
const ADD_BROKER_SVG = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M10 4.5v11M4.5 10h11"/></svg>';
const addBrokerBtn = '<button type="button" class="ldb-addb" data-act="addb" aria-haspopup="dialog" aria-expanded="false">' + ADD_BROKER_SVG + 'Add broker</button>';
/** the list's foot: not one of its rows (the rows are the brokers: what sorts, counts and is measured as a row) */
const addBrokerFoot = (cols: number) => `<tfoot><tr class="ldb-addrow"><td colspan="${cols}">${addBrokerBtn}</td></tr></tfoot>`;
const CHEV_DD = '<svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg>';
/** a choice of a box as a compact dropdown (Loaders' and a coin's, app/lab/deriv/entryDef.ts) */
export const boxSelect = (key: string, name: string, opts: [string, string][], cur: string) => `<label class="ldb-dd"><span class="ldb-dd-n">${esc(name)}</span><span class="ldb-dd-v">${esc((opts.find(o => o[0] === cur) || opts[0] || ['', ''])[1])}</span>${CHEV_DD}<select data-param="${key}" aria-label="${esc(name)}">${opts.map(([v, t]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
/** the box's row "Lines until", only while a period is picked */
export const untilRow = (p: any, shape = 'lines', data = 'broker data') => !pickedEnd(p) ? '' : `<div class="ldb-ctl ldb-until"><span class="ldb-dd-n" id="ldb-until-l">${shape === 'lines' ? 'Lines until' : shape === 'days' ? 'Period until' : 'Zones until'}</span><span class="ldb-sg" role="group" aria-label="${shape === 'lines' ? 'Lines until' : shape === 'days' ? 'Period until' : 'Zones until'}">${(['pick', 'latest'] as const).map(v =>
  `<button type="button" data-param="until" data-v="${v}" aria-pressed="${untilLatest(p) === (v === 'latest')}" title="${v === 'pick' ? 'The lines and the figures stop at the last day of the picked period' : 'The lines and the figures go on from the start of the pick to the latest ' + data}">${UNTIL_LABELS[v]}</button>`).join('')}</span></div>`;
/* EXEC-REFINE-23DEC D21 (UD525, the user 2026-12-23: "baik di showbox, indikator, loaders, dan broker inventory overlay, kolomnya harus
   bisa di-sort?", "Mute juga ikut"): the two boxes' columns sort as every EDGE table (shared/table-sort.ts: a click adds a
   column, a second turns it round, a third takes it out). Unsorted, the groups in their own order and every head grey; sorted,
   one list without its group rows, the heads that sort dark with their mark. The keys are the box's (style.boxSort) */
export interface BoxCol { k: string; t: string; tip?: string }
const boxHead = (cols: readonly BoxCol[], sort: readonly SortKey[], rest = '') => `<thead><tr>${cols.map(({ k, t, tip }) => { const i = sort.findIndex(s => s.k === k);
  return `<th data-sk="${k}"${k === 'b' ? ' data-text="1"' : ''} class="${i >= 0 ? 'on' : ''}" tabindex="0" aria-sort="${i < 0 ? 'none' : sort[i].dir < 0 ? 'descending' : 'ascending'}" title="${esc(tip ? tip + ' · click to sort' : 'Click to sort')}">${esc(t)}<span class="ldb-mk">${i < 0 ? '' : (sort[i].dir > 0 ? '▲' : '▼') + (sort.length > 1 ? i + 1 : '')}</span></th>` }).join('')}${rest}</tr></thead>`;
/** the rows in the order of the box's keys; a missing figure last in either direction */
export const boxOrder = <T>(rows: readonly T[], sort: readonly SortKey[], at: (r: T, k: string) => string | number | null): T[] => orderRows(rows, sort, (a, b, { k, dir }) => {
  const x = at(a, k), y = at(b, k); if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
  return (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * dir });
const boxSortNote = (cols: readonly BoxCol[], sort: readonly SortKey[]) => { if (!sort.length) return ''; const name = (k: string) => cols.find(c => c.k === k)?.t ?? k;
  return `<p class="ldb-foot ldb-sorted">${esc(sort.length > 1 ? sortNote([...sort], name) : `Sorted by ${name(sort[0].k)} ${sort[0].dir > 0 ? '↑' : '↓'}`)} · <button type="button" class="ldb-lnk" data-act="clearsort">Clear sort</button></p>` };
/** the keys that a box may hold: of its own columns only (a saved chart's, read back) */
const boxKeys = (sort: unknown, cols: readonly BoxCol[]): SortKey[] => (Array.isArray(sort) ? sort : []).filter(s => cols.some(c => c.k === s?.k) && (s.dir === 1 || s.dir === -1)).slice(0, 3);
/** EXEC-FEATURE-ADD-17DEC FA3 (UD411, the user 2026-12-17: "tambah keterangannya saja agar user aware of this function"): the
    boxes' line on how a row highlights its line, each phrase whole on its line (it wraps only between phrases, inside the
    box: it takes the box's width and never widens it, terminal.css .ldb-hint); with Split Dom / Foreign on, what the solid
    and the dashed lines are (FA5, CHART_INTERACTIONS.md C20) */
export const hlHint = (split: boolean) => '<p class="ldb-hint"><span>Click a broker to highlight its line ·</span> <span>Ctrl+click adds · Esc clears</span>'
  + (split ? '<br><span>Solid line = Foreign clients ·</span> <span>dashed = Domestic clients</span>' : '') + '</p>';
/** UD658: Loaders' own line: the same clicks, and how a group is made */
export const loadersHint = (shape: string) => `<p class="ldb-hint"><span>Click a broker to highlight ${shape === 'lines' ? 'its line' : 'it'} ·</span> <span>Ctrl+click adds · Esc clears</span><br><span class="ldb-mouse">Ctrl+click two or more, then right-click to group them</span><span class="ldb-touch">Hold a broker, then another, to group them</span></p>`;
/** FA3: the Loaders row's button that adds its broker to Broker Inventory (a plus), and its mark once there (a check) */
const ADD_SVG = '<svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M8 3.5v9M3.5 8h9"/></svg>';
const ADDED_SVG = '<svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';

/** a period's end that follows the view, held to the last day the data has ('' : not known) (ERRORS M1474) */
export const endWithin = (end: string, last: string) => last && last < end ? last : end;

/** title(): the selects named elsewhere or not changing the number */
const TITLE_SKIP = /^(scope|brokers|top|rank|ranking|side|plot|boards|investors|levels|lag|num_.*|den_.*)$/;
/** EXEC-QA5-FIX (QA 2026-11-07, Q3/F3/F2-12): selects that say what the number is, named even at their default (FL15 lots
    and FL16 Rupiah read the same title before) */
const TITLE_ALWAYS = /^(unit|measure|group)$/;
/** a date as the title shows it: "28 Oct 2025" */
const dayText = (d: string) => longDay(d);
const MEASURE_TEXT: Record<string, string> = { gross_buy:'Gross buy', gross_sell:'Gross sell', net_buy:'Net buy', net_sell:'Net sell' };
/** who a Top N is, by its rank: "net buyers", "gross sellers" (every title that names a Top N) */
const RANK_WHO: Record<string, string> = { net_buy:'net buyers', net_sell:'net sellers', gross_buy:'gross buyers', gross_sell:'gross sellers' };
export const rankWho = (rank: unknown): string => RANK_WHO[String(rank)] || RANK_WHO.net_buy;
/** one side of FL46 in short: "Gross buy · Top 3 net buyers · Foreign" (the rank named: ERRORS M1413, B5-F2, four ranks
    with four values read the same) */
export function ratioSideText(p: any, pre: string): string {
  const scope = p[pre + 'scope'] ?? 'all', inv = p[pre + 'investors'], brd = p[pre + 'boards'];
  const list = p[pre + 'brokers'], typed = scope === 'selected' && isTyped(list);
  const who = scope === 'topn' ? `Top ${p[pre + 'top'] ?? 3} ${rankWho(p[pre + 'rank'])}` : scope === 'selected' ? ((list || []).map(entryLabel).join(', ') || 'no broker') : 'all';
  return [MEASURE_TEXT[p[pre + 'measure']] || 'Gross buy', who, !typed && Array.isArray(inv) && inv.length === 1 ? inv[0] : '', Array.isArray(brd) && brd.length && brd.length < 3 ? brd.join('+') : '']
    .filter(Boolean).join(' · ');
}
/** FL46 Flow Ratio's gates (to-do 20, user 2026-11-05; AGENTS.md "Gates and evidence": the rule is shown in the dialog,
    the message says where and how to fix it). A net measure of every broker with both investor types is always 0 (each
    buy has a seller); selected brokers need at least one. */
export function ratioRefusal(p: any): string {
  const key = (pre: string) => JSON.stringify(['measure', 'scope', 'brokers', 'top', 'rank', 'boards', 'investors'].map(k => p[pre + k]));
  const allBoth = (pre: string) => (p[pre + 'scope'] ?? 'all') === 'all' && Array.isArray(p[pre + 'investors']) && p[pre + 'investors'].length === 2;
  for (const [pre, side] of [['num_', 'Numerator'], ['den_', 'Denominator']] as const) {
    const scope = p[pre + 'scope'] ?? 'all', inv = p[pre + 'investors'], brd = p[pre + 'boards'];
    if (Array.isArray(inv) && !inv.length) return `${side}: choose at least one investor type.`;
    if (Array.isArray(brd) && !brd.length) return `${side}: choose at least one market board.`;
    if (scope === 'selected' && !(Array.isArray(p[pre + 'brokers']) && p[pre + 'brokers'].length)) return `${side}: choose at least one broker, or another broker scope.`;
    if (String(p[pre + 'measure']).startsWith('net') && allBoth(pre))
      return `${side}: a net measure of all brokers over both investor types is always 0 (every buy has a seller). Choose one investor type, a Top-N cohort or selected brokers.`;
  }
  if (key('num_') === key('den_')) return 'The numerator and the denominator are the same, so the ratio is always 100%. Change a measure, a broker scope or a filter on one side.';
  if (allBoth('num_') && allBoth('den_') && JSON.stringify(p.num_boards) === JSON.stringify(p.den_boards)
    && [p.num_measure, p.den_measure].every(m => m === 'gross_buy' || m === 'gross_sell'))
    return 'Gross buy and gross sell of all brokers over both investor types are equal (every buy has a seller), so the ratio is always 100%. Narrow one side to a group of brokers or an investor type.';
  return '';
}
/** K4: a parameter choice that counts transactions (a measure or unit 'tx') needs the broker files' counts */
export const needsCounts = (p: any) => !!p && Object.values(p).some(v => v === 'tx');
/** EXEC-TERMINAL-IND-EDIT (aturan IHSG, user 2026-11-05): the options a select offers; on an index no Lot */
export const offeredOptions = (q: FlowRegParam, onIndex: boolean) => (q.options || []).filter(o => !(onIndex && o[0] === 'lot'));
/** on an index a saved or default Lot reads as the select's next option (Rupiah); the parameters are changed in place */
export function withoutLot(params: FlowRegParam[], p: any, onIndex: boolean) {
  if (onIndex) for (const f of params) if (f.kind === 'select' && p[f.key] === 'lot') { const os = offeredOptions(f, true); p[f.key] = (os.find(o => o[0] === 'value') ?? os[0])?.[0] }
  return p;
}

/** the number shown in the legend and on the axis, from the indicator's unit */
export function flowFormat(unit: string, decimals?: number): { fmt: (v: number) => string; minMove: number } {
  /* EDGE Design Spec v1.2 section 6 (user 2026-11-01): data/specFormat.ts; a flag still reads Yes/No */
  switch (unit) {
    case 'IDR/tx': case 'IDR': return { fmt:spec.idr, minMove:1 };
    case 'lot|IDR': case 'lot': return { fmt:spec.compact, minMove:1 };   // lot: FL57's net lots (UD185)
    /* EXEC-TRADE-FLOW-IND: a registry entry's `decimals` (a percentage that lives below 1 %: two digits) */
    case '%': return decimals ? { fmt:v => spec.smart(v, decimals) + '%', minMove:10 ** -decimals } : { fmt:spec.pctLevel, minMove:.01 };
    case 'x': return { fmt:spec.ratio, minMove:.001 };
    case '0-1': case '-1..1': case 'diff': return { fmt:v => spec.smart(v, 2), minMove:.0001 };   // diff: HHI buy - sell (Reviewer B, B5)
    case 'days': return { fmt:v => spec.num(Math.round(v), 0), minMove:1 };
    case 'sd': return { fmt:v => spec.smart(v, 2), minMove:.01 };          // EXEC-TRADE-FLOW-IND: a figure in standard deviations
    case 'flag': return { fmt:v => v ? 'Yes' : 'No', minMove:1 };
    default: return { fmt:spec.indicator, minMove:.01 };      // lot/tx, 0-100, price
  }
}

export function initFlowIndicators(ctx: Ctx) {
  const { M, idxByTime } = ctx;
  /* EXEC-INTRADAY-FEATURES C4 (user 2026-11-01, "Opsi 1"): on an intraday chart the Flow indicators are computed on the
     daily sessions, as on the daily chart, and drawn on the candles that show each session (timeframe.ts dayOfCandles) */
  const DAY = M.intraday;
  const dates = DAY ? DAY.days : ctx.dates, closes = DAY ? DAY.daily.map(r => r.c) : ctx.closes;
  const tf = DAY ? 'D' : M.tf || 'D', word = tf === 'W' ? 'weeks' : tf === 'M' ? 'months' : 'days', letter = tf, one = word.slice(0, -1);
  const firstOn = (d: string) => { let lo = 0, hi = dates.length; while (lo < hi) { const m = (lo + hi) >> 1; if (dates[m] < d) lo = m + 1; else hi = m } return lo < dates.length ? lo : undefined };
  /* insider rows and the broker classification arrive with the events and reference files */
  let insider: InsiderRow[] = [], classification: Record<string, string> = {};
  /* EXEC-QA5-FIX (QA F2-03): an events file that could not be read is "not available", never "Rp 0" */
  let insiderState: 'loading' | 'ready' | 'missing' | 'failed' = M.loadInsider ? 'loading' : 'missing';
  M.loadInsider?.().then(rows => {
    insider = rows.flatMap(r => { const time = DAY ? null : M.barOf ? M.barOf(r.d) : r.d, t = DAY ? firstOn(r.d) : time == null ? undefined : idxByTime.get(time); return t === undefined ? [] : [{ t, value:r.value }] });
    insiderState = 'ready'; ctx.refreshFlowIndicators?.();
  }, e => { insiderState = e instanceof NotPublished ? 'missing' : 'failed'; ctx.refreshFlowIndicators?.() });
  let classState: 'loading' | 'ready' | 'missing' | 'failed' = M.brokerClass ? 'loading' : 'missing';
  M.brokerClass?.then(c => { classification = c; classState = Object.keys(c).length ? 'ready' : 'missing'; ctx.refreshFlowIndicators?.() },
    () => { classState = 'failed'; ctx.refreshFlowIndicators?.() });
  /* EXEC-TRADE-FLOW-IND: the stock's trade flow on the candles (calc/flow.ts TradeFlow), for the indicators whose registry
     entry needs it (`needs: 'trade_flow'`). Asked the first time one of them is computed (M.loadTradeFlow), never with the
     opening. A session's row goes to the candle that holds that session, and only a session of the chart counts (no row
     is moved to a neighbouring day). While it is not there the indicator is empty and its legend says why, never 0. */
  let trade: TradeFlow | null = null, tradeFirst = '';
  let tradeState: 'idle' | 'loading' | 'ready' | 'missing' | 'locked' | 'failed' = M.loadTradeFlow ? 'idle' : 'missing', tradeTries = 0;
  /* ERRORS M1406 (A5-F1, C1-F4, B5-F10): a read that failed (a dropped connection, "too many requests") is not "no data": the
     row says it could not be loaded, and it is asked again by itself after each of these waits; then only a reload asks */
  const TRADE_AGAIN_MS = [4_000, 15_000, 60_000], life0 = lifeId();
  const wantTrade = () => {
    if (tradeState !== 'idle') return;
    tradeState = 'loading';
    askTrade();
  };
  const askTrade = () => {
    const sessions = new Set(DAY ? DAY.days.map(d => d.slice(0, 10)) : M.dailyClose?.d || ctx.dates.map(d => String(d).slice(0, 10)));
    const candleOfDay = (d: string): number => {
      if (!sessions.has(d)) return -1;
      if (DAY) { const k = firstOn(d); return k === undefined ? -1 : k }
      const time = M.barOf ? M.barOf(d) : d, k = time == null ? undefined : idxByTime.get(time);
      return k === undefined ? -1 : k;
    };
    M.loadTradeFlow!().then(rows => {
      const kept = rows.filter(r => candleOfDay(r.d) >= 0);
      trade = tradeFlow(kept, dates.length, candleOfDay); tradeFirst = kept[0]?.d || '';
      tradeState = kept.length ? 'ready' : 'missing'; ctx.refreshFlowIndicators?.();
    }, e => {
      tradeState = e instanceof LockedData ? 'locked' : e instanceof NotPublished ? 'missing' : 'failed'; ctx.refreshFlowIndicators?.();
      const wait = tradeState === 'failed' ? TRADE_AGAIN_MS[tradeTries++] : undefined;
      if (wait) setTimeout(() => { if (life0 === lifeId() && tradeState === 'failed') askTrade() }, wait);
    });
  };
  const firstTrade = () => { const T = trade; if (!T) return -1; for (let k = 0; k < T.has.length; k++) if (T.has[k]) return k; return -1 };
  // a candle without volume in the source is null here, never the histogram's 0 (an index: FL28 read "Rp 0", audit 2026-10-30)
  const volume = DAY ? DAY.daily.map(r => r.v ?? null) : M.volume.map(v => v.none ? null : v.value ?? null), noVolume = volume.every(v => v === null);
  /* an indicator that does not read broker rows (prices, insider events): derived once by computing it with no broker rows
     on prices and volumes of 1, not listed */
  const ones = dates.map(() => 1), probe: FlowContext = { rows:EMPTY(dates.length), dates, close:ones, volume:ones, insider:[], classification:{} };
  const brokerFree = new Map<string, boolean>();
  const isBrokerFree = (r: FlowRegIndicator) => {
    let v = brokerFree.get(r.id);
    if (v === undefined) {
      const p = Object.fromEntries(r.params.filter(q => q.default !== undefined).map(q => [q.key, q.default]));
      /* an internal array (FL19's and FL20's `_noPos`, all 0 on the probe) is not a value: counted, it made FL19 and FL20
         read as broker-free, so their legend never said "no net position" or "Loading broker data" (EXEC-TERMINAL-REFINE R7) */
      v = Object.entries(computeFlow(r.id, probe, p)).some(([k, a]: [string, any]) => !k.startsWith('_') && Array.isArray(a) && a.some(x => x !== null));
      brokerFree.set(r.id, v);
    }
    return v;
  };
  /* an indicator that reads the insider events (FL31): derived by computing it with one made-up insider row, not listed */
  const insiderUse = new Map<string, boolean>();
  const usesInsider = (r: FlowRegIndicator) => {
    let v = insiderUse.get(r.id);
    if (v === undefined) {
      const p = Object.fromEntries(r.params.filter(q => q.default !== undefined).map(q => [q.key, q.default]));
      const a = JSON.stringify(computeFlow(r.id, probe, p)), b = JSON.stringify(computeFlow(r.id, { ...probe, insider:[{ t:0, value:1 }] }, p));
      v = a !== b; insiderUse.set(r.id, v);
    }
    return v;
  };
  /* the first candle with broker rows (before it: "before the broker data", QA agent 5 F9) */
  const firstBroker = () => { const R = ctx.flowRows; if (!R) return -1; for (let k = 0; k < R.N; k++) if (R.has[k]) return k; return -1 };
  /* the first broker session's own date (re-test N7: a weekly candle's date is its Monday, 29 Dec, not the 2 Jan session) */
  const firstBrokerDay = () => { const d0 = M.broker?.dates?.[0], fb = firstBroker(); return d0 || (fb >= 0 ? dates[fb].slice(0, 10) : '') };
  /* D19: the last day with broker data */
  const lastBrokerDay = () => { const D = M.broker?.dates; if (D?.length) return String(D[D.length - 1]).slice(0, 10); const R = ctx.flowRows; if (R) for (let k = Math.min(R.N, dates.length) - 1; k >= 0; k--) if (R.has[k]) return dates[k].slice(0, 10); return '' };
  /* a period that ends with the view: its last day with broker data, or the view's own end where that is earlier (M1474) */
  const heldEnd = (end: string) => endWithin(end, lastBrokerDay());
  /* EXEC-QA5-FIX (QA Q2, F2-12): rows that pass the indicator's own board and investor choice in candles a..b */
  const filterHasRows = (p: any, a: number, b: number) => {
    const R = ctx.flowRows; if (!R) return true;
    const bs = Array.isArray(p?.boards) ? new Set(p.boards.map(boardIndex)) : null, is = Array.isArray(p?.investors) ? new Set(p.investors.map(investorIndex)) : null;
    if (!bs && !is) return true;
    for (let k = 0; k < R.n; k++) { const t = R.t[k]; if (t < a || t > b) continue; if ((!bs || bs.has(R.brd[k])) && (!is || is.has(R.inv[k]))) return true }
    return false;
  };
  /* re-test R2-04: per candle, whether a window ending there holds a row of the chosen boards and investors (one pass over the
     rows and a prefix sum, cached per choice) */
  const rowsMemo = new Map<string, Int32Array>();
  const filterPrefix = (p: any) => {
    const R = ctx.flowRows; if (!R) return null;
    const key = JSON.stringify([p?.boards, p?.investors, R.n]); let pre = rowsMemo.get(key);
    if (!pre) { const bs = Array.isArray(p?.boards) ? new Set(p.boards.map(boardIndex)) : null, is = Array.isArray(p?.investors) ? new Set(p.investors.map(investorIndex)) : null;
      const per = new Int32Array(R.N); for (let k = 0; k < R.n; k++) if ((!bs || bs.has(R.brd[k])) && (!is || is.has(R.inv[k]))) per[R.t[k]]++;
      pre = new Int32Array(R.N + 1); for (let t = 0; t < R.N; t++) pre[t + 1] = pre[t] + per[t];
      if (rowsMemo.size > 50) rowsMemo.clear(); rowsMemo.set(key, pre) }
    return pre;
  };
  let cached: { rows: FlowRows; ins: InsiderRow[]; cls: Record<string, string>; trd: TradeFlow | null; c: FlowContext } | null = null;
  /* the candles' highs and lows, for a formula that asks where the price has been (not a field of calc/flow.ts: no released one does) */
  const highLow = (): any => { const c: any[] = DAY ? DAY.daily : ctx.ohlc || []; return { high:c.map(x => x.high ?? x.h ?? null), low:c.map(x => x.low ?? x.l ?? null) } };
  /* the running candle's price moved (indicators.ts liveIndicators): the next one that asks reads its high, low and volume as they are now; its close is the chart's own array */
  (ctx as any).flowPricesMoved = () => { cached = null; const v = (ctx as any).volume?.[dates.length - 1]; if (!DAY && v) volume[dates.length - 1] = v.none ? null : v.value ?? null };
  const context = (): FlowContext => {
    const rows = ctx.flowRows || EMPTY(dates.length);
    if (!cached || cached.rows !== rows || cached.ins !== insider || cached.cls !== classification || cached.trd !== trade)
      cached = { rows, ins:insider, cls:classification, trd:trade, c:{ rows, dates, close:closes, ...highLow(), volume, insider, classification, index:!!ctx.M.index, trade } };
    return cached.c;
  };
  /* The check of 2026-12-23 (D19): a picked period counts its own days on every timeframe. A weekly or monthly candle holds
     days before the pick's first day or after its last, so the formulas read only the rows of the picked days
     (data/worker.ts rowsOfDays) and start at the candle that holds the first of them; a daily chart's rows are its days */
  let cut: { base:FlowContext; key: string; c: FlowContext }[] = [];
  const pickedContext = (from: string, to: string | null): FlowContext => {
    const base = context(); if (!(base.rows as DayRows).day) return base;
    const key = `${from}|${to ?? ''}`; let e = cut.find(x => x.base === base && x.key === key);
    if (!e) {
      /* the last candle's close is the pick's last day's, not the week's (the Loaders box's "vs price") */
      const D = M.dailyClose, close = to && D ? base.close.slice() : base.close;
      if (to && D) { let k = dates.length - 1, i = D.d.length - 1; while (k >= 0 && dates[k].slice(0, 10) > to) k--; while (i >= 0 && D.d[i] > to) i--;
        if (k >= 0 && i >= 0 && D.d[i] >= dates[k].slice(0, 10)) close[k] = D.c[i] }
      e = { base, key, c:{ ...base, close, rows:rowsOfDays(base.rows as DayRows, from, to) } };
      cut = [...cut.filter(x => x.base === base).slice(-7), e];
    }
    return e.c;
  };
  /* the date of the candle that holds a day: the candle's own date on a daily chart */
  const candleDay = (d: string): string => { for (let k = 0; k < dates.length; k++) if ((ctx.endDates?.[k] || dates[k]).slice(0, 10) >= d) return dates[k].slice(0, 10) < d ? dates[k].slice(0, 10) : d; return d };
  /* the first visible candle's date (the default anchor and Broker Inventory's start) */
  const firstVisible = () => {
    const cd = ctx.dates;                                   // the same "in view" rule as the broker windows (visibleBars)
    return cd[visibleBars(ctx.chart.timeScale().getVisibleLogicalRange(), cd.length)[0]].slice(0, 10);    // a candle's session date
  };
  /* EXEC-FLOW-NEW-3 (FL51, user 2026-11-08 "oke A"): the last visible candle's date, a period's end that follows the view */
  const lastVisible = () => {
    const cd = ctx.dates;
    return cd[visibleBars(ctx.chart.timeScale().getVisibleLogicalRange(), cd.length)[1]].slice(0, 10);
  };
  /* EXEC-INV-AUTO (user 2026-12-07, Q1 = B) and EXEC-TERMINAL-INV-UI (B, "A, ketiganya"): FL23's and FL52's lists are the
     user's saved brokers plus the brokers the 3 + 2 rule adds (data/invPick.ts growList, at most 7 for FL23 and 10 for
     FL52). The rule runs on the indicator's own period, boards and investors (through the panel's broker data): In view
     (FL23 always, FL52 by default), the sessions in view as they were when the view last settled (500 ms after it
     stopped moving, or 1 s after the last move while a pointer is still held: app/viewFollow.ts), so nothing flickers
     during a pan; Select on chart (FL52), from the
     picked date to the last session with broker data, once for that period. indicators.ts runs the step (grow) each time
     the period it read changes (autoKey). */
  const viewDates = (): [string, string] => {
    const [a, b] = visibleBars(ctx.chart.timeScale().getVisibleLogicalRange(), ctx.dates.length);
    return [ctx.dates[a].slice(0, 10), ctx.endDates?.[b] || ctx.dates[b].slice(0, 10)];
  };
  /* the view as it last settled; none before the first settle (the chart still takes its first range then: the rule
     reads the view the user sees, not a range of the loading page, so a fresh FL52 starts with 7, not 10) */
  let settled: [string, string] | null = null;
  const settledView = () => settled;
  const life = lifeId(), autoFollow = viewFollower(() => { if (life !== lifeId()) return; settled = viewDates(); ctx.refreshAutoBrokers?.() }, { quiet:500 });   // not after a rebuild (app/life.ts)
  followPointer(autoFollow);
  ctx.chart.timeScale().subscribeVisibleLogicalRangeChange(() => autoFollow.moved());
  autoFollow.moved();                                       // the first settle, also when the chart's range never moves
  /** a start that is not a date (FL23's fixed start, FL52's "view") follows the view */
  const followsView = (p: any) => !/^\d{4}-\d{2}-\d{2}/.test(String(p?.start ?? 'view'));
  /** the 3 + 2 rule's brokers of the indicator's period; null while the broker data is not there */
  const autoInv = (p: any): string[] | null => {
    const S = ctx.brokerShared; if (!S?.ready()) return null;
    const B = ctx.M.broker?.dates || [];
    const v = settledView(); if (followsView(p) && !v) return null;
    /* D19: the rule reads the picked period, whichever end the lines run to, so the choice "Lines until" never changes the list */
    const [from, to] = followsView(p) ? v! : [String(p.start).slice(0, 10), pickedEnd(p) || B[B.length - 1] || ''];
    return S.autoPick(from, to, Array.isArray(p?.investors) ? p.investors : null, Array.isArray(p?.boards) ? p.boards : null);
  };
  /* the daily outputs on the candles: a value on every candle of its day, a marker once */
  const toCandles = (o: any, marker: boolean) => {
    if (!DAY) return o;
    const out: any = {};
    for (const k of Object.keys(o)) out[k] = Array.isArray(o[k]) ? (marker ? markerOnCandles : onCandles)(o[k], DAY.dayOf) : o[k];
    return out;
  };
  /** the list a growing indicator draws (FL23 `auto_c`, FL52 `panel`): its saved brokers, then the added ones (the
      parameters `brokers` and `brokers_auto`, data/invPick.ts growOf) */
  const GROW_CAP: Record<string, number> = Object.fromEntries(FLOW_REG.indicators.flatMap(r => r.params.filter(q => q.key === 'brokers' && (q.default === 'auto_c' || q.default === 'panel'))
    .map(q => [q.default as string, Number(q.max) || LIST_MAX])));
  const growDrawn = (p: any, token: string) => drawnList(growOf(p, ctx.SYMBOL), GROW_CAP[token] ?? LIST_MAX);
  /** a token default (`class:...`, `top3_net_buy_20`) as broker codes, for the settings dialog; FL23's `auto_c` and FL52's
      `panel` (EXEC-TERMINAL-INV-UI): the list drawn, saved then added */
  const brokersOf = (v: any, p?: any): string[] =>
    typeof v === 'string' && v in GROW_CAP ? growDrawn({ ...p, brokers:v }, v)
      : Array.isArray(v) ? v : typeof v === 'string' && v.startsWith('class:') ? classBrokers(context(), v.slice(6))
      : v === 'top3_net_buy_20' ? defaultInventoryBrokers(context().rows) : [];

  const tokenLabel = (v: string) => v.startsWith('class:') ? v.slice(6) : v === 'top3_net_buy_20' ? 'Top 3 net buyers, last 20'
    : v in GROW_CAP ? 'Auto: 3 movers + 2 net sellers of the period' : v;
  const per = tf === 'W' ? 'weekly' : tf === 'M' ? 'monthly' : 'daily';
  /* a candle is a "day" (user 2026-10-30: "2-3 OK"); on weekly and monthly charts the words follow the candle (Reviewer B,
     B2, B3: "Rolling weeks (1 = daily)", "Average Daily Value · 20W") */
  /* ERRORS M1413 (C1-F15): the word "sessions" inside a label too ("Sum over (sessions)", "Baseline sessions") and an output's name
     ("Up days"): on W and M every one of them counts weeks or months */
  const relabel = (s: string) => s.replace(/\bdays\b/g, word).replace(/\bSessions\b/g, tf === 'D' ? 'Sessions' : word[0].toUpperCase() + word.slice(1))
    .replace(/\bsessions\b/g, tf === 'D' ? 'sessions' : word)
    .replace(/\(1 = daily\)/, `(1 = ${per})`).replace(/\bDaily\b/, per[0].toUpperCase() + per.slice(1));
  /* EXEC-TERMINAL-IND-EDIT (user 2026-11-05): the cohort in words. With a Side (R1) the Rank is Net or Gross and the side
     says buyers or sellers ("Top 3 net sellers"); without one the Rank says who ("Top 3 net sellers" = rank Net sell) */
  const scopeText = (p: any, sided: boolean) => {
    if (p.scope === 'all') return 'All brokers';
    /* EXEC-FL-UPDATE: a typed list names each broker with its type ("AK F, BK D") */
    if (p.scope === 'selected') return Array.isArray(p.brokers) && p.brokers.length ? (p.brokers.length <= 3 ? p.brokers.map(entryLabel).join(', ') : `${p.brokers.length} brokers`) : 'no broker';
    const gross = p.rank === 'gross_buy' || p.rank === 'gross_sell';
    const one = Number(p.top) === 1, pl = (w: string) => one ? w.replace(/s$/, '') : w;     // QA Q7: "Top 1 net buyer"
    if (sided) return `Top ${p.top} ${gross ? 'gross' : 'net'} ${p.side === 'sell' ? pl('sellers') : p.side === 'both' ? (one ? 'buyer & seller' : 'buyers & sellers') : pl('buyers')}`;
    return `Top ${p.top} ${pl(rankWho(p.rank))}`;
  };
  /* ERRORS M1407 (B3-F7): the brokers a note speaks of, as the title names them, with their verb: "AK, ZP hold", "Top 3 hold" */
  const whoText = (p: any) => { const picked = p?.scope === 'selected' && Array.isArray(p.brokers) && p.brokers.length ? p.brokers.length : 0, n = p?.scope === 'all' ? 2 : picked || Number(p?.top) || 3;
    return `${picked || p?.scope === 'all' ? scopeText(p, false) : `Top ${n}`} ${n === 1 ? 'holds' : 'hold'}` };
  /* a typed list's brokers carry their types (the Investor type row does not apply to it) */
  /* ERRORS M764 (A3-03): the list whose types the grid follows, FL57's chosen list included: the rule of calc/flow.ts,
     shared/broker-entries.ts listOfParams (moved there with EXEC-TERMINAL-REFINE R7's change of calc/flow.ts) */
  const listOf = listOfParams;
  const filterText = (p: any) => [p.investors && p.investors.length === 1 && !isTyped(listOf(p)) ? p.investors[0] : '', p.boards && p.boards.length < 3 ? p.boards.join('+') : '']
    .filter(Boolean).join(' · ');

  /* EXEC-FLOW-NEW-3 (user 2026-11-08: "ketika indikator ini ditambahkan maka ada floating box di dalam chart"; "oke A"):
     FL51 Loaders' box. The rows: the period's three largest loaders and two largest net sellers (net lots), each with its
     cost, the last close's distance from it and its net-buy days; the foot: the loaders' share of all accumulation. A
     broker button joins Broker Inventory (data-broker); the period buttons are the engine's (data-act view | pick). */
  /** the head's period: "29 Jul 2026 – 29 Aug 2026", or "from 29 Jul 2026" while the lines run on (D19), the year once when it is the same */
  const whenText = (p: any, from: string, to: string) => !to || (pickedEnd(p) && untilLatest(p)) ? `from ${from}`
    : from.slice(-5) === to.slice(-5) && / \d{4}$/.test(from) ? `${from.slice(0, -5)} – ${to}` : `${from} – ${to}`;
  /** what stands in for the broker rows that are not there: still loading, or a load that failed (the legend and the boxes) */
  const noRowsYet = () => ctx.brokerFailed ? 'Broker data could not be loaded: reload the page' : 'Loading broker data';
  const loadersBox = (raw: any, p: any, sort0?: unknown, style?: any): string => {
    const shape = shapeOf(p), lv = raw?._lv as Lv | undefined;
    const T = raw?._box as { rows: LoaderRow[]; share: number | null; s: number; e: number; nl?: number; ns?: number } | undefined;
    const price = (v: number | null) => v === null ? '—' : ctx.priceText ? ctx.priceText(v) : spec.indicator(v);
    /* the period as read: from its first candle with broker data (the view may start before the data) */
    const R = ctx.flowRows; let s0 = T ? T.s : -1; if (T && R) while (s0 <= T.e && s0 < R.N && !R.has[s0]) s0++;
    /* a picked end reads its own date on every timeframe (the check of 2026-12-23: a weekly chart read the candles' dates, and a pick after
       the last broker day read backwards); the view, its first and last day with a candle */
    const day = (k: number, end = false) => ((end && !DAY && ctx.endDates?.[k]) || dates[k]).slice(0, 10), fb = firstBrokerDay();
    const from = isDay(p.start) ? dayText(p.start.slice(0, 10) < fb && !(pickedEnd(p) && pickedEnd(p)! < fb) ? fb : p.start.slice(0, 10)) : T && s0 >= 0 && s0 < dates.length ? dayText(day(s0)) : '';
    /* and to its last day with broker data: with the prices a day ahead the view ends on a candle these figures do not hold (ERRORS M1474) */
    const to = isDay(p.end) ? dayText(p.end.slice(0, 10)) : T && T.e >= 0 ? dayText(heldEnd(day(Math.min(T.e, dates.length - 1), true))) : '';
    const inView = (p.start ?? 'view') === 'view' && (p.end ?? 'view') === 'view';
    const head = `<div class="ldb-head" data-drag="1"><b>Loaders</b><span class="ldb-when">${from && to ? esc(whenText(p, from, to)) : ''}</span>
      <span class="ldb-acts">${periodSwitch(inView, 'Choose a period on the chart (as Alt+B); off: the candles in view')}
      <button type="button" class="ldb-x" data-param="box" data-v="false" aria-label="Hide the box" title="Hide the box (Settings → Show box brings it back; the chart keeps what it shows)">×</button></span></div><div class="ldb-ctl ldb-tabs"><span class="ldb-sg" role="group" aria-label="View">${SHAPES.map(v => `<button type="button" data-param="shape" data-v="${v}" aria-pressed="${v === shape}">${SHAPE_LABELS[v]}</button>`).join('')}</span></div>${untilRow(p, shape)}`;
    /* option E (user 2026-11-08: "Opsi E sudah oke"): the side the box lists and how many, as labelled choices; each one is
       the indicator's own parameter (data-param), the same as in its Settings */
    /* `boxSelect` above. User 2026-12-07 (Loaders box option 4, "Dropdown ringkas tapi ensure font size sama untuk Investor, Show dan Top"):
       each choice is a compact dropdown, its name and its value in one font size (the name grey, the value ink); a native
       select keeps the keyboard and screen readers; the box's change handler sets the parameter */
    const optsOf = (key: string) => (FLOW_REG.indicators.find(x => x.id === 'FL51')!.params.find(q => q.key === key)!.options || []) as [string, string][];
    const seg = (key: string, cur: string) => boxSelect(key, key === 'side' ? 'Show' : 'Top', key === 'top' ? optsOf(key).map(([v, t]) => [v, t.replace(/^Top\s*/i, '')] as [string, string]) : optsOf(key), String(cur));
    /* user 2026-11-08 ("kasih opsi to display cost line ... di bagian floating"): the same parameter as Settings' */
    /* EXEC-INV-AUTO (user 2026-12-07): a checkbox (the box's change handler sets the parameter) */
    const lines = `<label class="ldb-chk" title="Cost lines of the loaders on the price chart"><input type="checkbox" data-param="lines"${p.lines ? ' checked' : ''}>Cost lines</label>`;
    /* user 2026-11-08 ("tambahkan opsi lagi, foreign, domestic dan all"): the investor types the period counts, the same
       parameter as Settings' Investor type; All is both (the parameter's own options, read from the registry) */
    const invOpts = (FLOW_REG.indicators.find(x => x.id === 'FL51')!.params.find(q => q.key === 'investors')?.options || []) as string[];
    const invNow = (Array.isArray(p.investors) ? p.investors : invOpts) as string[], invAll = invOpts.every(o => invNow.includes(o));
    const invCur = invAll ? invOpts.join(',') : invNow.length === 1 ? invNow[0] : invOpts.join(',');
    const inv = invOpts.length > 1 ? boxSelect('investors', 'Investor', [[invOpts.join(','), 'All'], ...invOpts.map(o => [o, o] as [string, string])], invCur) : '';
    const tick = (key: string, on: boolean, val: boolean, text: string, tip: string) => `<label class="ldb-chk" title="${esc(tip)}"><input type="checkbox" data-param="${key}"${val ? '' : ' data-not="1"'}${on ? ' checked' : ''}>${esc(text)}</label>`;
    const ctl = `<div class="ldb-ctl">${seg('side', p.side ?? 'both')}${seg('top', String(p.top ?? '3'))}${inv}${shape === 'lines' ? lines : ''}</div>`
      /* the user 2026-12-26: "overlay maksudnya adalah backgrond orange ini": the shading of a picked period, in every view */
      + (shape === 'lines' && !pickedEnd(p) ? '' : `<div class="ldb-ctl ldb-flt">${shape === 'lines' ? '' : tick('names', !!p.names, true, 'Broker labels', 'Each broker’s code on its bars and its average buy at the period’s edge')}${pickedEnd(p) ? tick('band', p.band === false, false, 'Hide overlay', 'The orange shading of the picked period; its first and last day stay marked') : ''}</div>`);
    if (!T || !T.rows.length) return head + ctl + `<div class="ldb-empty">${!ctx.flowRows ? noRowsYet() : !ctx.flowRows.n ? 'No broker data for this ticker' : emptyChoice(p) || 'No broker data in this period'}</div>`;
    const costLabel = p.cost === 'model' ? 'Cost held' : 'Avg buy', nl = T.nl ?? 0, ns = T.ns ?? 0, na = Math.max(0, T.rows.length - nl - ns);
    /* a broker already in Broker Inventory (the right panel's list) is marked; a click still highlights it there (audit U20).
       EXEC-FEATURE-ADD-17DEC FA3 (the user 2026-12-17: "kalua mouse klik broker di loaders box, maka bisa highlight that
       line... CTRL + klik kiri untuk nambah"; UD411): a click on a row highlights its broker's cost line, Ctrl/Cmd+click
       adds one, a second click or Esc clears: the Broker Inventory box's model (ctx.invHL, app/indicators.ts setHL), so the
       code is no longer the button that adds the broker to Broker Inventory; that is the small + after it (✓ once it is
       there). FA2: every row has its cost line now, the sellers' too, in the colour of its place in the list */
    const held = ctx.brokerShared?.invSel, H = ctx.invHL;
    const cells = (x: LoaderRow) => `<td class="${x.lots >= 0 ? 'up' : 'down'}">${x.lots >= 0 ? '+' : '−'}${nfCompact.format(Math.abs(x.lots))}</td><td>${price(x.cost)}</td><td class="${x.dist === null ? '' : x.dist >= 0 ? 'up' : 'down'}">${x.dist === null ? '—' : spec.pctChange(x.dist)}</td><td>${x.buyDays}/${x.days}</td>`;
    const line = (x: LoaderRow, j: number) => { const load = j < nl, mine = j >= nl + ns, col = shape !== 'lines' ? lv?.ents.find(e => e.side !== 'g' && e.id === x.b)?.c ?? '' : p.lines ? LOADER_COLORS[j % LOADER_COLORS.length] : '', inInv = !!held?.has(x.b), hl = !!H?.has(x.b);
      /* a broker the user added: its × takes it off Loaders again */
      const add = mine ? `<button type="button" class="ldb-x ldb-rm ldb-rmx" data-rmx="${esc(x.b)}" aria-label="Take ${esc(x.b)} off Loaders" title="Take ${esc(x.b)} off Loaders">×</button>` : `<button type="button" class="ldb-add${inInv ? ' in' : ''}" data-broker="${esc(x.b)}" aria-label="${inInv ? `${esc(x.b)} is in Broker Inventory` : `Add ${esc(x.b)} to Broker Inventory`}" title="${inInv ? `${esc(x.b)} is in Broker Inventory` : `Add ${esc(x.b)} to Broker Inventory`}">${inInv ? ADDED_SVG : ADD_SVG}</button>`;
      return `<tr data-hl="${esc(x.b)}" class="${load ? 'ldb-load' : mine ? 'ldb-mine' : 'ldb-sell'}${hl ? ' ldb-hl' : H?.size ? ' ldb-dim' : ''}" title="Click to highlight ${esc(x.b)} on the chart (Ctrl+click: add; right-click: group)"><td><span class="ldb-b"${col ? ` style="--c:${col}"` : ''}>${esc(x.b)}</span>${dots(x.b)}${add}</td>
        ${cells(x)}</tr>` };
    const groups = groupsOf(p), dots = (b: string) => groups.filter(g => g.m.includes(b)).map(g => `<i class="ldb-gd" style="background:${GROUP_COLORS[g.c]}" title="In ${esc(groupName(g.m))}"></i>`).join('');
    /* the eye of a list (the loaders, the sellers) and of a group: on or off the chart, its rows stay in the box */
    const eye = (on: boolean, what: string, data: string) => `<button type="button" class="ldb-eye${on ? '' : ' off'}" ${data} aria-pressed="${on}" aria-label="${on ? 'Hide' : 'Show'} ${esc(what)} on the chart" title="${on ? 'Hide' : 'Show'} ${esc(what)} on the chart">${eyeSvg(on)}</button>`;
    const grp = (t: string, key?: 'loadOn' | 'sellOn') => `<tr class="ldb-grp"><td colspan="5">${t}${key ? eye(p[key] !== false, key === 'loadOn' ? 'the loaders' : 'the net sellers', `data-param="${key}" data-v="${p[key] === false}"`) : ''}</td></tr>`;
    const openG: number[] = Array.isArray(style?.grpOpen) ? style.grpOpen : [];
    const groupRow = (g: typeof groups[number]) => { const x = lv?.ents.find(e => e.id === 'g' + g.c), open = openG.includes(g.c), name = groupName(g.m), full = g.m.join(' + '), c = GROUP_COLORS[g.c], r = x as any;
      const mine = (b: string) => { const q = r?.rows?.[b] as LoaderRow | undefined, hl = !!H?.has(b); return `<tr data-hl="${esc(b)}" class="ldb-gm${hl ? ' ldb-hl' : H?.size ? ' ldb-dim' : ''}" style="--g:${c}"><td><span class="ldb-b">${esc(b)}</span><button type="button" class="ldb-x ldb-rm ldb-rmx" data-gout="${g.c}|${esc(b)}" aria-label="Take ${esc(b)} out of the group" title="Take ${esc(b)} out of the group">×</button></td>${q ? cells(q) : '<td>—</td><td>—</td><td>—</td><td>—</td>'}</tr>` };
      return `<tr class="ldb-gr${g.on ? '' : ' off'}" data-g="${g.c}" style="--g:${c}" title="${esc(full)} · click to ${open ? 'fold' : 'see its brokers'}, right-click for more"><td><button type="button" class="ldb-chv${open ? ' open' : ''}" data-gopen="${g.c}" aria-expanded="${open}" aria-label="${open ? 'Fold' : 'Unfold'} ${esc(full)}">${CHEV}</button><span class="ldb-b" style="--c:${c}">${esc(name)}</span>${eye(g.on, name, `data-geye="${g.c}"`)}</td>${r?.row ? cells(r.row) : '<td>—</td><td>—</td><td>—</td><td>—</td>'}</tr>`
        + (open ? g.m.map(mine).join('') + `<tr class="ldb-gm ldb-gf" style="--g:${c}"><td colspan="5"><button type="button" class="ldb-lnk" data-act="addg" data-gadd="${g.c}" aria-haspopup="dialog">Add to group</button><button type="button" class="ldb-lnk" data-gdel="${g.c}">Remove group</button></td></tr>` : '') };
    const cols: BoxCol[] = [{ k:'b', t:'Broker' }, { k:'lots', t:'Net lot' }, { k:'cost', t:costLabel }, { k:'dist', t:'vs price', tip:'The last close against the cost' }, { k:'buyDays', t:`Buy ${word}`, tip:`Net-buy ${word} of the ${word} with broker data` }];
    const sort = boxKeys(sort0, cols);
    const gOrder = sort.length ? boxOrder(groups, sort, (g, k) => k === 'b' ? groupName(g.m) : ((lv?.ents.find(e => e.id === 'g' + g.c) as any)?.row?.[k] ?? null)) : groups;
    const body = (groups.length ? grp(`Your groups · ${groups.length}`) + gOrder.map(groupRow).join('') + (sort.length ? grp('Brokers') : '') : '') + (sort.length ? boxOrder(T.rows.map((x, j) => ({ x, j })), sort, (r, k) => (r.x as any)[k] ?? null).map(r => line(r.x, r.j)).join('')
      : (nl ? grp(`Top ${nl} loaders (net buyers)`, 'loadOn') + T.rows.slice(0, nl).map(line).join('') : '')
      + (ns ? grp(`Top ${ns} net sellers`, 'sellOn') + T.rows.slice(nl, nl + ns).map((x, k) => line(x, nl + k)).join('') : '')
      + (na ? grp(`Added by you · ${na}`) + T.rows.slice(nl + ns).map((x, k) => line(x, nl + ns + k)).join('') : ''));
    const foot = T.share === null ? '' : `<p class="ldb-foot">Top ${nl} hold ${NF2.format(T.share)}% of total accumulation</p>`;
    return head + ctl + `<div class="ldb-scroll"><table class="ldb-t ldb-ld">${boxHead(cols, sort)}<tbody>${body}</tbody>${addBrokerFoot(5)}</table>${boxSortNote(cols, sort)}${foot}${loadersHint(shape)}</div>`;
  };

  /* user 2026-11-08 ("broker inventory ... muncul kayak semacam box juga ... kalau kita select chart, ya inventory dihitung
     dari start from that date"; "b. ok"): FL52's box. Its head: the start date, In view / Select on chart, ×; one row per
     broker: its code in its line's colour, its net position since the start (lots or Rupiah), the change over its last 5
     candles, and a button that takes the broker off this list. Moved and resized as the Loaders box. */
  const inventoryBox = (raw: any, p: any, sort0?: unknown): string => {
    const codes: string[] = raw?._labels || [], inView = (p.start ?? 'view') === 'view';
    const R = ctx.flowRows, fb = (() => { if (!R) return -1; for (let k = 0; k < R.N; k++) if (R.has[k]) return k; return -1 })();
    const startDay = inView ? firstVisible() : String(p.start).slice(0, 10), shown = fb >= 0 && dates[fb] && dates[fb].slice(0, 10) > startDay ? dates[fb].slice(0, 10) : startDay;
    const fmt = (p.unit ?? 'lot') === 'value' || ctx.M.index ? spec.idr : (v: number) => nfCompact.format(Math.abs(v));
    const sg = (v: number) => (v > 0 ? '+' : v < 0 ? '−' : '') + (fmt === spec.idr ? spec.idr(Math.abs(v)) : fmt(v));
    /* the user 2026-12-07 (SS of the box, "4 OK", "2. tetap di kanan atas baris pertama"): a head of two rows. Row one the
       title, the start date and ×; row two two switches, Auto-pick (the list follows the rule as the view moves; switched
       on it chooses again, data/invPick.ts autoOn / repick) and Select on chart */
    const l = growOf(p, ctx.SYMBOL), on = autoOn(l);
    const autoSw = `<button type="button" class="ldb-sw" role="switch" aria-checked="${on}" data-act="${on ? 'autooff' : 'repick'}" title="${on
      ? 'Auto-pick is on: as the chart moves, the rule adds its brokers of the period in view (3 net buyers whose buying moved with the price, Corr., and 2 net sellers, of the 20 most active), marked A. Switch off to keep this list as it is'
      : 'Auto-pick is off: the list stays as it is. Switch on to choose the brokers of the period in view again (your saved brokers stay)'}"><span class="ldb-sw-t" aria-hidden="true"><i></i></span>Auto-pick</button>`;
    const head = `<div class="ldb-head ldb-head2" data-drag="1"><div class="ldb-h1"><b>Broker Inventory</b><span class="ldb-when">${esc(whenText(p, dayText(shown), pickedEnd(p) ? dayText(pickedEnd(p)!) : ''))}</span>
      <button type="button" class="ldb-x" data-param="box" data-v="false" aria-label="Hide the box" title="Hide the box (Settings → Show box brings it back; the lines stay)">×</button></div>
      <div class="ldb-h2">${autoSw}${periodSwitch(inView, 'Choose a period on the chart (as Alt+B): the count starts at its first day; off: from the first candle in view')}</div></div>${untilRow(p)}`;
    /* EXEC-FEATURE-ADD-17DEC FA4 (UD409, "FA4 benar") and FA5 (UD410, "FA5 setuju"): under the head, the checkboxes Net
       accum and Net dist (the lines whose net over the period is above or below 0; both on by default; one off hides that
       group in the box and on the chart) and Split Dom / Foreign (each broker as its Foreign and its Domestic line). Each
       is the indicator's own parameter (data-param, the box's change handler), the same as in its Settings */
    const accum = p.accum !== false, dist = p.dist !== false, split = !!p.split;
    const chk = (key: string, on: boolean, text: string, tip: string) => `<label class="ldb-chk" title="${esc(tip)}"><input type="checkbox" data-param="${key}"${on ? ' checked' : ''}>${esc(text)}</label>`;
    const ctl = `<div class="ldb-ctl ldb-flt">${chk('accum', accum, 'Net accum', 'The brokers Auto-pick added whose net since the start date is above 0 (accumulating); your own brokers always show')}${chk('dist', dist, 'Net dist', 'The brokers Auto-pick added whose net since the start date is below 0 (distributing); your own brokers always show')}${chk('split', split, 'Split Dom / Foreign', 'Each broker as two lines: its Foreign clients (solid) and its Domestic clients (dashed, lighter)')}</div>`;
    if (!codes.length) {
      const hidden = Number(raw?._hiddenN) || 0;
      const why = ctx.brokerFailed && !ctx.flowRows ? noRowsYet() : !ctx.flowRows || !ctx.brokerShared?.ready() || (inView && !settled) ? 'Loading broker data'
        : !accum && !dist ? 'Net accum and Net dist are both off: tick one to list its brokers'
        : hidden ? `No broker on this list is ${accum ? 'accumulating (net above 0)' : 'distributing (net below 0)'} in this period: tick ${accum ? 'Net dist' : 'Net accum'} to see the other ${hidden}`
        : '';
      /* EXEC-ADD-BROKER: an empty list says so and offers the same Add broker button as a list with rows */
      return head + ctl + (why ? `<div class="ldb-empty">${why}</div>` : `<div class="ldb-empty ldb-none">No broker on this list yet.<div class="ldb-addwrap">${addBrokerBtn}</div></div>`);
    }
    const rowOf = (b: string, j: number) => {
      const a: (number | null)[] = raw[SLOTS[j]] || []; let i = a.length - 1; while (i >= 0 && (a[i] === null || a[i] === undefined)) i--;
      const last = i >= 0 ? a[i]! : null; let k = i, n = 0;
      // five sessions back: on an intraday chart a session is several candles (ERRORS M1102: five hours read as "5D")
      if (DAY) { const to = i >= 0 ? DAY.dayOf[i] - 5 : -1; if (to < 0) k = -1; else while (k >= 0 && DAY.dayOf[k] > to) k-- }
      else while (k > 0 && n < 5) { k--; if (a[k] !== null && a[k] !== undefined) n++ }
      const d5 = last !== null && k >= 0 && a[k] !== null && a[k] !== undefined && k < i ? last - a[k]! : null;
      return { b, j, net:last, d5 };
    };
    const row = ({ b, j, net:last, d5 }: ReturnType<typeof rowOf>) => {
      /* a broker the rule added carries a circled A beside its code (the user 2026-12-07: "huruf A dalam lingkaran"); a
         click on the A keeps the broker (it joins the saved list). A click elsewhere on the row highlights its line on the
         chart, Ctrl+click adds it to the highlighted ones (ctx.invHL; Esc clears). FA5: a split row's A, Keep and × act
         on its broker (the list's own entry, raw._from), its highlight on its own line */
      const from: string = raw._from?.[j] ?? b, side: 'F' | 'D' | null = raw._side?.[j] ?? null, name = splitName({ entry:b, from, side });
      const code = side ? name.slice(0, -2) : name;
      const mark = isAuto(l, from) ? `<button type="button" class="ldb-am" data-keep="${esc(from)}" aria-label="${esc(code)} was added automatically: keep it" title="Added automatically. Click to keep ${esc(code)} on your list">${A_MARK}</button>`
        : isKept(l, from) ? `<button type="button" class="ldb-am is-kept" data-unkeep="${esc(from)}" aria-label="${esc(code)} was kept: give it back to Auto-pick" title="Kept from Auto-pick (faded A). Click to give it back to Auto-pick">${A_MARK}</button>` : '';
      const hl = ctx.invHL?.has(b), rmTip = side ? `Take ${esc(name)} off this list` : `Take ${esc(code)} off this list`;
      return `<tr data-hl="${esc(b)}" class="${hl ? 'ldb-hl' : ctx.invHL?.size ? 'ldb-dim' : ''}" title="Click to highlight ${esc(name)} on the chart (Ctrl+click: add)"><td><span class="ldb-b${side === 'D' ? ' is-dom' : ''}" style="--c:${invLineColor(raw, j)}">${esc(code)}${side ? `<small class="ldb-side">·${side}</small>` : ''}</span>${mark}</td><td class="${last === null ? '' : last >= 0 ? 'up' : 'down'}">${last === null ? '—' : sg(last)}</td>
        <td class="${d5 === null ? '' : d5 >= 0 ? 'up' : 'down'}">${d5 === null ? '—' : sg(d5)}</td><td><button type="button" class="ldb-x ldb-rm" data-rmb="${esc(from)}"${side ? ` data-side="${side}"` : ''} aria-label="${rmTip}" title="${rmTip}">×</button></td></tr>` };
    /* FA4 (mockup v2, the user 2026-12-17: "Mockup perli di group by net dist dan net accum di tablenya"): the rows in
       groups, Net accum then Net dist, each from its largest net; a row at 0 (no trade since the start) under Flat */
    const GROUP_TEXT = { accum:'Net accum', dist:'Net dist', flat:'Flat' } as const, GROUP_TIP = { accum:'Net since the start date above 0', dist:'Net since the start date below 0', flat:'Net 0 since the start date: no net trade' } as const;
    const cols: BoxCol[] = [{ k:'b', t:'Broker' }, { k:'net', t:'Net', tip:pickedEnd(p) && !untilLatest(p) ? 'Net position over the picked period' : 'Net position since the start date (the date in the head)' }, { k:'d5', t:`5${letter}`, tip:`Change over the last 5 ${word}` }];
    const sort = boxKeys(sort0, cols), nameOf = (r: ReturnType<typeof rowOf>) => splitName({ entry:r.b, from:raw._from?.[r.j] ?? r.b, side:raw._side?.[r.j] ?? null });
    const body = sort.length ? boxOrder(codes.map(rowOf), sort, (r, k) => k === 'b' ? nameOf(r) : (r as any)[k]).map(row).join('') : netGroups(codes.map(rowOf)).map(g => `<tr class="ldb-grp" title="${GROUP_TIP[g.group]}"><td colspan="4">${GROUP_TEXT[g.group]} · ${g.rows.length}</td></tr>` + g.rows.map(row).join('')).join('');
    return head + ctl + `<div class="ldb-scroll"><table class="ldb-t ldb-inv">${boxHead(cols, sort, '<th></th>')}<tbody>${body}</tbody>${addBrokerFoot(4)}</table>${boxSortNote(cols, sort)}${pickedEnd(p) ? `<p class="ldb-foot">${untilLatest(p) ? 'Net from the start of the pick to the latest broker data' : 'Net over the picked period'}</p>` : ''}${hlHint(split)}</div>`;
  };
  /** FL52's line colour (EXEC-TERMINAL-REFINE R4: the broker's own colour, data/brokerColors.ts); FA5 (C20, UD412 B4): a split
      line takes its broker's colour (the list's entry, raw._from), its Domestic line a lighter shade of it */
  const invLineColor = (raw: any, j: number) => { const e = raw?._labels?.[j] ?? '', c = brokerColor(raw?._from?.[j] ?? e);
    return raw?._side?.[j] === 'D' ? splitShade(c) : c };

  /** UD658: what Loaders draws beside or in place of its lines (app/loadersPaint.ts): every row, the groups and the zones, each
      with the figures its row of the box shows. `cx`, `q`: the context and the settings its rows were computed with */
  const lvOf = (cx: FlowContext, q: any, p: any, T: { rows: LoaderRow[]; s: number; e: number; nl?: number; ns?: number }): Lv => {
    const shape = shapeOf(p), nl = T.nl ?? 0, ns = T.ns ?? 0, gs = groupsOf(p), ends = ctx.endDates;
    const codes = [...new Set([...T.rows.map(x => x.b), ...gs.flatMap(g => g.m)])], days = shape === 'days' || shape === 'combo' ? netDays(cx.rows, codes, q, T.s, T.e) : new Map();
    const ents: LvEnt[] = T.rows.map((x, j) => { const side = j < nl ? 'l' as const : j < nl + ns ? 's' as const : 'x' as const;
      return { id:x.b, name:x.b, codes:[x.b], side, c:side === 'l' ? LOAD_COLORS[j % LOAD_COLORS.length] : side === 's' ? SELL_COLORS[(j - nl) % SELL_COLORS.length] : MINE_COLORS[(j - nl - ns) % MINE_COLORS.length],
        on:side === 'l' ? p.loadOn !== false : side === 's' ? p.sellOn !== false : true, net:x.lots, cost:x.cost, dist:x.dist, line:x.line as (number | null)[], days:days.get(x.b) ?? [] } });
    /* a group's broker the box does not list: drawn when it is highlighted, by its row in the group */
    const known = new Set(T.rows.map(x => x.b));
    const zones: LvZone[] = [], zone = (id: string, name: string, c: string, ink: string, m: string[], row: LoaderRow | null, costs: (number | null)[]) => { const v = costs.filter((n): n is number => n !== null);
      if (row?.cost != null && v.length) zones.push({ id, name, c, ink, lo:Math.min(...v, row.cost), hi:Math.max(...v, row.cost), cost:row.cost, dist:row.dist, codes:m }) };
    const zoned = shape === 'combo' || shape === 'zone', part = (s: 'l' | 's') => ents.filter(e => e.side === s);
    if (zoned && nl && p.loadOn !== false) zone('l', 'Loaders', '#f59e0b', '#b45309', part('l').map(e => e.id), combinedRow(cx, q, part('l').map(e => e.id)), part('l').map(e => e.cost));
    if (zoned && ns && p.sellOn !== false) zone('s', 'Sellers', '#64748b', '#475569', part('s').map(e => e.id), combinedRow(cx, q, part('s').map(e => e.id)), part('s').map(e => e.cost));
    for (const g of gs) { const row = combinedRow(cx, q, g.m), rows: Record<string, LoaderRow> = {}; for (const b of g.m) { const r = T.rows.find(x => x.b === b) ?? combinedRow(cx, q, [b]); if (!r) continue; rows[b] = r;
        if (!known.has(b)) { known.add(b); ents.push({ id:b, name:b, codes:[b], side:'x', listed:false, c:GROUP_COLORS[g.c], on:false, net:r.lots, cost:r.cost, dist:r.dist, line:r.line as (number | null)[], days:days.get(b) ?? [] }) } }
      ents.push({ id:'g' + g.c, name:groupName(g.m), codes:g.m, side:'g', c:GROUP_COLORS[g.c], on:g.on, net:row?.lots ?? 0, cost:row?.cost ?? null, dist:row?.dist ?? null, line:(row?.line ?? []) as (number | null)[],
        days:days.size ? [...netDays(asOne(cx.rows, g.m), [g.m.join('+')], q, T.s, T.e).values()][0] ?? [] : [], ...({ row, rows } as any) });
      if (zoned && g.on) zone('g' + g.c, groupName(g.m), GROUP_COLORS[g.c], GROUP_COLORS[g.c], g.m, row, g.m.map(b => rows[b]?.cost ?? null)) }
    /* a day's candles on an intraday chart; none for a day before its first candle */
    const of = DAY ? new Map<number, [number, number]>() : null; if (DAY) for (let i = 0; i < DAY.dayOf.length; i++) { const x = of!.get(DAY.dayOf[i]); if (x) x[1] = i; else of!.set(DAY.dayOf[i], [i, i]) }
    /* the period as read: from its first candle with broker data, as the box's head says it (the view may start before the data) */
    let s = T.s; while (s < T.e && !cx.rows.has[s]) s++;
    const oneYear = String(dates[s]).slice(0, 4) === String(dates[Math.min(T.e, dates.length - 1)]).slice(0, 4);   // a day of another year says it (M1474)
    return { shape, s, e:T.e, ents, zones, names:!!p.names, show:true, unit:word[0].toUpperCase() + word.slice(1), costWord:p.cost === 'model' ? 'Cost held' : 'Avg buy', candles:t => of ? of.get(t) ?? null : [t, t], day:t => dayText(((!DAY && ends?.[t]) || dates[t] || '').slice(0, 10)).replace(/ \d{4}$/, y => oneYear ? '' : y) };
  };
  return flowRegWithLab().indicators.map(r => { const def: any = (() => {
    const F = flowFormat(r.unit, Number((r as any).decimals) || undefined), byKey = Object.fromEntries(r.params.map(q => [q.key, q]));
    const levels = String(byKey.levels?.default ?? '').split(/[,;\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
    /* EXEC-TRADE-FLOW-IND, from the registry entry (no id here): `needs: 'trade_flow'` the indicator reads the stock's trade
       flow, not the broker rows; `guides` its fixed guide levels; `guides_param` a parameter whose value and its negative
       are guide levels (the lines its bars are coloured beyond) */
    const needsTrade = (r as any).needs === 'trade_flow';
    const fixedGuides: number[] | null = Array.isArray((r as any).guides) ? (r as any).guides : null, guidesParam: string | null = (r as any).guides_param || null;
    /* EXEC-RP-LOOK-2 C: a plot may be a one-row heat strip (FL26), from the registry's plot choice */
    /* EXEC-RP-LOOK-2 C (user 2026-11-08 "Empat opsi"): or columns of cells, one per unit of the value (FL26) */
    /* UD665: or blocks, one per run of a sign, in two lanes (FL26). The forms drawn by app/stripSeries.ts keep their name */
    const PLOTS: Record<string, string> = { hist:'histogram', strip:'strip', cells:'cells', blocks:'blocks', line:'line' };
    const plotOf = (v: any) => PLOTS[v] ?? 'line';
    /* EXEC-FLOW-NEW-3: FL49 is a strip of quadrant cells; a line output of a bool parameter is a line whatever the plot */
    /* EXEC-DQ-SIZE (user 2026-11-11: "Opsi D ok ... perlu dibuatkan legend"): FL49 is a bar per session, its colour the
       quadrant (who), its height |Foreign| + |Domestic| (how much moved, % of the session's buy value) */
    const fixedPlot = r.unit === 'quadrant' ? 'histogram' : null;
    const plotDefault = fixedPlot ?? plotOf(byKey.plot?.default);
    /* EXEC-RP-LOOK-2 (X), EXEC-FLOW-NEW-3: lines on the price chart named by their broker. Broker Inventory · Price Chart
       (place price, unit lot|IDR) on its own right axis in lots or Rupiah, the price staying on the left; Loaders' cost
       lines on the price itself */
    const brokerLines = r.outputs[0] === 'lines' && r.id !== 'FL23', ownAxis = brokerLines && r.unit !== 'price';
    const lineSlots = brokerLines ? SLOTS : r.id === 'FL23' ? SLOTS.slice(0, Number(byKey.brokers?.max) || LIST_MAX) : [];   // FL23: 7 (EXEC-TERMINAL-INV-UI)
    /* EXEC-FEATURE-ADD-17DEC: the line slots a choice can fill (the registry's outputs hold all 20, so every slot has its
       style; the parts drawn are these): FL51 (FA2) at most Top N loaders and as many sellers (the rule of calc/flow.ts
       loadersTable lists fewer: 3 + 2, N, or N + up to 5), FL52 its list's cap, twice that with Split Dom / Foreign (FA5) */
    const slotsOf = (p: any) => !brokerLines ? lineSlots
      : SLOTS.slice(0, byKey.end ? 2 * (Number(p.top ?? byKey.top?.default) || 3) + extraOf(p).length : (p.split ? 2 : 1) * (Number(byKey.brokers?.max) || LIST_MAX));
    /* ERRORS M1413 (B4-F14): a value that is a rank or a z-score is named by it, not by the figure it ranks ("Rupiah 55.6") */
    const statWord = (p?: any): string | null => { const q = byKey.stat; if (!q) return null; const v = p?.stat ?? q.default, w = (q.options || []).find(o => o[0] === v)?.[1]; return v !== 'value' && w && (w.length < 14) ? w : null };
    const outs = (plot: string, p?: any) => {
      const kind = r.place === 'marker' ? 'marker' : plot;
      /* Broker Inventory: the panel's inventory colours, the total in ink (front-end audit 2026-10-30: two orange lines) */
      // QA F2-12: Rupiah positions read "Rp 12.5B", lots stay compact
      const inv = (p ? (p.unit ?? byKey.unit?.default) : byKey.unit?.default) === 'value' || ctx.M.index ? { fmt:spec.idr, fk:'idr' } : {};
      if (brokerLines) return (p ? slotsOf(p) : lineSlots).map((k, j) => ({ k, label:`Broker ${j + 1}`, r:'line', role:'numeric_line', vis:true, w:2, rule:'', cond:'', color:(ownAxis ? INV_COLORS : LOADER_COLORS)[j % (ownAxis ? INV_COLORS : LOADER_COLORS).length],
        /* Loaders: the lines only while "Cost lines" is on; Inventory: the right axis in its unit */
        ...(ownAxis ? { scale:'right', ...(Object.keys(inv).length ? inv : { fmt:spec.compact, fk:'lot' }) } : { hidden:p ? !p.lines : !byKey.lines?.default }) }));
      if (r.id === 'FL23') return [...lineSlots.map((k, j) => ({ k, label:`Broker ${j + 1}`, r:kind, role:'numeric_line', vis:true, w:2, rule:'', cond:'', color:INV_COLORS[j], ...inv })),
        { k:'total', label:'Total', r:kind, role:'numeric_line', vis:true, w:2, rule:'', cond:'', color:'#171717', ...inv }];
      /* to-do 18: FL27's broker triggers are optional marks, off until turned on in the Style tab; to-do 12: FL29's size */
      const extra: Record<string, any> = { net:{ label:'Net trigger', vis:false, color:'#0070f3' }, gross:{ label:'Gross trigger', vis:false, color:'#d6409f' },
        /* FL29's size (a few %) on its own left scale, beside the days (0-100) on the right, so it does not read flat */
        balance:{ label:'Balance %', scale:'left', fmt:spec.pctLevel, fk:'pct', minMove:.01, color:'#8b5cf6' } };
      if (r.unit === 'quadrant') return [{ k:'value', label:'Quadrant', r:'histogram', role:'numeric_line', vis:true, w:2, rule:'', cond:'', quad:QUAD_COLORS, size:'_size',
        /* the axis reads the bar (the size, %); the legend names the quadrant beside it */
        qname:(v: number) => FD_QUADRANTS[v] ?? '', fmt:(v: number) => `${(Math.round(v * 100) / 100).toFixed(2)}%`, minMove:.01, fk:'pct' }];
      /* EXEC-ALPHA-INDICATORS: an indicator whose registry entry says how each output is drawn (`draw`: r, label, colors,
         palette, as indRegistry.json's outs) is drawn so, whatever the plot choice; a `state` output is not drawn */
      const draw = (r as any).draw as Record<string, any> | undefined;
      if (draw) return drawnOuts(r.outputs, draw, kind).map((o: any) => o.label ? { ...o, label:relabel(o.label) } : o);
      return r.outputs.map(k => lineParam(r, k) ? { k, label:lineParam(r, k)!.label.split(' (')[0].replace(/ line$/, ''), r:'line', role:'numeric_line', vis:true, w:2, rule:'', cond:'',
          color:PART_COLORS[k] ?? '#7928ca', hidden:p ? !p[k] : !lineParam(r, k)!.default, ...(PART_COLORS[k] ? { fmt:fdPct, fk:'fd', minMove:.01 } : {}) }
        : PART_COLORS[k] ? { k, label:k[0].toUpperCase() + k.slice(1), r:kind, role:'numeric_line', vis:true, w:2, rule:'', cond:'', color:PART_COLORS[k], fmt:fdPct, fk:'fd', minMove:.01 }
        : extra[k] ? { k, r:kind, role:'numeric_line', vis:true, w:2, rule:'', cond:'', ...extra[k] }
        /* UD185 (the user 2026-12-10, R8 on FL34): the band of the value's own earlier days, drawn while Display is "STD band";
           `band` only colours the bars (solid outside the band, faded inside) */
        : k === 'upper' || k === 'lower' ? { k, label:k === 'upper' ? '+1 SD' : '−1 SD', r:'line', role:'numeric_line', vis:true, w:1, rule:'', cond:'', colors:['#8f8f8f'], lineStyle:'Dashed', hidden:(p ? p.display : byKey.display?.default) !== 'std' }
        : k === 'band' ? { k, label:'Band', r:'state', role:'internal_state_not_plot', vis:false, w:1, rule:'', cond:'' }   // CHK1210-A2-5: never drawn
        : k === 'change'
        /* EXEC-TERMINAL-IND-EDIT (FL34 to-do 17, FL11 U2): the change line is a line on its own scale (left), in points.
           UD457 (2026-12-18): beside the indicator's bars it is added off, with its switch in the Style tab */
        ? { k, label:'Change', r:'line', role:'numeric_line', vis:plotDefault !== 'histogram', w:2, rule:'', cond:'', scale:'left', fmt:spec.points, fk:'pt', minMove:.01 }
        /* re-test F8: beside a change line the level is "Level", not the title again */
        : { k, label:k === 'buy' ? 'Buy' : k === 'sell' ? 'Sell' : r.outputs.includes('change') ? 'Level' : statWord(p) ?? r.name.split(' · ').pop()!, r:kind, role:'numeric_line', vis:true, w:2, rule:'', cond:'',
            ...(k === 'value' && r.outputs.includes('band') && (p ? p.display : byKey.display?.default) === 'std' ? { palette:BAND_PALETTE, paletteFrom:'band', paletteLabels:['Positive', 'Negative'], bandFade:true } : {}),
            /* U3: a share minus the even share reads in points; U6: a count of brokers; U1: a z-score */
            ...(p && p.even ? { fmt:spec.points, fk:'pt', minMove:.01 } : p && p.measure === 'count' ? { fmt:(v: number) => spec.num(v, 0), fk:'count', minMove:1 }
              : p && p.stat === 'z' ? { fmt:(v: number) => spec.smart(v, 2), fk:'z', minMove:.01 } : p && p.stat === 'pct' && r.unit === '%' ? { fmt:spec.indicator, fk:'pctile', minMove:.01 }
              : p && p.form === 'ratio' ? { fmt:spec.ratio, fk:'ratio', minMove:.001 }
              /* agent 5 F8: a change or a distance in percent carries its sign ("+7.9%"), as the names say */
              : r.unit === '%' && /(Change|Distance) %/.test(r.name) ? { fmt:spec.pctChange, fk:'pctchg' } : {}) });
    };
    /* UD186 (the user 2026-12-10, a table of 28 indicators, Bar and Average): bars in their line's colour, a Sell bar down,
       the reference line and its contrast (data/refLine.ts refOutputs) */
    const refKeys = refKeysOf(r.id);                       // calc/flow.ts: every indicator with the parameter `ref` (one derivation)
    /* EXEC-FL-SD-REF: a Reference line that offers a band (Standard deviation) draws a lower line too */
    const refBand = !!((byKey.ref as any)?.bands?.length);
    const paramDefaults = Object.fromEntries(r.params.map(q => [q.key, q.default]));
    const devBands = isPriceLine(r);                         // D25: the deviation bands, their fill between them
    /* the outputs with the reference line, its contrast and the Sell bar down (data/refLine.ts refOutputs) */
    /* data/flowLook.json (the user 2026-12-25): the colours a Flow indicator's outputs, its reference line and its area
       take in the Terminal. Applied before the reference line's own contrast (refOutputs), so "Contrast colour above the
       line" still wins while it is on; a display choice only, no value changes */
    type Look = { outs?: Record<string, any>; ref?: Record<string, any>; fills?: any[] };
    const LOOK = (FLOW_LOOK as any).indicators?.[r.id] as Look | undefined;
    const withRef = (list0: any[], p?: any, look: Look | null | undefined = LOOK) => { const list = look?.outs ? list0.map(x => look.outs![x.k] ? { ...x, ...look.outs![x.k] } : x) : list0;
      const o0 = refOutputs(list, { refKeys, p:p ?? paramDefaults, ink:!!(r as any).bar_ink, fmt:F.fmt, band:refBand });
      const o = look?.ref ? o0.map((x: any) => x.refOf ? { ...x, ...look.ref } : x) : o0;
      return devBands ? [...o.map((x: any) => x.k === 'value' ? { ...x, bare:bandsOn(p) } : x), ...bandOuts(p)] : o };   // D25: the line's own value stays unnamed beside Upper and Lower
    /* on an index: the indicator's own note, else (a Lot choice offered on a stock) that Lot is not offered here */
    const hasLot = r.params.some(q => q.kind === 'select' && (q.options || []).some(o => o[0] === 'lot'));
    const note0 = ctx.M.index ? INDEX_NOTE[r.id] || (hasLot ? ' Pada indeks (IHSG) tanpa pilihan Lot: lot berbagai saham tidak bisa dijumlahkan.' : '') : '';
    /* EXEC-TERMINAL-REFINE R7 (UD281 A, the user 2026-12-15: "Setuju A hapus"): the sentence about the default cohort
       ("Kelompok bawaan: N pembeli bersih terbesar setiap hari; ...", EXEC-QA5-FIX Q1) is gone: each definition says its
       default itself (and the sentence was wrong for FL20 and FL45, whose brokers are fixed from the anchor). The
       frequency and index notes are a small note of their own under the definition, not a fourth sentence. */
    const note = [note0.trim(), r.needs_frequency ? 'Membutuhkan jumlah transaksi (frekuensi) di file broker.' : ''].filter(Boolean).join(' ');
    /* EXEC-ALPHA-INDICATORS: areas between two outputs (registry `fills`, as indRegistry.json's: a net line's zones
       above and below 0), following the indicator's fill switch */
    const fills = Array.isArray((r as any).fills) && (r as any).fills.length ? (r as any).fills : LOOK?.fills?.length ? LOOK.fills : null;
    const tip0 = r.params.reduce((s: string, q) => q.label && relabel(q.label) !== q.label ? s.split(q.label).join(relabel(q.label)) : s, r.tip);   // a field it names is named as the dialog labels it
                                                         // the definition (EXEC-TERMINAL-REFINE R7: at most three sentences)
    const reg = { key:r.id, id:r.id, name:r.name, short:r.name, zone:r.place === 'pane' ? 'panel' : 'overlay', unit:r.unit, outs:withRef(outs(plotDefault)),
      /* what it looked like before data/flowLook.json gave it colours: a chart saved then still holds that look (ERRORS M1405) */
      ...(LOOK ? { was:{ outs:withRef(outs(plotDefault), undefined, null), fills:Array.isArray((r as any).fills) && (r as any).fills.length ? (r as any).fills : null } } : {}),
      /* FL50's parts are signed shares: their 0 is drawn (domestic above, foreign below = domestic absorbing) */
      guides:levels.length ? levels : fixedGuides ?? (!r.outputs.some(k => PART_COLORS[k]) ? levels : [0]), levelsParam:!!byKey.levels, ...(guidesParam ? { guideParams:[guidesParam] } : {}), fill:devBands ? 'upper ↔ lower' : null, ...(devBands ? { fillOpacity:6 } : {}), fills, tip:note ? `${tip0} ${note}` : tip0, info:tip0, note, flow:true, place:r.place };
    /* a field that only applies to one broker scope is shown only with it (audit I8: "Brokers: None" beside Top-N); FL46's
       numerator and denominator each have their own scope (num_scope, den_scope) */
    const scopeKey = (key: string) => { const pre = key.replace(/(brokers|top|rank|ranking)$/, ''); return r.params.some(q => q.key === pre + 'scope') ? pre + 'scope' : null };
    /* EXEC-ALPHA-INDICATORS: a choice between broker lists (a select whose options are the lists' keys) shows the list
       chosen */
    const groupOf = (key: string) => r.params.find(q => q.kind === 'select' && (q.options || []).some(o => o[0] === key)
      && r.params.some(x => x.kind === 'brokers' && x.key === key)) || null;
    const scopeDef = (k: string) => r.params.find(q => q.key === k)?.default ?? 'topn';
    const topnOnly = (key: string) => { const k = scopeKey(key); return k ? { when:(p: any) => (p[k] ?? scopeDef(k)) === 'topn' } : {} };
    /* EXEC-IHSG-FLOW, EXEC-TERMINAL-IND-EDIT (user 2026-11-05 "Ok, masukan exec"): an index has no lots (lots of different
       stocks do not add up), so on an index a choice of Lot is not offered and a saved Lot reads as the next choice
       (Rupiah); a choice left with one option is not shown (FL23's unit). Derived from the options, not listed by id. */
    const onIndex = !!ctx.M.index;
    const noLot = (q: any) => withoutLot(r.params, q, onIndex), optionsOf = (q: FlowRegParam) => offeredOptions(q, onIndex);
    /* a select left with one option on an index is still shown (FL23: Rupiah only) so its value is always set: hiding it
       let the registry default (Lot) back in (regression found by the 2026-11-05 verification, H1) */
    const inputs: any[] = r.params.filter(q => q.key !== 'levels').map(q => {
      /* the rules a choice meets, shown before the user picks (AGENTS.md "Gates and evidence"): K4's counts, FL46's gates */
      const rule = q.key.endsWith('_measure') ? 'A net measure of all brokers over both investor types is always 0 and is refused, as is a ratio that is always 100%; a day whose denominator is 0 or below has no value. Right: Net buy of a Top-3 cohort ÷ Gross buy of all brokers. Wrong: Net buy of all brokers (both investor types).'
        : q.kind === 'select' && (q.options || []).some(o => o[0] === 'tx') ? 'Transactions needs the transaction counts in the broker files; Value and Lot do not.' : undefined;
      /* UD185: a field the registry shows only for some choices of another (`when`: FL57's rule fields) */
      const when = (q as any).when as Record<string, string[]> | undefined;
      /* ERRORS M1413 (C2-F5): what a window counts */
      const counts = q.kind === 'int' && /\b(sessions|days)\b/i.test(q.label) || q.key === 'window' ? `Counted in this stock's candles: a ${one} without a trade has none.` : '';
      const base: any = { key:q.key, label:relabel(q.label), ...((q as any).group ? { group:(q as any).group } : {}), hint:[q.status === 'PROPOSED' ? 'Proposed default.' : '', (q as any).hint ? relabel((q as any).hint) : counts, rule ?? ''].filter(Boolean).join(' ') || undefined,
        ...(when ? { when:(p: any) => Object.entries(when).every(([k, vs]) => vs.includes(String(p[k] ?? byKey[k]?.default))) } : {}),
        ...(/(^|_)(top|rank|ranking)$/.test(q.key) ? topnOnly(q.key) : {}), ...((q as any).replaces ? { replaces:(q as any).replaces } : {}),
        /* EXEC-FL-SD-REF: a field named after another field's choice (registry `label_by`: the contrast switch reads "outside the
           band" while the Reference line is Standard deviation) */
        ...((q as any).label_by ? { labelOf:(p: any) => { for (const [k, m] of Object.entries((q as any).label_by as Record<string, Record<string, string>>)) {
          const w = m[String(p[k] ?? byKey[k]?.default)]; if (w) return relabel(w) } return relabel(q.label) } } : {}) };
      switch (q.kind) {
        case 'select': { const os = optionsOf(q), def = os.some(o => o[0] === q.default) ? q.default : os[0]?.[0];
          return { ...base, kind:'select', options:os.map(o => o[0]), allOptions:(q.options || []).map(o => o[0]), labels:Object.fromEntries(os.map(o => [o[0], o[1]])), def, ...((q as any).segment ? { segment:true } : {}) } }
        case 'multi': {
          const isBoard = q.key.endsWith('boards'), all = isBoard ? ctx.BOARDS : ctx.INVESTORS;
          /* EXEC-FL-UPDATE (UD267 = A): while a Selected scope's list (FL57: its chosen list) is in use, each broker carries
             its own type, so the Investor type row is not shown; it stays for Top N and All */
          const pre = q.key.endsWith('investors') ? q.key.slice(0, -'investors'.length) : null, sc = pre !== null ? byKey[pre + 'scope'] : undefined;
          const typedSel = pre !== null && (sc && (sc.options || []).some(o => o[0] === 'selected') && (byKey[pre + 'brokers'] as any)?.typed ? (p: any) => (p[pre + 'scope'] ?? sc.default) === 'selected'
            : (byKey.list as any)?.typed && byKey.group && pre === '' ? (p: any) => (p.group ?? byKey.group.default) === 'list' : null);
          const w0 = base.when;
          return { ...base, ...(typedSel ? { when:(p: any) => !typedSel(p) && (!w0 || w0(p)) } : {}), kind:'multi', def:q.default, options:() => all, all:() => all.map(x => x.id), title:isBoard ? 'Board' : 'Investor' };
        }
        case 'brokers': { const k = scopeKey(q.key), g = groupOf(q.key); return { ...base, kind:'brokers', def:q.default, max:q.max ?? undefined, resolve:brokersOf, tokenLabel,
          /* EXEC-FL-UPDATE: a list whose brokers carry their investor type (box A, app/brokerTypePicker.ts); its legacy
             codes take the type of the Investor type row of the same prefix */
          ...((q as any).typed ? { typed:true, invKey:q.key.replace(/(brokers|list)$/, 'investors') } : {}),
          ...(q.default === 'auto_c' || q.default === 'panel' ? { freezeToken:q.default } : {}),
          /* EXEC-INV-AUTO, EXEC-TERMINAL-INV-UI: FL23's and FL52's token stays a token (no saved broker): the list drawn
             is the saved and the added brokers, read at every computation (`grow`) */
          ...(q.default === 'panel' || q.default === 'auto_c' ? { liveToken:true, grow:{ token:q.default, cap:Number(q.max) || LIST_MAX }, resolve:(v: any, p?: any) => growDrawn({ ...p, brokers:v }, q.default as string) } : {}),
          ...(k ? { when:(p: any) => p[k] === 'selected' } : g ? { when:(p: any) => (p[g.key] ?? g.default) === q.key } : {}) } }
        case 'int': return { ...base, kind:'int', min:q.min ?? 1, max:q.max ?? 5000, def:q.default };
        case 'num': return { ...base, kind:'num', min:q.min ?? -1e12, max:q.max ?? 1e12, minExclusive:!!(q as any).min_exclusive, step:'any', def:q.default };
        case 'bool': return { ...base, kind:'bool', def:!!q.default };
        case 'date': return { ...base, kind:'date', def:'view', first:firstVisible };
        /* the lists a classification fills by default go back to it (FL34's institutional and retail lists, a one-group list) */
        case 'button': return { ...base, kind:'button', reset:r.params.filter(x => x.kind === 'brokers' && String(x.default ?? '').startsWith('class:')).map(x => x.key) };
        default: return { ...base, kind:'fixed', text:q.text };
      }
    });
    /* EXEC-FEATURE-ADD-17DEC FA4 (UD409) and FA5 (UD410): Broker Inventory · Price Chart's Net accum, Net dist and Split Dom /
       Foreign, in its box and its Settings. Display choices of the Terminal: they choose which lines of the list are drawn
       and how (no figure changes), so they are not in flowRegistry.json, a source of the Screener's and the Backtest's
       engine version (apps/screener-worker/src/version.ts ENGINE_SOURCES; FL52 is terminal_only there) */
    if (brokerLines && ownAxis) inputs.push(...INV_VIEW_INPUTS);
    if (devBands) inputs.push(...BAND_INPUTS.map((f: any) => ({ ...f, label:relabel(f.label), ...(f.hint && tf !== 'D' ? { hint:f.hint.replace(/\bsessions\b/g, word).replace(/\bday\b/g, one) } : {}) })));              // D25
    /* D19: the end of a picked period and how far its lines run (both boxes) */
    const picks = brokerLines && (byKey.start as any)?.kind === 'date';
    if (picks) { const at = inputs.findIndex((f: any) => f.key === (byKey.end ? 'end' : 'start')) + 1; inputs.splice(at, 0, ...(byKey.end ? [] : [END_INPUT]), UNTIL_INPUT) }
    if (byKey.end) inputs.push(EXTRA_INPUT, ...LOADER_VIEW_INPUTS);                // EXEC-ADD-BROKER: Loaders' own brokers
    /* a start fixed to the first candle in view (Broker Inventory, on its pane or on the price chart) */
    const fixedStart = r.params.some(q => q.key === 'start' && q.kind === 'fixed');
    const viewBound = r.params.some(q => q.kind === 'date') || fixedStart;
    /* an indicator that models a position (an opening balance: FL19, FL20) */
    const modelled = r.params.some(q => q.key === 'opening');
    const topBothSides = !!byKey.top && !byKey.scope;
    /* an indicator with no broker choice reads the whole market (FL32, FL40) */
    const marketWide = !r.params.some(q => q.key === 'scope' || q.key === 'top' || q.key === 'brokers' || q.key === 'inst') && r.params.some(q => q.key === 'investors');
    /* the date a value starts from: the anchor (default: the first candle in view) or a fixed start (Broker Inventory) */
    /* re-test R2-01: a start that follows the view is the one the last computation used (the title never runs ahead of the
       numbers while the view moves). EXEC-TERMINAL-LAG-2 (2026-11-22): kept per instance (its parameters object) and for
       the end as well: two Loaders shared one value, so the one with fixed dates made the other's title follow the view
       while its numbers waited for the view to settle (ERRORS M538) */
    const used = new WeakMap<object, { start: string | null; end: string | null }>();
    const usedOf = (p: any) => (p && typeof p === 'object' && used.get(p)) || null;
    const startOf = (p: any, key: any = p): string | null => {
      const dq = r.params.find(q => q.kind === 'date'), u = usedOf(key)?.start;
      if (dq) { const a = p?.[dq.key]; return a === 'view' || a == null ? u ?? firstVisible() : String(a).slice(0, 10) }
      return fixedStart ? u ?? firstVisible() : null;
    };
    /* FL51's end: "view" is the last candle in view the last computation used */
    const endOf = (p: any, key: any = p): string => (p?.end ?? 'view') === 'view' ? heldEnd(usedOf(key)?.end ?? lastVisible()) : pickedEnd(p) && untilLatest(p) ? lastBrokerDay() || String(p.end).slice(0, 10) : String(p.end).slice(0, 10);
    /* EXEC-BROKER-INV-PANEL: an indicator that counts from the first candle on screen (a fixed `start`) marks its 0 in the
       pane; the pane's own broker, board and investor buttons are the user's choice for Broker Inventory (2026-11-06) */
    const zeroLabel = r.place === 'pane' && fixedStart;
    /* a choice its box offers (FL51's Show and Top N, option E) is not repeated on the legend row */
    const boxChoices = new Set(byKey.end ? ['side', 'top'] : []);
    const paneFilters = PANE_FILTER_KEYS.filter(k => !boxChoices.has(k) && inputs.some((f: any) => f.key === k));
    /* D25: the bands beside the line, on the sessions the line is computed on (the days, also on an intraday chart) */
    const withBands = (o: any, p: any) => devBands && bandsOn(p) ? { ...o, ...deviationBands(o.value, context().close, Number(p.band_length) || 20, Number(p.band_sd) || 2) } : o;
    return {
      id:r.id, name:r.name, reg, multi:true, flow:true, single:oneSecurity(r as any), viewBound, zeroLabel, paneFilters, inputs, style:[], fill:devBands ? ['upper', 'lower'] : null, fills,
      /* the brokers' codes are written at the end of their lines (user 2026-11-08), not on the axis */
      endLabels:brokerLines || r.id === 'FL23',   // FL23 too (the user 2026-12-07: the code at the line's end, its value on the axis)
      /* EXEC-TERMINAL-REFINE R4: a broker line of Broker Inventory (FL23, FL52) in its broker's colour, as the right panel's
         (data/brokerColors.ts): the slot's colour is only its default (app/indicators.ts refreshMulti); FL51's cost lines keep
         their own colours */
      invColors:r.id === 'FL23' || (brokerLines && ownAxis),
      /* EXEC-FEATURE-ADD-17DEC FA5 (C20): the colour of line j, a split Domestic line in its broker's lighter shade */
      ...(r.id === 'FL23' || (brokerLines && ownAxis) ? { lineColor:invLineColor } : {}),
      /* FA3 (the user 2026-12-17; UD411): lines a click on a box row highlights (ctx.invHL, app/indicators.ts setHL): Broker
         Inventory's (FL23, FL52) and Loaders' cost lines (FL51), the others faded */
      hl:brokerLines || r.id === 'FL23',
      /* FA1 (the user 2026-12-17: "icon yang apabila di click maka langsung bisa select on chart dan langsung display their
         cost lines loaders buyer (default top 5) investor all", "berlaku juga untuk broker inventory overlay"; UD408 "FA1
         permanen"): the legend row's pick icon picks a period on the chart (as Alt+B) and sets the indicator's own
         parameters, kept: Loaders the period, Buyers, Top 5, every investor type and its cost lines on; Broker Inventory
         counts from the picked date */
      ...(byKey.end ? { pickPeriod:(from: string, to: string) => ({ start:from, end:to, side:'load', top:'5', investors:[...(byKey.investors?.options || [])], lines:true }),
          spanParams:(from: string, to: string) => ({ start:from, end:to }), spanColor:'#b45309', view:true, pickLabel:'Pick a period: Top 5 buyers\' cost lines' }
        : brokerLines && ownAxis ? { pickPeriod:(from: string, to: string) => ({ start:from, end:to }), pickLabel:'Pick the period to count on the chart' } : {}),
      /* EXEC-ADD-BROKER (UD651): what the Add broker list of the legend row and of the box holds and does (app/indicators.ts
         addBrokerOf): Loaders the user's own rows; Broker Inventory on the price chart its list, a tick adding one of the user's
         brokers (never taken off by Auto-pick), a tick taken away taking the broker off as its × does */
      ...(byKey.end ? { addBroker:{ hint:'Tick to add its row and cost line', max:EXTRA_MAX, has:(p: any, code: string) => extraOf(p).includes(code),
          set:(p: any, code: string, on: boolean) => ({ extra:extraSet(p, code, on) }), listed:(raw: any): string[] => ruledBrokers(raw?._box) } }
        : brokerLines && ownAxis && byKey.brokers?.default in GROW_CAP ? (() => { const tok = byKey.brokers.default as string, cap = GROW_CAP[tok];
            return { addBroker:{ hint:'Tick to add, untick to remove', max:cap, has:(p: any, code: string) => holdsBroker(growOf(p, ctx.SYMBOL), code, cap),
              set:(p: any, code: string, on: boolean) => growParams(tickBroker(growOf(p, ctx.SYMBOL), code, on, cap), tok, ctx.SYMBOL) } } })() : {}),
      /* D19: the picked period, shaded on the price chart while it is picked (app/indicators.ts EndLabels) */
      ...(brokerLines && (ownAxis || byKey.end) ? { pickSpan:(p: any): [string, string] | null => { const e = pickedEnd(p); return e ? [String(p.start).slice(0, 10), e] : null } } : {}),
      /* EXEC-DQ-SIZE: what the colours and the height mean, always on the legend row */
      /* user 2026-11-11: the four colours first, the session's reading after them; no Flat, no height note */
      ...(r.unit === 'quadrant' ? { key:(col: ((v: number) => string) | null) => ([[0, 'Both accumulate'], [2, 'Foreign absorbs'], [1, 'Domestic absorbs'], [3, 'Both leave']] as [number, string][])
        .map(([k, t]) => `<span class="ind-key"><i style="background:${col ? col(k) : QUAD_COLORS[k]}"></i>${t}</span>`).join('') } : {}),
      /* a broker picked in the right panel joins this indicator's list (FL23, FL52: a list with no broker scope) */
      joinsPicks:!!byKey.brokers && !byKey.scope,
      /* what of the view a value follows, as a key that changes when it must be recomputed: the first candle in view (an
         anchor or start on "view"), and the last one for a period's end on "view" (FL51) */
      viewKey:(p: any) => {
        const [a, b] = visibleBars(ctx.chart.timeScale().getVisibleLogicalRange(), ctx.dates.length);
        const first = fixedStart || p.anchor === 'view' || r.params.some(q => q.kind === 'date' && q.key !== 'end' && (p[q.key] ?? 'view') === 'view');
        const last = !!byKey.end && (p.end ?? 'view') === 'view';
        return first || last ? `${first ? a : ''}:${last ? b : ''}` : null;
      },
      /* ERRORS M1026: this indicator's settings as an alert keeps them (Ind.alertSources). A start that follows the view (an
         anchor on "view", Broker Inventory's first candle) is the date the numbers on screen are counted from: an alert reads
         the same date every day, and does not move as the chart is scrolled. A growing broker list (FL23) is the rule's while
         the user has touched nothing, else the brokers drawn now. `moves`: the settings that change with the view alone,
         which an alert does not follow (alerts.ts followIndicators) */
      /* UD548 (the user 2026-12-24): a price line's Deviation bands as the chart holds them, for the alert dialog (the bands as
         lines, Above or Below By filled from them) and the alerts that follow them */
      /* the STD band drawn with the value itself (FL34), as the Reference line's own test reads it (calc/flow.ts pastBand is the formula of both): an alert on it, null while it is not drawn (EXEC UD1173) */
      ...(r.outputs.includes('band') ? { ownBand:(p: any) => p.display === 'std' ? { ref:'sd', ref_sd:1, ref_sd_len:Number(p.sd_len) || 120 } : null } : {}),
      ...(devBands ? { bandsOf:(p: any) => ({ on:bandsOn(p), sd:Number(p.band_sd) || 2, bars:Number(p.band_length) || 20 }) } : {}),
      alertParams:(p: any) => {
        const q = { ...p }, moves: string[] = [], dq = r.params.find(x => x.kind === 'date' && x.key !== 'end');
        const key = dq ? dq.key : fixedStart ? 'start' : null, from = key ? startOf(p) : null;
        if (key && from) {
          // UD541 A, M1030: the date the line is drawn from, which its title says: never before the first broker day (as compute's start)
          const follows = !dq || (p[key] ?? 'view') === 'view', fbd = firstBrokerDay();
          q[key] = follows && fbd && from < fbd ? fbd : from; if (follows) moves.push(key);
        }
        const tok = byKey.brokers?.default as string;
        if (tok in GROW_CAP) {
          const l = growOf(p, ctx.SYMBOL); delete q.brokers_auto;
          if (l.saved.length || l.auto.off.length || !autoOn(l)) { q.brokers = growDrawn(p, tok); if (autoOn(l)) moves.push('brokers') } else q.brokers = tok;
        }
        return { params:q, moves };
      },
      ...(byKey.end ? { box:loadersBox } : brokerLines && ownAxis ? { box:inventoryBox, boxGrow:true } : {}),   // boxGrow: UD452 d
      /* EXEC-TERMINAL-INV-UI: a growing list (FL23, FL52) takes the rule's brokers of each period it reads: the view as it
         last settled, or the date picked; `autoKey` names that period, `autoPicks` gives the rule's brokers for it (null
         while the broker data is not there) and `grow` its token and cap */
      ...(byKey.brokers?.default in GROW_CAP ? { grow:{ token:byKey.brokers.default as string, cap:GROW_CAP[byKey.brokers.default as string] },
        autoKey:(p: any) => followsView(p) ? (settled ? `view:${settled.join(':')}` : null) : `start:${String(p.start).slice(0, 10)}${pickedEnd(p) ? `:${pickedEnd(p)}` : ''}`,
        autoPicks:(p: any) => autoInv(p) } : {}),
      pane:r.place === 'pane' ? 'sub' : 'overlay', format:F.fmt, minMove:F.minMove,
      outsOf:(p: any) => withRef(outs(fixedPlot ?? (PLOTS[p.plot] ?? plotDefault), p), p),
      compute:(p: any) => {
        if (emptyChoice(p)) return {};                 // nothing chosen: no line (the row says what to choose)
        if (needsTrade) { wantTrade(); if (tradeState !== 'ready') return {} }   // no value while the trade flow is not there (the row says why)
        const q = { ...p }, u = { start:null as string | null, end:null as string | null };
        if (p && typeof p === 'object') used.set(p, u);
        if (q.anchor === 'view' || q.anchor == null) { q.anchor = firstVisible(); u.start = q.anchor }
        if (fixedStart) { q.start = firstVisible(); u.start = q.start }
        /* a start date without an end (FL52's box: "In view" or a date picked on the chart) */
        if (byKey.start?.kind === 'date' && !byKey.end) { if (q.start === 'view' || q.start == null) { q.start = firstVisible(); u.start = q.start } }
        /* FL51: a period of dates, each end "view" by default (the first and the last candle in view) */
        if (byKey.end) { if (q.start === 'view' || q.start == null) { q.start = firstVisible(); u.start = q.start }
          if (q.end === 'view' || q.end == null) { q.end = lastVisible(); u.end = q.end } else q.end = endOf(p) }
        /* FL23, FL52 (EXEC-TERMINAL-INV-UI): the list drawn, the saved brokers then the added ones; none yet (the broker
           data not loaded, or no broker in the period): no line */
        let added: string[] = [], keptL: string[] = [], listed: string[] = [], split: SplitLine[] | null = null;
        if (byKey.brokers?.default in GROW_CAP) { const tok = byKey.brokers.default as string, l = growOf(p, ctx.SYMBOL), c = drawnList(l, GROW_CAP[tok]);
          if (!c.length) return {}; q.brokers = c; added = c.filter(b => isAuto(l, b)); keptL = c.filter(b => isKept(l, b)); listed = c;
          /* EXEC-FEATURE-ADD-17DEC FA5 (UD410): with Split Dom / Foreign each broker of FL52's list is drawn as one typed line
             per investor type it covers ("AK" with both types: "AK:F" and "AK:D"; data/brokerAgg.ts splitEntries), computed
             by FL23's own formula on each type (calc/flow.ts FL23, typed entries since EXEC-FL-UPDATE): the broker rows carry
             the investor type (FlowRows.inv, data/worker.ts) */
          if (brokerLines && ownAxis) { split = splitEntries(c, q.investors, !!p.split); q.brokers = split.map(x => x.entry) } }
        else if (typeof q.brokers === 'string' && byKey.brokers?.default === q.brokers) { const c = brokersOf(q.brokers, { ...q, start:p.start }); if (!c.length) return {}; q.brokers = c }
        delete q.brokers_auto;
        noLot(q);
        if (usesInsider(r) && insiderState !== 'ready') return {};      // QA F2-03: no "Rp 0" while the events are missing
        /* EXEC-FL-SD-REF: the reference line is drawn from the values as the chart shows them (addRefLines below, after the
           candles and the "No trades" rule), so computeFlow is not asked for its reference outputs (the Screener's) */
        if (refKeys.length) q.ref = 'off';
        /* FL51 (EXEC-FEATURE-ADD-17DEC FA2, the user 2026-12-17: "kalua loadersnya seller, maka tidak ada line chart"): the
           box's rows and every row's own cost line, the sellers' too (calc/flow.ts FL51 returns the loaders' lines only, its
           Screener and Backtest meaning; the Terminal draws what its box lists), one computation for both */
        /* D19: a picked period (or a picked start) counts its own days, also where a candle holds more of them */
        const from = byKey.start?.kind === 'date' && isDay(p.start) ? String(p.start).slice(0, 10) : null, to = pickedEnd(p) && !untilLatest(p) ? pickedEnd(p) : null;
        const cx = from ? pickedContext(from, to) : context();
        if (from && cx !== context()) q.start = candleDay(from);
        let T = byKey.end ? loadersTable(cx, q) : null;
        /* EXEC-ADD-BROKER: the brokers the user added to Loaders, each with the row the rule would give it (withExtraRows) */
        if (T) T = withExtraRows(T, extraOf(p), side => loadersTable(cx, { ...q, side, top:'9999' }).rows, cx.rows.N);
        const o: any = toCandles(withBands(T ? Object.fromEntries(T.rows.map(x => [x.b, x.line])) : r.id === 'FL52' && Array.isArray(q.brokers) && q.brokers.length > LIST_MAX
          ? inventoryInChunks(q.brokers, part => computeFlow(r.id, cx, { ...q, brokers:part })) : computeFlow(r.id, cx, q), p), r.place === 'marker');
        /* EXEC-DQ-SIZE: the bar's height, from the same parts the quadrant is read from (calc/flow.ts fdParts) */
        if (r.unit === 'quadrant') { const { x, y } = fdParts(context(), q);
          o._size = toCandles({ s:x.map((v, t) => v === null || y[t] === null ? null : Math.abs(v) + Math.abs(y[t] as number)) }, false).s }
        /* QA M2 (2026-11-06, user "go with your advice"): every broker over both investor types nets to 0 (each buy has a
           seller), so a net reading of that cohort carries no information; read from the result, not a list of indicators.
           EXEC-QA5-FIX (agent 5 F4, F5): also an indicator of the whole market (FL40), and the message says the constant */
        if (ctx.flowRows?.n && allBrokersBothSides(p, marketWide) && carriesNothing(o) && alwaysConstant(r.id, q)) {
          const c = (Object.values(o).filter(Array.isArray) as any[][]).flat().find(v => v !== null && Number.isFinite(v));
          return { _allZero:true, _const:c ?? 0 };
        }
        /* re-test R2-04: a windowed reading over a window without any trade of the chosen board and investor is no reading
           (FL25 "Rp 0", FL29 "0.0%", FL26 "0" read as a balance); empty with the "No trades" note instead. Not for a running
           position (Broker Inventory) or a marker */
        if (byKey.window && !zeroLabel && r.place !== 'marker' && !DAY && !(r as any).own_gaps && (p.boards || p.investors)) {      // `own_gaps`: the formula says itself what a day without such a trade leaves unknown
          const pre = filterPrefix(p), w = Math.max(1, Number(p.window) || 1);
          if (pre) for (const k of Object.keys(o)) if (Array.isArray(o[k])) o[k] = o[k].map((v: any, t: number) => v !== null && pre[t + 1] - pre[Math.max(0, t - w + 1)] === 0 ? null : v);
        }
        /* D19: a picked period's lines stop at its last day, so the box's Net and 5D, the tags and the badges read that day */
        if (brokerLines && ownAxis && pickedEnd(p) && !untilLatest(p)) { const e = pickedEnd(p)!; let n = 0; while (n < ctx.dates.length && ctx.dates[n].slice(0, 10) <= e) n++;
          for (const k of Object.keys(o)) if (Array.isArray(o[k])) o[k] = o[k].map((v: any, i: number) => i < n ? v : null) }
        if (refKeys.length) addRefLines(o, p, refKeys);        // UD186: the reference line and the candles above it
        if (r.id !== 'FL23' && !brokerLines) return o;
        /* FA4 (UD409): Net accum and Net dist show the lines whose net over the period (the last value) is above or below 0
           (a split line by its own net, FA5); a line at 0 shows while both are on. The lines hidden keep their colours
           (`_hold`: every broker of the list), so turning a group back on draws each in its colour again */
        /* UD658 item 6 (the user 2026-12-25: a broker the user adds shows also with Net accum off): the two boxes choose among the
           brokers Auto-pick added; the user's own (a pick, Add broker, Keep, a saved list) are always drawn */
        const byRule = new Set(added);
        const shown = split ? split.filter(x => { if (!byRule.has(x.from)) return true; const a: any[] = o[x.entry] || []; let i = a.length - 1; while (i >= 0 && (a[i] === null || a[i] === undefined)) i--;
          return netShown(netGroup(i >= 0 ? a[i] : null), p.accum !== false, p.dist !== false) }) : null;
        const codes = (shown ? shown.map(x => x.entry) : T ? T.rows.map(x => x.b) : Object.keys(o).filter(k => k !== 'total')).slice(0, lineSlots.length);
        const slots: any = { _labels:codes, ...(added.length ? { _auto:added } : {}), ...(keptL.length ? { _kept:keptL } : {}) };
        if (shown) Object.assign(slots, { _from:shown.map(x => x.from), _names:shown.map(splitName), _hold:listed, _hiddenN:split!.length - shown.length,
          ...(p.split ? { _side:shown.map(x => x.side) } : {}) });
        if (T) { slots._box = T; slots._lv = lvOf(cx, q, p, T) }
        /* UD658: Loaders draws its cost lines in the view Lines only, without the list whose eye is off */
        const nl = T?.nl ?? 0, ns = T?.ns ?? 0, off = (j: number) => !!T && (shapeOf(p) !== 'lines' || (j < nl ? p.loadOn === false : j < nl + ns && p.sellOn === false)), blank = off(0) || codes.some((_, j) => off(j)) ? new Array(ctx.dates.length).fill(null) : null;
        codes.forEach((c, j) => { slots[SLOTS[j]] = off(j) ? blank : o[c] });
        if (o.total) slots.total = o.total;
        return slots;
      },
      /* a mark judged against the candles before it (a bubble, by its `shown` output) that cannot be judged yet: said beside the value, or a weekly or
         monthly chart with too few candles draws none and says nothing (ERRORS M636, A3-4) */
      quiet:(i: number, raw: any, p: any) => {
        const di = DAY ? DAY.dayOf[i] : i, net = Object.entries(((r as any).draw ?? {}) as Record<string, any>).find(([, o]) => o.r === 'bubble')?.[0];
        if (!net || di < 0 || raw?.[net]?.[i] == null || raw.shown?.[i] !== null) return '';
        let have = 0; for (let k = 0; k < i; k++) if (raw[net][k] != null) have++;
        return `No bubble yet: a big ${one} is told against ${Math.max(2, Number(p?.lookback) || 0)} ${one}s before it (${have} so far)`;
      },
      /* the legend's text where the value is empty: why, when the reason is the data (plan S4: a message, not a zero) */
      note:(i: number, raw: any, p: any) => {
        const R = ctx.flowRows, empty = emptyChoice(p);
        if (empty) return empty;
        /* ERRORS M1407 (B5-F5): any list of brokers in use now and empty (FL57's chosen list, FL46's two sides), by its field */
        if (p && inputs.some((f: any) => f.kind === 'brokers' && byKey[f.key] && !f.grow && Array.isArray(p[f.key]) && !p[f.key].length && f.when?.(p))) return 'Choose at least one broker';
        /* EXEC-TRADE-FLOW-IND: an indicator of the trade flow explains itself by that data, never by the broker rows */
        if (needsTrade) {
          if (tradeState !== 'ready') return tradeState === 'locked' ? 'Trade flow data is not part of this plan' : tradeState === 'missing' ? 'No trade flow data for this ticker'
            : tradeState === 'failed' ? 'Trade flow data could not be loaded: reload the page' : 'Loading trade flow data';
          const T = trade!, di = DAY ? DAY.dayOf[i] : i, f0 = firstTrade();
          if (f0 < 0) return 'No trade flow data for this ticker';
          if (di >= 0 && di < f0) return `Before trade flow data (from ${longDay(tradeFirst)})`;
          if (di < 0 || !T.has[di]) return `No trade flow data on this ${one}`;
          const count = (to: number) => { let n = 0; for (let k = 0; k <= to && k < T.has.length; k++) if (T.has[k]) n++; return n };
          const f = firstValueAt(raw), fd = f < 0 ? -1 : DAY ? DAY.dayOf[f] : f;
          if (fd >= 0 && di < fd) return `Needs ${count(fd)} ${one}s of trade flow history (${count(di)} so far)`;
          /* ERRORS M1407 (C1-F3): no candle has a value yet (a monthly chart, a new listing): the need is read from the
             formula itself on a long made-up history */
          const need = fd < 0 ? historyNeed(r.id, p) : 0;
          if (need > count(di)) return `Needs ${need} ${one}s of trade flow history (${count(di)} so far)`;
          return 'No value: nothing to measure here';
        }
        /* FL51's and FL52's legend is their title alone (their box lists the brokers, the user 2026-12-07; FL51 since
           EXEC-FEATURE-ADD-17DEC FA2): on a candle where their lines have values there is nothing to explain (FL52's read
           "No value: nothing to measure here" there) */
        if (brokerLines && Array.isArray(raw?._labels) && raw._labels.some((_: string, j: number) => raw[SLOTS[j]]?.[i] != null)) return '';
        /* FA4: every line hidden by the box's Net accum and Net dist */
        if (brokerLines && ownAxis && Array.isArray(raw?._labels) && !raw._labels.length && raw._hiddenN)
          return p?.accum === false && p?.dist === false ? 'Net accum and Net dist are both off' : `No broker ${p?.accum === false ? 'distributing (net below 0)' : 'accumulating (net above 0)'} in this period`;
        /* re-test N2: before the broker data that comes first, also for a constant all-market reading */
        { const fb0 = firstBroker(), d0 = DAY ? DAY.dayOf[i] : i; if (R && R.n && fb0 >= 0 && d0 >= 0 && d0 < fb0) return `Before broker data (from ${longDay(firstBrokerDay())})` }
        if (raw?._allZero) { const c = Number(raw._const) || 0, how = marketWide ? 'choose Foreign or Domestic' : 'choose Foreign or Domestic, or a Top-N cohort';
          return Math.abs(c) < 1e-9 ? `All brokers over both investor types always net to 0: ${how}` : `All brokers over both investor types: always ${F.fmt(c)} (every buy has a seller): ${how}` }
        if (usesInsider(r) && insiderState !== 'ready') return insiderState === 'loading' ? 'Loading insider data' : insiderState === 'failed' ? 'Insider data could not be loaded: reload the page' : 'No insider data for this ticker';
        if (isBrokerFree(r)) { if (noVolume) return 'No volume for this ticker';
          const f = firstValueAt(raw), di0 = DAY ? DAY.dayOf[i] : i;                     // re-test R2-03: the price window still filling
          if (f >= 0 && di0 >= 0 && di0 < (DAY ? DAY.dayOf[f] : f)) return `Needs ${(DAY ? DAY.dayOf[f] : f) + 1} ${one}s of history (${di0 + 1} so far)`;
          if (f < 0 && di0 >= 0) { const need = historyNeed(r.id, p); if (need > di0 + 1) return `Needs ${need} ${one}s of history (${di0 + 1} so far)` }   // no candle has a value yet (M1407)
          return '' }
        /* a list given as a classification (FL34) waits for the reference file's classes */
        const usesClass = p && Object.values(p).some(v => typeof v === 'string' && v.startsWith('class:'));
        if (usesClass && classState !== 'ready') return classState === 'loading' ? 'Loading the broker classification' : classState === 'failed' ? 'The broker classification could not be loaded: reload the page' : 'No broker classification published yet';
        if (!R) return noRowsYet();
        if (!R.n) return 'No broker data for this ticker';
        if (i > ctx.brokerEnd) return 'No broker data yet';
        const di = DAY ? DAY.dayOf[i] : i, fb = firstBroker();
        if (di >= 0 && fb >= 0 && di < fb) return `Before broker data (from ${longDay(firstBrokerDay())})`;   // agent 5 F9
        if (di < 0 || !R.has[di]) return `No broker data on this ${one}`;
        /* EXEC-QA5-FIX (agent 5 F2, F2-07): a value that starts at a date (the anchor, Broker Inventory's start) says so */
        const start = startOf(p);
        if (start && dates[di] && dates[di].slice(0, 10) < start) return `Starts ${dayText(start)} (start date)`;
        /* EXEC-IC-NOPOS (user 2026-11-11, option A): Implied Cost and its distance are empty where the cohort holds no net
           position since the anchor (it sold at least what it bought): said, not a silent gap */
        if (raw?._noPos?.[i]) return `${whoText(p)} no net position since ${dayText(String(startOf(p) ?? ''))}: they sold at least what they bought, so there is no cost`;
        /* FL51: a candle after the period's end (the legend reads the last candle, the period ends at the last one in view) */
        if (byKey.end) { const e = endOf(p); if (dates[di] && dates[di].slice(0, 10) > e) return `Period ends ${dayText(e)}` }
        /* D19: a candle after the picked period */
        if (picks && !byKey.end && pickedEnd(p) && !untilLatest(p) && dates[di] && dates[di].slice(0, 10) > pickedEnd(p)!) return `Period ends ${dayText(pickedEnd(p)!)}`;
        /* FL51 (EXEC-FEATURE-ADD-17DEC FA2): every listed broker has its cost line, sellers too (audit U19's "Sellers lists
           none" is gone); a candle where none has a cost: none of them bought (Avg buy), or none holds a position bought
           in the period (Cost held) */
        /* UD658: the box lists brokers with a cost; the view draws them its own way, or their eyes are off */
        if (byKey.end && raw?._box?.rows?.some((x: LoaderRow) => x.cost !== null)) return '';
        if (byKey.end) return p?.cost === 'model' ? 'No cost: none of the brokers listed holds a position bought in this period' : 'No cost: none of the brokers listed bought in this period up to here';
        /* QA M8, R2-M2 (2026-11-06): a value still empty because the indicator's window reaches before the first broker
           candle. The need is read from the indicator's own first value (exact for every formula); with no value yet it
           is the sum of its windows, said as "at least" */
        { const count = (to: number) => { let n = 0; for (let k = 0; k <= to && k < R.N; k++) if (R.has[k]) n++; return n };
          const f = firstValueAt(raw), seen = count(di);
          if (f >= 0) { const fd = DAY ? DAY.dayOf[f] : f;
            if (fd >= 0 && di < fd && modelled && start) return 'No value yet: modelled position is 0 or less';   // re-test F2-07
            if (fd >= 0 && di < fd) return `Needs ${count(fd)} ${one}s of broker history (${seen} so far)` }
          else { const est = ['window', 'baseline', 'recent'].reduce((t, k) => t + Math.max(0, Number(p?.[k]) || 0), 0);
            if (est > seen) return `Needs at least ${est} ${one}s of broker history (${seen} so far)`;
            /* a length by another name (`days`, `usual_len`): asked of the formula itself, as the trade flow's is above */
            const need = historyNeed(r.id, p); if (need > seen) return `Needs ${need} ${one}s of broker history (${seen} so far)` } }
        /* K4 (user 2026-11-05 "3 ok"): a choice that counts transactions needs them; the others draw without them */
        if ((r.needs_frequency || needsCounts(p)) && !hasCounts(R)) return r.needs_frequency ? 'Needs the transaction counts'
          : 'No transaction counts for this ticker: choose Value or Lot';
        /* some rows in the candles the value reads have no counts (verification 2026-11-05: a silent blank) */
        if (r.needs_frequency || needsCounts(p)) {
          const span = Math.max(1, ...['window', 'baseline', 'recent'].map(k => Number(p?.[k]) || 0)) + (Number(p?.recent) || 0), M = missingAt(R);
          for (let k = Math.max(0, di - span); k <= di; k++) if (M[k]) return needsCounts(p) && !r.needs_frequency
            ? `Some broker rows from ${dates[k] ?? ''} have no transaction counts: choose Value or Lot` : 'Some broker rows in this window have no transaction counts';
        }
        /* EXEC-QA5-FIX (QA Q2, F2-12): no row of the chosen board and investor type in the window */
        { const w = Math.max(1, Number(p?.window) || 1);
          if (!filterHasRows(p, Math.max(0, di - w + 1), di)) return `No trades: ${[Array.isArray(p?.boards) ? p.boards.join('+') : '', Array.isArray(p?.investors) && p.investors.length === 1 ? p.investors[0] : ''].filter(Boolean).join(' · ') || 'this filter'}${w > 1 ? ` in ${w}${letter}` : ''}` }
        /* the rest: the formula has nothing to measure here (nothing sold by the group, a position of 0 or less) */
        /* re-test N3: a Top N of both sides (FL24, FL42, FL48: no broker scope) needs N net buyers and N net sellers */
        if (topBothSides) return `No value: fewer than ${p?.top ?? byKey.top?.default} net buyers or sellers here`;
        return modelled ? 'No value: modelled position is 0 or less' : 'No value: nothing to measure here';   // re-test N2: the model's words only where there is a model
      },
      validate:(p: any) => {
        // QA M1 (2026-11-06): an emptied list is a saved state (the row asks for a choice), not an invalid one
        if (r.id === 'FL46') { const why = ratioRefusal(p); if (why) return why }
        if (r.id === 'FL34') { const a = new Set(brokersOf(p.inst)); if (brokersOf(p.retail).some(b => a.has(b))) return 'A broker cannot be in both the institutional and the retail list.' }
        { const mx = byKey.brokers?.max; if (mx && !byKey.scope && Array.isArray(p.brokers) && p.brokers.length > mx) return `Choose up to ${mx} brokers.` }
        return '';
      },
      /* EXEC-TERMINAL-REFINE R7 (UD279 A): "Arti angka ini", the settings dialog's sentences for the choices made, read on
         the latest candle with a value (data/flowMeaning.ts fills the registry's templates). `drawn` says which outputs the
         Style tab draws now (a change line's sentence only while it is drawn). The head names the ticker and the date read;
         with no value yet, the legend's reason. */
      meaning(p0: any, raw: any, drawn?: (k: string) => boolean): { head: string; paras: string[]; empty: string } {
        const p = noLot({ ...p0 }), N0 = ctx.dates.length;
        /* the output read: the registry texts' `main` (scripts/build_flow_registry.py READING), a sided reading's side, a
           broker line's first slot (no indicator id written here: a lab one would be published, tests/test_releases.py) */
        const TX = FLOW_TEXTS[r.id] || { list:'', meaning:{} }, how = TX.how ?? 'cohort';
        const main = TX.main === 'lines' ? SLOTS[0] : how === 'sided' || how === 'spike' ? (p.side === 'sell' ? 'sell' : 'buy') : TX.main ?? 'value';
        const series = (k: string): any[] => Array.isArray(raw?.[k]) ? raw[k] : [];
        const lastOf = (a: any[]) => { for (let i = Math.min(a.length, N0) - 1; i >= 0; i--) if (a[i] !== null && a[i] !== undefined && Number.isFinite(a[i])) return i; return -1 };
        /* no position on the newest candle with broker data (Implied Cost's line ends there): its own template says so */
        const lastB = ctx.brokerEnd >= 0 ? Math.min(ctx.brokerEnd, N0 - 1) : N0 - 1, noPos = !!TX.meaning.nopos && !!raw?._noPos?.[lastB];
        let i = noPos ? lastB : lastOf(series(main));
        if (i < 0 && p.side === 'both') i = lastOf(series('sell'));          // Side Both: the Sell line when the Buy line has none
        if (i < 0 && how === 'loaders' && raw?._box?.rows?.length) i = lastB;      // Loaders: the box, whatever its cost lines
        const head0 = needsTrade ? 'data trade flow sampai' : isBrokerFree(r) || usesInsider(r) ? 'data sampai' : 'data broker sampai';
        if (i < 0 || (how === 'loaders' && !raw?._box?.rows?.length)) {
          const why = (this as any).note(lastB, raw, p0) as string;
          return { head:'', paras:[], empty:`Belum ada nilai untuk pilihan ini${why ? `: ${why}` : ''}.` };
        }
        const iso = (k: number) => (ctx.endDates?.[k] || ctx.dates[k] || '').slice(0, 10), t = DAY ? DAY.dayOf[i] : i;
        /* the parameters the computation used: the anchor or start that follows the view as it last settled */
        const q: any = { ...p }, start = startOf(p, p0);
        if (byKey.anchor && (q.anchor === 'view' || q.anchor == null)) q.anchor = start ?? firstVisible();
        const fmtOf = (k: string) => { const o = withRef(outs(fixedPlot ?? (PLOTS[p.plot] ?? plotDefault), p), p).find((x: any) => x.k === k);
          return (o?.fmt as ((v: number) => string) | undefined) ?? F.fmt };
        const fd = how === 'quadrant' && t >= 0 ? (() => { const { x, y } = fdParts(context(), q); return x[t] === null || y[t] === null ? null : fdShown(x[t]!, y[t]!) })() : null;
        const B = ctx.M.broker?.dates || [];
        /* ERRORS M1413 (C2-F5): W daily candles normally span 1.4 W days and a holiday week; half as much again and more is a
           stock with days without a trade */
        const days = DAY ? DAY.days : ctx.dates;
        const sparseFrom = (at: number, w: number) => { if (letter !== 'D' || w < 2 || at - w + 1 < 0) return null; const a = String(days[at - w + 1]).slice(0, 10), b = String(days[at]).slice(0, 10);
          return (Date.parse(b) - Date.parse(a)) / 864e5 > w * 2.1 + 10 ? a : null };
        const paras = meaningParas({ id:r.id, unit:r.unit, p:q, tf:DAY ? 'D' : (tf as 'D' | 'W' | 'M'), date:iso(i), day:longDay, from:sparseFrom(t, Number(q.window) || 1),
          value:k => { const a = series(k), v = a[i]; return v === null || v === undefined || !Number.isFinite(v) ? null : v },
          /* as the legend writes it: a line on the price in the price's decimals, a broker line in lots or Rupiah */
          fmt:(k, v) => (brokerLines || r.id === 'FL23' ? ((p.unit ?? byKey.unit?.default) === 'value' || ctx.M.index ? spec.idr : spec.compact)
            : r.place === 'price' && r.unit === 'price' && ctx.priceText ? ctx.priceText : fmtOf(k))(v),
          facts:side => t >= 0 && ctx.flowRows ? flowFacts(r.id, TX.facts ?? 'cohort', context(), q, t, side) : {},
          anchor:byKey.anchor ? q.anchor : null, lastDate:B[B.length - 1] || null,
          start:byKey.start ? start : null, end:byKey.end ? endOf(p, p0) : null, drawn,
          lines:(raw?._labels || []).map((e: string, j: number) => ({ entry:e, v:series(SLOTS[j])[i] ?? null })),
          box:raw?._box ? { rows:raw._box.rows, share:raw._box.share, nl:raw._box.nl ?? 0 } : null,
          price:v => ctx.priceText ? ctx.priceText(v) : spec.indicator(v), fd, noPos });
        return { head:`${ctx.SYMBOL} · ${head0} ${longDay(iso(i))}`, paras, empty:paras.length ? '' : 'Belum ada nilai untuk pilihan ini.' };
      },
      /* a ratio's neutral line is 1, an imbalance's 0 (FL48 "Show as"; verification 2026-11-05): the default guide follows */
      guidesFor:(p: any, lv: number[]) => { const base = p && p.form === 'ratio' && lv.length === 1 && lv[0] === 0 ? [1] : lv, g = guidesParam ? Number(p?.[guidesParam]) : NaN;
        return Number.isFinite(g) && g !== 0 ? [...base, -g] : base },                        // a guides_param's level is drawn by the engine (guideParams); its negative here
      /* Design Spec v1.2: the parameters in parentheses, "Bandar Balance · % (Top 3, 10D)" */
      title:(p0: any, shown?: (k: string) => boolean) => {
        const p = noLot({ ...p0 });            // the parameters the calculation uses (on an index a saved Lot reads Rupiah)
        /* ERRORS M1413 (B4-F14): a name that says its default choice ("Net Flow Percentile") says the one chosen instead
           ("Net Flow Z-score"), and the brackets do not repeat it */
        let name = r.name; const inName = new Set<string>();
        for (const q of r.params) if (q.kind === 'select' && p[q.key] !== undefined && p[q.key] !== q.default) { const w = (k: any) => (q.options || []).find(o => o[0] === k)?.[1], d = w(q.default), c = w(p[q.key]);
          if (d && c && new RegExp(`\\b${d}\\b`).test(name)) { name = name.replace(new RegExp(`\\b${d}\\b`), c); inName.add(q.key) } }
        const parts = [relabel(name)];
        if (DAY) parts.push('Daily');
        /* FL46: what the ratio is, both sides in short (verification 2026-11-05: "Flow Ratio (1D)" said nothing) */
        if (r.id === 'FL46') parts.push(`${ratioSideText(p, 'num_')} ÷ ${ratioSideText(p, 'den_')}`);
        /* a choice that changes what the number is (measure, statistic, unit, form) is named when it is not the default
           (verification 2026-11-05: FL37 showed a z-score under "Percentile"); derived from the registry's selects */
        for (const q of r.params) if (q.kind === 'select' && !TITLE_SKIP.test(q.key) && !inName.has(q.key) && p[q.key] !== undefined && (p[q.key] !== q.default || TITLE_ALWAYS.test(q.key)))
          parts.push((q.options || []).find(o => o[0] === p[q.key])?.[1] ?? String(p[q.key]));
        /* EXEC-QA5-FIX (QA Q3, F3, F2-12): a fixed basis (FL08: Lot) and an option that turns the number into points */
        for (const q of r.params) if (q.kind === 'fixed' && q.key === 'basis' && q.text) parts.push(q.text);
        for (const q of r.params) if (q.kind === 'bool' && q.key === 'even' && p[q.key]) parts.push('minus even share');
        if (!r.params.some(q => q.key === 'scope') && r.params.some(q => q.key === 'top') && p.top) parts.push(`Top ${p.top}`);
        const sided = r.params.some(q => q.key === 'side');
        if (p.scope) parts.push(scopeText(p, sided));
        /* EXEC-FL51-TITLE (ERRORS M540): the side in the registry's own words (data/sideWord.ts) */
        if (p.side && !(sided && p.scope === 'topn')) { const w = sideWord(byKey.side?.options, p.side); if (w) parts.push(w) }
        const f = filterText(p); if (f) parts.push(f);
        /* EXEC-FEATURE-ADD-17DEC FA4, FA5: FL52's lines split by investor type, or one group of them only */
        if (brokerLines && ownAxis) { if (p.split) parts.push('Foreign / Domestic');
          if (p.accum === false || p.dist === false) parts.push(p.accum === false && p.dist === false ? 'no group shown' : p.accum === false ? 'Net dist only' : 'Net accum only') }
        // a window that caps a count reads "limit 60D" (QA F2-09: "60D" read as a 60-day window)
        if (p.window) parts.push(/limit/i.test(byKey.window?.label || '') ? `limit ${p.window}${letter}` : `${p.window}${letter}`);
        /* ERRORS M1413 (C1-F15): a second line's own window ("slow 20D"), while that line is drawn */
        for (const q of r.params) if (q.kind === 'int' && p[q.key] !== undefined) { const on = Object.entries((q as any).when || {}).find(([k, vs]) => (vs as string[]).join() === 'true' && lineParam(r, k));
          if (on && p[on[0]] && (!shown || shown(on[0]))) parts.push(`${lineParam(r, on[0])!.label.split(' ')[0].toLowerCase()} ${p[q.key]}${letter}`) }
        // re-test N4: the change line's distance when it is not the window (FL11, FL34); UD457: only while that line is drawn
        // (the legend passes `shown`; a line the Style tab switched off is not named in the title)
        if (byKey.lag && p.lag !== undefined && p.lag !== 'window' && (!shown || shown('change'))) parts.push(`change vs ${p.lag}${letter} ago`);
        /* EXEC-QA5-FIX (QA Q3, agent 5 F3): the periods compared, "last 5D vs 20D"; a baseline only where it is used (FL47
           reads its baseline only for a percentile or z-score) */
        const baseUsed = !(byKey.stat && (p.stat ?? byKey.stat.default) === 'value');
        if (p.recent && p.baseline) parts.push(`last ${p.recent}${letter} vs ${p.baseline}${letter}`);
        else if (p.baseline && baseUsed) parts.push(`vs ${p.baseline}${letter}`);
        // the date the value starts from (QA F2-01: the anchor followed the zoom without being shown)
        const start0 = startOf(p, p0), fbd = firstBrokerDay(), d0 = String(dates[0] ?? '').slice(0, 10), low = fbd > d0 ? fbd : d0, until = picks && !untilLatest(p) ? pickedEnd(p) : null, start = start0 && low && start0 < low && !(until && until < low) ? low : start0;   // re-test N5; the chart's first day too (M1102)
        if (start) parts.push(`from ${dayText(start)}`);
        // a start after the last day has no period yet: no end before its start (M1102)
        if (byKey.end) { const e = endOf(p, p0); if (e && !(start && e < start)) parts.push(`to ${dayText(e)}`) }
        else if (picks && pickedEnd(p) && !untilLatest(p)) parts.push(`to ${dayText(pickedEnd(p)!)}`);
        /* QA round 2/3 (open Low "units not written"): a figure in lots per trade says so (a lot/value choice is named by
           its select above, Rupiah figures carry "Rp" themselves) */
        if (r.unit === 'lot/tx') parts.push('lot per trade');
        return spec.titled(parts[0], parts.slice(1));
      },
    }; })();
    /* EXEC UD1172: Trade Flow · Net Ratio in four views (app/tradeViews.ts), where data/flowLook.json says so */
    const V = (FLOW_LOOK as any).indicators?.[r.id]; if (V?.views === 'trade') return withViews({ def, look:V, sides:(p: any) => trade ? tradeSides(trade, Number(p.window) || 1) : null, onCandles:o => toCandles(o, false), rupiah:spec.idr });
    return flowLab.entries?.includes(r) ? flowLab.def?.(r, def, word) ?? def : def;
  });
}
