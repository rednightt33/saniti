// EXEC-CHART-PATTERNS CP82 (the user 2026-12-18, after two reference pictures: "chart pattern masih kurang yang di terminal,
// tulisan target dll.. bandingkan dengan SS terlampir for every pattern"; mockup v1 verification/pattern_scan/
// mockup_i68_drawing_v1.html with its recommended switches: "Pakai rekomendasi"): what I68's drawing holds for every type,
// on the 32 SYNTHETIC instances the mockup drew (tests/calc/cp_instances.ts) and on seeded walks (made-up prices only).
// The painting of these figures (labels, dots, the target's run) is tests/calc/chart_patterns_paint.test.ts.
import { describe, expect, it } from 'vitest';
import { INSTANCES, MOCKUP, MOCKUP_GONE, cardStart, instance, walk } from './cp_instances';
import { DRAWINGS } from '../../src/calc/indicators';
import '../../src/calc/edgeIndicators';      // I61-I68 in the same tables
import { FLAG_V0, PATTERN_TYPES, scanPatterns } from '../../../chartpatterns/src/index.ts';
import { lowerTfWords } from '../../../shared/lower-tf';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { readFileSync } from 'node:fs';

/* the registry as it is on disk: the test build's import keeps only the released items (shared/release-filter.mjs) */
const REG = JSON.parse(readFileSync(new URL('../../src/data/indRegistry.json', import.meta.url), 'utf8')) as any[];
const GROUPS = REG.find(r => r.key === 'chart_patterns').params.find((p: any) => p.k === 'hidden_types').groups as { label: string; rows: string[][] }[];
/** the agreed colours (mockup v1, make_mockup_i68_drawing.py FAMCOL), one per family of the Patterns list */
const FAMCOL: Record<string, string> = { 'Flag and pennant': '#e8890c', Continuation: '#7928ca', 'Sideways channel': '#a16207',
  'Triangle and rectangle': '#2962ff', Reversal: '#0e8f7e', Cup: '#c026d3' };
const familyOf = (t: string) => GROUPS.find(g => g.rows.flat().includes(t))?.label as string;
const TYPES = Object.keys(INSTANCES);
const lineAt = (l: any, i: number) => l.b.index === l.a.index ? l.a.price : l.a.price + (l.b.price - l.a.price) / (l.b.index - l.a.index) * (i - l.a.index);
const TWO = (t: string) => /flag|pennant|triangle|rectangle|wedge|resistance|support/.test(t) && !/tight/.test(t);
/* CP89, CP90 (1): the measured moves, drawn as their pole, their breakout line and a leg to the target */
const MEAS = (t: string) => /^continuation_|_tight_flag$/.test(t);
const near = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b));

describe('CP82: the instances are mockup v1\'s own', () => {
  it('one per engine type, with the anchors and levels the mockup drew from (the lead-in aside); another instance where the engine no longer shows the mockup\'s', () => {
    expect([...TYPES].sort()).toEqual([...PATTERN_TYPES].sort());
    for(const t of TYPES) {
      const { x, drawn } = instance(t), m = MOCKUP[t], gone = MOCKUP_GONE[t];
      expect(drawn, t).toBeTruthy();
      expect(x.stage, t).toBe('confirmed');
      if(gone) {
        /* another instance than the mockup's (cp_instances.ts MOCKUP_GONE): true only while the engine does not show the
           mockup's; when it shows it again, the type leaves the list and INSTANCES takes the mockup's back */
        const [seed, bars, confirmed] = gone;
        const own = (p: any) => p.anchors.filter((a: any) => a.role !== 'lead_in').map((a: any) => [a.role, a.index, a.price, a.kind]);
        expect(scanPatterns(walk(seed, bars) as any, FLAG_V0).patterns.some(p => p.type === t && p.times.confirmed === confirmed && !p.duplicateOf && JSON.stringify(own(p)) === JSON.stringify(m.anchors)), `${t}: the mockup's instance is shown again`).toBe(false);
        expect(INSTANCES[t], t).not.toEqual(gone);
        continue;
      }
      expect(x.anchors.filter((a: any) => a.role !== 'lead_in').map((a: any) => [a.role, a.index, a.price, a.kind]), t).toEqual(m.anchors);
      expect([x.levels.breakout, x.levels.target, x.levels.invalidation], t).toEqual([m.levels.breakout, m.levels.target, m.levels.invalidation]);
      expect(cardStart(t), `${t}: the card's first bar`).toBe(m.A);
    }
  }, 60000);
});

