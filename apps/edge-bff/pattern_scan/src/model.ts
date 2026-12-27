/* EXEC-CHART-PATTERNS F3: the Pattern Scan page's pure part (the tests' target): the catalogue of the engine's 32 types as
   16 shapes in 6 families with their glyphs, the filters, the heatmap's counts, the table's order, the chart's default view
   and its date axis, and the formats (shared/fmt.ts; design system rule 7). No DOM here. The page computes no pattern: every
   figure is the worker's (verification/pattern_scan/CONTRACT.md section 2). */
import { HIST_LENGTHS, HIST_MIN, historyBars } from '../../shared/candle-pack.ts';
import { companyName } from '../../shared/company-name.ts';
import { num, pct, price, rp } from '../../shared/fmt.ts';
import { lowerTfWords } from '../../shared/lower-tf.ts';
import type { SortKey } from '../../shared/table-sort.ts';
import type { Anchor, Bars, Dir, EndKind, Row, Stage, Tf, Shares } from './types.ts';

export const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string);

/* ---------- the catalogue (mockup v8: the engine's 32 types, apps/edge-bff/chartpatterns PATTERN_TYPES) ---------- */
export const FAMS = ['Flag and pennant', 'Continuation', 'Sideways channel', 'Triangle and rectangle', 'Reversal', 'Cup'] as const;
export interface Shape { s: string; n: string; f: number; up: [string, string]; dn: [string, string] }
/** each shape with its up type and its down type: [the engine's type, its name] */
export const SHAPES: Shape[] = [
  { s: 'flag', n: 'Flag', f: 0, up: ['bullish_flag', 'Bullish Flag'], dn: ['bearish_flag', 'Bearish Flag'] },
  { s: 'pen', n: 'Pennant', f: 0, up: ['bullish_pennant', 'Bullish Pennant'], dn: ['bearish_pennant', 'Bearish Pennant'] },
  { s: 'tfl', n: 'Tight flag', f: 0, up: ['bullish_tight_flag', 'Bullish Tight Flag'], dn: ['bearish_tight_flag', 'Bearish Tight Flag'] },
  { s: 'cw', n: 'Continuation wave', f: 1, up: ['continuation_up', 'Continuation Up'], dn: ['continuation_down', 'Continuation Down'] },
  { s: 'sw', n: 'Sideways break', f: 2, up: ['resistance_breakout', 'Resistance Breakout'], dn: ['support_breakdown', 'Support Breakdown'] },
  { s: 'asc', n: 'Ascending triangle', f: 3, up: ['ascending_triangle_up', 'Ascending Triangle'], dn: ['ascending_triangle_down', 'Ascending Triangle'] },
  { s: 'desc', n: 'Descending triangle', f: 3, up: ['descending_triangle_up', 'Descending Triangle'], dn: ['descending_triangle_down', 'Descending Triangle'] },
  { s: 'sym', n: 'Symmetrical triangle', f: 3, up: ['symmetrical_triangle_up', 'Symmetrical Triangle'], dn: ['symmetrical_triangle_down', 'Symmetrical Triangle'] },
  { s: 'rect', n: 'Rectangle', f: 3, up: ['rectangle_up', 'Rectangle'], dn: ['rectangle_down', 'Rectangle'] },
  { s: 'wedge', n: 'Wedge', f: 3, up: ['falling_wedge', 'Falling Wedge'], dn: ['rising_wedge', 'Rising Wedge'] },
  { s: 'dbl', n: 'Double bottom / top', f: 4, up: ['double_bottom', 'Double Bottom'], dn: ['double_top', 'Double Top'] },
  { s: 'tpl', n: 'Triple bottom / top', f: 4, up: ['triple_bottom', 'Triple Bottom'], dn: ['triple_top', 'Triple Top'] },
  { s: 'hs', n: 'Head and shoulders', f: 4, up: ['inverse_head_and_shoulders', 'Inverse Head and Shoulders'], dn: ['head_and_shoulders', 'Head and Shoulders'] },
  { s: 'ch', n: 'Cup and handle', f: 5, up: ['cup_and_handle', 'Cup and Handle'], dn: ['inverted_cup_and_handle', 'Inverted Cup and Handle'] },
  { s: 'cb', n: 'Cup breakout', f: 5, up: ['cup_breakout', 'Cup Breakout'], dn: ['inverted_cup_breakout', 'Inverted Cup Breakout'] },
  { s: 'csh', n: 'Cup, short handle', f: 5, up: ['cup_short_handle', 'Cup with Short Handle'], dn: ['inverted_cup_short_handle', 'Inverted Cup with Short Handle'] },
];
export interface Pat { k: string; n: string; d: Dir; s: string; f: number; g: string }
export const PATTERNS: Pat[] = SHAPES.flatMap(sh => ([[sh.up, 1], [sh.dn, -1]] as const).map(([[k, n], d]) => ({ k, n, d: d as Dir, s: sh.s, f: sh.f, g: FAMS[sh.f] })));
export const PBY: Record<string, Pat> = Object.fromEntries(PATTERNS.map(p => [p.k, p]));
export const SBY: Record<string, Shape> = Object.fromEntries(SHAPES.map(s => [s.s, s]));
export const ALL_TYPES = () => new Set(PATTERNS.map(p => p.k));
/** a type the catalogue does not know yet (a newer engine) is shown by its own words, never dropped */
export const patOf = (type: string, dir: Dir): Pat => PBY[type] || { k: type, n: type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()), d: dir, s: '', f: -1, g: '' };
/** the user 2026-12-17: every pattern found is named as a potential one ("Potential Rally-Base-Drop", a kind the user took out on 2026-12-25), in the table, the
    chart's title and its badge; the heatmap and the pattern list name the kinds, so they keep the plain names */
export const pname = (r: Pick<Row, 'type' | 'dir'>) => 'Potential ' + patOf(r.type, r.dir).n;

/* a glyph per shape (the up type's drawing; 16 px, stroke 1.6, currentColor); a down type whose shape is the mirror (a top, a
   bearish flag) is drawn flipped; a family by its first shape's */
export const GLYPH: Record<string, string> = {
  flag: 'M2 14 6 3M6 3l7 3M6 7.5l7 3', pen: 'M2 14 6 3M6 3l7 4M6 10l7-3', tfl: 'M2 14 7 4l3 3 4-5', cw: 'M1 14 5 5l2 3 2-2 2 3 4-7',
  sw: 'M1 5h11M1 11h11M4 9.5 6 6.5l2 3M12 7.5 15 2',
  asc: 'M2 4h11M2 13 13 5', desc: 'M2 3 13 11M2 12h11', sym: 'M2 2 14 7.5M2 13 14 8', rect: 'M2 4h11M2 12h11M3 11l2-6 3 6 3-6', wedge: 'M2 2 14 9M2 8 14 11',
  dbl: 'M1 3 4 12 8 6 12 12 15 3', tpl: 'M1 3 3 12 6 6 8 12 10 6 12 12 15 3', hs: 'M1 3 4 9 6 6 8 13 10 6 12 9 15 3',
  ch: 'M1 4Q6 16 11 4L13 6.5 15 3.5', cb: 'M1 5Q6 16 11 5L15 1', csh: 'M1 4Q6 16 11 4L12.5 5.5 15 2',
};
export const FAMG = ['flag', 'cw', 'sw', 'sym', 'dbl', 'ch'];
export const FLIP = new Set(['flag', 'pen', 'tfl', 'cw', 'wedge', 'dbl', 'tpl', 'hs', 'ch', 'cb', 'csh']);
export const glyph = (sh: string, d: Dir, cls = '') => GLYPH[sh]
  ? `<svg class="pgl${cls ? ' ' + cls : ''}" viewBox="0 0 16 16" aria-hidden="true"${d === -1 && FLIP.has(sh) ? ' style="transform:scaleY(-1)"' : ''}><path d="${GLYPH[sh]}"/></svg>` : '';
