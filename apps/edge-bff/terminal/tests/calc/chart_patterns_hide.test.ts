// EXEC-CHART-PATTERNS CP84 (1) and CP85 (the user 2026-12-19): I68's price axis widened to the targets in view (at most 1.3
// times the candles' range, a farther target's label held at the plot's edge), the selection rule ("unselected adalah kalau
// user klik area chart patternya lagi"), the hover's intent on the way to the Hide button, and the patterns hidden from the
// chart (saved with the chart, by their key: "Pola dikenali dari jenisnya dan tanggal titik-titiknya, jadi tetap dikenali
// walaupun data bertambah"; the drawing only, "Sinyal dan alert tidak berubah"). SYNTHETIC bars only (cp_instances.ts walks).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOCKUP, instance, walk } from './cp_instances';
import { CP_AXIS_MAX, CP_EDGE_INSET, cpAxis, cpHit, cpPaint } from '../../src/app/cpDraw';
import { CP_LEAVE_MS, CP_SWITCH_MS, CpHover, cpDates, cpEntry, cpHiddenOf, cpHide, cpNextSel, cpScope, cpShow } from '../../src/app/cpHide';
import { DRAWINGS, F } from '../../src/calc/indicators';
import '../../src/calc/edgeIndicators';      // I61-I68 in the same tables

