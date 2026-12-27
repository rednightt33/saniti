// EXEC-CHART-PATTERNS CP82 (the user 2026-12-18; mockup v1 verification/pattern_scan/mockup_i68_drawing_v1.html, "Pakai
// rekomendasi"): I68's painter (app/cpDraw.ts) on a recording canvas, for the 36 SYNTHETIC instances the mockup drew
// (tests/calc/cp_instances.ts), in the mockup card's own frame (560 x 300, the plot 8 px from the left, 62 px price axis,
// 12 px above, 22 px below; the bars of the card's window, the price range over the bars and the target with 20 % below and
// 34 % above). The chart's coordinate answers whole bars only, as lightweight-charts 5.2 does.
import { describe, expect, it } from 'vitest';
import { INSTANCES, cardStart, instance, walk } from './cp_instances';
import { CP_DOT, CP_LABEL, cpAxis, cpHit, cpPaint } from '../../src/app/cpDraw';
import { DRAWINGS } from '../../src/calc/indicators';
import '../../src/calc/edgeIndicators';      // I61-I68 in the same tables

const FAMCOL: Record<string, string> = { flag: '#e8890c', continuation: '#7928ca', sideways: '#a16207', triangle: '#2962ff', reversal: '#0e8f7e', cup: '#c026d3' };
const famOf = (t: string) => /flag|pennant/.test(t) ? 'flag' : /continuation/.test(t) ? 'continuation' : /resistance|support/.test(t) ? 'sideways'
  : /triangle|rectangle|wedge/.test(t) ? 'triangle' : /double|triple|head/.test(t) ? 'reversal' : 'cup';
const W = 560, H = 300, L = 8, R = 62, T = 12, Bm = 22, PW = W - L - R, PH = H - T - Bm, CHAR = 7;

/** a canvas that records every fill, stroke and text with the state it was drawn in */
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
/** the card's frame of a type (mockup v1's `draw`: the window's bars, the price range) and a chart that answers whole bars */
function frame(type: string) {
  const { drawing, drawn, B } = instance(type), A = cardStart(type), last = B.C.length - 1, n = last - A + 1, slots = n + 9;
  let lo = Infinity, hi = -Infinity; for(let i = A; i <= last; i++) { lo = Math.min(lo, B.L[i]); hi = Math.max(hi, B.H[i]) }
  const tgt = drawn.target.v1; lo = Math.min(lo, tgt); hi = Math.max(hi, tgt); const rg = hi - lo; lo -= rg * 0.2; hi += rg * 0.34;
  const X = (i: number) => L + (i - A + 0.5) / slots * PW, Y = (p: number) => T + (hi - p) / (hi - lo) * PH;
  const ts = { logicalToCoordinate: (i: number) => Number.isInteger(i) ? X(i) : 0, coordinateToLogical: (x: number) => (x - L) / PW * slots + A - 0.5 };
  return { X, Y, ts, drawing, drawn, B, A, last };
}
/** the instance alone painted (the walk's other patterns of its type left out), unless a drawing is given */
function paint(type: string, o: { hot?: number | null; sel?: number | null; sels?: Set<number>; locked?: Set<number>; on?: Record<string, boolean>; drawing?: any; fr?: any; op?: number } = {}) {
  const fr = o.fr ?? frame(type), d = o.drawing ?? { ...fr.drawing, patterns: [fr.drawn] }, { c, ops } = recorder();
  const prim: any = { d: { patterns: { ...(o.op === undefined ? {} : { op: o.op }), list: d.patterns, high: d.high, off: 0, conv: (v: number) => v, on: { area: true, lines: true, names: true, points: true, levels: true, ...(o.on || {}) } } },
    chart: { timeScale: () => fr.ts }, series: { priceToCoordinate: (v: number) => fr.Y(v) }, sel: o.sel ?? null, sels: o.sels, lockedG: o.locked, hot: o.hot ?? null, hits: [] };
  for(const layer of ['bg', 'mid', 'top'] as const) cpPaint(prim, c, W, H, layer);
  return { ops, prim, fr };
}
/** a label's box from its rounded rectangle (moveTo x + r, y; arcTo x + w, y, x + w, y + h, r) */
const boxes = (ops: any[]) => ops.filter(q => q.op === 'fill' && q.path[1]?.[0] === 'A').map(q => { const [, x1, y0, , y1, r] = q.path[1]; return { x0: q.path[0][1] - r, y0, x1, y1, r, color: q.fillStyle } });
const texts = (ops: any[]) => ops.filter(q => q.op === 'text');
const areas = (ops: any[]) => ops.filter(q => q.op === 'fill' && String(q.fillStyle).startsWith('rgba('));
const TYPES = Object.keys(INSTANCES);
const ops0 = (ops: any[]) => ops;
/* CP89, CP90 (1): the measured moves (continuation waves, tight flags): lines only, the target a leg to its level */
const MEAS = (t: string) => /^continuation_|_tight_flag$/.test(t);