/** a pattern's glyph in its direction's colour (the table, the chart's title, the pattern list) */
export const pglyph = (p: Pick<Pat, 's' | 'd'>) => `<span class="pgw ${p.d === 1 ? 'u' : 'd'}" title="${p.d === 1 ? 'Breaks up' : 'Breaks down'}">${glyph(p.s, p.d)}</span>`;

/* ---------- timeframes and stages ---------- */
/** PS-R3 (CP63, the user 2026-12-18: "15"): 15m beside 1h, 4h and 1D, finest first */
export const TFS: { k: Tf; n: string }[] = [{ k: '15m', n: '15m' }, { k: '1h', n: '1h' }, { k: '4h', n: '4h' }, { k: '1D', n: '1D' }];
/** the timeframes in the page's order (15m, 1h, 4h, 1D) */
export const tfOrder = (set: Iterable<Tf>) => { const s = new Set(set); return TFS.map(t => t.k).filter(k => s.has(k)) };
export const tfList = (set: Iterable<Tf>) => tfOrder(set).join(', ');
/** words in a sentence: "1h, 4h and 1D" (CP76's note) */
export const andList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
/* PS-R10 (CP67, the user 2026-12-18: "tetap pisah nggak apa-apa. Ganti confirmed dengan "In play""): the stage the engine
   calls `confirmed` (broken out, on its way to the target) reads "In play" on this page; its key stays */
export const STAGES: Record<Stage, { n: string; act: boolean; c: string }> = {
  forming: { n: 'Forming', act: true, c: 'q-forming' }, awaiting: { n: 'Awaiting', act: true, c: 'q-await' },
  confirmed: { n: 'In play', act: true, c: 'q-conf' }, reached: { n: 'Reached', act: false, c: 'q-hit' },
  failed: { n: 'Failed', act: false, c: 'q-fail' }, expired: { n: 'Expired', act: false, c: 'q-exp' },
};
export const STAGE_ORDER: Stage[] = ['forming', 'awaiting', 'confirmed', 'reached', 'failed', 'expired'];
/* CP83 (the user 2026-12-18: "reached failed expired dan not breakout mesti dipecah", "Setuju usulan", then "Ok boleh langsung
   sama pattern SCAN"): a closed pattern reads how it ended. A failure or an expiry before any breakout is "Not broken out"
   (it broke the other way, or ran out of time), never a failed or an expired breakout. The worker sends the kind
   (`end_kind`, the engine's outcome.ts); a row without it reads it from its stage and its breakout, the same rule */
export const END: Record<EndKind, { n: string; c: string }> = {
  reached: { n: 'Reached', c: 'q-hit' }, failed: { n: 'Failed', c: 'q-fail' }, expired: { n: 'Expired', c: 'q-exp' }, no_breakout: { n: 'Not broken out', c: 'q-nob' },
};
export const endOf = (r: Pick<Row, 'stage' | 't_confirmed'> & { end_kind?: EndKind | null }): EndKind | null =>
  r.end_kind !== undefined ? r.end_kind : r.stage === 'reached' ? 'reached' : r.stage !== 'failed' && r.stage !== 'expired' ? null : !r.t_confirmed ? 'no_breakout' : r.stage;
/** the order of the Stage column: the active stages, then reached, failed, expired, not broken out */
export const stageRank = (r: Row) => { const e = endOf(r); return e === null ? STAGE_ORDER.indexOf(r.stage) : 3 + (['reached', 'failed', 'expired', 'no_breakout'] as EndKind[]).indexOf(e) };
/** the stage's word: "In play" without an arrow (the direction is the glyph's); a closed one by how it ended */
export const stageWord = (r: Pick<Row, 'stage' | 't_confirmed'> & { end_kind?: EndKind | null }) => { const e = endOf(r); return e ? END[e].n : (STAGES[r.stage]?.n ?? r.stage) };
/** the stage's tag; a closed one carries its reason as its title (the card and the chart's steps say it in full) */
export const stageTag = (r: Pick<Row, 'stage' | 't_confirmed'> & { end_kind?: EndKind | null; end_reason?: string | null }) => {
  const e = endOf(r), why = e && r.end_reason ? ` title="${esc(END[e].n + ': ' + r.end_reason)}"` : '';
  return `<span class="qt ${e ? END[e].c : STAGES[r.stage]?.c ?? ''}"${why}><i class="qd"></i>${esc(stageWord(r))}</span>`;
};

/* ---------- a running screen (CP246, the user 2026-12-26: "kok kayaknya nggak bergerak ya. Lama amat ya progresnya") ---------- */
/** how long the timeframes not finished still take, in ms, from their shares over the last 45 s (`xs`, the newest last): the worker gives
    each running timeframe the same part of its time, so what is left is the mean over them of what each would need at the pace it
    has. A timeframe that has not begun (its prices still on their way, `waiting`) has no pace: it is left out and named beside the
    time (check round agents_20261226-all-r1 B8-F1: "Reading prices…" stood for 80 s while 4h went to 60 %). null until one moved */
export function scanLeft(xs: { t: number; by: Shares }[]): number | null {
  const z = xs[xs.length - 1], a = z && xs.find(x => z.t - x.t <= 45000); if (!z || !a || z.t - a.t < 8000) return null;
  const open = (Object.entries(z.by) as [Tf, number][]).filter(([, v]) => v < 1), run = open.filter(([, v]) => v > 0); let sum = 0;
  if (open.length && !run.length) return null;
  for (const [k, v] of run) { const d = v - (a.by[k] ?? 0); if (d <= 0) return null; sum += (1 - v) / d * (z.t - a.t) }
  return run.length ? sum / run.length : 0;
}
/** the timeframes of a running screen that have not begun while another is under way */
export const waiting = (by: Shares): Tf[] => { const open = (Object.entries(by) as [Tf, number][]).filter(([, v]) => v < 1), idle = open.filter(([, v]) => !(v > 0)); return idle.length < open.length ? idle.map(([k]) => k) : [] };
/** how long, in words; with timeframes still to come (`then`) the time is of those under way (`now`): "1D: under 1 min, then 15m and 1h" */
export const leftWords = (ms: number | null, then: readonly Tf[] = [], now: readonly Tf[] = []) => { if (ms === null) return 'Reading prices…';
  const t = ms < 60000 ? 'under 1 min' : `about ${Math.ceil(ms / 60000)} min`;
  return then.length ? `${andList([...now])}: ${t}, then ${andList([...then])}` : `${t[0].toUpperCase()}${t.slice(1)} left` };

/* ---------- the filters (they only hide what the scan found) ---------- */
export const LIQ: [string, string, number][] = [['all', 'Any', 0], ['1b', '≥ 1B', 1e9], ['10b', '≥ 10B', 1e10], ['50b', '≥ 50B', 5e10]];
export const VOL: [string, string, number][] = [['all', 'Any', 0], ['15', '≥ 1.5×', 1.5], ['2', '≥ 2×', 2]];
export const DIRS: [string, string][] = [['all', 'All'], ['bull', 'Bullish'], ['bear', 'Bearish']];
/** the Stage filter in its two groups (CP245, the user 2026-12-26: "stagenya terlalu banyak nih, kita group saja biar enak diliat"):
    the whole group first, then the stages in it; the ways of closing are CP83's */
