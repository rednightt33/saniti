// EXEC-FL-UPDATE F0, F1, F7 (the user 2026-12-15: "kalau kita menambahkan broker, kita tidak bisa menambahkan broker from
// 2 distinct investor type ... misal mau nambah AK - foreign type dan BK - domestic type"; UD267 = A, UD268 = B, UD270):
// a chosen broker list may give each broker its own investor type, or name a group (shared/broker-entries.ts).
// (1) The forms and their rules. (2) A saved list keeps its numbers: every indicator that reads a chosen list gives the
// same output with a legacy list and the typed list the settings dialog turns it into (toTyped), for each Investor type
// row. (3) A mixed list against a direct sum of the broker rows, the market totals of the types it holds (UD268 B), the
// concentration's participants, FL46's two lists, FL23's lines, a group, FL57's chosen list.
import { describe, expect, it } from 'vitest';
import '../../src/lab/index';
import { computeFlow, flowDefaults, flowRows, type FlowContext } from '../../src/calc/flow';
import { entryLabel, isTyped, listOfParams, listProblem, parseEntry, toTyped, typedInvestors, withCode, codesOf } from '../../../shared/broker-entries';
import REG from '../../src/data/flowRegistry.json';

type Row = { d: string; b: string; i: string; m: string; bv: number; sv: number; bl: number; sl: number; bf: number; sf: number };
const DAYS = Array.from({ length:60 }, (_, k) => new Date(Date.UTC(2026, 0, 5 + k)).toISOString().slice(0, 10));
const BRK = ['AA', 'BB', 'CC', 'DD', 'EE', 'FF'];
/* a seeded book: every broker trades on most days, on both investor types and the three boards, prices near 1000 */
function book(): Row[] {
  let s = 12345; const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2 ** 32);
  const out: Row[] = [];
  for (const d of DAYS) for (const b of BRK) for (const i of ['Foreign', 'Domestic']) for (const m of ['Regular', 'Nego', 'Cash']) {
    if (rnd() < (m === 'Regular' ? 0.1 : 0.7)) continue;
    const bl = Math.round(rnd() * 500), sl = Math.round(rnd() * 500), px = 950 + Math.round(rnd() * 100);
    out.push({ d, b, i, m, bl, sl, bv:bl * 100 * px, sv:sl * 100 * (px + 5), bf:1 + Math.round(rnd() * 40), sf:1 + Math.round(rnd() * 40) });
  }
  return out;
}
const ROWS = book();
const at = new Map(DAYS.map((d, k) => [d, k]));
const CLS = { AA:'Institutional-heavy', CC:'Institutional-heavy', BB:'Retail-heavy', DD:'Retail-heavy', EE:'Mixed' };
const C: FlowContext = { rows:flowRows(ROWS, DAYS.length, d => at.get(d) ?? -1), dates:DAYS, close:DAYS.map((_, k) => 1000 + k), volume:DAYS.map(() => 1e6),
  insider:[], classification:CLS };
const run = (id: string, p: Record<string, unknown>) => computeFlow(id, C, { ...flowDefaults(id), ...p });
const values = (o: Record<string, (number | null)[]>) => Object.keys(o).sort().map(k => o[k]);