describe('CP82: I68\'s painter, every type', () => {
  it('the 36 instances scanned', () => { for(const t of TYPES) expect(instance(t).drawn, t).toBeTruthy() }, 120000);
  it('ERRORS M1412: the Style tab\'s Opacity dims every fill, stroke and word by the same share, and 100 % is the drawing as it was', () => {
    for(const t of TYPES.slice(0, 12)) {
      const one = paint(t).ops, dim = paint(t, { op: 0.4 }).ops, full = paint(t, { op: 1 }).ops; expect(full).toEqual(one);
      const al = (ops: any[]) => ops.filter(q => typeof q.globalAlpha === 'number').map(q => q.globalAlpha);
      expect(al(dim).length).toBe(al(one).length); expect(al(one).length).toBeGreaterThan(3);
      al(dim).forEach((a, k) => expect(a, `${t} ${k}`).toBeCloseTo(0.4 * al(one)[k], 9));
    }
  }, 120000);
  it('no breakout dot, no invalidation; the words: the name without an arrow, the points, "Target" without its price', () => {
    for(const t of TYPES) {
      const { ops } = paint(t), { drawn } = instance(t), words = texts(ops).map(q => q.t);
      expect(ops.filter(q => q.op === 'arc'), t).toEqual([]);
      expect(words.filter(w => /Invalidation/.test(w)), t).toEqual([]);
      expect(words, t).toContain(drawn.name); expect(words.join('|'), t).not.toMatch(/[▲▼]/);
      expect(words.filter(w => /^Target/.test(w)), t).toEqual(['Target']);
      expect(words.sort(), t).toEqual([drawn.name, ...drawn.pts.map((q: any) => q.label), 'Target'].sort());
    }
  });
  it('every label 26 px tall, corners of 4 px, 13 px semibold text 10 px in, white on the family\'s colour', () => {
    for(const t of TYPES) {
      const { ops } = paint(t), bs = boxes(ops), ws = texts(ops), col = FAMCOL[famOf(t)];
      expect(bs.length, t).toBe(ws.length);
      for(const b of bs) { expect(b.y1 - b.y0, t).toBeCloseTo(CP_LABEL.h, 9); expect(b.r, t).toBe(4); expect(b.color, t).toBe(col) }
      for(const [k, q] of ws.entries()) {
        expect(q.font, t).toBe('600 13px Inter, system-ui, sans-serif'); expect(q.fillStyle, t).toBe('#ffffff');
        expect(q.x, t).toBeCloseTo(bs[k].x0 + 10, 9); expect(q.y, t).toBeCloseTo(bs[k].y0 + 13.5, 9); expect(bs[k].x1 - bs[k].x0, t).toBeCloseTo(Math.ceil(q.t.length * CHAR) + 20, 9);
      }
    }
  });
  it('the lines in the family\'s colour, 2 px: solid where the price drew them, round dots [2, 4] where projected; the area in the same colour', () => {
    for(const t of TYPES) {
      const { ops } = paint(t), col = FAMCOL[famOf(t)], n = parseInt(col.slice(1), 16), strokes = ops.filter(q => q.op === 'stroke');
      expect(strokes.length, t).toBeGreaterThan(2);
      for(const q of strokes) {
        expect(q.strokeStyle, t).toBe(col); expect(q.lineCap, t).toBe('round');
        if(q.dash.length) { expect(q.dash, t).toEqual(CP_DOT); expect(q.lineWidth, t).toBe(2) }
        else expect([2, 1.6], t).toContain(q.lineWidth);
      }
      if(MEAS(t)) { expect(areas(ops), t).toEqual([]); continue }   // a measured move has no area (CP89)
      const [area, ...more] = areas(ops); expect(more, t).toEqual([]);
      expect(area.fillStyle, t).toBe(`rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},0.14)`);
      /* a vertex between two bars (an apex, a lead-in's crossing) is placed between them, never at the chart's left edge */
      for(const [, x] of area.path.filter((p: any[]) => p[0] !== 'Z')) expect(x, t).toBeGreaterThan(L);
    }
  });
  it('a measured move\'s target: a dotted leg from the breakout point to its level at the leg\'s end, the label ending 4 px before it with its tail there (CP89)', () => {
    for(const t of TYPES.filter(MEAS)) {
      const { ops, fr } = paint(t), { drawn } = instance(t), up = drawn.dir === 1, x = fr.X(drawn.target.i), x1 = fr.X(drawn.target.i1), yb = fr.Y(drawn.target.v0), yt = fr.Y(drawn.target.v1);
      expect(x1 - x, t).toBeGreaterThan(0);
      const leg = ops.find(q => q.op === 'stroke' && q.path.length === 2 && q.path[0][1] === x && q.path[1][1] === x1);
      expect(leg, t).toBeTruthy(); expect(leg.dash, t).toEqual(CP_DOT);
      expect(leg.path, t).toEqual([['M', x, yb], ['L', x1, yt]]);
      expect(ops.some(q => q.op === 'stroke' && q.path.some((p: any[]) => p[1] === x + 28)), `${t}: no 28 px run`).toBe(false);
      const lab = texts(ops).findIndex(q => q.t === 'Target'), b = boxes(ops)[lab];
      expect([b.x1, b.y0], t).toEqual([x1 - 4, up ? yt - 31 : yt + 5]);
      const tail = ops.find(q => q.op === 'fill' && q.path.length === 4 && q.path[1][0] === 'L' && q.path[1][1] === x1);
      expect(tail.path, t).toEqual([['M', x1 - 15, up ? yt - 5 : yt + 5], ['L', x1, yt], ['L', x1 - 5, up ? yt - 5 : yt + 5], ['Z']]);
    }
  });
  it('the target: dotted from the breakout point to its level, 28 px to the right, the label ending 4 px before with its tail at the end', () => {
    for(const t of TYPES.filter(t => !MEAS(t))) {
      const { ops, fr } = paint(t), { drawn } = instance(t), up = drawn.dir === 1, x = fr.X(drawn.target.i), yb = fr.Y(drawn.target.v0), yt = fr.Y(drawn.target.v1);
      const path = ops.find(q => q.op === 'stroke' && q.path.length === 3 && q.path[2][1] === x + 28);
      expect(path, t).toBeTruthy(); expect(path.dash, t).toEqual(CP_DOT);
      expect(path.path, t).toEqual([['M', x, yb], ['L', x, yt], ['L', x + 28, yt]]);
      const lab = texts(ops).findIndex(q => q.t === 'Target'), b = boxes(ops)[lab];
      expect([b.x1, b.y0], t).toEqual([x + 24, up ? yt - 31 : yt + 5]);
      const tail = ops.find(q => q.op === 'fill' && q.path.length === 4 && q.path[1][0] === 'L' && q.path[1][1] === x + 28);
      expect(tail.path, t).toEqual([['M', x + 13, up ? yt - 5 : yt + 5], ['L', x + 28, yt], ['L', x + 23, up ? yt - 5 : yt + 5], ['Z']]);
    }
  });
  it('the points\' names under a low and over a high; the name above the pattern\'s first point, clear of the candles and lines under it, never above the chart, a step up where a point\'s name is', () => {
    let clamped = 0, stepped = 0, moved = 0, crowded = 0;
    const over = (a: any, b: any) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > -3 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > -3;
    for(const t of TYPES) {
      const { ops, fr } = paint(t), { drawn, B } = instance(t), ws = texts(ops), bs = boxes(ops);
      /* each point's name centred 22 px under its low (over its high), as the mockup places it; where a point's name placed
         before is there, beside it (CHART_INTERACTIONS C10: labels never over each other) */
      for(const q of drawn.pts) { const i = ws.findIndex(w => w.t === q.label), c = bs[i], y = fr.Y(q.v), cy = q.below ? y + 22 : y - 22, cx = fr.X(q.i), hw = (c.x1 - c.x0) / 2;
        if(Math.abs((c.y0 + c.y1) / 2 - cy) < 1e-6 && Math.abs((c.x0 + c.x1) / 2 - cx) < 1e-6) continue;
        moved++; expect(bs.slice(0, i).some(o => over(o, { x0: cx - hw, y0: cy - 13, x1: cx + hw, y1: cy + 13 })), `${t} ${q.label}: moved from a free place`).toBe(true);
        expect(q.below ? c.y0 > y : c.y1 < y, `${t} ${q.label}: still on its side`).toBe(true) }
      const k = ws.findIndex(q => q.t === drawn.name), b = bs[k];
      /* above its first point, kept whole inside the plot (CP83: the mockup's triple bottom ran 6 px past the left edge) */
      expect(b.x0, t).toBeCloseTo(Math.max(2, Math.min(fr.X(drawn.nameAt), W - 4 - (b.x1 - b.x0))), 9);
      expect(b.y0, t).toBeGreaterThanOrEqual(3);
      /* the highest of the candles under it (the lines and points are under those or the label's own check) */
      const j0 = Math.floor(fr.ts.coordinateToLogical(b.x0)), j1 = Math.ceil(fr.ts.coordinateToLogical(b.x1));
      let top = Infinity; for(let j = Math.max(0, j0); j <= Math.min(B.H.length - 1, j1); j++) top = Math.min(top, fr.Y(B.H[j]));
      if(b.y0 <= 3) { clamped++; continue }
      expect(b.y1, `${t}: the name over the candles under it`).toBeLessThanOrEqual(top - 9 + 1e-9);
      const pref = { ...b, y0: b.y0, y1: b.y1 }, low = { ...b, y0: b.y0 + 30, y1: b.y1 + 30 };
      if(bs.some((o, m) => m !== k && over(o, low)) && b.y1 < top - 9 - 1e-6) stepped++;   // stepped up from a point's name
      /* over no other label; where none of its places (its own, 30 and 60 px higher, inside the chart) is free it keeps its
         own, over the points' names, as the mockup draws it (C10 would leave it out; the Terminal's taller chart rarely needs it) */
      if(bs.some((o, m) => m !== k && over(o, pref))) {
        crowded++;
        for(const y of [b.y0 - 30, b.y0 - 60]) if(y >= 3) expect(bs.some((o, m) => m !== k && over(o, { ...b, y0: y, y1: y + 26 })), `${t}: a free place left at ${y}`).toBe(true);
      }
    }
    expect(clamped).toBeLessThan(TYPES.length / 2); expect(stepped).toBeGreaterThan(0); expect(moved).toBeLessThanOrEqual(2); expect(crowded).toBeLessThanOrEqual(2);
  });
});