export const STG_G: { k: string; n: string; in: [string, string, string][] }[] = [
  { k: 'act', n: 'Active', in: STAGE_ORDER.filter(k => STAGES[k].act).map(k => [k, STAGES[k].n, STAGES[k].c]) },
  { k: 'closed', n: 'Closed', in: (Object.keys(END) as EndKind[]).map(k => [k, END[k].n, END[k].c]) }];
/** every choice of the Stage filter, "All" (the same message: "tambah juga 1 Stage: all") first */
export const STG: [string, string][] = [['all', 'All'], ...STG_G.flatMap(g => [[g.k, g.n], ...g.in.map(x => [x[0], x[1]])] as [string, string][])];
/* CP95 (the user 2026-12-20: "A"): the detection profile over the matrix, in place of All | Textbook (the Textbook mark stays a tag) */
export const PROFS: [string, string][] = [['strict', 'Strict'], ['loose', 'Loose']];
export const NEAR: [string, string][] = [['all', 'Any'], ['3', '≤ 3%'], ['5', '≤ 5%']];
export const TGT: [string, string][] = [['0', 'Any'], ['5', '≥ 5%'], ['10', '≥ 10%'], ['20', '≥ 20%']];
export interface Filters { tf: 'all' | Tf; liq: string; vol: string; sec: string; pats: Set<string>; dir: string; st: string; near: string; tgt: string; q: string }
/** what the page opens with and Reset returns to; Liquidity from 1B (CP245, the user 2026-12-26: "liquidity by default kita set 1B") */
export const defaultFilters = (): Filters => ({ tf: 'all', liq: '1b', vol: 'all', sec: 'all', pats: ALL_TYPES(), dir: 'all', st: 'act', near: 'all', tgt: '0', q: '' });
const thr = (list: [string, string, number][], k: string) => (list.find(x => x[0] === k) || list[0])[2];
/** whether a row passes the filters; `o` leaves some out (the heatmap counts every timeframe, pattern and direction) */
export function match(r: Row, F: Filters, o: { noTf?: boolean; noPat?: boolean; noDir?: boolean } = {}): boolean {
  const act = STAGES[r.stage]?.act ?? false;
  if (F.st === 'act' ? !act : F.st === 'closed' ? act : F.st in END ? endOf(r) !== F.st : F.st !== 'all' && r.stage !== F.st) return false;
  if (!o.noTf && F.tf !== 'all' && r.tf !== F.tf) return false;
  if (!o.noPat && !F.pats.has(r.type)) return false;
  if (!o.noDir && ((F.dir === 'bull' && r.dir !== 1) || (F.dir === 'bear' && r.dir !== -1))) return false;
  const lv = thr(LIQ, F.liq); if (lv > 0 && !((r.value20 ?? -1) >= lv)) return false;
  const vv = thr(VOL, F.vol); if (vv > 0 && !((r.rvol ?? -1) >= vv)) return false;
  if (F.sec !== 'all' && r.sector !== F.sec) return false;
  if (F.near !== 'all' && !((r.stage === 'forming' || r.stage === 'awaiting') && r.to_breakout != null && Math.abs(r.to_breakout) <= +F.near / 100)) return false;
  // a closed pattern has no way left to its target: with this filter it is no answer, as with To breakout above (ERRORS M1104)
  if (+F.tgt > 0 && !(act && r.to_target != null && r.dir * r.to_target * 100 >= +F.tgt)) return false;
  if (F.q && !searchHit(r, F.q)) return false;
  return true;
}
/** the sectors of a result, A to Z */
export const sectorsOf = (rows: Row[]) => [...new Set(rows.map(r => r.sector).filter((s): s is string => !!s))].sort((a, b) => a.localeCompare(b));
/** the rows as the page reads them: every company name through the one display rule (UD71) */
export const readRows = (rows: Row[]) => rows.map(r => ({ ...r, name: companyName(r.name ?? null) }));

/* ---------- the heatmap: patterns × timeframe ---------- */
/** counts by `type|tf` */
export function counts(rows: Row[]): Map<string, number> {
  const c = new Map<string, number>();
  for (const r of rows) { const k = `${r.type}|${r.tf}`; c.set(k, (c.get(k) || 0) + 1) }
  return c;
}
export const shapeN = (c: Map<string, number>, sh: Shape, tf: Tf, d: Dir) => c.get(`${sh[d === 1 ? 'up' : 'dn'][0]}|${tf}`) || 0;
export const famShapes = (f: number) => SHAPES.filter(s => s.f === f);
/** of the types a count stands for, those it counts: the ones chosen in the Pattern filter, or all of them while none is (a faded count
    then says what the filter leaves out). So a lit count is always the rows the list shows for it, a closed family's too (CP253 (1), the
    user 2026-12-26: with only Cup with Short Handle chosen the Cup row said 35 beside a list of 8) */
export const counted = (types: readonly string[], chosen: ReadonlySet<string>): string[] => { const on = types.filter(k => chosen.has(k)); return on.length ? on : [...types] };
/** the types of some shapes, both ways or one */
export const typesOf = (ss: readonly Shape[], d: Dir | null = null): string[] => ss.flatMap(x => (d === null ? [x.up[0], x.dn[0]] : [(d === 1 ? x.up : x.dn)[0]]));
export const typesN = (c: Map<string, number>, types: readonly string[], tf: Tf) => types.reduce((a, k) => a + (c.get(`${k}|${tf}`) || 0), 0);
export const famN = (c: Map<string, number>, f: number, tf: Tf, d: Dir, chosen: ReadonlySet<string> = new Set()) => typesN(c, counted(typesOf(famShapes(f), d), chosen), tf);
/** a tile's shade: 16 % to 74 % of its direction's colour by its share of the largest count (white text past 46 %) */
export const shade = (n: number, max: number) => Math.round(16 + 58 * n / Math.max(1, max));
/** the heatmap's sort keys: 'name', or '<tf>|<1|-1>' */
export const heatValue = (c: Map<string, number>, k: string, name: string, n: (tf: Tf, d: Dir) => number): string | number => {
  if (k === 'name') return name;
  const [tf, d] = k.split('|'); return n(tf as Tf, +d as Dir);
};

/* ---------- the table ---------- */
/** a column: its key, its head `h` (on one line, CP77) and, where the columns do not fit the table's box with it, its shorter
    head `s` (table.ts fit; the head's title and the notes line under the table then say `h` whole and what it holds, `tip`) */
export interface Col { k: string; h: string; s?: string; tip?: string; l?: boolean; text?: boolean; v(r: Row): string | number | null;
  /** the words and figures its cell shows (table.ts cell, the same formats): what the search box reads (CP81) */
  show(r: Row): string }