describe('CP82: one colour per family, the name, no invalidation', () => {
  it('every type in its family\'s colour, the families those of the Patterns list', () => {
    expect(GROUPS.map(g => g.label).sort()).toEqual(Object.keys(FAMCOL).sort());
    for(const t of TYPES) expect(instance(t).drawn.color, t).toBe(FAMCOL[familyOf(t)]);
  });
  it('a colour does not follow the drawing order: every pattern of a busy walk in its family\'s colour, the same with every type ticked', () => {
    for(const seed of [1, 14, 30]) {
      const d: any = DRAWINGS.chart_patterns(walk(seed, 1500) as any, {}), seen = new Set<string>();
      expect(d.patterns.length).toBeGreaterThan(20);
      for(const p of d.patterns) { expect(typesOf(seed, p), `${seed} ${p.name}`).toContain(p.type); seen.add(p.type); expect(p.color, `${seed} ${p.type}`).toBe(FAMCOL[familyOf(p.type)]) }
      expect(seen.size).toBeGreaterThan(8);
    }
  }, 60000);
  it('the name "Potential <Name>" without an arrow; no invalidation drawn, its level kept for the card', () => {
    for(const t of TYPES) {
      const { x, drawn } = instance(t);
      expect(drawn.name, t).toMatch(/^Potential [A-Z]/); expect(drawn.name, t).not.toMatch(/[▲▼]/);
      expect(drawn, t).not.toHaveProperty('inval');
      expect(drawn.info.inval, t).toBe(x.levels.invalidation);
      const { i1, ...target } = drawn.target;
      expect(target, t).toEqual({ i: x.times.confirmed, v0: x.levels.breakout, v1: x.levels.target });
      expect(i1 !== undefined, `${t}: a leg's end only for a measured move`).toBe(MEAS(t));
    }
  });
});
/* CP83: a pattern that ended before its breakout carries no invalidation on its card (the level it never came to) */
const sameInval = (x: any, p: any) => (x.times.confirmed === null && ['failed', 'expired'].includes(x.stage) ? p.info.inval === null : x.levels.invalidation === p.info.inval);
/* the types a drawn pattern of a walk (every type ticked) can be: the engine's patterns with its breakout bar and levels */
const scans = new Map<number, any[]>();
function typesOf(seed: number, p: any): string[] {
  if(!scans.has(seed)) scans.set(seed, scanPatterns(walk(seed, 1500) as any, FLAG_V0).patterns.filter(x => !x.duplicateOf));
  return scans.get(seed)!.filter(x => (x.times.confirmed ?? null) === (p.breakout?.i ?? null) && x.levels.breakout === p.info.breakout && sameInval(x, p)).map(x => x.type);
}