describe('CP82: the Style switches and an ended pattern', () => {
  it('each layer switch takes away its part only: the area, the lines, the names, the points\' names, the target', () => {
    const t = 'double_bottom', all = paint(t).ops, { drawn } = instance(t), words = (ops: any[]) => texts(ops).map(q => q.t).sort();
    const no = (k: string) => paint(t, { on: { [k]: false } }).ops;
    expect(areas(no('area')).length).toBe(0); expect(areas(all).length).toBe(1);
    expect(no('lines').filter(q => q.op === 'stroke').length).toBe(1);                            // the target's path alone
    expect(words(no('names'))).toEqual(words(all).filter(w => w !== drawn.name));
    expect(words(no('points'))).toEqual(words(all).filter(w => !/^Bottom/.test(w)));
    const lv = no('levels'); expect(words(lv)).toEqual(words(all).filter(w => w !== 'Target'));
    expect(lv.filter(q => q.op === 'stroke').length).toBe(all.filter(q => q.op === 'stroke').length - 1);
  });
  /* CP92 B (the user 2026-12-20: "B — Tengah-tengah"): its target thin and grey with no label (before: none, CP83) */
  it('an ended pattern: faded with no label until it is selected (CP93 B: the pointer lifts nothing), then its name with its stage; its target thin and grey unselected', () => {
    const B = walk(92, 284), d: any = DRAWINGS.chart_patterns(B as any, { hidden_types: TYPES.filter(t => t !== 'double_bottom') });
    const db = d.patterns.find((x: any) => x.breakout?.i === 243);
    expect(db.closed).toBe(true); expect(db.stage).toBe('Target reached');
    const fr = { ...frame('double_bottom') }, quiet = paint('double_bottom', { drawing: d, fr }), lit = paint('double_bottom', { drawing: d, fr, sel: db.g });
    expect(texts(paint('double_bottom', { drawing: d, fr, hot: db.g }).ops).length).toBe(0);         // the pointer alone: no label
    expect(texts(quiet.ops).length).toBe(0);
    const faint = (q: any) => q.op === 'stroke' && q.strokeStyle === '#a3a3a3' && q.lineWidth === 1.2 && JSON.stringify(q.dash) === '[2,3]';
    expect(quiet.ops.filter(q => q.op === 'stroke' && !faint(q)).every(q => q.globalAlpha === 0.5)).toBe(true);
    expect(texts(lit.ops).map(q => q.t).filter(t => t !== 'Target').sort()).toEqual(['Bottom 1', 'Bottom 2', 'Potential Double Bottom · target reached']);
    const run = quiet.ops.filter(q => q.op === 'stroke' && q.path.length === 3 && q.path[2][1] - q.path[1][1] === 28);
    expect(run.length).toBe(1); expect(faint(run[0])).toBe(true);                         // the target: thin and grey
    expect(texts(quiet.ops).some(q => /^Target/.test(q.t))).toBe(false);                   // no label
    expect(texts(lit.ops).map(q => q.t)).toContain('Target');                              // selected: its target full, labelled (CP88)
  });
  it('the pointer finds a pattern on its area, its zigzag or one of its lines (the dotted breakout leg too)', () => {
    const { prim, fr } = paint('double_bottom'), { drawn } = instance('double_bottom');
    const leg = drawn.lines.find((l: any) => l.role === 'breakout_leg'), mx = (fr.X(leg.i0) + fr.X(leg.i1)) / 2, my = (fr.Y(leg.v0) + fr.Y(leg.v1)) / 2;
    expect(cpHit(prim, mx, my + 4)).toBe(drawn.g);
    expect(cpHit(prim, 2, 2)).toBe(null);
  });
  it('a measured move (lines only) is found near its pole and its breakout line, and inside its box (CP89, CP92)', () => {
    for(const t of TYPES.filter(MEAS)) {
      const { prim, fr } = paint(t), { drawn } = instance(t), pole = drawn.lines.find((l: any) => l.role === 'pole'), line = drawn.lines.find((l: any) => l.dash);
      const mid = (l: any) => [(fr.X(l.i0) + fr.X(l.i1)) / 2, (fr.Y(l.v0) + fr.Y(l.v1)) / 2];
      expect(cpHit(prim, mid(pole)[0], mid(pole)[1] + 3), t).toBe(drawn.g);
      expect(cpHit(prim, mid(line)[0], mid(line)[1] - 3), t).toBe(drawn.g);
      const h = prim.hits.find((q: any) => q.g === drawn.g); expect(h.poly, t).toEqual([]);
      /* CP92 (the user 2026-12-20: "simply just hover ke area"): between the pole's start and the breakout line's end, far from
         both strokes, its box finds it; outside the box nothing does */
      const cx = (fr.X(pole.i0) + fr.X(line.i1)) / 2, cy = (fr.Y(pole.v0) + fr.Y(line.v1)) / 2;
      expect(cpHit(prim, cx, cy), t).toBe(drawn.g);
      expect(cpHit(prim, h.zone[2] + 20, h.zone[3] + 20), t).toBe(null);
    }
  });
});