describe('the forms (shared/broker-entries.ts)', () => {
  it('reads a legacy code, a typed broker and a group; refuses the rest', () => {
    expect(parseEntry('AK')).toEqual({ code:'AK', type:null });
    expect(parseEntry('AK:F')).toEqual({ code:'AK', type:'F' });
    expect(parseEntry('BK:FD')).toEqual({ code:'BK', type:'FD' });
    expect(parseEntry('@inst:D')).toEqual({ group:'inst', type:'D' });
    for (const bad of ['AK:X', '@inst', '@other:F', 'A K', '', 3]) expect(parseEntry(bad), String(bad)).toBeNull();
    expect(isTyped(['AK', 'BK'])).toBe(false); expect(isTyped(['AK', 'BK:D'])).toBe(true); expect(isTyped(['@retail:F'])).toBe(true);
    expect(typedInvestors(['AK:F', 'BK:F'])).toEqual(['Foreign']); expect(typedInvestors(['AK:F', 'BK:D'])).toEqual(['Foreign', 'Domestic']);
    expect(typedInvestors(['AK', 'BK'])).toBeNull();
    expect(entryLabel('AK:F')).toBe('AK F'); expect(entryLabel('BK:FD')).toBe('BK F+D'); expect(entryLabel('@inst:D')).toBe('Institutional-heavy D');
    expect(codesOf(['AK:F', 'BK', '@inst:D'])).toEqual(['AK', 'BK']);
    expect(withCode('AK:F', '\u0000')).toBe('\u0000:F'); expect(parseEntry('\u0000:F')).toEqual({ code:'\u0000', type:'F' });
  });
  it('a list names each broker or group once, and never brokers with groups; the refusal says the rule and an example', () => {
    expect(listProblem(['AK:F', 'BK:D'])).toBeNull(); expect(listProblem(['@inst:F', '@retail:D'])).toBeNull(); expect(listProblem(['AK', 'BK'])).toBeNull();
    expect(listProblem(['AK:F', 'AK:D'])).toMatch(/twice.*right: \["AK:FD"\]/);
    expect(listProblem(['@inst:F', 'AK:D'])).toMatch(/both brokers and groups.*right:/);
    expect(listProblem(['ak:F'])).toMatch(/capital letters.*right:/);
    expect(listProblem(['AK:X'])).toMatch(/not a broker.*right:/);
  });
  it('a legacy list becomes the typed list of the same meaning (the Investor type row as each broker\'s type)', () => {
    expect(toTyped(['AK', 'BK'], ['Foreign'])).toEqual(['AK:F', 'BK:F']);
    expect(toTyped(['AK'], ['Domestic'])).toEqual(['AK:D']);
    expect(toTyped(['AK'], ['Foreign', 'Domestic'])).toEqual(['AK:FD']);
    expect(toTyped(['AK:F'], ['Domestic'])).toEqual(['AK:F']);                 // typed already: as it is
    expect(toTyped('auto_c', ['Foreign'])).toBe('auto_c'); expect(toTyped([], ['Foreign'])).toEqual([]);
  });
});

/* the lists an indicator reads, by its registry: a Selected scope's list, FL46's two, FL23's and FL52's list, FL57's chosen */
const REGS = (REG as any).indicators as { id: string; params: { key: string; kind: string; options?: unknown[] }[] }[];
const scoped = REGS.filter(r => r.params.some(p => p.key.endsWith('scope') && (p.options as [string, string][] | undefined)?.some(o => o[0] === 'selected')));
describe('a saved list keeps its numbers (legacy list = its typed form), every indicator', () => {
  it('covers the 30 indicators with a Selected scope', () => {
    expect(scoped.map(r => r.id)).toEqual(['FL01', 'FL02', 'FL03', 'FL04', 'FL05', 'FL06', 'FL07', 'FL08', 'FL09', 'FL10', 'FL11', 'FL12', 'FL13', 'FL14',
      'FL17', 'FL18', 'FL19', 'FL20', 'FL21', 'FL26', 'FL33', 'FL36', 'FL37', 'FL38', 'FL39', 'FL41', 'FL43', 'FL44', 'FL45', 'FL46']);
  });
  for (const inv of [['Foreign'], ['Domestic'], ['Foreign', 'Domestic']]) for (const r of scoped) {
    it(`${r.id} with the Investor type ${inv.join('+')}`, () => {
      // the percentiles (FL08, FL09, FL21, FL37) read 10 sessions before, the book has 60
      const pre = r.id === 'FL46' ? ['num_', 'den_'] : [''], legacy: Record<string, unknown> = { baseline:10 }, typed: Record<string, unknown> = { baseline:10 };
      for (const x of pre) {
        legacy[x + 'scope'] = 'selected'; legacy[x + 'brokers'] = ['AA', 'CC', 'EE']; legacy[x + 'investors'] = inv;
        typed[x + 'scope'] = 'selected'; typed[x + 'brokers'] = toTyped(['AA', 'CC', 'EE'], inv); typed[x + 'investors'] = ['Foreign', 'Domestic'];
      }
      for (const extra of [{}, { side:'both' }, { window:5 }, { denom:'filter' }]) {
        const a = run(r.id, { ...legacy, ...extra }), b = run(r.id, { ...typed, ...extra });
        expect(b, JSON.stringify(extra)).toEqual(a);
        // FL09 is a 0/1 flag (it may be 0 on every day of this book): a value is enough
        expect(Object.values(a).some(s => s.some(v => v !== null && (r.id === 'FL09' || v !== 0))), `${r.id} draws something`).toBe(true);
      }
    });
  }
  for (const id of ['FL23', 'FL52']) it(`${id}: a typed list draws the legacy list's lines`, () => {
    for (const inv of [['Foreign'], ['Domestic'], ['Foreign', 'Domestic']]) {
      const a = run(id, { brokers:['AA', 'BB'], investors:inv, start:DAYS[3] }), b = run(id, { brokers:toTyped(['AA', 'BB'], inv), investors:['Domestic'], start:DAYS[3] });
      expect(values(b)).toEqual(values(a));
      expect(Object.keys(b).filter(k => k !== 'total').sort()).toEqual(toTyped(['AA', 'BB'], inv) as string[]);
    }
  });
  it('FL57 (lab): its chosen list typed draws the legacy list\'s bubbles', () => {
    for (const inv of [['Foreign'], ['Domestic']]) {
      expect(run('FL57', { group:'list', list:toTyped(['AA', 'DD'], inv), investors:['Foreign', 'Domestic'], rule:'none' }))
        .toEqual(run('FL57', { group:'list', list:['AA', 'DD'], investors:inv, rule:'none' }));
    }
  });
});