describe('CP82: the lines, solid where the price drew them, dotted where projected, to the breakout bar', () => {
  it('two lines: from their first touches (the box square from its start), to the breakout bar or the apex before it', () => {
    for(const t of TYPES.filter(TWO)) {
      const { x, drawn } = instance(t), bx = x.times.confirmed, own = x.anchors.filter((a: any) => !/^pole_/.test(a.role));
      const up = drawn.lines.find((l: any) => l.role === 'upper'), lw = drawn.lines.find((l: any) => l.role === 'lower');
      const U = x.lines.find((l: any) => l.role === 'upper'), Lo = x.lines.find((l: any) => l.role === 'lower');
      expect([up.dash, lw.dash], t).toEqual([false, false]);
      expect(up.i1, t).toBe(lw.i1);
      if(up.i1 < bx) expect(near(lineAt(U, up.i1), lineAt(Lo, up.i1)), `${t}: the lines meet at the apex`).toBe(true);
      else expect(up.i1, t).toBe(bx);
      const side = /resistance|support/.test(t), start = Math.min(U.a.index, Lo.a.index);
      const ux = side ? start : Math.max(U.a.index, own.find((a: any) => a.kind === 'H').index), lx = side ? start : Math.max(Lo.a.index, own.find((a: any) => a.kind === 'L').index);
      expect([up.i0, lw.i0], t).toEqual([ux, lx]);
      /* the area: between the two lines from the later of those touches, to the same end (CP90 (2), the user 2026-12-19: a
         left edge from one line's first touch to the other's shaded the move into the pattern); a wedge's from each line's
         own touch, its left side the first leg, as before (the user: "Falling Wedge / Rising Wedge ... keep as is") */
      const wedge = /_wedge$/.test(t), fu = wedge ? ux : Math.max(ux, lx), fl = wedge ? lx : fu;
      expect(drawn.fill.map((q: number[]) => q[0]), t).toEqual([fu, up.i1, up.i1, fl]);
      expect(near(drawn.fill[0][1], lineAt(U, fu)) && near(drawn.fill[3][1], lineAt(Lo, fl)), t).toBe(true);
    }
  });
  it('a measured move (continuation waves, tight flags): the pole solid, the breakout line dotted from the pole\'s end to the breakout bar; no correction, no leg from its last point, no area (CP89)', () => {
    const ms = TYPES.filter(MEAS); expect(ms.length).toBe(4);
    for(const t of ms) {
      const { x, drawn } = instance(t), bx = x.times.confirmed, brk = x.levels.breakout, P = x.lines.find((l: any) => l.role === 'pole');
      const pole = drawn.lines.find((l: any) => l.role === 'pole'), line = drawn.lines.find((l: any) => l.dash);
      expect(drawn.lines.length, t).toBe(2);
      expect([pole.dash, pole.i0, pole.i1], t).toEqual([false, P.a.index, P.b.index]);
      expect([line.dash, line.i0, line.i1], t).toEqual([true, P.b.index, bx]); expect(near(line.v1, brk), t).toBe(true);
      expect([drawn.fill, drawn.zig], t).toEqual([[], []]);
      expect(drawn.target.i1, t).toBe(bx + Math.max(3, Math.round(0.5 * (bx - P.b.index))));
    }
  });
  it('a neckline or a rim (reversals, cups): dotted from the first point to the breakout bar, a dotted leg from the last point to the breakout', () => {
    for(const t of TYPES.filter(t => !TWO(t) && !MEAS(t))) {
      const { x, drawn } = instance(t), bx = x.times.confirmed, brk = x.levels.breakout, own = x.anchors.filter((a: any) => a.role !== 'lead_in');
      const line = drawn.lines.find((l: any) => /^(neckline|upper|lower)$/.test(l.role)), leg = drawn.lines.find((l: any) => l.role === 'breakout_leg'), last = own[own.length - 1];
      expect([line.dash, line.i1], t).toEqual([true, bx]); expect(near(line.v1, brk), t).toBe(true);
      expect([leg.dash, leg.i0, leg.v0, leg.i1, leg.v1], t).toEqual([true, last.index, last.price, bx, brk]);
      for(const l of drawn.lines.filter((l: any) => /^(pole|lead_in)$/.test(l.role))) expect(l.dash, `${t} ${l.role}`).toBe(false);
      /* the area: the points closed to the line up to the breakout point */
      expect(drawn.fill.some((q: number[]) => q[0] === bx && near(q[1], brk)), t).toBe(true);
      expect(Math.max(...drawn.fill.map((q: number[]) => q[0])), t).toBe(bx);
    }
  });
  it('every type: no line ends before the breakout bar but the pole, the lead-in, the zigzag\'s and a two-line shape\'s apex', () => {
    for(const t of TYPES) {
      const { x, drawn } = instance(t), bx = x.times.confirmed;
      const ends = drawn.lines.filter((l: any) => !/^(pole|lead_in)$/.test(l.role)).map((l: any) => l.i1);
      expect(Math.max(...ends), t).toBe(TWO(t) ? Math.max(...ends) : bx);
      expect(Math.max(...ends), t).toBeLessThanOrEqual(bx);
      if(!TWO(t)) expect(ends.every((i: number) => i === bx), t).toBe(true);
    }
  });
});