describe('several living targets at one level (check round 2026-12-26): no label on another, none under the chart\'s notes', () => {
  for(const [name, dy] of [['in the plot', 0], ['above the plot', 400]] as const) it(`five of them, ${name}`, () => {
    const fr0 = frame('double_bottom'), five = [0, 1, 2, 3, 4].map(k => ({ ...fr0.drawn, g: 100 + k, key: `k${k}` })), at = fr0.Y(fr0.drawn.target.v1), note = [0, 0, W, 20];
    const fr = { ...fr0, Y: (p: number) => fr0.Y(p) - (dy ? at + dy * 0.1 : at - 24) };       // the target just under the note, or past the top edge
    const { c } = recorder(), prim: any = { d: { patterns: { list: five, high: fr0.drawing.high, off: 0, conv: (v: number) => v, on: { area: true, lines: true, names: false, points: false, levels: true } } },
      chart: { timeScale: () => fr.ts }, series: { priceToCoordinate: fr.Y }, sel: null, hot: null, hits: [], avoid: [note] };
    for(const layer of ['bg', 'mid', 'top'] as const) cpPaint(prim, c, W, H, layer);
    const bs = [...prim.targets, ...prim.edges].map((x: any) => x[1]) as number[][]; expect(bs.length).toBe(5);
    const over = (a: number[], b: number[]) => Math.min(a[2], b[2]) > Math.max(a[0], b[0]) && Math.min(a[3], b[3]) > Math.max(a[1], b[1]);
    bs.forEach((b, i) => { expect(over(b, note), `label ${i} under the note`).toBe(false); expect(b[1]).toBeGreaterThanOrEqual(2); expect(b[3]).toBeLessThanOrEqual(H - 2);
      bs.slice(i + 1).forEach((o, k) => expect(over(b, o), `${i} on ${i + 1 + k}`).toBe(false)) });
  });
});