/* direct sums of the rows, for the new cases */
const sum = (pick: (r: Row) => boolean, col: keyof Row, a: number, t: number) =>
  ROWS.filter(r => pick(r) && at.get(r.d)! >= a && at.get(r.d)! <= t).reduce((s, r) => s + (r[col] as number), 0);
const reg = (r: Row) => r.m === 'Regular';
const AA_F = (r: Row) => reg(r) && r.b === 'AA' && r.i === 'Foreign', BB_D = (r: Row) => reg(r) && r.b === 'BB' && r.i === 'Domestic';
const both = (r: Row) => AA_F(r) || BB_D(r);
describe('a mixed list (AA Foreign + BB Domestic) against the rows', () => {
  const list = ['AA:F', 'BB:D'], T = 40;
  it('FL03 share of buy lots: the members\' own trades over the whole Regular market (both types, UD268 B)', () => {
    const v = run('FL03', { scope:'selected', brokers:list, boards:['Regular'], side:'buy', window:1 }).buy[T]!;
    expect(v).toBeCloseTo(100 * sum(both, 'bl', T, T) / sum(reg, 'bl', T, T), 9);
  });
  it('FL03 with an all-Foreign typed list divides by the Foreign market (UD268 B), whatever the Investor type row says', () => {
    const v = run('FL03', { scope:'selected', brokers:['AA:F', 'BB:F'], investors:['Domestic'], boards:['Regular'], side:'buy', window:1 }).buy[T]!;
    const mem = (r: Row) => reg(r) && r.i === 'Foreign' && (r.b === 'AA' || r.b === 'BB');
    expect(v).toBeCloseTo(100 * sum(mem, 'bl', T, T) / sum(r => reg(r) && r.i === 'Foreign', 'bl', T, T), 9);
  });
  it('FL17 rolling buy VWAP of the members, 20 sessions', () => {
    const v = run('FL17', { scope:'selected', brokers:list, boards:['Regular'], window:20 }).value[T]!;
    expect(v).toBeCloseTo(sum(both, 'bv', T - 19, T) / (100 * sum(both, 'bl', T - 19, T)), 9);
  });
  it('FL01 lots per buy transaction of the members', () => {
    const v = run('FL01', { scope:'selected', brokers:list, boards:['Regular'], side:'buy', window:3 }).buy[T]!;
    expect(v).toBeCloseTo(sum(both, 'bl', T - 2, T) / sum(both, 'bf', T - 2, T), 9);
  });
  it('FL13 concentration: each member one participant, its share of the whole side', () => {
    const v = run('FL13', { scope:'selected', brokers:list, boards:['Regular'], side:'buy', window:1, unit:'lot' }).buy[T]!;
    const tot = sum(reg, 'bl', T, T);
    expect(v).toBeCloseTo((sum(AA_F, 'bl', T, T) / tot) ** 2 + (sum(BB_D, 'bl', T, T) / tot) ** 2, 9);
  });
  it('FL38 net-buy concentration: a member with a positive net on its own type counts, over every net buyer', () => {
    const v = run('FL38', { scope:'selected', brokers:list, boards:['Regular'], window:20 }).value[T];
    const net = (pick: (r: Row) => boolean) => sum(pick, 'bv', T - 19, T) - sum(pick, 'sv', T - 19, T);
    const all = BRK.map(b => net(r => reg(r) && r.b === b)).filter(x => x > 0).reduce((s, x) => s + x, 0);
    const want = [net(AA_F), net(BB_D)].filter(x => x > 0).reduce((s, x) => s + (x / all) ** 2, 0);
    if (all) expect(v!).toBeCloseTo(want, 9); else expect(v).toBeNull();
  });
  it('FL46 flow ratio: the numerator list typed, the denominator legacy', () => {
    const v = run('FL46', { num_scope:'selected', num_brokers:list, num_boards:['Regular'], num_measure:'gross_buy', den_scope:'selected', den_brokers:['CC'],
      den_boards:['Regular'], den_investors:['Foreign'], den_measure:'gross_buy', unit:'value', window:1 });
    const out = Object.values(v)[0][T]!;
    const den = sum(r => reg(r) && r.b === 'CC' && r.i === 'Foreign', 'bv', T, T);
    expect(out / (sum(both, 'bv', T, T) / den)).toBeCloseTo(out > 10 ? 100 : 1, 6);   // a ratio, in % or plain by the registry
  });
  it('FL23 inventory: one line per entry on its own type', () => {
    const o = run('FL23', { brokers:list, boards:['Regular'], unit:'lot', start:DAYS[0], view:'daily' });
    expect(o['AA:F'][T]).toBeCloseTo(sum(AA_F, 'bl', T, T) - sum(AA_F, 'sl', T, T), 9);
    expect(o['BB:D'][T]).toBeCloseTo(sum(BB_D, 'bl', T, T) - sum(BB_D, 'sl', T, T), 9);
  });
});

