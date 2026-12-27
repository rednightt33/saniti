// EXEC-FEATURE-ADD-17DEC FA1-FA5 (the user 2026-12-17; UD408 "FA1 permanen", UD409 "FA4 benar", UD410 "FA5 setuju", UD411,
// UD412 "Pakai B4"): the Loaders box and Broker Inventory · Price Chart on the price chart, run through the Terminal's own
// Flow definitions (app/flowIndicators.ts) on made-up broker rows, and the pure rules of data/brokerAgg.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { INV_VIEW_INPUTS, LOADER_COLORS, hlHint, initFlowIndicators, loadersHint } from '../../src/app/flowIndicators';
import { INV_PALETTE } from '../../src/data/brokerColors';
import { BADGE_WHITE, SPLIT_INK, badgeInk, contrast, luminance, netGroup, netGroups, netShown, splitEntries, splitName, splitShade } from '../../src/data/brokerAgg';
import { computeFlow, flowRows, loadersTable, type FlowContext } from '../../src/calc/flow';
import REG from '../../src/data/flowRegistry.json';

/* ---- made-up market: 40 sessions, 6 brokers, both investor types; AA's Foreign clients buy and its Domestic clients
   sell, BB sells on both sides, CC buys a little, DD only sells (no buy at all), EE and FF trade evenly ---- */
const N = 40, DATES = Array.from({ length:N }, (_, k) => { const d = new Date(Date.UTC(2026, 0, 5 + k + 2 * Math.floor(k / 5))); return d.toISOString().slice(0, 10) });
const CLOSE = DATES.map((_, k) => 1000 + 5 * k);
const ROWS = DATES.flatMap((d, k) => {
  // each row scaled by a day factor (a market whose figures move from day to day), its sign kept
  const r = (b: string, i: string, bl0: number, sl0: number) => { const f = 1 + ((k * 7 + b.charCodeAt(0) + i.length) % 5) * 0.1, bl = Math.round(bl0 * f), sl = Math.round(sl0 * f);
    return { d, b, i, m:'Regular', bl, sl, bv:bl * 100 * CLOSE[k], sv:sl * 100 * CLOSE[k], bf:2 + (k % 4), sf:3 + (k % 3) } };
  return [r('AA', 'Foreign', 900, 100), r('AA', 'Domestic', 100, 300), r('BB', 'Foreign', 50, 400), r('BB', 'Domestic', 60, 500),
    r('CC', 'Foreign', 120, 100), r('CC', 'Domestic', 80, 60), r('DD', 'Domestic', 0, 350), r('EE', 'Foreign', 200, 200), r('FF', 'Domestic', 150, 150),
    r('GG', 'Foreign', 10, 0)];
});
const at = new Map(DATES.map((d, k) => [d, k]));
const RS = flowRows(ROWS, N, d => at.get(d) ?? -1);

const invHL = new Set<string>();
const ctx: any = {
  M:{ intraday:null, tf:'D', volume:DATES.map(() => ({ value:1 })), index:false, broker:{ dates:DATES }, mode:'live' },
  dates:DATES, closes:CLOSE, idxByTime:new Map(DATES.map((d, k) => [d, k])),
  chart:{ timeScale:() => ({ getVisibleLogicalRange:() => ({ from:0, to:N - 1 }), subscribeVisibleLogicalRangeChange() {} }) },
  flowRows:RS, brokerEnd:N - 1, SYMBOL:'TST', invHL, BOARDS:[], INVESTORS:[],
  brokerShared:{ ready:() => true, autoPick:() => [], invSel:new Set(['BB']), pick() {} },
};
const G = globalThis as any;
let DEFS: any[] = [];
const def = (id: string) => DEFS.find(d => d.id === id);
const defaultsOf = (d: any) => Object.fromEntries(d.inputs.filter((f: any) => f.kind !== 'fixed' && f.kind !== 'button').map((f: any) => [f.key, f.def]));
const lastOf = (a: any[]) => { for (let i = a.length - 1; i >= 0; i--) if (a[i] !== null && a[i] !== undefined) return a[i]; return null };
const FC: FlowContext = { rows:RS, dates:DATES, close:CLOSE, volume:DATES.map(() => 1), insider:[], classification:{} };