describe('CP83: the name stays whole inside the plot', () => {
  it('a name with how the pattern ended, its first point near either edge, slides in rather than being cut', () => {
    for(const t of ['double_bottom', 'bullish_flag', 'rising_wedge']) {
      const fr = frame(t), name = fr.drawn.name + ' · not broken out';
      for(const at of [fr.last + 4, fr.A - 6]) {
        const { ops } = paint(t, { fr, drawing: { ...fr.drawing, patterns: [{ ...fr.drawn, suffix: ' · not broken out', nameAt: at }] } });
        const txt = texts(ops).find(q => q.t === name), b = boxes(ops).find(q => txt && q.x0 <= txt.x && txt.x <= q.x1);
        expect(txt, `${t} at ${at}`).toBeTruthy();
        expect(b!.x0, `${t} at ${at}`).toBeGreaterThanOrEqual(0); expect(b!.x1, `${t} at ${at}`).toBeLessThanOrEqual(W);
      }
    }
  });
});

/* ERRORS M1013 (the user 2026-12-20, a screenshot scrolled back past the patterns: three names stuck at the plot's right edge, "ada
   label yang stick terus, ini harusnya tidak terjadi"): a pattern wholly outside the view keeps no name inside the plot */
import { cpSpan } from '../../src/app/cpDraw';
describe('ERRORS M1013: a pattern wholly outside the view leaves no name in the plot', () => {
  it('wholly right or left of the view (within the labels\' room), its name is not drawn inside the plot; in view it still slides in', () => {
    for(const t of ['continuation_down', 'double_bottom', 'bullish_flag', 'rising_wedge']) {
      const fr = frame(t), sp = cpSpan({ ...fr.drawn, _span: undefined }), name = fr.drawn.name;
      for(const side of ['right', 'left'] as const) {
        const d = side === 'right' ? W + 40 - fr.X(sp[0]) : -40 - fr.X(sp[1]), X = (i: number) => fr.X(i) + d;
        const f2 = { ...fr, X, ts: { logicalToCoordinate: (i: number) => Number.isInteger(i) ? X(i) : 0, coordinateToLogical: (x: number) => fr.ts.coordinateToLogical(x - d) } };
        const { ops } = paint(t, { fr: f2, drawing: { ...fr.drawing, patterns: [{ ...fr.drawn }] } });
        const txt = texts(ops).find(q => q.t === name);
        if(txt) expect(side === 'right' ? txt.x >= W : txt.x + name.length * CHAR <= 0, `${t} ${side}: the name at ${txt.x}`).toBe(true);
      }
    }
  });
});