const W = 560, H = 300, CHAR = 7;
function recorder() {
  const ops: any[] = []; let path: any[] = [], st: any = { fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', globalAlpha: 1, dash: [], lineCap: 'butt', lineJoin: 'miter', textAlign: 'start', textBaseline: 'alphabetic' };
  const stack: any[] = [];
  const c: any = {
    beginPath() { path = [] }, moveTo(x: number, y: number) { path.push(['M', x, y]) }, lineTo(x: number, y: number) { path.push(['L', x, y]) },
    arcTo(...a: number[]) { path.push(['A', ...a]) }, arc(...a: number[]) { ops.push({ op: 'arc', a }) }, closePath() { path.push(['Z']) },
    fill() { ops.push({ op: 'fill', path, ...st }) }, stroke() { ops.push({ op: 'stroke', path, ...st, dash: [...st.dash] }) },
    fillText(t: string, x: number, y: number) { ops.push({ op: 'text', t, x, y, ...st }) }, measureText(t: string) { return { width: t.length * CHAR } },
    setLineDash(d: number[]) { st.dash = d }, save() { stack.push({ ...st }) }, restore() { st = stack.pop() ?? st },
  };
  for(const k of ['fillStyle', 'strokeStyle', 'lineWidth', 'font', 'globalAlpha', 'lineCap', 'lineJoin', 'textAlign', 'textBaseline']) Object.defineProperty(c, k, { get: () => st[k], set: v => { st[k] = v } });
  return { c, ops };
}
const boxes = (ops: any[]) => ops.filter(q => q.op === 'fill' && q.path[1]?.[0] === 'A').map(q => { const [, x1, y0, , y1, r] = q.path[1]; return { x0: q.path[0][1] - r, y0, x1, y1 } });
const texts = (ops: any[]) => ops.filter(q => q.op === 'text');
/** a chart frame over bars A..last with the price range [lo, hi] (the chart answers whole bars only, as lightweight-charts) */
function frame(A: number, last: number, lo: number, hi: number) {
  const slots = last - A + 10, X = (i: number) => (i - A + 0.5) / slots * W, Y = (p: number) => (hi - p) / (hi - lo) * H;
  return { X, Y, ts: { logicalToCoordinate: (i: number) => Number.isInteger(i) ? X(i) : 0, coordinateToLogical: (x: number) => x / W * slots + A - 0.5 } };
}
function paint(drawing: any, list: any[], fr: ReturnType<typeof frame>, o: { hidden?: string[]; hot?: number | null; sel?: number | null; avoid?: number[][] } = {}) {
  const { c, ops } = recorder();
  const prim: any = { d: { patterns: { list, high: drawing.high, low: drawing.low, close: drawing.close, off: 0, conv: (v: number) => v, hidden: new Set(o.hidden ?? []),
    on: { area: true, lines: true, names: true, points: true, levels: true } } }, chart: { timeScale: () => fr.ts }, series: { priceToCoordinate: (v: number) => fr.Y(v) }, sel: o.sel ?? null, hot: o.hot ?? null, hits: [], avoid: o.avoid ?? [] };
  for(const layer of ['bg', 'mid', 'top'] as const) cpPaint(prim, c, W, H, layer);
  return { ops, prim };
}
/** the candles' range over bars A..last */
function range(B: { L: number[]; H: number[] }, A: number, last: number) { let lo = Infinity, hi = -Infinity; for(let i = A; i <= last; i++) { lo = Math.min(lo, B.L[i]); hi = Math.max(hi, B.H[i]) } return [lo, hi] }
/** an axis input: one pattern of the instance with its target moved to `v1` */
const withTarget = (drawn: any, v1: number, g = drawn.g, key = drawn.key) => ({ ...drawn, g, key, target: { ...drawn.target, v1 } });
const P = (drawing: any, list: any[], o: { hidden?: string[]; line?: boolean; conv?: (v: number) => number; levels?: boolean } = {}) =>
  ({ list, high: drawing.high, low: drawing.low, close: drawing.close, off: 0, conv: o.conv ?? ((v: number) => v), line: !!o.line, hidden: new Set(o.hidden ?? []), on: { levels: o.levels ?? true } });

describe('the made-up series of the I68 browser checks (verification/terminal_api/terminal_look/i68_rows.mjs)', () => {
  /* no workflow runs those checks: when the engine moved, their series held no living pattern and they stopped with no result, unseen
     (check round 2026-12-26, E3-2) */
  it('still holds a living pattern whose target alone widens the price axis', async () => {
    const { living, walk } = await import('../../../../../verification/terminal_api/terminal_look/i68_rows.mjs' as string);
    const x = living(DRAWINGS, cpAxis); expect(x.length).toBeGreaterThan(3000); expect(x.length).toBeLessThanOrEqual(walk().length);
  }, 60000);
});

describe('CP84 (1): the price axis takes the targets in view, by at most 1.3 times the candles\' range', () => {
  const { drawing, drawn, B } = instance('double_bottom'), last = B.C.length - 1, A = last - 80, [lo, hi] = range(B, A, last), span = hi - lo;
  it('the candles in view are the range (their lows and highs; on a line or return chart their closes)', () => {
    const ax = cpAxis(P(drawing, []), A, last)!;
    expect(ax.base).toEqual([lo, hi]); expect(ax.range).toBe(null);
    let c0 = Infinity, c1 = -Infinity; for(let i = A; i <= last; i++) { c0 = Math.min(c0, B.C[i]); c1 = Math.max(c1, B.C[i]) }
    expect(cpAxis(P(drawing, [], { line: true }), A, last)!.base).toEqual([c0, c1]);
  });
  it('a near target widens the axis to it; one past 1.3 times leaves the axis as it is', () => {
    const near = hi + 0.25 * span, far = hi + 0.35 * span;
    expect(cpAxis(P(drawing, [withTarget(drawn, near)]), A, last)!.range).toEqual([lo, near]);
    expect(cpAxis(P(drawing, [withTarget(drawn, far)]), A, last)!.range).toBe(null);
    /* exactly at the limit is taken (the Pattern Scan page's `<=`) */
    expect(cpAxis(P(drawing, [withTarget(drawn, lo + CP_AXIS_MAX * span)]), A, last)!.range![1]).toBeCloseTo(lo + CP_AXIS_MAX * span, 9);
    /* a bearish target under the candles the same way */
    const down = { ...withTarget(drawn, lo - 0.2 * span), dir: -1 };
    expect(cpAxis(P(drawing, [down]), A, last)!.range).toEqual([lo - 0.2 * span, hi]);
  });
  it('in mockup v1\'s card windows: the bullish flag\'s own target (1.27 times) is taken, the double bottom\'s (1.54 times) is not', () => {
    for(const [t, taken] of [['bullish_flag', true], ['double_bottom', false]] as const) {
      const I = instance(t), z = I.B.C.length - 1, ax = cpAxis(P(I.drawing, [I.drawn]), MOCKUP[t].A, z)!;
      expect(I.drawn.target.v1, t).toBeGreaterThan(ax.base[1]);
      expect(ax.range, t).toEqual(taken ? [ax.base[0], I.drawn.target.v1] : null); expect(ax.taken, t).toEqual(taken ? [I.drawn.g] : []);
    }
  });
  it('several targets: the nearer first, each while the whole stays within 1.3 times; the farther one is left out', () => {
    const a = withTarget(drawn, hi + 0.1 * span, 1, 'a'), b = withTarget(drawn, hi + 0.28 * span, 2, 'b'), c = withTarget(drawn, hi + 0.6 * span, 3, 'c');
    const ax = cpAxis(P(drawing, [c, b, a]), A, last)!;
    expect(ax.taken).toEqual([1, 2]); expect(ax.range).toEqual([lo, hi + 0.28 * span]);
    /* a bearish and a bullish target together count against the same limit */
    const d = { ...withTarget(drawn, lo - 0.2 * span, 4, 'd'), dir: -1 };
    expect(cpAxis(P(drawing, [d, b]), A, last)!.taken).toEqual([4]);
  });
  it('a hidden pattern\'s target, an ended pattern\'s, one out of view, and every target with the Style switch Target off: none widens it', () => {
    const t = withTarget(drawn, hi + 0.2 * span);
    expect(cpAxis(P(drawing, [t], { hidden: [t.key] }), A, last)!.range).toBe(null);
    expect(cpAxis(P(drawing, [{ ...t, closed: true }]), A, last)!.range).toBe(null);
    expect(cpAxis(P(drawing, [t]), A, t.target.i - 1)!.range).toBe(null);
    expect(cpAxis(P(drawing, [t], { levels: false }), A, last)!.range).toBe(null);
  });
  it('a return chart reads the same rule in returns', () => {
    const base = B.C[0], conv = (v: number) => (v / base - 1) * 100, t = withTarget(drawn, hi + 0.25 * span);
    const ax = cpAxis(P(drawing, [t], { conv }), A, last)!;
    expect(ax.range![1]).toBeCloseTo(conv(hi + 0.25 * span), 9); expect(ax.range![0]).toBeCloseTo(conv(lo), 9);
  });
});

describe('CP84 (1): a target beyond the plot waits at its edge', () => {
  const { drawing, drawn, B } = instance('double_bottom'), last = B.C.length - 1, A = drawn.target.i - 40, [lo, hi] = range(B, A, last);
  it('bullish: the dotted line runs from the breakout to the top edge, "Target ↑" there 6 px before the target\'s x', () => {
    const fr = frame(A, last, lo, hi), { ops } = paint(drawing, [drawn], fr), x = fr.X(drawn.target.i);
    expect(fr.Y(drawn.target.v1)).toBeLessThan(0);
    const line = ops.find(q => q.op === 'stroke' && q.dash.length && q.path.length === 2 && q.path[0][1] === x && q.path[1][1] === x);
    expect(line.path).toEqual([['M', x, fr.Y(drawn.target.v0)], ['L', x, 0]]);
    const k = texts(ops).findIndex(q => q.t === 'Target ↑'), b = boxes(ops)[k];
    expect(k).toBeGreaterThanOrEqual(0); expect(b.x0).toBeCloseTo(x - CP_EDGE_INSET, 9); expect(b.y0).toBe(4);
    expect(texts(ops).some(q => q.t === 'Target')).toBe(false);
  });
  it('bearish: "Target ↓" at the bottom edge', () => {
    const d = { ...drawn, dir: -1, target: { ...drawn.target, v1: lo - (hi - lo) } }, fr = frame(A, last, lo, hi), { ops } = paint(drawing, [d], fr);
    const k = texts(ops).findIndex(q => q.t === 'Target ↓'), b = boxes(ops)[k];
    expect(k).toBeGreaterThanOrEqual(0); expect(b.y1).toBe(H - 4);
    expect(ops.some(q => q.op === 'stroke' && q.dash.length && q.path.length === 2 && q.path[1][2] === H)).toBe(true);
  });
  it('the chart\'s note at the top right: "Target ↑" steps 30 px down, a target\'s label in the plot goes under its line', () => {
    const fr = frame(A, last, lo, hi), x = fr.X(drawn.target.i), note = [x - 200, 0, W, 26];
    const far = paint(drawing, [drawn], fr, { avoid: [note] }), b = boxes(far.ops)[texts(far.ops).findIndex(q => q.t === 'Target ↑')];
    expect(b.y0).toBe(34); expect(far.prim.edges.map((e: any) => e[0])).toEqual([drawn.g]);
    const top = drawn.target.v1 + (drawn.target.v1 - lo) * 0.154, fr2 = frame(A, last, lo, top), yt = fr2.Y(drawn.target.v1);
    expect(yt - 31).toBeLessThan(26); expect(yt - 31).toBeGreaterThanOrEqual(2);
    const at = (avoid: number[][]) => { const r = paint(drawing, [drawn], fr2, { avoid }); return boxes(r.ops)[texts(r.ops).findIndex(q => q.t === 'Target')] };
    expect(at([]).y0).toBeCloseTo(yt - 31, 9); expect(at([note]).y0).toBeCloseTo(yt + 5, 9);
  });
  it('a target in the plot keeps its run and label as CP82 draws them', () => {
    const fr = frame(A, last, lo, drawn.target.v1 + (hi - lo) * 0.3), { ops } = paint(drawing, [drawn], fr), x = fr.X(drawn.target.i);
    expect(texts(ops).map(q => q.t)).toContain('Target'); expect(texts(ops).some(q => /Target [↑↓]/.test(q.t))).toBe(false);
    expect(ops.some(q => q.op === 'stroke' && q.path.length === 3 && q.path[2][1] === x + 28)).toBe(true);
  });
});

describe('CP85: a hidden pattern leaves the drawing only', () => {
  const { drawing, drawn, B } = instance('double_bottom'), last = B.C.length - 1, A = drawn.target.i - 40, [lo, hi] = range(B, A, last);
  const fr = frame(A, last, lo, drawn.target.v1 + (hi - lo) * 0.3);
  it('neither drawn nor found by the pointer; the name label of a drawn one is kept for its Hide button', () => {
    const shown = paint(drawing, [drawn], fr), gone = paint(drawing, [drawn], fr, { hidden: [drawn.key] });
    expect(gone.ops.filter(q => q.op !== 'arc').length).toBe(0); expect(gone.prim.hits).toEqual([]); expect(gone.prim.names.size).toBe(0);
    const k = texts(shown.ops).findIndex(q => q.t === drawn.name), b = boxes(shown.ops)[k];
    expect(shown.prim.names.get(drawn.g)).toEqual([b.x0, b.y0, b.x1, b.y1]);
    const [x0, y0, x1, y1] = shown.prim.hits[0].box, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    expect(cpHit(shown.prim, cx, cy) ?? cpHit(shown.prim, fr.X(drawn.pts[0].i), fr.Y(drawn.pts[0].v))).toBe(drawn.g);
    expect(cpHit(gone.prim, cx, cy)).toBe(null);
  });
  it('the outputs (breakouts) and the drawing\'s list are the same whatever is hidden: the list is the style\'s, never a parameter', () => {
    const params = { hidden_types: [] as string[] }, before = F.chart_patterns(B as any, params), d0 = DRAWINGS.chart_patterns(B as any, params);
    const style = cpHide({ out: {} }, cpScope('SYNX', '1h'), cpEntry(drawn));
    expect(cpHiddenOf(style, cpScope('SYNX', '1h')).map(e => e.k)).toEqual([drawn.key]);
    expect(params).toEqual({ hidden_types: [] });
    expect(F.chart_patterns(B as any, params)).toEqual(before);
    expect(DRAWINGS.chart_patterns(B as any, params).patterns.map((q: any) => q.key)).toEqual(d0.patterns.map((q: any) => q.key));
  });
});

describe('CP85 (3) B: a pattern\'s key is its type and the bar keys of its points, so it survives new bars', () => {
  it('the key names the engine\'s type and the dates of the points, never a bar index', () => {
    const { drawn, B, x } = instance('double_bottom');
    expect(drawn.key).toBe(x.id); expect(drawn.key.startsWith('double_bottom:')).toBe(true);
    for(const a of x.anchors.filter(a => a.role !== 'lead_in' && a.role !== x.anchors.at(-1)!.role)) expect(drawn.key).toContain(B.T[a.index]);
    expect(drawn.t0).toBe(B.T[x.times.start]); expect(drawn.t1).toBe(B.T[x.times.confirmed!]);
  });
  it('the same key with more bars appended, and with the oldest bars gone (the window moved): a hidden pattern stays hidden', () => {
    const { drawn } = instance('double_bottom'), types = { hidden_types: [] as string[] };
    const more = walk(92, 300), moved = Object.fromEntries(Object.entries(more).map(([k, v]) => [k, (v as any[]).slice(40)]));
    for(const bars of [more, moved]) {
      const d: any = DRAWINGS.chart_patterns(bars as any, types), same = d.patterns.filter((q: any) => q.key === drawn.key);
      expect(same.length).toBe(1);
      expect(bars.T[same[0].breakout.i]).toBe(instance('double_bottom').B.T[drawn.breakout.i]);
      /* hidden by that key: not drawn, the others are */
      const fr = frame(0, bars.C.length - 1, Math.min(...bars.L) * 0.9, Math.max(...bars.H) * 1.2), shown = paint(d, d.patterns, fr).prim, gone = paint(d, d.patterns, fr, { hidden: [drawn.key] }).prim;
      expect(shown.hits.some((h: any) => h.g === same[0].g)).toBe(true);
      expect(gone.hits.some((h: any) => h.g === same[0].g)).toBe(false);
      expect(gone.hits.length).toBe(shown.hits.length - 1);
    }
  });
});

describe('CP85: the hidden list in the style, per ticker and timeframe', () => {
  const e = (k: string) => ({ k, n: 'Potential Double Bottom', c: '#0e8f7e', t0: '2026-03-02', t1: '2026-04-14' }), s1 = cpScope('SYNX', '1h'), s2 = cpScope('SYNX', 'D');
  it('hide adds once (the newest last), show takes one or all; other scopes and the style\'s other keys stay', () => {
    let st: any = { out: { up: { on: true } }, layers: { area: true } };
    st = cpHide(st, s1, e('a')); st = cpHide(st, s1, e('b')); st = cpHide(st, s1, e('a')); st = cpHide(st, s2, e('c'));
    expect(cpHiddenOf(st, s1).map(x => x.k)).toEqual(['b', 'a']); expect(cpHiddenOf(st, s2).map(x => x.k)).toEqual(['c']);
    expect(st.out).toEqual({ up: { on: true } }); expect(st.layers).toEqual({ area: true });
    st = cpShow(st, s1, 'b'); expect(cpHiddenOf(st, s1).map(x => x.k)).toEqual(['a']);
    st = cpShow(st, s1, '*'); expect(cpHiddenOf(st, s1)).toEqual([]); expect(Object.keys(st.cpHidden)).toEqual([s2]);
    st = cpShow(st, s2, 'c'); expect('cpHidden' in st).toBe(false);
  });
  it('a stored value of another shape reads as none', () => {
    for(const bad of [null, 'x', { cpHidden: 'x' }, { cpHidden: { [s1]: 'x' } }, { cpHidden: { [s1]: [null, 3, { k: '' }, { n: 'no key' }] } }]) expect(cpHiddenOf(bad, s1)).toEqual([]);
  });
  it('the list\'s dates: day and month, the year once when both share it, the time on an intraday chart', () => {
    expect(cpDates('2026-03-02', '2026-04-14')).toBe('2 Mar to 14 Apr 2026');
    expect(cpDates('2025-12-29', '2026-01-09')).toBe('29 Dec 2025 to 9 Jan 2026');
    expect(cpDates('2026-03-02T10:00', '2026-03-05T14:00')).toBe('2 Mar 10:00 to 5 Mar 2026 14:00');
    expect(cpDates(null, null)).toBe('');
  });
});

describe('CP85: the selection (the user 2026-12-19: "unselected adalah kalau user klik area chart patternya lagi")', () => {
  it('a click on a pattern selects it, a second click on it clears, a click on another switches, a click on the empty chart keeps it', () => {
    expect(cpNextSel(null, 3)).toBe(3);
    expect(cpNextSel(3, 3)).toBe(null);
    expect(cpNextSel(3, 5)).toBe(5);
    expect(cpNextSel(3, null)).toBe(3);
    expect(cpNextSel(null, null)).toBe(null);
  });
});

describe('CP85: the hover\'s intent on the way to the Hide button', () => {
  let seen: (number | null)[], h: CpHover;
  beforeEach(() => { vi.useFakeTimers(); seen = []; h = new CpHover(g => seen.push(g)) });
  afterEach(() => { vi.useRealTimers() });
  it('the first pattern under the pointer takes the hover at once', () => { h.over(1); expect(h.hot).toBe(1); expect(seen).toEqual([1]) });
  it('another pattern takes it only after the pointer rests on it 250 ms; each move on it starts the wait again', () => {
    h.over(1); h.over(2); vi.advanceTimersByTime(CP_SWITCH_MS - 1); expect(h.hot).toBe(1);
    h.over(2); vi.advanceTimersByTime(CP_SWITCH_MS - 1); expect(h.hot).toBe(1);
    vi.advanceTimersByTime(1); expect(h.hot).toBe(2); expect(seen).toEqual([1, 2]);
  });
  it('crossing another pattern and coming back keeps the first', () => {
    h.over(1); h.over(2); vi.advanceTimersByTime(100); h.over(1); vi.advanceTimersByTime(1000); expect(seen).toEqual([1]);
  });
  it('off a pattern it stays while the pointer moves, and 220 ms after it rests', () => {
    h.over(1); h.over(null); vi.advanceTimersByTime(200); h.over(null); vi.advanceTimersByTime(CP_LEAVE_MS - 1); expect(h.hot).toBe(1);
    vi.advanceTimersByTime(1); expect(h.hot).toBe(null); expect(seen).toEqual([1, null]);
  });
  it('crossing another pattern on the way to the empty chart does not hand it the hover', () => {
    h.over(1); h.over(2); vi.advanceTimersByTime(100); h.over(null); vi.advanceTimersByTime(CP_LEAVE_MS - 1); expect(h.hot).toBe(1);
    vi.advanceTimersByTime(CP_SWITCH_MS); expect(seen).toEqual([1, null]);
  });
  it('on the Hide button it stays as long as the pointer does; leaving the button is leaving the pattern', () => {
    h.over(1); h.over(null); vi.advanceTimersByTime(150); h.onButton(); vi.advanceTimersByTime(5000); expect(h.hot).toBe(1);
    h.away(); vi.advanceTimersByTime(CP_LEAVE_MS); expect(h.hot).toBe(null);
  });
  it('dropped at once (a pattern hidden), with no timer left behind', () => {
    h.over(1); h.over(2); h.drop(); expect(h.hot).toBe(null); vi.advanceTimersByTime(1000); expect(seen).toEqual([1, null]);
  });
});