beforeAll(() => {
  /* app/viewFollow.ts followPointer listens on the document and the window; nothing else of the page is touched */
  G.document ??= { addEventListener() {} }; G.window ??= { addEventListener() {} };
  DEFS = initFlowIndicators(ctx);
});
afterAll(() => { invHL.clear() });

describe('FA2: Loaders draws a cost line for every row it lists, the sellers too', () => {
  const P = (over: any) => ({ ...defaultsOf(def('FL51')), lines:true, start:DATES[0], end:DATES[N - 1], ...over });
  it('Show Sellers: each seller that bought in the period has its line (before: none, flowIndicators.ts:395 load = j < nl)', () => {
    const p = P({ side:'sell', top:'3' }), raw = def('FL51').compute(p), T = loadersTable(FC, p);
    expect(T.nl).toBe(0); expect(T.rows.map(r => r.b)).toEqual(['BB', 'DD']);          // the period's two net sellers
    expect(raw._labels).toEqual(['BB', 'DD']);
    const drawn = raw._labels.map((_: string, j: number) => (raw[`b${j + 1}`] || []).filter((v: any) => v !== null).length);
    expect(drawn).toEqual([N, 0]);                                                      // BB bought too: its line; DD never bought
    // the box gives each seller its line's colour (LOADER_COLORS by place), the same the line is drawn in
    const html = def('FL51').box(raw, p);
    T.rows.forEach((r, j) => { expect(html).toContain(`data-hl="${r.b}"`); expect(html).toContain(`<span class="ldb-b" style="--c:${LOADER_COLORS[j]}">${r.b}</span>`) });
    const outs = def('FL51').outsOf(p).filter((o: any) => /^b\d+$/.test(o.k));
    expect(outs.length).toBeGreaterThanOrEqual(raw._labels.length);
    expect(outs.every((o: any) => !o.hidden)).toBe(true);
  });
  it('its legend is its title alone where the lines have values (the box lists them, as FL52\'s), and says why where none has', () => {
    const p = P({ side:'both', top:'3' }), raw = def('FL51').compute(p);
    expect(def('FL51').note(N - 1, raw, p)).toBe('');
    const q = P({ side:'sell', top:'3', start:DATES[0], end:DATES[N - 1] }), sellers = def('FL51').compute(q);
    expect(def('FL51').note(N - 1, sellers, q)).toBe('');                              // BB's cost line has a value
  });
  it('a seller that bought nothing has no cost, so no line and "—" in its row (DD), never a 0 line', () => {
    const p = P({ side:'sell', top:'5' }), raw = def('FL51').compute(p), j = raw._labels.indexOf('DD');
    expect(j).toBeGreaterThanOrEqual(0);
    expect((raw[`b${j + 1}`] || []).every((v: any) => v === null)).toBe(true);
  });
  it('Show Both: the loaders\' lines first, then the sellers\', each its own colour (Top 10: 15 lines, 15 colours)', () => {
    const p = P({ side:'both', top:'3' }), raw = def('FL51').compute(p), T = loadersTable(FC, p);
    expect(raw._labels).toEqual(T.rows.map(r => r.b));
    expect(raw._labels.length).toBe((T.nl ?? 0) + (T.ns ?? 0));
    expect(new Set(LOADER_COLORS).size).toBe(15);
    expect(LOADER_COLORS.some(c => INV_PALETTE.includes(c))).toBe(false);
    expect(def('FL51').outsOf(P({ side:'both', top:'10' })).filter((o: any) => /^b\d+$/.test(o.k)).length).toBeGreaterThanOrEqual(15);
  });
  it('the other indicators with a Buy / Sell / Both choice draw their Sell output (the same mechanism nowhere else)', () => {
    const sided = (REG as any).indicators.filter((r: any) => r.id !== 'FL51' && r.params.some((q: any) => q.key === 'side'));
    expect(sided.map((r: any) => r.id)).toEqual(['FL01', 'FL02', 'FL03', 'FL04', 'FL05', 'FL08', 'FL13', 'FL32', 'FL33']);
    for (const r of sided) {
      const d = def(r.id), opts = r.params.find((q: any) => q.key === 'side').options.map((o: any) => o[0]);
      for (const side of opts.filter((o: string) => o !== 'buy')) {
        const p = { ...defaultsOf(d), side, window:1, baseline:20, recent:5 }, outs = d.outsOf(p).filter((o: any) => o.vis && !o.hidden && o.role === 'numeric_line').map((o: any) => o.k);
        const raw = d.compute(p), drawn = outs.filter((k: string) => (raw[k] || []).some((v: any) => v !== null && Number.isFinite(v)));
        // a Sell (or Both) choice draws a line of its side: 'sell', or the one value line of a one-output indicator (FL08)
        expect(drawn.length, `${r.id} ${side}`).toBeGreaterThan(0);
        if (r.outputs.includes('sell')) expect(drawn, `${r.id} ${side}`).toContain('sell');
      }
    }
  });
});