describe('the user 2026-12-19: a selected pattern mutes the others; one under the pointer only fades them (CP80)', () => {
  /* two patterns on the same bars: the instance and a copy of it (another g), so the copy's ops can be told by colour */
  const two = (t: string) => { const fr = frame(t), other = { ...fr.drawn, g: fr.drawn.g + 100, color: '#e91e63', name: 'Potential Other' };
    return { fr, drawing: { ...fr.drawing, patterns: [fr.drawn, other] }, other } };
  it('selected: the other pattern is grey, its area faint, no label, no target; the selected one keeps its colour, its labels and its target', () => {
    for (const t of ['double_bottom', 'bullish_flag', 'symmetrical_triangle_down']) {
      const { fr, drawing, other } = two(t), { ops } = paint(t, { fr, drawing, sel: fr.drawn.g });
      expect(areas(ops).some(q => q.fillStyle === 'rgba(163,163,163,0.05)'), t).toBe(true);
      expect(areas(ops).some(q => String(q.fillStyle).startsWith('rgba(233,30,99')), t).toBe(false);          // no area of its colour left
      expect(ops.filter(q => q.op === 'stroke' && q.strokeStyle === '#e91e63'), t).toEqual([]);                // no line of its colour
      const grey = ops.filter(q => q.op === 'stroke' && q.strokeStyle === '#a3a3a3');
      expect(grey.length, t).toBeGreaterThan(0); expect(grey.every(q => q.globalAlpha === 0.35 && q.dash.length === 0 || q.dash.length > 0), t).toBe(true);
      expect(texts(ops).map(q => q.t), t).not.toContain(other.name);
      expect(texts(ops).map(q => q.t), t).toContain(fr.drawn.name);
      /* one target only: the selected pattern's (its vertical dotted run) */
      expect(ops.filter(q => q.op === 'stroke' && q.strokeStyle === '#a3a3a3' && q.dash.length > 0 && q.path.length >= 3), t).toEqual([]);
    }
  });
  /* CP93 B (the user 2026-12-20: "B"): the pointer shows the card only; the drawing is the same as with no pointer */
  it('under the pointer only: nothing changes in the drawing (the card is the hover\'s, CP93 B)', () => {
    const { fr, drawing } = two('double_bottom'), still = paint('double_bottom', { fr, drawing }), hov = paint('double_bottom', { fr, drawing, hot: fr.drawn.g });
    const sig = (ops: any[]) => JSON.stringify(ops.map(q => [q.op, q.t ?? '', q.fillStyle, q.strokeStyle, q.globalAlpha]));
    expect(sig(hov.ops)).toBe(sig(still.ops));
    expect(ops0(hov.ops).some(q => q.op === 'stroke' && q.strokeStyle === '#a3a3a3')).toBe(false);
  });
});