const absOrNull = (v: number | null) => (v == null ? null : Math.abs(v));
export const COLS: Col[] = [
  { k: 'tk', h: 'Ticker · name', l: true, text: true, v: r => r.ticker, show: r => [r.ticker, r.name, r.sector].filter(Boolean).join(' · ') },
  { k: 'tf', h: 'TF', l: true, v: r => TFS.findIndex(t => t.k === r.tf), show: r => r.tf },
  { k: 'pat', h: 'Pattern', l: true, text: true, v: r => patOf(r.type, r.dir).n, show: r => pname(r) + (r.textbook ? ' Textbook' : '') },
  { k: 'stage', h: 'Stage', l: true, v: r => stageRank(r), show: r => stageWord(r) },
  { k: 'c', h: 'Close', v: r => r.close, show: r => fPrice(r.close) },
  { k: 'b', h: 'Breakout', v: r => r.breakout, show: r => fPrice(r.breakout) },
  { k: 'tob', h: 'To breakout', s: 'To go', tip: 'the move from the close to the breakout (passed once broken)', v: r => (r.stage === 'forming' || r.stage === 'awaiting' ? absOrNull(r.to_breakout) : null), show: r => (r.stage === 'forming' || r.stage === 'awaiting' ? fPct(r.to_breakout) : endOf(r) === 'no_breakout' ? '—' : 'passed') },
  { k: 't', h: 'Target', v: r => r.target, show: r => (r.target == null ? '—' : fPrice(r.target)) },
  { k: 'tot', h: 'To target', s: 'To go', tip: 'the move from the close to the target', v: r => (r.to_target == null ? null : r.dir * r.to_target), show: r => fPct(r.to_target) },
  { k: 'i', h: 'Invalidation', s: 'Fails at', tip: 'the price that ends the pattern', v: r => r.invalidation, show: r => (r.invalidation == null ? '—' : fPrice(r.invalidation)) },
  { k: 'prog', h: 'Progress', v: r => r.progress, show: r => (r.progress == null ? '—' : `${Math.round(r.progress * 100)}%`) },
  { k: 'age', h: 'Age bars', s: 'Age', tip: 'since the breakout or since first seen', v: r => r.age_bars, show: r => String(r.age_bars) },
  { k: 'val', h: 'Value 20D', s: 'Value', tip: 'the average value traded a day over 20 days', v: r => r.value20, show: r => fRp(r.value20) },
  { k: 'rvol', h: 'Volume ÷ 20 bars', s: 'Vol', tip: 'the last bar\'s volume ÷ its 20-bar average', v: r => r.rvol, show: r => fTimes(r.rvol) },
];
/* CP239 (the user 2026-12-26: "memperlebar table, kiri kananin"): the list beside the chart shows the columns its width holds: these
   six, then one more at each width of LIST_MORE; "All columns" opens them all. Its own words for two heads: "To go" twice reads as one */
const LIST_FIRST = ['tk', 'tf', 'pat', 'stage', 'tob', 'tot'], LIST_MORE: [string, number][] = [['val', 600], ['c', 760], ['b', 830], ['t', 900], ['i', 980], ['prog', 1090], ['age', 1140], ['rvol', 1200]];
const LIST_HEAD: Record<string, Partial<Col>> = { tk: { h: 'Stock', s: 'Stock' }, tob: { s: 'To break' }, tot: { s: 'To target' } };
export const listCols = (width: number): Col[] => { const on = new Set([...LIST_FIRST, ...LIST_MORE.filter(([, w]) => width >= w).map(([k]) => k)]); return COLS.filter(c => on.has(c.k)).map(c => (LIST_HEAD[c.k] ? { ...c, ...LIST_HEAD[c.k] } : c)) };
export const COL: Record<string, Col> = Object.fromEntries(COLS.map(c => [c.k, c]));
/* CP81 (the user 2026-12-18: "keyword search jg harus semua table, not just ticker"): the search box reads every column as
   the table shows it (each column's `show`, so a column added later is searched too): the ticker, the company's name and
   sector, the timeframe, the pattern's name ("resistance" finds Potential Resistance Breakout), "Textbook", the stage and the
   figures. Each word typed must be found (in any order, any case); a figure also without its thousands commas ("1780"
   finds 1,780) and with a plain minus ("-9.7" finds −9.7%). */
const fold = (t: string) => t.toLowerCase().replace(/\u2212/g, '-');
const textOf = new WeakMap<Row, string>();
/** every column's shown text of a row, folded for the search (kept per row object: the rows do not change once read) */
export function rowText(r: Row): string {
  let t = textOf.get(r);
  if (t === undefined) { const s = fold(COLS.map(c => c.show(r)).join(' | ')); t = s + ' | ' + s.replace(/(\d),(?=\d{3})/g, '$1'); textOf.set(r, t) }
  return t;
}
/** whether every word of `q` is in the row's shown text */
export const searchHit = (r: Row, q: string) => fold(q).split(/\s+/).filter(Boolean).every(w => rowText(r).includes(w));
export const colName = (k: string) => COL[k]?.h ?? k;
/** one key's comparison (shared/table-sort.ts orderRows): a missing value goes last whatever the direction */
export function cmpKey(a: Row, b: Row, { k, dir }: SortKey): number {
  const c = COL[k]; if (!c) return 0;
  const va = c.v(a), vb = c.v(b);
  if (va == null || vb == null) return va == null && vb == null ? 0 : va == null ? 1 : -1;
  return (c.text ? String(va).localeCompare(String(vb)) : (va as number) - (vb as number)) * dir;
}
/** the default order: new breakouts first, then closest to the breakout (the closed ones: reached, failed, expired, newest first) */
const PRI: Record<Stage, number> = { confirmed: 0, awaiting: 1, forming: 2, reached: 0, failed: 1, expired: 2 };
export function defaultCmp(a: Row, b: Row): number {
  const p = PRI[a.stage] - PRI[b.stage]; if (p) return p;
  const pre = a.stage === 'awaiting' || a.stage === 'forming';
  const x = pre ? Math.abs(a.to_breakout ?? Infinity) - Math.abs(b.to_breakout ?? Infinity) : a.age_bars - b.age_bars;
  if (x) return x;
  return a.ticker.localeCompare(b.ticker) || a.tf.localeCompare(b.tf) || a.id.localeCompare(b.id);
}
/** the row's key in the page (a pattern id is stable within a publication, per stock and timeframe) */
export const rowKey = (r: Pick<Row, 'ticker' | 'tf' | 'id'>) => `${r.ticker}|${r.tf}|${r.id}`;

/* ---------- formats (shared/fmt.ts) ---------- */
export const fPrice = (v: number | null | undefined) => price(v);
/** a fraction as a signed percent with one decimal: 0.052 -> "+5.2%" */
export const fPct = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '—' : pct(v * 100, d));
export const fRp = (v: number | null | undefined) => rp(v);
export const fTimes = (v: number | null | undefined, d = 1) => (v == null || !Number.isFinite(v) ? '—' : num(v, d) + '×');
export const upDown = (v: number | null | undefined) => (v == null || v === 0 ? '' : v > 0 ? 'up' : 'dn');

/* ---------- bar keys and the date axis ---------- */
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export interface BarTime { d: Date; h: string | null }
/** a bar key ("2026-12-14", or "2026-12-14 13:00" WIB) as its day (UTC midnight) and its time of day */
export function parseKey(k: string): BarTime {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}))?/.exec(k || '');
  if (!m) return { d: new Date(NaN), h: null };
  return { d: new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])), h: m[4] ?? null };
}
export const dayLab = (d: Date) => (isNaN(+d) ? '—' : `${DOW[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`);
/** a moment on the exchange's clock, whatever the browser's: "Sun 27 Dec 15:00 WIB" (ERRORS M1476: the reader's own hour stood beside
    bar times in WIB) */