describe('CP82: a reversal\'s lead-in leg (the engine\'s lead_in)', () => {
  it('drawn solid into the first point, the area from where it crosses the neckline, the name above its start', () => {
    let crossed = 0;
    for(const t of ['double_bottom', 'double_top', 'triple_bottom', 'triple_top', 'inverse_head_and_shoulders', 'head_and_shoulders']) {
      const { x, drawn } = instance(t), [lead, first] = x.anchors, neck = x.lines.find((l: any) => l.role === 'neckline');
      expect(lead.role, t).toBe('lead_in');
      const leg = drawn.lines.find((l: any) => l.role === 'lead_in');
      expect([leg.i0, leg.v0, leg.i1, leg.v1, leg.dash], t).toEqual([lead.index, lead.price, first.index, first.price, false]);
      /* where the leg crosses the neckline: the area starts there; a leg that stays on one side of it (it starts beyond the
         neckline's price) leaves the area at the first point, as the mockup does */
      const P = (i: number) => lineAt(neck, i), k = (P(lead.index) - lead.price) / ((first.price - lead.price) - (P(first.index) - P(lead.index)));
      const [cx, cp] = drawn.fill[0];
      if(k > 0 && k < 1) {
        crossed++;
        expect(cx > lead.index && cx < first.index, `${t}: the area starts on the leg (${cx})`).toBe(true);
        expect(near(cp, P(cx)), `${t}: on the neckline`).toBe(true);
        expect(near(cp, lead.price + (first.price - lead.price) * (cx - lead.index) / (first.index - lead.index)), `${t}: on the leg`).toBe(true);
      } else expect([cx, cp], t).toEqual([first.index, first.price]);
      expect(drawn.nameAt, t).toBe(lead.index);
      expect(drawn.zig[0], t).toEqual([first.index, first.price]);
    }
    expect(crossed).toBe(3);   // the double bottom, the triple bottom, the head and shoulders; the other three legs start beyond the neckline (as in the mockup)
  });
  it('the other families\' names stand above their first point: the pole\'s or leg\'s start, a two-line shape\'s earlier first touch, a cup\'s left lip', () => {
    for(const t of TYPES.filter(t => !/double|triple|head/.test(t))) {
      const { x, drawn } = instance(t), first = x.anchors[0];
      if(TWO(t) && !/pole_start/.test(first.role)) expect(drawn.nameAt, t).toBe(Math.min(drawn.lines.find((l: any) => l.role === 'upper').i0, drawn.lines.find((l: any) => l.role === 'lower').i0));
      else expect(drawn.nameAt, t).toBe(first.index);
    }
  });
});

describe('CP253 (3): the mark Lower TF reaches the card, on the patterns the engine marks and no other', () => {
  it('seeded walks: marked as the engine marks them; a sideways channel with its bars, any other without; the words name the pattern', () => {
    let marked = 0, boxes = 0;
    for(const seed of [92, 7, 11, 23]) {
      const B = walk(seed, 1500), d: any = DRAWINGS.chart_patterns(B as any, {}), xs = new Map(scanPatterns(B as any, FLAG_V0).patterns.map(x => [x.id, x]));
      for(const p of d.patterns) { const x: any = xs.get(p.key); expect(p.lowerTf, p.key).toBe(!!x.flags.lowerTimeframe); if(!p.lowerTf) continue; marked++;
        const side = /^(resistance_breakout|support_breakdown)$/.test(p.type); expect(p.boxBars !== null, p.key).toBe(side); if(side) boxes++;
        const w = lowerTfWords(p.name.replace(/^Potential /, ''), p.boxBars); expect(w).toContain('on a lower timeframe'); expect(w).toContain(side ? `box of ${p.boxBars} bars` : p.name.replace(/^Potential /, '').toLowerCase()) }
    }
    expect(marked).toBeGreaterThan(5); expect(boxes).toBeGreaterThan(0);
  });
});