describe('CP88 B (the user 2026-12-19: "Pakai opsi B"): a selected pattern draws a target, also when it ended', () => {
  const words = (ops: any[]) => texts(ops).map(q => q.t);
  it('ended after its breakout: no target unless selected; selected: its own "Target"', () => {
    for (const t of ['double_bottom', 'bullish_flag', 'falling_wedge']) {
      const fr = frame(t), ended = { ...fr.drawn, closed: true }, drawing = { ...fr.drawing, patterns: [ended] };
      expect(words(paint(t, { fr, drawing }).ops), t).not.toContain('Target');
      const sel = words(paint(t, { fr, drawing, sel: ended.g }).ops);
      expect(sel.some(w => w === 'Target' || w === 'Target ↑' || w === 'Target ↓'), t).toBe(true);
    }
  });
  it('CP253 (2): a living pattern\'s target before its breakout reads "Target if broken", after it "Target", as Pattern Scan words them', () => {
    for(const t of ['double_bottom', 'bullish_flag', 'continuation_down']) {
      const fr = frame(t), at = (p: any) => words(paint(t, { fr, drawing: { ...fr.drawing, patterns: [p] } }).ops).filter(w => /^Target/.test(w));
      expect(at(fr.drawn), t).toEqual(['Target']); expect(at({ ...fr.drawn, breakout: null }), t).toEqual(['Target if broken']);
    }
  });
  it('never broken out: no target unless selected; selected: the target it would have had, "Target if broken"', () => {
    for (const t of ['double_bottom', 'symmetrical_triangle_down']) {
      const fr = frame(t), nb = { ...fr.drawn, closed: true, target: null, ifTarget: fr.drawn.target, suffix: ' · not broken out' }, drawing = { ...fr.drawing, patterns: [nb] };
      expect(words(paint(t, { fr, drawing }).ops).filter(w => /Target/.test(w)), t).toEqual([]);
      const w = words(paint(t, { fr, drawing, sel: nb.g }).ops).filter(x => /Target/.test(x));
      expect(w.length, t).toBe(1); expect(w[0], t).toMatch(/^Target if broken( [↑↓])?$/);
      /* its dotted run is drawn too */
      expect(paint(t, { fr, drawing, sel: nb.g }).ops.some(q => q.op === 'stroke' && q.dash.length > 0 && q.path.length >= 2 && q.strokeStyle === fr.drawn.color), t).toBe(true);
    }
  });
  it('the axis: with a pattern selected only its target widens it, its would-be one too; with none selected an ended pattern\'s target widens nothing', () => {
    const fr = frame('double_bottom'), d = fr.drawing, inRange = d.high[fr.last] as number;   // targets inside the candles' range: always taken
    const A = { ...fr.drawn, g: 1, target: { ...fr.drawn.target, v1: inRange } }, B = { ...fr.drawn, g: 2, closed: true, target: null, ifTarget: { ...fr.drawn.target, v1: inRange } };
    const P = { list: [A, B], off: 0, conv: (v: number) => v, high: d.high, low: d.low, close: d.close, on: { levels: true } };
    const from = fr.A, to = fr.last, none = cpAxis(P, from, to), selB = cpAxis(P, from, to, 2), selA = cpAxis(P, from, to, 1);
    expect(none?.taken ?? [], 'none selected: the active pattern only').not.toContain(2);
    expect(selB?.taken, 'B selected: its would-be target, not A\'s').toEqual([2]);
    expect(none?.taken).toEqual([1]); expect(selA?.taken).toEqual([1]);
    expect(selA?.taken ?? []).not.toContain(2);
  });
});

/* EXEC-CHART-PATTERNS CP92 (the user 2026-12-20; mockup verification/pattern_scan/mockup_i68_select_cp92.html): a pattern found by its
   labels and its box, several selected with Ctrl+click, a click outside or Esc clearing all but the locked ones, Lock kept with the
   chart, an ended pattern's target thin and grey */