export const wibTime = (at: Date) => { const w = new Date(+at + 7 * 3600000); return isNaN(+w) ? '—' : `${dayLab(w)} ${String(w.getUTCHours()).padStart(2, '0')}:${String(w.getUTCMinutes()).padStart(2, '0')} WIB` };
/** "Mon 14 Dec" (1D) or "Mon 14 Dec 13:00" (4h, 1h, 15m) */
export const barLab = (t: BarTime) => dayLab(t.d) + (t.h ? ' ' + t.h : '');
export const keyLab = (k: string | null | undefined) => (k ? barLab(parseKey(k)) : '—');
const nextWeekday = (d: Date) => { const n = new Date(d); do n.setUTCDate(n.getUTCDate() + 1); while (n.getUTCDay() === 0 || n.getUTCDay() === 6); return n };
/** the sessions' times of day of an intraday series, read from its newest bars (1D: none) */
export function slotsOf(keys: string[]): string[] {
  const s = new Set<string>(); for (let i = Math.max(0, keys.length - 60); i < keys.length; i++) { const h = parseKey(keys[i]).h; if (h) s.add(h) }
  return [...s].sort();
}
/** the bars' times, each key read once (a glide asks every bar in view on every frame, PAGE_PERFORMANCE rule 3) */
const read = new WeakMap<string[], BarTime[]>();
function keyTime(keys: string[], i: number): BarTime {
  let t = read.get(keys); if (!t) read.set(keys, t = []);
  return (t[i] ??= parseKey(keys[i]));
}
/** the time of bar i, the empty future included (after the last bar: the next sessions, weekends skipped; holidays are not
    known, so a date far in the future is the sessions' count, not a calendar promise) */
export function timeAt(keys: string[], slots: string[], i: number): BarTime {
  const last = keys.length - 1;
  if (i <= last) return keyTime(keys, Math.max(0, Math.round(i)));
  const t = parseKey(keys[last]); let d = t.d, si = t.h ? Math.max(0, slots.indexOf(t.h)) : 0;
  const per = Math.max(1, slots.length);
  for (let k = last; k < Math.round(i); k++) { si++; if (si >= per) { si = 0; d = nextWeekday(d) } }
  return { d, h: slots.length ? slots[si] : null };
}
export interface Tick { i: number; x: number; lab: string; yr: boolean }
/** the date axis: a label every day, week, two weeks, month or quarter by the span (a year's first month names the year),
    through the empty future too, at least 56 px apart and 18 px inside the plot */
export function dateTicks(keys: string[], slots: string[], i0: number, i1: number, X: (i: number) => number, L: number, R: number): Tick[] {
  const bpd = Math.max(1, slots.length), days = (i1 - i0) / bpd;
  const unit = days > 400 ? 'm3' : days > 160 ? 'm' : days > 50 ? 'w2' : days > 20 ? 'w' : 'd';
  const out: Tick[] = []; let lastK = '', fut: BarTime | null = null;
  const last = keys.length - 1, per = Math.max(1, slots.length);
  for (let i = Math.max(0, Math.ceil(i0)); i <= Math.floor(i1); i++) {
    /* PS-B2: the empty future's sessions stepped from the one before (timeAt counts each from the last bar: a glide drew its
       labels in time that grew with the square of the future in view) */
    let tm: BarTime;
    if (i <= last || !fut) tm = timeAt(keys, slots, i);
    else { let si = fut.h ? Math.max(0, slots.indexOf(fut.h)) : 0, d = fut.d; si++; if (si >= per) { si = 0; d = nextWeekday(d) } tm = { d, h: slots.length ? slots[si] : null } }
    if (i > last) fut = tm;
    const d = tm.d; if (isNaN(+d)) continue;
    if (slots.length && tm.h !== slots[0]) continue;
    const key = unit === 'm3' ? `${d.getUTCFullYear()}-${Math.floor(d.getUTCMonth() / 3)}` : unit === 'm' ? `${d.getUTCFullYear()}-${d.getUTCMonth()}`
      : unit === 'w2' ? String(Math.floor(+d / 864e5 / 14)) : unit === 'w' ? String(Math.floor((+d / 864e5 + 3) / 7)) : d.toISOString().slice(0, 10);
    if (key === lastK) continue; lastK = key;
    const x = X(i); if (x < L + 18 || x > R - 18) continue;
    const yr = (unit === 'm3' || unit === 'm') && d.getUTCMonth() === 0;
    const lab = unit === 'm3' || unit === 'm' ? (yr ? String(d.getUTCFullYear()) : MON[d.getUTCMonth()]) : `${d.getUTCDate()} ${MON[d.getUTCMonth()]}`;
    if (out.length && x - out[out.length - 1].x < 56) { if (yr && !out[out.length - 1].yr) out.pop(); else continue }
    out.push({ i, x, lab, yr });
  }
  return out;
}

/* ---------- the pattern on its bars ---------- */
export interface Geo {
  /** anchors on the bars' indices (x), in bar order */
  an: { x: number; p: number; lab: string; prov: boolean; kind: 'H' | 'L'; role: string }[];
  lines: { role: string; xa: number; pa: number; xb: number; pb: number }[];
  /** the breakout line (the neckline, else the upper line of a pattern that breaks up, the lower of one that breaks down) */
  brk: { xa: number; pa: number; xb: number; pb: number } | null;
  xStart: number; xForm: number; xEnd: number; last: number;
  /** where the pattern's area ends: its last point, or for an open pause (openPause) the bar the pause ended at, the newest
      bar while it goes on; `pause` its far point's price, null for a pattern that is no open pause */
  xArea: number; pause: number | null;
  xSeen: number | null; xComplete: number | null; xConf: number | null; xOut: number | null;
}
/* pullback_low: a tight flag's one pullback, "L" as mockup v9 marks it */
const ROLE_LAB: Record<string, string> = { pole_start: 'P0', pole_end: 'P1', pullback_low: 'L', shoulder_left: 'LS', head: 'H', shoulder_right: 'RS', lip_left: 'L', bottom: 'B', lip_right: 'R' };
/** an anchor's short label: the engine's role ("extreme_2" of a bottom: B2, of a top: T2; a neckline point: none) */
export function anchorLabel(role: string, kind: 'H' | 'L'): string {
  if (ROLE_LAB[role] !== undefined) return ROLE_LAB[role];
  const m = /^extreme_(\d+)$/.exec(role); if (m) return (kind === 'L' ? 'B' : 'T') + m[1];
  if (/^neckline/.test(role)) return '';
  const n = /_(\d+)$/.exec(role); return n ? n[1] : '';
}
/** a line's price at bar x */
export const lineAt = (l: { xa: number; pa: number; xb: number; pb: number }, x: number) => (l.xb === l.xa ? l.pa : l.pa + (l.pb - l.pa) * (x - l.xa) / (l.xb - l.xa));
/** what a point of the pattern is on its own bar: its low (L) or its high (H), or a time only, its bar's first ('start') or
    last ('end') bar on a finer timeframe */
export type PointKind = 'H' | 'L' | 'start' | 'end';
/** where a point (a bar key of timeframe `tf`, the pattern's own when left out) goes on the bars drawn: a bar index, an
    index below 0 for a point before the first bar they hold (off the chart), or null when it is not on them */
export type Place = (t: string | null, price: number | null, kind: PointKind, tf?: Tf) => number | null;
/** the bars of the pattern's own timeframe: a key is its bar, a key the bars do not hold is left out */
export function keyPlace(keys: string[]): Place {
  const ix = new Map<string, number>(); keys.forEach((k, i) => ix.set(k, i));
  return t => (t != null && ix.has(t) ? ix.get(t) as number : null);
}
/** EXEC-CHART-PATTERNS CP82: the points the page draws and dates a pattern by. The engine also reports a reversal's
    `lead_in` (the high before its first bottom, the start of the move into it), which the Terminal's I68 draws as the
    lead-in leg of the user's reference picture; this page's chart stays as agreed in mockup v9, so it leaves that point out */
