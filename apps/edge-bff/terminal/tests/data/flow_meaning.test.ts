// EXEC-TERMINAL-REFINE R7 (UD279 A; the user 2026-12-15: "Maksimal 2 kalimat"): data/flowMeaning.ts fills the registry's
// "Arti angka ini" templates (src/data/flowTexts.json). (1) Every slot a template names is one the module fills (SLOTS).
// (2) Every template of every Flow indicator is reached by some choice of its settings, and every sentence it gives has
// each slot filled, at most two sentences, its opening value in bold. (3) The words of a few readings, exactly.
import { describe, expect, it } from 'vitest';
import { FLOW_TEXTS, SLOTS, andList, boardWords, brokerWords, fill, investorWords, meaningParas, slotsOf, type MeaningInput } from '../../src/data/flowMeaning';
import { flowDefaults } from '../../src/calc/flow';
import REG from '../../src/data/flowRegistry.json';

const IND = (REG as any).indicators as any[];
const sentences = (t: string) => t.replace(/<[^>]+>/g, '').split(/(?<=[.!?])\s+(?=[A-Z0-9{(\-−+])/).filter(Boolean);
const day = (iso: string) => `${+iso.slice(8, 10)} Dec ${iso.slice(0, 4)}`;
function input(id: string, p: Record<string, any>, val: number, extra: Partial<MeaningInput> = {}): MeaningInput {
  return { id, unit:IND.find(r => r.id === id)?.unit, p:{ ...flowDefaults(id), ...p }, tf:'D', date:'2026-12-11', day, value:() => val, fmt:(_k, v) => `${v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}%`,
    facts:() => ({ codes:['CC', 'XL', 'SQ'], buy:['CC', 'XL', 'SQ'], sell:['AK', 'BK', 'YP'], k:12, top:'CC', num:['CC', 'XL', 'SQ'], den:['AK', 'BK', 'YP'] }),
    anchor:'2026-10-01', lastDate:'2026-12-11', start:'2026-10-01', end:'2026-12-11', drawn:() => true,
    lines:[{ entry:'AK:F', v:val }], box:{ rows:[{ b:'AK', lots:val * 1e5, cost:1250, dist:val * 10, buyDays:7, days:12 }], share:62.5, nl:3 },
    price:v => String(Math.round(v)), fd:{ x:0.5, y:-0.3 }, ...extra };
}
/* each choice of a select or a switch, alone and in pairs, from the defaults; the values 1, 0, 0.42 and −0.42 (a flag on
   and off, a positive and a negative reading); FL19 without a position */
function variants(r: any): Record<string, any>[] {
  const opts = r.params.filter((q: any) => q.kind === 'select' || q.kind === 'bool').map((q: any) => [q.key, q.kind === 'bool' ? [true, false] : q.options.map((o: any) => o[0])] as [string, any[]]);
  const out: Record<string, any>[] = [{}];
  for (const [k, vs] of opts) for (const v of vs) out.push({ [k]:v });
  for (let a = 0; a < opts.length; a++) for (let b = a + 1; b < opts.length; b++) for (const x of opts[a][1]) for (const y of opts[b][1]) out.push({ [opts[a][0]]:x, [opts[b][0]]:y });
  /* a chosen list is chosen with brokers in it (an empty one draws nothing and the row asks for a broker) */
  return out.map(v => ({ ...v, ...Object.fromEntries(['', 'num_', 'den_'].filter(pre => v[pre + 'scope'] === 'selected').map(pre => [pre + 'brokers', ['AK', 'BK']])),
    ...(v.group === 'list' ? { list:['AK:F', 'BK:D'] } : {}) }));
}
/* the readings a unit can give: a concentration is above 0, a flag 1 or 0, a quadrant one of its nine codes */
const readings = (r: any) => r.unit === '0-1' ? [0.42, 1] : r.unit === 'flag' ? [1, 0] : r.unit === 'quadrant' ? [0, 1, 2, 3, 4, 5, 6, 7, 8] : [1, 0, 0.42, -0.42];

describe('the templates and the slots (src/data/flowTexts.json)', () => {
  it('every Flow indicator of the registry has texts, and nothing else does', () => {
    expect(Object.keys(FLOW_TEXTS).sort()).toEqual(IND.map(r => r.id).sort());
  });
  it('every reading rule and broker rule the texts name is one the code knows', () => {
    const HOW = ['cohort', 'sided', 'side_one', 'spike', 'flag', 'streak', 'signal', 'ratio_sides', 'quadrant', 'fd_parts', 'loaders', 'broker_lines', 'fa_lines', 'fa_spike', 'strength_group', 'bubbles'];
    const FACTS = ['cohort', 'sided', 'sided_day', 'both_sides', 'frozen', 'bandar', 'gross_top', 'net_top', 'top_buyer', 'ratio_sides', 'none'];
    const SRC = import.meta.glob(['../../src/data/flowMeaning.ts', '../../src/calc/flow.ts'], { query:'?raw', import:'default', eager:true }) as Record<string, string>;
    for (const h of HOW.slice(1)) expect(SRC['../../src/data/flowMeaning.ts'], h).toContain(`case '${h}'`);
    for (const f of FACTS.slice(1)) expect(SRC['../../src/calc/flow.ts'], f).toContain(`'${f}'`);
    for (const [id, t] of Object.entries(FLOW_TEXTS)) { expect(HOW, id).toContain(t.how ?? 'cohort'); expect(FACTS, id).toContain(t.facts ?? 'cohort') }
  });
  it('every slot a template names is filled by data/flowMeaning.ts (SLOTS)', () => {
    const unknown = Object.entries(FLOW_TEXTS).flatMap(([id, t]) => Object.entries(t.meaning).flatMap(([k, m]) => slotsOf(m).filter(s => !(SLOTS as readonly string[]).includes(s)).map(s => `${id}.${k}: {${s}}`)));
    expect(unknown).toEqual([]);
  });
});

describe('every template is reached, each sentence filled', () => {
  for (const r of IND) it(`${r.id} ${r.name}`, () => {
    const used = new Set<string>(), bad: string[] = [];
    for (const v of variants(r)) for (const val of readings(r)) for (const noPos of r.id === 'FL19' ? [false, true] : [false]) {
      const u: string[] = [];
      const paras = meaningParas(input(r.id, v, val, { used:u, noPos }));
      u.forEach(k => used.add(k));
      for (const k of u) if (k.endsWith(':missing')) bad.push(`${k} with ${JSON.stringify(v)} value ${val}`);
      for (const h of paras) {
        if (/[{}]/.test(h)) bad.push(`a brace left: ${h}`);
        if (sentences(h).length > 2) bad.push(`more than 2 sentences: ${h}`);
      }
    }
    expect(bad.slice(0, 5)).toEqual([]);
    const keys = Object.keys(FLOW_TEXTS[r.id].meaning);
    expect(keys.filter(k => !used.has(k)), `templates of ${r.id} no choice reaches`).toEqual([]);
  });
});

describe('the words', () => {
  it('fills a template, the opening value in bold; a slot without a value leaves the sentence out; an empty text is a value', () => {
    expect(fill('{v} artinya {N} broker.', { v:'35.9%', N:3 })).toBe('<b>35.9%</b> artinya 3 broker.');
    expect(fill('{v} artinya {codes}.', { v:'1' })).toBeNull();
    expect(fill('Tanda{imb_clause}.', { imb_clause:'' })).toBe('Tanda.');
    expect(fill('{v} <x>', { v:'a<b' })).toBe('<b>a&lt;b</b> <x>');
  });
  it('lists, boards, investor types and a typed or grouped list', () => {
    expect(andList(['CC'])).toBe('CC'); expect(andList(['CC', 'XL', 'SQ'])).toBe('CC, XL dan SQ');
    expect(boardWords(['Regular'])).toBe('Regular'); expect(boardWords(null)).toBe('Regular, Nego dan Cash');
    expect(investorWords({ investors:['Foreign', 'Domestic'] })).toBe('investor type Foreign dan Domestic');
    expect(investorWords({ investors:['Foreign'] })).toBe('investor type Foreign saja');
    expect(investorWords({ scope:'selected', brokers:['AK:D', 'BK:D'], investors:['Foreign', 'Domestic'] })).toBe('investor type Domestic saja');
    expect(brokerWords(['AK', 'BK'])).toBe('AK dan BK');
    expect(brokerWords(['AK:F', 'BK:D'])).toBe('AK (Foreign) dan BK (Domestic)');
    expect(brokerWords(['@inst:F'])).toBe('broker group Institutional-heavy (Foreign)');
  });
  it('Share · Volume at its defaults (the mockup of 2026-12-15, BBRI 11 Dec 2026)', () => {
    const [h] = meaningParas({ ...input('FL03', {}, 35.9), fmt:(_k, v) => `${v.toFixed(1)}%` });
    expect(h).toBe('<b>35.9%</b> artinya 35.9% dari semua lot yang dibeli pada 11 Dec 2026 di market board Regular (investor type Foreign dan Domestic) '
      + 'dibeli oleh 3 broker dengan net buy terbesar hari itu (CC, XL dan SQ). Makin tinggi angkanya, makin besar porsi pembelian yang terpusat di broker-broker teratas itu.');
  });
  it('Side Both: the Buy line, then the Sell line with its own brokers', () => {
    const paras = meaningParas({ ...input('FL03', { side:'both', window:5 }, 20), facts:s => ({ codes:s === 'sell' ? ['AK'] : ['CC'] }) });
    expect(paras).toHaveLength(2);
    expect(paras[0]).toContain('dibeli selama 5 hari terakhir (sampai 11 Dec 2026)'); expect(paras[0]).toContain('dengan net buy terbesar selama periode itu (CC)');
    expect(paras[1]).toContain('dijual selama 5 hari terakhir'); expect(paras[1]).toContain('dengan net sell terbesar selama periode itu (AK)');
  });
  it('a weekly chart says weeks', () => {
    const [h] = meaningParas({ ...input('FL03', { window:4 }, 20), tf:'W' });
    expect(h).toContain('selama 4 minggu terakhir'); expect(h).not.toMatch(/\bhari\b/);
  });
  it('a stock with days without a trade: the span of its last candles is said, whatever the template (ERRORS M1413, C2-F5)', () => {
    const from = '2026-12-01', in5 = (id: string) => meaningParas({ ...input(id, { window:5 }, 20), from }).join(' ');
    expect(in5('FL03')).toContain('selama 5 hari terakhir yang ada transaksinya (1 Dec 2026 sampai 11 Dec 2026)');            // "(sampai ...)"
    expect(in5('FL59')).toContain('dalam 5 hari terakhir yang ada transaksinya (1 Dec 2026 sampai 11 Dec 2026)');            // "sampai ..."
    expect(meaningParas({ ...input('FL59', { window:5 }, 20) }).join(' ')).toContain('dalam 5 hari terakhir sampai 11 Dec 2026');
  });
  it('Selected brokers are named with their types; the investor types follow the list', () => {
    const [h] = meaningParas(input('FL03', { scope:'selected', brokers:['AK:F', 'BK:F'] }, 12));
    expect(h).toContain('AK (Foreign) dan BK (Foreign) membeli'); expect(h).toContain('(investor type Foreign saja)');
  });
  it('FL10 and FL48 split the imbalance into buy and sell shares; FL13 All gives the equal-broker count', () => {
    expect(meaningParas(input('FL10', {}, 0.4))[0]).toContain('sekitar 70% adalah transaksi beli dan 30% transaksi jual');
    expect(meaningParas(input('FL13', {}, 0.25))[0]).toContain('sekitar 4 broker');
  });
  it('a value without a slot it needs gives no sentence (FL03 Top N without its brokers)', () => {
    expect(meaningParas({ ...input('FL03', {}, 20), facts:() => ({}) })).toEqual([]);
  });
});