import { cpLock, cpLockedOf, cpNextSels } from '../../src/app/cpHide';
import { CP_LOCK_W } from '../../src/app/cpDraw';
describe('CP92: selecting by label and box, several at once, locked', () => {
  it('the selection after a click: outside clears all but the locked; a second click clears; another replaces; Ctrl adds and removes; a locked one stays', () => {
    const S = (...g: number[]) => new Set(g), L = S(9);
    expect([...cpNextSels(S(), L, 3, false)]).toEqual([3]);
    expect([...cpNextSels(S(3), L, 3, false)]).toEqual([]);                  // a second click
    expect([...cpNextSels(S(3), L, 5, false)]).toEqual([5]);                 // another
    expect([...cpNextSels(S(3, 5), L, null, false)]).toEqual([]);            // a click outside every pattern
    expect([...cpNextSels(S(3, 5), L, null, true)]).toEqual([3, 5]);         // Ctrl+click outside: nothing
    expect([...cpNextSels(S(3), L, 5, true)]).toEqual([3, 5]);               // Ctrl+click adds
    expect([...cpNextSels(S(3, 5), L, 3, true)]).toEqual([5]);               // and removes
    expect([...cpNextSels(S(3), L, 9, false)]).toEqual([3]);                 // a locked one: no change
    expect([...cpNextSels(S(3, 5), L, 3, false)]).toEqual([3]);              // a click on one of several keeps that one
  });
  it('the locks kept with the chart: per ticker and timeframe, by key, beside the hidden list', () => {
    let st: any = { cpHidden: { 'AAA|D': [{ k: 'x', n: 'n', c: '#000', t0: null, t1: null }] } };
    st = cpLock(st, 'AAA|D', 'k1', true); st = cpLock(st, 'AAA|D', 'k2', true); st = cpLock(st, 'BBB|1h', 'k1', true);
    expect(cpLockedOf(st, 'AAA|D')).toEqual(['k1', 'k2']); expect(cpLockedOf(st, 'BBB|1h')).toEqual(['k1']); expect(st.cpHidden['AAA|D'].length).toBe(1);
    st = cpLock(st, 'AAA|D', 'k1', false); st = cpLock(st, 'AAA|D', 'k2', false); st = cpLock(st, 'BBB|1h', 'k1', false);
    expect(cpLockedOf(st, 'AAA|D')).toEqual([]); expect(st).not.toHaveProperty('cpLocked');
    expect(cpLockedOf({ cpLocked: { 'AAA|D': 'bad' } }, 'AAA|D')).toEqual([]);
  });
  it('the pointer finds a pattern on its name label (6 px around it) and anywhere in its box; a label first, then a shape, then the smallest box', () => {
    for(const t of ['continuation_down', 'double_bottom', 'bullish_flag']) {
      const { prim } = paint(t), { drawn } = instance(t), nb = prim.names.get(drawn.g), h = prim.hits.find((q: any) => q.g === drawn.g);
      expect(nb, t).toBeTruthy();
      expect(cpHit(prim, (nb[0] + nb[2]) / 2, nb[1] - 4), `${t}: just above its name`).toBe(drawn.g);
      expect(h.zone[1] <= nb[1] && h.zone[2] >= nb[2], `${t}: its box holds its name`).toBe(true);
      expect(cpHit(prim, h.zone[2] - 2, h.zone[3] - 2), `${t}: a corner of its box`).toBe(drawn.g);
    }
    const prim = { hits: [{ g: 1, poly: [], segs: [], labs: [] as number[][], zone: [0, 0, 100, 100] }, { g: 2, poly: [], segs: [], labs: [], zone: [20, 20, 40, 40] }] };
    expect(cpHit(prim, 30, 30)).toBe(2); expect(cpHit(prim, 10, 10)).toBe(1); expect(cpHit(prim, 150, 150)).toBe(null);
    prim.hits[0].labs = [[25, 25, 35, 35]]; expect(cpHit(prim, 30, 30)).toBe(1);
  });
  it('several selected: each keeps its colour, labels and target; the others are muted', () => {
    const fr = frame('double_bottom'), a = fr.drawn, b = { ...fr.drawn, g: a.g + 100, color: '#e91e63', name: 'Potential Other' }, c2 = { ...fr.drawn, g: a.g + 200, color: '#00bcd4', name: 'Potential Third' };
    const { ops } = paint('double_bottom', { fr, drawing: { ...fr.drawing, patterns: [a, b, c2] }, sels: new Set([a.g, b.g]), sel: b.g });
    const words = texts(ops).map(q => q.t);
    expect(words).toContain(a.name); expect(words).toContain('Potential Other'); expect(words).not.toContain('Potential Third');
    expect(ops.some(q => q.op === 'stroke' && q.strokeStyle === '#00bcd4')).toBe(false);     // the third grey
    expect(ops.some(q => q.op === 'stroke' && q.strokeStyle === '#e91e63')).toBe(true);
  });
  it('a locked pattern: its name label wider by the padlock; its axis rule reads the selected set', () => {
    const fr = frame('double_bottom'), g = fr.drawn.g;
    const plain = paint('double_bottom', { fr }).prim.names.get(g), lk = paint('double_bottom', { fr, locked: new Set([g]), sels: new Set([g]) }).prim.names.get(g);
    expect(lk[2] - lk[0]).toBeCloseTo(plain[2] - plain[0] + CP_LOCK_W, 6);
    const P = { ...fr.drawing, list: [fr.drawn], off: 0, conv: (v: number) => v, on: { levels: true } };
    expect(JSON.stringify(cpAxis(P, fr.A, fr.last + 9, new Set([g])))).toBe(JSON.stringify(cpAxis(P, fr.A, fr.last + 9, g)));
  });
});