export const shapeAnchors = (r: Pick<Row, 'anchors'>): Row['anchors'] => r.anchors.filter(a => a.role !== 'lead_in');
/** The kinds of line this page draws, as its agreed mockup shows them. The engine may send others: a kind that is not here
    is not drawn and does not stretch the view, until a mockup agrees it (EXEC-CHART-PATTERNS CP204 (3), the user
    2026-12-25 of the continuation box's low, `box_low`, which stands at the invalidation's price: "Sembunyikan (saran
    saya) ya"; ERRORS M1333) */
export const DRAWN_LINES: ReadonlySet<string> = new Set(['pole', 'upper', 'lower', 'neckline']);
/** A pattern whose body is a pause that runs until the breakout, not one that ends at its last point: the engine names that
    point the pause's far point so far (`correction_low`, the continuations). Its area and its length run from the pole's end
    to the breakout, or to the newest bar while it waits (EXEC-CHART-PATTERNS CP209 (1), the user 2026-12-25: "Area biru
    menutup seluruh cangkul"; before, both stopped at the far point, 12 bars of a pause of 54) */
export const farPoint = (r: Pick<Row, 'anchors'>): Row['anchors'][number] | null => r.anchors.find(a => a.role === 'correction_low') ?? null;
/** the bar an open pause ended at: its breakout, or the bar it ended without one; null while it goes on */
export const pauseEnd = (r: Pick<Row, 't_confirmed' | 't_outcome'>): string | null => r.t_confirmed ?? r.t_outcome;
/** the pattern placed on bars (its own by their keys, or another timeframe's through `place`, PS-R5) */
export function geoOf(r: Row, keys: string[], place: Place = keyPlace(keys)): Geo {
  const anchors = shapeAnchors(r), kindAt = new Map(anchors.map(a => [a.t, a] as const));
  const at = (t: string | null, k: PointKind) => (t == null ? null : place(t, null, k));
  // the start, when it is a point's, is placed as that point (a pole's start on another timeframe's candles)
  const startAt = (t: string | null) => { if (t == null) return null; const a = kindAt.get(t); return a ? place(t, a.price, a.kind) : place(t, null, 'start') };
  const an = anchors.map(a => ({ x: place(a.t, a.price, a.kind), p: a.price, lab: anchorLabel(a.role, a.kind), prov: !!a.provisional, kind: a.kind, role: a.role }))
    .filter(a => a.x != null).sort((a, b) => (a.x as number) - (b.x as number)) as Geo['an'];
  // a line's end that is no point: on the high of an upper line, the low of a lower one, else the breakout's side
  const endKind = (l: Row['lines'][number], t: string): PointKind => kindAt.get(t)?.kind ?? (l.role === 'upper' ? 'H' : l.role === 'lower' ? 'L' : r.dir === 1 ? 'H' : 'L');
  const lines = r.lines.filter(l => DRAWN_LINES.has(l.role)).map(l => ({ role: l.role, xa: place(l.a.t, l.a.price, endKind(l, l.a.t)), pa: l.a.price, xb: place(l.b.t, l.b.price, endKind(l, l.b.t)), pb: l.b.price }))
    .filter(l => l.xa != null && l.xb != null) as Geo['lines'];
  const brk = lines.find(l => l.role === 'neckline') || lines.find(l => l.role === (r.dir === 1 ? 'upper' : 'lower')) || null;
  const last = keys.length - 1, xs = startAt(r.t_start), x0 = an.length ? an[0].x : (xs ?? last);
  // the formation after its pole or leg: from the second anchor when the first opens a move
  const xForm = an.length > 1 && an[0].role === 'pole_start' ? an[1].x : x0;
  const xEnd = Math.min(last, an.length ? an[an.length - 1].x : last);
  const far = farPoint(r), over = far ? at(pauseEnd(r), 'end') : null, xArea = far ? Math.max(xEnd, Math.min(last, over ?? last)) : xEnd;
  // the outcome's bar: the one that reached the target (its high, or low on a pattern that breaks down) or broke the invalidation
  const outKind: PointKind = r.stage === 'reached' ? (r.dir === 1 ? 'H' : 'L') : r.stage === 'failed' ? (r.dir === 1 ? 'L' : 'H') : 'end';
  return { an, lines, brk: brk ? { xa: brk.xa, pa: brk.pa, xb: brk.xb, pb: brk.pb } : null, xStart: Math.min(x0, xs ?? x0), xForm, xEnd, last, xArea, pause: far ? far.price : null,
    xSeen: at(r.t_seen, 'end'), xComplete: at(r.t_complete, 'end'), xConf: at(r.t_confirmed, 'end'), xOut: at(r.t_outcome, outKind) };
}

/* ---------- PS-R5 (CP65, the user 2026-12-18: "kita bisa men-switch timeframe 15 menit untuk melihat detail dari pattern yang
   terbentuk 1D"): a pattern drawn on another timeframe's candles ---------- */
export const TF_MIN: Record<Tf, number> = { '15m': 15, '1h': 60, '4h': 240, '1D': 1440 };
/** a bar key as minutes since 1970 on the exchange's clock (WIB, as the keys are written; a day key at its midnight) */
export function keyMin(k: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2}))?$/.exec(k || '');
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 6e4 + (m[4] ? +m[4] * 60 + +m[5] : 0) : NaN;
}
/** the time a bar covers, in minutes: from its key (its open time) for its timeframe's length, inside its day; 1D its day */
export function periodOf(k: string, tf: Tf): [number, number] {
  const s = keyMin(k), d = Math.floor(s / 1440) * 1440;
  return tf === '1D' ? [d, d + 1440] : [s, Math.min(s + TF_MIN[tf], d + 1440)];
}
/** a pattern found on `from` placed on the bars of `to` (`keys`, `lo`, `hi`): a point goes to the bar of `to` inside its own
    bar's period that holds its low (L) or its high (H) (on a coarser timeframe, the bar that holds the period); a time only
    to the first ('start') or last ('end') such bar; a point before the first bar to an index before 0, by the bars' mean
    length (it is off the chart; a line through it still enters the chart at its edge); a point in a gap of the bars to
    the last bar before it */
export function tfPlace(keys: string[], lo: (number | null)[], hi: (number | null)[], from: Tf, to: Tf): Place {
  const n = keys.length, ks = keys.map(keyMin), ends = keys.map(k => periodOf(k, to)[1]);
  const per = n > 1 && ks[n - 1] > ks[0] ? (ks[n - 1] - ks[0]) / (n - 1) : TF_MIN[to];
  const first = (v: number) => { let a = 0, b = n; while (a < b) { const m = (a + b) >> 1; if (ks[m] < v) a = m + 1; else b = m } return a };
  const low = (i: number) => (Number.isFinite(lo[i] as number) ? lo[i] as number : Infinity), high = (i: number) => (Number.isFinite(hi[i] as number) ? hi[i] as number : -Infinity);
  return (t, _price, kind, tf = from) => {
    if (t == null || !n) return null;
    const [s, e] = periodOf(t, tf); if (!Number.isFinite(s)) return null;
    let best = -1;
    // a bar of `to` that opened up to one of its lengths before the period may hold its start
    for (let i = first(s - TF_MIN[to]); i < n && ks[i] < e; i++) {
      if (ends[i] <= s) continue;
      if (best < 0) { best = i; if (kind === 'start') break; continue }
      if (kind === 'end' || (kind === 'L' && low(i) < low(best)) || (kind === 'H' && high(i) > high(best))) best = i;
    }
    if (best >= 0) return best;
    if (s < ks[0]) return -(ks[0] - s) / per;
    const j = first(s) - 1;
    return j >= 0 ? j : null;
  };
}