describe('groups (the current classification, as FL34)', () => {
  it('@inst:F is the Institutional-heavy brokers on their Foreign trades', () => {
    for (const id of ['FL03', 'FL17', 'FL10', 'FL26'])
      expect(run(id, { scope:'selected', brokers:['@inst:F'] }), id).toEqual(run(id, { scope:'selected', brokers:['AA:F', 'CC:F'] }));
  });
  it('two groups of two types: each group on its own type', () => {
    const T = 30, v = run('FL03', { scope:'selected', brokers:['@inst:F', '@retail:D'], boards:['Regular'], side:'buy', window:1 }).buy[T]!;
    const mem = (r: Row) => reg(r) && ((r.i === 'Foreign' && (r.b === 'AA' || r.b === 'CC')) || (r.i === 'Domestic' && (r.b === 'BB' || r.b === 'DD')));
    expect(v).toBeCloseTo(100 * sum(mem, 'bl', T, T) / sum(reg, 'bl', T, T), 9);
  });
  it('FL23 draws a group as one line, the sum of its brokers', () => {
    const o = run('FL23', { brokers:['@retail:FD'], unit:'lot', start:DAYS[0], view:'daily', boards:['Regular'] }), T = 25;
    const mem = (r: Row) => reg(r) && (r.b === 'BB' || r.b === 'DD');
    expect(o['@retail:FD'][T]).toBeCloseTo(sum(mem, 'bl', T, T) - sum(mem, 'sl', T, T), 9);
  });
});

/* ERRORS M764: which list carries the types is one rule, shared/broker-entries.ts listOfParams, read by the engine
   (calc/flow.ts grid0) and the page's title (app/flowIndicators.ts); the page's copy left with EXEC-TERMINAL-REFINE R7's
   change of calc/flow.ts (the open item's trigger), and neither file writes the rule again */
describe('the list whose types the grid follows: one rule on the page and in the engine', () => {
  it('a Selected scope\'s list, a list with no scope (FL23, FL52), FL57\'s chosen list; nothing for the other choices', () => {
    expect(listOfParams({ scope:'selected', brokers:['AK:F'] })).toEqual(['AK:F']);
    expect(listOfParams({ scope:'topn', brokers:['AK:F'] })).toBeUndefined();
    expect(listOfParams({ brokers:['AK:D', 'BK'] })).toEqual(['AK:D', 'BK']);
    expect(listOfParams({ brokers:'auto_c' })).toBeUndefined();
    expect(listOfParams({ group:'list', list:['@inst:F'] })).toEqual(['@inst:F']);
    expect(listOfParams({ group:'inst', list:['@inst:F'] })).toBeUndefined();
  });
  it('calc/flow.ts and app/flowIndicators.ts read it from the shared module and keep no copy', () => {
    const SRC = import.meta.glob(['../../src/calc/flow.ts', '../../src/app/flowIndicators.ts'], { query:'?raw', import:'default', eager:true }) as Record<string, string>;
    for (const [file, text] of Object.entries(SRC)) {
      expect(text, file).toMatch(/import \{[^}]*\blistOfParams\b[^}]*\} from '\.\.\/\.\.\/\.\.\/shared\/broker-entries'/);
      expect(text, file).not.toMatch(/scope === 'selected' \? p\.brokers/);
    }
  });
});