describe('FA3: a box row highlights its line, Ctrl+click adds, Esc clears; the hint in both boxes', () => {
  it('Loaders rows carry their broker (data-hl), the code is not the add button, the + adds to Broker Inventory', () => {
    const p = { ...defaultsOf(def('FL51')), lines:true, start:DATES[0], end:DATES[N - 1] }, raw = def('FL51').compute(p);
    invHL.clear(); invHL.add(raw._labels[0]);
    const html = def('FL51').box(raw, p);
    expect(html).toContain(`<tr data-hl="${raw._labels[0]}" class="ldb-load ldb-hl"`);
    expect((html.match(/ldb-dim/g) || []).length).toBe(raw._labels.length - 1);
    expect(html).not.toMatch(/<button[^>]*class="ldb-b/);
    expect(html).toMatch(/class="ldb-add in" data-broker="BB"/);              // BB is in Broker Inventory: its check mark
    expect(html).toContain(loadersHint('lines'));                             // UD658: its own line, how a group is made after the same clicks
    invHL.clear();
  });
  it('Broker Inventory and Loaders highlight lines (def.hl), with the same set (ctx.invHL)', () => {
    expect(['FL23', 'FL51', 'FL52'].every(id => def(id).hl)).toBe(true);
    expect(DEFS.filter(d => d.hl).map(d => d.id).sort()).toEqual(['FL23', 'FL51', 'FL52']);
  });
  it('the hint: the user\'s words, each phrase whole; Split adds what solid and dashed are', () => {
    const t = (h: string) => h.replace(/<[^>]+>/g, '');
    expect(t(hlHint(false))).toBe('Click a broker to highlight its line · Ctrl+click adds · Esc clears');
    expect(t(hlHint(true))).toBe('Click a broker to highlight its line · Ctrl+click adds · Esc clearsSolid line = Foreign clients · dashed = Domestic clients');
    expect(hlHint(true)).toContain('<br>');
  });
});

describe('FA1: the legend\'s pick icon sets the indicator from a period picked on the chart (UD408, kept)', () => {
  it('Loaders: the period, Buyers, Top 5, every investor type, cost lines on; Broker Inventory: from the first day, its end kept (EXEC-REFINE-23DEC D19: "Lines until End of pick")', () => {
    expect(def('FL51').pickPeriod('2026-01-05', '2026-02-27')).toEqual({ start:'2026-01-05', end:'2026-02-27', side:'load', top:'5', investors:['Foreign', 'Domestic'], lines:true });
    expect(def('FL52').pickPeriod('2026-01-05', '2026-02-27')).toEqual({ start:'2026-01-05', end:'2026-02-27' });
    expect(DEFS.filter(d => d.pickPeriod).map(d => d.id).sort()).toEqual(['FL51', 'FL52']);
    // EXEC-REFINE-23DEC D19: Alt+B gives its period to the ones that shade it (Ind.periodPicked); UD658: Loaders too, the period alone
    expect(DEFS.filter(d => d.pickPeriod && d.pickSpan).map(d => d.id).sort()).toEqual(['FL51', 'FL52']);
    expect(def('FL51').spanParams('2026-01-05', '2026-02-27')).toEqual({ start:'2026-01-05', end:'2026-02-27' });
    expect(DEFS.filter(d => d.pickPeriod).every(d => typeof d.pickLabel === 'string' && d.pickLabel.length <= 40)).toBe(true);
    // the settings it writes are the registry's own options
    const fl51 = (REG as any).indicators.find((r: any) => r.id === 'FL51');
    expect(fl51.params.find((q: any) => q.key === 'side').options.map((o: any) => o[0])).toContain('load');
    expect(fl51.params.find((q: any) => q.key === 'top').options.map((o: any) => o[0])).toContain('5');
  });
});

describe('FA4 and FA5: Broker Inventory · Price Chart\'s Net accum, Net dist and Split Dom / Foreign', () => {
  const P = (over: any) => ({ ...defaultsOf(def('FL52')), brokers:['AA', 'BB', 'CC', 'DD', 'GG'], start:DATES[0], ...over });
  /** the same list as Auto-pick added it (UD658 item 6: the two boxes choose among these) */
  const A = (over: any) => ({ ...P(over), brokers:defaultsOf(def('FL52')).brokers, brokers_auto:{ t:'TST', add:['AA', 'BB', 'CC', 'DD', 'GG'], off:[] }, ...over });
  it('UD658 item 6: the user\'s own brokers show whatever the two boxes say, Auto-pick\'s follow them', () => {
    const both = { accum:false, dist:false };
    expect(def('FL52').compute(P(both))._labels).toEqual(['AA', 'BB', 'CC', 'DD', 'GG']);
    expect(def('FL52').compute(P({ accum:false }))._labels).toContain('AA');              // AA's net is above 0
    expect(def('FL52').compute(A({ ...both, brokers:['AA'], brokers_auto:{ t:'TST', add:['BB', 'CC'], off:[] } }))._labels).toEqual(['AA']);
    expect(def('FL52').compute(A({ accum:false, brokers:['CC'], brokers_auto:{ t:'TST', add:['AA', 'BB'], off:[] } }))._labels).toEqual(['CC', 'BB']);
    // split by client: both lines of an own broker
    expect(def('FL52').compute(P({ ...both, split:true, brokers:['AA'] }))._labels).toEqual(['AA:F', 'AA:D']);
  });
  it('the three are FL52\'s own display inputs, on, on and off by default; not registry parameters', () => {
    expect(INV_VIEW_INPUTS.map(f => [f.key, f.def])).toEqual([['accum', true], ['dist', true], ['split', false]]);
    expect(def('FL52').inputs.filter((f: any) => ['accum', 'dist', 'split'].includes(f.key)).length).toBe(3);
    expect(DEFS.filter(d => d.inputs.some((f: any) => f.key === 'split')).map(d => d.id)).toEqual(['FL52']);
    expect((REG as any).indicators.find((r: any) => r.id === 'FL52').params.some((q: any) => ['accum', 'dist', 'split'].includes(q.key))).toBe(false);
  });
  it('Net accum off hides the brokers whose net is above 0, Net dist off those below 0, in the lines and the box', () => {
    const all = def('FL52').compute(A({})), nets = Object.fromEntries(all._labels.map((b: string, j: number) => [b, lastOf(all[`b${j + 1}`])]));
    expect(nets.AA).toBeGreaterThan(0); expect(nets.BB).toBeLessThan(0); expect(nets.DD).toBeLessThan(0);
    const dist = def('FL52').compute(A({ accum:false })), acc = def('FL52').compute(A({ dist:false }));
    expect(dist._labels.every((b: string) => nets[b] < 0)).toBe(true);
    expect(acc._labels.every((b: string) => nets[b] > 0)).toBe(true);
    expect(dist._labels.length + acc._labels.length).toBe(all._labels.length);
    expect(dist._hiddenN).toBe(acc._labels.length);
    expect(dist._hold).toEqual(['AA', 'BB', 'CC', 'DD', 'GG']);                // the hidden keep their colours
    const html = def('FL52').box(dist, A({ accum:false }));
    expect(html).not.toContain('>Net accum ·'); expect(html).toContain(`>Net dist · ${dist._labels.length}<`);
    expect(html).toMatch(/<input type="checkbox" data-param="accum">Net accum/);
    const none = def('FL52').compute(A({ accum:false, dist:false }));
    expect(none._labels).toEqual([]);
    expect(def('FL52').box(none, A({ accum:false, dist:false }))).toContain('Net accum and Net dist are both off');
  });
  it('the box groups Net accum then Net dist, each from its largest net', () => {
    const raw = def('FL52').compute(P({})), html = def('FL52').box(raw, P({}));
    const order = [...html.matchAll(/<tr (?:data-hl="([^"]+)"|class="ldb-grp"[^>]*><td colspan="4">([^<]+))/g)].map(m => m[1] ?? m[2]);
    const rows: { b: string; net: number | null }[] = raw._labels.map((b: string, j: number) => ({ b, net:lastOf(raw[`b${j + 1}`]) }));
    const groups = netGroups(rows);
    expect(order.filter(x => !x.includes('·'))).toEqual(groups.flatMap(g => g.rows.map(r => r.b)));
    expect(order.filter(x => x.includes('·'))).toEqual(groups.map(g => `${{ accum:'Net accum', dist:'Net dist', flat:'Flat' }[g.group]} · ${g.rows.length}`));
  });
  it('Split Dom / Foreign: each broker its Foreign and its Domestic line, FL23\'s formula on each type; F + D = the broker', () => {
    const one = def('FL52').compute(P({})), two = def('FL52').compute(P({ split:true }));
    expect(two._labels).toEqual(['AA:F', 'AA:D', 'BB:F', 'BB:D', 'CC:F', 'CC:D', 'DD:F', 'DD:D', 'GG:F', 'GG:D']);
    expect(two._from).toEqual(['AA', 'AA', 'BB', 'BB', 'CC', 'CC', 'DD', 'DD', 'GG', 'GG']);
    expect(two._side).toEqual(['F', 'D', 'F', 'D', 'F', 'D', 'F', 'D', 'F', 'D']);
    expect(two._names.slice(0, 2)).toEqual(['AA·F', 'AA·D']);
    const line = (raw: any, e: string) => raw[`b${raw._labels.indexOf(e) + 1}`] as (number | null)[];
    for (const b of ['AA', 'BB', 'CC']) line(one, b).forEach((v, t) => { if (v !== null) expect(line(two, `${b}:F`)[t]! + line(two, `${b}:D`)[t]!).toBeCloseTo(v, 6) });
    const direct = computeFlow('FL23', FC, { brokers:['AA:D'], start:DATES[0], view:'cum', total:false, unit:'lot' }) as any;
    expect(line(two, 'AA:D')).toEqual(direct['AA:D']);
    // split lines group by their own net: AA's Foreign clients accumulate, its Domestic clients distribute
    expect(lastOf(line(two, 'AA:F'))).toBeGreaterThan(0); expect(lastOf(line(two, 'AA:D'))).toBeLessThan(0);
    const dist = def('FL52').compute(A({ split:true, accum:false }));                  // of the brokers Auto-pick added (UD658 item 6)
    expect(dist._labels).toContain('AA:D'); expect(dist._labels).not.toContain('AA:F');
    expect(def('FL52').outsOf(P({ split:true })).filter((o: any) => /^b\d+$/.test(o.k)).length).toBe(20);
    expect(def('FL52').outsOf(P({})).filter((o: any) => /^b\d+$/.test(o.k)).length).toBe(10);
    // the box: a row per line, its side after the code, its Keep and × on its broker; the hint says solid and dashed
    const html = def('FL52').box(two, P({ split:true }));
    expect(html).toMatch(/data-hl="AA:D"[^>]*>.*?<span class="ldb-b is-dom" style="--c:#[0-9a-f]{6}">AA<small class="ldb-side">·D<\/small>/s);
    expect((html.match(/data-rmb="AA"/g) || []).length).toBe(2);
    expect(html).toContain('Solid line = Foreign clients');
  });
  it('C20, UD412 B4: a Domestic line in its broker\'s lighter shade, the Foreign one in the broker\'s colour', () => {
    const two = def('FL52').compute(P({ split:true })), F = def('FL52').lineColor(two, 0), D = def('FL52').lineColor(two, 1);
    expect(D).toBe(splitShade(F)); expect(D).not.toBe(F);
    expect(def('FL52').lineColor(def('FL52').compute(P({})), 0)).toBe(F);    // AA keeps its colour whether split or not
  });
  it('the legend says nothing where the lines have values, and why when every line is hidden', () => {
    const p = P({}), raw = def('FL52').compute(p);
    expect(def('FL52').note(N - 1, raw, p)).toBe('');
    const q = A({ accum:false, dist:false });
    expect(def('FL52').note(N - 1, def('FL52').compute(q), q)).toBe('Net accum and Net dist are both off');
  });
  it('the title names the split and a single group', () => {
    expect(def('FL52').title(P({ split:true }))).toContain('Foreign / Domestic');
    expect(def('FL52').title(P({ dist:false }))).toContain('Net accum only');
    expect(def('FL52').title(P({}))).not.toMatch(/Foreign \/ Domestic|only/);
  });
});

describe('data/brokerAgg.ts: the split and group rules', () => {
  it('splitEntries: a broker of both types two lines, Foreign first; a typed entry its own type; off: the list as it is', () => {
    const both = ['Foreign', 'Domestic'];
    expect(splitEntries(['AK', 'BK:FD', 'CC:F', 'DD:D', '@inst:FD'], both, true).map(l => l.entry)).toEqual(['AK:F', 'AK:D', 'BK:F', 'BK:D', 'CC:F', 'DD:D', '@inst:F', '@inst:D']);
    expect(splitEntries(['AK'], ['Foreign'], true)).toEqual([{ entry:'AK:F', from:'AK', side:'F' }]);
    expect(splitEntries(['AK'], ['Domestic'], true)).toEqual([{ entry:'AK:D', from:'AK', side:'D' }]);
    expect(splitEntries(['AK', 'BK:F'], both, false)).toEqual([{ entry:'AK', from:'AK', side:null }, { entry:'BK:F', from:'BK:F', side:null }]);
    expect(splitEntries(['a b'], both, true)).toEqual([{ entry:'a b', from:'a b', side:null }]);
  });
  it('splitName: "AK·F", "AK·D"; a line of every client its words', () => {
    expect(splitName({ entry:'AK:F', from:'AK', side:'F' })).toBe('AK·F');
    expect(splitName({ entry:'AK:D', from:'AK:FD', side:'D' })).toBe('AK·D');
    expect(splitName({ entry:'AK', from:'AK', side:null })).toBe('AK');
    expect(splitName({ entry:'AK:F', from:'AK:F', side:null })).toBe('AK F');
  });
  it('splitShade: lighter than its colour, dark text on it at 4.5:1 or more, never another palette colour (every colour)', () => {
    for (const c of INV_PALETTE) {
      const s = splitShade(c);
      expect(luminance(s)).toBeGreaterThan(luminance(c));
      expect(contrast(s, SPLIT_INK), c).toBeGreaterThanOrEqual(4.5);
      for (const o of INV_PALETTE) expect(s).not.toBe(o);
    }
    expect(new Set(INV_PALETTE.map(c => splitShade(c))).size).toBe(INV_PALETTE.length);
    expect(contrast('#ffffff', '#000000')).toBeCloseTo(21, 5);
  });
  it('netGroup, netShown, netGroups: above 0 accum, below 0 dist, 0 or none flat (shown only with both on)', () => {
    expect([5, -5, 0, null, NaN].map(v => netGroup(v as any))).toEqual(['accum', 'dist', 'flat', 'flat', 'flat']);
    expect(netShown('accum', true, false)).toBe(true); expect(netShown('dist', true, false)).toBe(false);
    expect(netShown('flat', true, true)).toBe(true); expect(netShown('flat', true, false)).toBe(false);
    const g = netGroups([{ net:2 }, { net:-9 }, { net:0 }, { net:7 }, { net:-1 }]);
    expect(g.map(x => [x.group, x.rows.map(r => r.net)])).toEqual([['accum', [7, 2]], ['dist', [-9, -1]], ['flat', [0]]]);
    expect(netGroups([])).toEqual([]);
  });
});

/* UD427 A (the user 2026-12-17, the table of UD421-UD432): a line's end badge (C20) has dark text on a light fill and white
   on a dark one, whichever reads the higher contrast; one rule (data/brokerAgg.ts badgeInk) for every place a C20 badge is
   drawn. Before, a Foreign or Both badge always had white text: 2.03:1 on #f5a623. */
describe('UD427 A: a C20 badge\'s text, white or the ink by contrast', () => {
  /* the one palette colour where neither reads 4.5:1 (white 4.12, the ink 4.35): asked of the user (FOLLOW-T report, Open);
     the badge takes the better of the two. A colour listed here that reads 4.5:1 fails, so the list goes with a new palette */
  const BELOW: Record<string, number> = { '#d6409f':4.35 };
  const best = (c: string) => Math.max(contrast(c, BADGE_WHITE), contrast(c, SPLIT_INK));
  it('every palette colour (Broker Inventory and Loaders): the text of the higher contrast, 4.5:1 or more but the one asked', () => {
    for (const c of [...INV_PALETTE, ...LOADER_COLORS]) {
      const ink = badgeInk(c), got = contrast(c, ink);
      expect(got, c).toBeCloseTo(best(c), 9);
      if (BELOW[c] !== undefined) { expect(got, c).toBeLessThan(4.5); expect(+got.toFixed(2), c).toBe(BELOW[c]) }
      else expect(got, c).toBeGreaterThanOrEqual(4.5);
    }
    expect(Object.keys(BELOW).every(c => INV_PALETTE.includes(c) || LOADER_COLORS.includes(c))).toBe(true);
  });
  it('the light colours take the ink (the amber #f5a623 at 8.85:1, not white at 2.03:1), the dark ones white', () => {
    expect(badgeInk('#f5a623')).toBe(SPLIT_INK);
    expect(contrast('#f5a623', badgeInk('#f5a623'))).toBeGreaterThan(8.8);
    expect(['#12a594', '#0891b2', '#ca8a04', '#65a30d'].map(badgeInk)).toEqual([SPLIT_INK, SPLIT_INK, SPLIT_INK, SPLIT_INK]);
    expect(['#0070f3', '#7928ca', '#e11d48', '#57534e', '#1e3a8a', '#171717', '#000'].map(badgeInk)).toEqual(Array(7).fill(BADGE_WHITE));
    expect(['#ffffff', '#fff', '#FFF6E0'].map(badgeInk)).toEqual([SPLIT_INK, SPLIT_INK, SPLIT_INK]);
  });
  it('a Domestic badge (its lighter shade, any palette colour and any other colours on the chart) keeps the ink at 4.5:1 or more', () => {
    for (const c of [...INV_PALETTE, ...LOADER_COLORS]) for (const others of [[], INV_PALETTE, LOADER_COLORS]) {
      const s = splitShade(c, others);
      expect(badgeInk(s), `${c} ${s}`).toBe(SPLIT_INK);
      expect(contrast(s, SPLIT_INK), `${c} ${s}`).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('a fill that is not a hex colour keeps white, as before', () => {
    expect(['rgba(0,0,0,.3)', '', 'red', '#12345', '#ggg'].map(badgeInk)).toEqual(Array(5).fill(BADGE_WHITE));
  });
  it('one rule for every C20 badge: the price chart\'s axis badges and line tags and the Broker inventory window read badgeInk, no white of their own', () => {
    const src = import.meta.glob(['../../src/app/indicators.ts', '../../src/app/invWindow.ts'], { query:'?raw', import:'default', eager:true }) as Record<string, string>;
    const ind = Object.entries(src).find(([f]) => f.endsWith('/indicators.ts'))![1], win = Object.entries(src).find(([f]) => f.endsWith('/invWindow.ts'))![1];
    const from = ind.indexOf('class EndLabels'), endLabels = ind.slice(from, ind.indexOf('\n}\n', from));   // the whole class, however long
    expect(endLabels.match(/badgeInk\(/g)?.length).toBe(2);                     // updateAllViews (the axis) and draw (the tags)
    expect(endLabels).not.toMatch(/ink:\s*pt\.o\.dom/);                       // the side no longer picks the text
    const ends = win.slice(win.indexOf('the end badges (C20)'), win.indexOf('the end badges (C20)') + 2500);
    /* ERRORS M890: as an inline style; a fill attribute loses to the window's `.iw-svg text{fill:...}` rule
       (styles/invWindow.css), so no text of the window's svgs may carry one */
    expect(ends).toMatch(/<text[^`]*style="fill:\$\{badgeInk\(stroke\(e\.l\)\)\}"/);
    expect(win).not.toMatch(/<(text|tspan)\b[^>`]*\sfill="/);
    expect(ends).not.toMatch(/fill="\$\{[^}]*'#fff'/);
  });
});