/* ---------- the chart's default view (the user 2026-12-17; its dates since 2026-12-23) ---------- */
/** D5 (EXEC-REFINE-23DEC, UD516; the user 2026-12-23: "B: Pola mengisi sekitar seperempat lebar chart, minimal 60 candle
    sejarah", "struktur jelas dan user tidak perlu zoom out lagi"): the history before the pattern is HIST_LENGTHS times the
    pattern's length and at least HIST_MIN candles (before it: 0.8 times, at least 16). src/api.ts keeps as many bars. */
export { HIST_LENGTHS, HIST_MIN, historyBars };   // shared/candle-pack.ts: the pattern-worker packs the candles of this first view (CP241)
/** the dates of the first view, and what every reset gives back: the history before the pattern's first point (or the
    pole's start the person set, `own`, when earlier), the pattern, the candles since, and the empty future after the newest
    bar: 0.5 of the time from the first point to the newest bar (at least 10 bars), as since 2026-12-17. The pattern's length
    is its first point to its last. A stock with less history shows what it has; a first point before the bars drawn counts
    from their first. A pattern without candles after it fills 22 % of the width (1 of 3 + 1 + 0.5) */
export function homeX(g: Pick<Geo, 'xStart' | 'xEnd' | 'last'>, own: number | null = null): [number, number] {
  const x0 = Math.max(-0.5, Math.min(g.xStart, own ?? Infinity));
  // half a bar each side, so the first and the newest candle show whole
  return [Math.max(-0.5, x0 - historyBars(Math.max(0, g.xEnd - x0)) - 0.5), g.last + 0.5 + 0.5 * Math.max(20, g.last - x0)];
}
export interface Lv { breakout: number | null; target: number | null; invalidation: number | null }
/** PS-R1 and PS-R7 (the user 2026-12-18: "Sampai kita bisa melihat ... poll awalnya" and "mainin di y-axis-nya supaya lebih
    tight ... padding atas dan padding bawah ada ... tidak terlalu zoom in"): the prices of the default view hold every candle
    in its dates (`hx`, homeX), every point of the pattern (the pole's start included, one before the bars drawn too, and
    `extra`: the pole's start the person set), the channel's lines at the formation's ends, the breakout and the
    invalidation; the target too when it widens the axis by at most 1.3 times (else its badge waits at the plot's edge);
    10 % of room above and below */
export function homeY(g: Geo, lo: (number | null)[], hi: (number | null)[], lv: Lv, hx: [number, number], extra: number[] = []): [number, number] {
  let a = Infinity, b = -Infinity;
  const add = (v: number | null | undefined) => { if (v != null && Number.isFinite(v)) { a = Math.min(a, v); b = Math.max(b, v) } };
  for (let i = Math.max(0, Math.ceil(hx[0])); i <= Math.min(g.last, Math.floor(hx[1])); i++) { add(lo[i]); add(hi[i]) }
  for (const p of g.an) add(p.p);
  extra.forEach(add);
  for (const l of g.lines) if (l.role !== 'pole') for (const x of [g.xForm, g.xEnd]) add(lineAt(l, x));
  add(lv.breakout); add(lv.invalidation);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return [0, 1];
  if (lv.target != null && Number.isFinite(lv.target)) { const a2 = Math.min(a, lv.target), b2 = Math.max(b, lv.target); if (b2 - a2 <= 1.3 * (b - a)) { a = a2; b = b2 } }
  const pad = (b - a) * 0.1 || Math.abs(b) * 0.02 || 1;
  return [a - pad, b + pad];
}
/** the prices of the candles in a window of bars (6 % of room): a double-click on the price axis fits every candle in view */
export function fitY(lo: (number | null)[], hi: (number | null)[], i0: number, i1: number): [number, number] | null {
  let a = Infinity, b = -Infinity;
  for (let i = Math.max(0, Math.floor(i0)); i <= Math.min(lo.length - 1, Math.ceil(i1)); i++) { const l = lo[i], h = hi[i]; if (l != null && Number.isFinite(l)) a = Math.min(a, l); if (h != null && Number.isFinite(h)) b = Math.max(b, h) }
  if (!Number.isFinite(a)) return null;
  const pad = (b - a) * 0.06 || Math.abs(b) * 0.02 || 1;
  return [a - pad, b + pad];
}
/* D5: the longer first view draws up to some thousand candles a frame (a daily pattern on 15m candles), more than the plot has
   px: those are drawn joined, so a glide keeps the budget of PAGE_PERFORMANCE section 1 */
/** how many bars one drawn candle joins: 1 while a bar has 1 px of the plot or more, else the power of two that gives a candle
    1 to 2 px (counted from bar 0, so a move along the dates joins the same bars and nothing flickers) */
export const joinStep = (span: number, width: number) => (span <= width ? 1 : 2 ** Math.ceil(Math.log2(span / width)));
/** bars a to b as one candle: the first open, the highest high, the lowest low, the last close; a bar without its four prices
    is left out; null when none has them */
export function joined(b: Pick<Bars, 'o' | 'h' | 'l' | 'c'>, from: number, to: number): [number, number, number, number] | null {
  let r: [number, number, number, number] | null = null;
  for (let i = from; i <= to; i++) {
    const o = b.o[i], h = b.h[i], l = b.l[i], c = b.c[i]; if (o == null || h == null || l == null || c == null) continue;
    if (!r) r = [o, h, l, c]; else { if (h > r[1]) r[1] = h; if (l < r[2]) r[2] = l; r[3] = c }
  }
  return r;
}
/** the limits of the view: the dates from just before the first bar, at most 1.4 times the bars wide (the right end open:
    chart-zoom openRight); the prices three of the data's spans beyond it either way (CHART_INTERACTIONS C4) */
export function limits(lo: (number | null)[], hi: (number | null)[]): { x0: number; x1: number; y0: number; y1: number } {
  const n = lo.length, all = fitY(lo, hi, 0, n - 1) || [0, 1], sp = all[1] - all[0];
  const x0 = -0.5 - n * 0.05;
  return { x0, x1: x0 + Math.max(30, n * 1.4), y0: all[0] - 3 * sp, y1: all[1] + 3 * sp };
}

/* ---------- PS-R2 (CP62 1A 2B 3B, the user 2026-12-18: "user bisa mengklik bagian poll ... kemudian dia bisa adjust where the
   poll. Start"): the pole's start the person sets, and the target it gives (only the target line on the chart changes) ---------- */