describe('I68: its help names what the engine has (check round 2026-12-26, E3-1: "36 tipe" and "base" stayed after CP217)', () => {
  const said: string[] = [], walkText = (x: any) => { if(typeof x === 'string') said.push(x); else if(x && typeof x === 'object') Object.values(x).forEach(walkText) };
  walkText(REG.find(r => r.key === 'chart_patterns'));
  const names = GROUPS.flatMap(g => [g.label, ...g.rows.flat()]).map(x => x.toLowerCase().replace(/_/g, ' '));
  it('a count of types is the engine\'s', () => {
    const counts = said.flatMap(t => [...t.matchAll(/(\d+) (?:tipe|types)\b/g)].map(m => +m[1]));
    expect(counts.length).toBeGreaterThan(0); expect(new Set(counts)).toEqual(new Set([PATTERN_TYPES.length]));
  });
  it('a list of examples names only types and families the engine has', () => {
    const lists = said.flatMap(t => [...t.matchAll(/\(([^()]+?) (?:and the others|dan lainnya)/g)].map(m => m[1].split(/, | and /)));
    expect(lists.length).toBeGreaterThan(1);
    for(const w of lists.flat()) expect(names.some(n => n.includes(w.toLowerCase())), w).toBe(true);
  });
});

describe('CP82: every pattern of seeded walks (every type ticked)', () => {
  it('each drawn in its family\'s colour, with an area (none for a measured move), no invalidation, its breakout line to its breakout bar', () => {
    const seen = new Set<string>();
    for(const seed of [4, 8, 10, 14, 26, 30]) {
      const B = walk(seed, 1500), d: any = DRAWINGS.chart_patterns(B as any, {}), xs = scanPatterns(B as any, FLAG_V0).patterns.filter(x => !x.duplicateOf);
      expect(d.patterns.length).toBe(xs.length);
      const byStart = [...xs].sort((a, b) => a.times.start - b.times.start || 0);
      d.patterns.forEach((p: any) => {
        const x = byStart.find(q => q.type === p.type && q.levels.breakout === p.info.breakout && sameInval(q, p) && (q.times.confirmed ?? null) === (p.breakout?.i ?? null))!;
        expect(x, `${seed} ${p.name}`).toBeTruthy(); seen.add(x.type);
        expect(p.color, x.type).toBe(FAMCOL[familyOf(x.type)]);
        expect(p).not.toHaveProperty('inval');
        if(MEAS(x.type)) expect(p.fill, x.type).toEqual([]);   // a measured move has no area (CP89)
        else expect(p.fill.length, x.type).toBeGreaterThanOrEqual(3);
        expect(p.fill.flat().every(Number.isFinite), x.type).toBe(true);
        expect(p.lines.every((l: any) => [l.i0, l.v0, l.i1, l.v1].every(Number.isFinite)), x.type).toBe(true);
        if(x.times.confirmed !== null) {
          const ends = p.lines.filter((l: any) => !/^(pole|lead_in)$/.test(l.role)).map((l: any) => l.i1);
          if(!TWO(x.type)) expect(ends.every((i: number) => i === x.times.confirmed), `${seed} ${x.type}`).toBe(true);
          expect(Math.max(...ends), x.type).toBeLessThanOrEqual(x.times.confirmed);
        }
        if(/double|triple|head/.test(x.type)) expect(p.lines.some((l: any) => l.role === 'lead_in' && !l.dash), x.type).toBe(true);
      });
    }
    expect(seen.size).toBeGreaterThanOrEqual(20);
  }, 120000);
});