/** 1A: the patterns that open with a pole: flags, pennants and tight flags, both ways */
export const POLE_TYPES = new Set(['bullish_flag', 'bearish_flag', 'bullish_pennant', 'bearish_pennant', 'bullish_tight_flag', 'bearish_tight_flag']);
export interface Pole { start: Anchor; top: Anchor }
/** the pole of a pattern whose points open with the pole's start (its first point) and hold the pole's top; null otherwise */
export function poleOf(r: Pick<Row, 'type' | 'anchors'>): Pole | null {
  if (!POLE_TYPES.has(r.type)) return null;
  const start = r.anchors[0], top = r.anchors.find(a => a.role === 'pole_end');
  return start && start.role === 'pole_start' && top ? { start, top } : null;
}
/** CP69 B (the user 2026-12-18: "betul"): a pole pattern's target is the breakout plus 0.8 of the pole's height. This is the
    engine profile's pole factor (apps/edge-bff/chartpatterns, its profile's target of flags, pennants, tight flags,
    continuation waves: chartpatterns/src/config.ts poleTargetK); the page reads it
    from here only. Its image build copies no chartpatterns/, so scripts/tests/test_chart_patterns_doc.py holds this
    constant to every profile's poleTargetK and fails when they differ. */
export const POLE_TARGET_FACTOR = 0.8;
/** the target from a pole's start at price p: EDGE's target moved by the pole factor of the change of the pole's height (its
    direction kept); at EDGE's own start it is EDGE's target */
export const ownTarget = (r: Pick<Row, 'target' | 'dir'>, pole: Pole, p: number): number | null =>
  r.target == null ? null : r.target + r.dir * POLE_TARGET_FACTOR * (Math.abs(pole.top.price - p) - Math.abs(pole.top.price - pole.start.price));
/** 1A: candle i may hold the pole's start: before the pole's top (bar xTop), its low below the top (a bullish pole) or its high
    above it (a bearish one) */
export function poleOk(lo: (number | null)[], hi: (number | null)[], i: number, xTop: number, top: number, dir: Dir): boolean {
  if (!(i >= 0 && i < xTop)) return false;
  const v = dir === 1 ? lo[i] : hi[i];
  return v != null && Number.isFinite(v) && (dir === 1 ? v < top : v > top);
}
/** the price a pole's start takes on candle i: its low (bullish), its high (bearish) */
export const polePrice = (lo: (number | null)[], hi: (number | null)[], i: number, dir: Dir) => (dir === 1 ? lo[i] : hi[i]) as number;
/** the candle a drag at bar x snaps to: the nearest that may hold the pole's start, earlier first at equal distance */
export function poleNear(lo: (number | null)[], hi: (number | null)[], x: number, xTop: number, top: number, dir: Dir): number | null {
  const i = Math.max(0, Math.min(Math.ceil(xTop) - 1, Math.round(x)));
  for (let k = 0; k <= xTop; k++) for (const j of [i - k, i + k]) if (poleOk(lo, hi, j, xTop, top, dir)) return j;
  return null;
}
/** [ and ]: the next candle from i that may hold the pole's start, going k (−1 earlier, +1 later) */
export function poleStep(lo: (number | null)[], hi: (number | null)[], i: number, k: -1 | 1, xTop: number, top: number, dir: Dir): number | null {
  for (let j = Math.max(-1, Math.min(Math.ceil(xTop), Math.round(i))) + k; j >= 0 && j < xTop; j += k) if (poleOk(lo, hi, j, xTop, top, dir)) return j;
  return null;
}
/** 2B: kept for the account (the account preferences, src/poles.ts): the pattern's key (rowKey: ticker|tf|the engine's id)
    to the pole's start set, its candle (`t` its bar key, `tf` its timeframe), its price `p` and when it was set (`at`,
    seconds) */
export interface OwnPole { t: string; tf: Tf; p: number; at: number }
export type Poles = Record<string, OwnPole>;
/** at most POLE_CAP starts and POLE_BYTES of text (the preferences take 64 KB a key): the oldest go first */
export const POLE_CAP = 300, POLE_BYTES = 60000;
const BAR_KEY = /^\d{4}-\d{2}-\d{2}( \d{2}:\d{2})?$/;
/** the kept starts as stored (text; anything unreadable is left out) */
export function readPoles(text: string | null): Poles {
  let o: any = null;
  try { o = text ? JSON.parse(text) : null } catch { o = null }
  const out: Poles = {};
  if (!o || typeof o !== 'object' || Array.isArray(o)) return out;
  for (const [k, v] of Object.entries(o) as [string, any][]) {
    if (v && typeof v.t === 'string' && BAR_KEY.test(v.t) && TFS.some(t => t.k === v.tf) && typeof v.p === 'number' && Number.isFinite(v.p)) out[k] = { t: v.t, tf: v.tf, p: v.p, at: Number.isFinite(v.at) ? v.at : 0 };
  }
  return out;
}
/** the kept starts with `key` set to `v` (null: taken out), the newest POLE_CAP within POLE_BYTES */
export function putPole(all: Poles, key: string, v: OwnPole | null): Poles {
  const o: Poles = { ...all }; delete o[key]; if (v) o[key] = v;
  const keep = Object.entries(o).sort((a, b) => b[1].at - a[1].at).slice(0, POLE_CAP);
  while (keep.length > 1 && JSON.stringify(JSON.stringify(Object.fromEntries(keep))).length > POLE_BYTES) keep.pop();
  return Object.fromEntries(keep);
}

/* ---------- labels on the plot (CHART_INTERACTIONS C10) ---------- */
export type Box = [number, number, number, number];
/** a point's label kept clear of the boundary lines: `base` the text's baseline (it stands from 10 above to 3 below), x1 to
    x2 its width, `lines` the lines as x1, y1, x2, y2 on the screen; a line that crosses the text moves it past the line on
    the side it stands (`below` the point or above), at most 30 px, else it stays */
export function clearOf(lines: readonly Box[], x1: number, x2: number, base: number, below: boolean): number {
  let y = base;
  for (let n = 0; n <= lines.length; n++) {
    let hit = false;
    for (const [a, b, c, d] of lines) {
      const s = Math.max(x1, Math.min(a, c)), e = Math.min(x2, Math.max(a, c)); if (s > e) continue;
      const at = (x: number) => (a === c ? b : b + (d - b) * (x - a) / (c - a)), lo = Math.min(at(s), at(e)), hi = Math.max(at(s), at(e));
      if (hi >= y - 11 && lo <= y + 4) { y = below ? hi + 12 : lo - 5; hit = true }
    }
    if (!hit) break;
  }
  return Math.abs(y - base) > 30 ? base : y;
}
export const overlaps = (q: Box, occ: Box[], m = 2) => occ.some(o => Math.min(q[2], o[2]) - Math.max(q[0], o[0]) > -m && Math.min(q[3], o[3]) - Math.max(q[1], o[1]) > -m);
/** the first of `tries` (a box's left and middle) where a w × h box stays inside `plot` and covers nothing of `occ`; null when
    none fits */
export function placeBox(tries: [number, number][], w: number, h: number, occ: Box[], plot: Box): [number, number] | null {
  for (const [x, cy] of tries) {
    const q: Box = [x, cy - h / 2, x + w, cy + h / 2];
    if (q[0] >= plot[0] + 2 && q[2] <= plot[2] - 2 && q[1] >= plot[1] + 1 && q[3] <= plot[3] - 1 && !overlaps(q, occ)) return [x, cy];
  }
  return null;
}

/* ---------- summaries ---------- */
export const stocksOf = (rows: Row[]) => new Set(rows.map(r => r.ticker)).size;
export const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

/** why a row carries Lower TF (shared/lower-tf.ts: the Terminal says it in the same words), as HTML */
export const lowerTfNote = (r: Pick<Row, 'type' | 'dir' | 'box_bars'>, capital = false): string => esc(lowerTfWords(patOf(r.type, r.dir).n, r.box_bars, capital));
