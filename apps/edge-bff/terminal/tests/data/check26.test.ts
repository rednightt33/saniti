/* The check round of 2026-12-26 (agents_20261226-all-r1), the Terminal's findings: ERRORS M1198, M1199. */
import { describe, expect, it } from 'vitest';
import { holdAtAxis, STILL_MS } from '../../src/app/holdAtAxis';
import { expiryOf } from '../../src/app/alertDialog';
import { ruledBrokers } from '../../src/app/flowIndicators';
import { dayWords } from '../../src/data/timeframe';
import { typingIn } from '../../src/ui/typing';

const SRC = import.meta.glob('../../src/**/*.ts', { query:'?raw', import:'default', eager:true }) as Record<string, string>;

/* the library's time scale as far as the rule reads it: a new width keeps the candles' width and the right end */
function scale(width: number, from: number, to: number) {
  let w = width, r = { from, to }; const onRange: any[] = [], onSize: any[] = [], tell = (n: any) => { r = n; onRange.forEach(f => f(r)) };
  const ts = { width:() => w, getVisibleLogicalRange:() => r, setVisibleLogicalRange:(n: any) => tell({ ...n }), subscribeVisibleLogicalRangeChange:(f: any) => onRange.push(f), subscribeSizeChange:(f: any) => onSize.push(f) };
  return { chart:{ timeScale:() => ts } as any, ts, range:() => r, move:(n: any) => tell(n),
    widen:(to2: number) => { const per = (r.to - r.from) / w; w = to2; onSize.forEach(f => f(w)); tell({ from:r.to - per * w, to:r.to }) } };
}
const settled = () => new Promise(ok => setTimeout(ok));

describe('the dates in view stay when an axis takes another width (M1198)', () => {
  it('an axis 8 px wider at rest: the same candles, and what followed meanwhile was told to wait', async () => {
    const s = scale(1158, 1916, 2171); let t = 1000; const told: boolean[] = [], hold = holdAtAxis(s.chart, { clientWidth:1352 }, () => t);
    s.ts.subscribeVisibleLogicalRangeChange(() => told.push(hold.turning()));
    s.widen(1150); expect(s.range().from).toBeGreaterThan(1917); expect(told).toEqual([true]);
    await settled(); expect(s.range()).toEqual({ from:1916, to:2171 }); expect(told).toEqual([true, false]);
    t += STILL_MS + 1; s.widen(1142); await settled(); expect(s.range().from).toBe(1916);      // the range given back was no move
  });
  it('a move goes on: a width that changes under a drag leaves the dates to it', async () => {
    const s = scale(1158, 1916, 2171); let t = 1000; const hold = holdAtAxis(s.chart, { clientWidth:1352 }, () => t);
    s.move({ from:1900, to:2155 }); t += 20; s.widen(1150); expect(hold.turning()).toBe(false); await settled(); expect(s.range().from).toBeGreaterThan(1901);
    t += STILL_MS + 1; const at = { ...s.range() }; s.widen(1140); await settled(); expect(s.range()).toEqual(at);
  });
  it('a box that changes keeps the candles\' width, and so another number of them', async () => {
    const s = scale(1158, 1916, 2171), box = { clientWidth:1352 }, hold = holdAtAxis(s.chart, box, () => 5000);
    box.clientWidth = 1000; s.widen(806); expect(hold.turning()).toBe(false); await settled(); expect(s.range().from).toBeGreaterThan(1990);
  });
});

describe('a shortcut never runs while the person writes (B2-F1)', () => {
  it('a field, a list and an editor are writing; a button is not', () => {
    for (const t of ['INPUT', 'SELECT', 'TEXTAREA']) expect(typingIn({ tagName:t } as any)).toBe(true);
    expect(typingIn({ tagName:'DIV', isContentEditable:true } as any)).toBe(true); expect(typingIn({ tagName:'BUTTON', isContentEditable:false } as any)).toBe(false); expect(typingIn(null)).toBe(false);
  });
  it('every place that asks for the fields asks for the editor too', () => {
    const short: string[] = []; expect(Object.keys(SRC).length).toBeGreaterThan(100);
    for (const [f, text] of Object.entries(SRC)) text.split('\n').forEach((l, i) => { if (/\(INPUT\|/.test(l) && !/isContentEditable/.test(l)) short.push(`${f}:${i + 1}`) });
    expect(short).toEqual([]);
  });
});

describe('words and lists', () => {
  it('a market that never closes counts days, an exchange sessions (B5-F1)', () => {
    expect(dayWords('D', 7)).toMatchObject({ one:'day', many:'days' }); expect(dayWords('D', 5)).toMatchObject({ one:'session', many:'sessions' }); expect(dayWords('D').many).toBe('sessions');
    expect(dayWords('W', 7).many).toBe('weeks'); expect(dayWords('1h', 7).many).toBe('bars');
  });
  it('Add broker leaves out the brokers the Top N lists, not the added ones (B2-F2)', () => {
    const rows = ['CC', 'NI', 'ZP', 'AK'].map(b => ({ b })); expect(ruledBrokers({ rows, nl:2, ns:1 })).toEqual(['CC', 'NI', 'ZP']); expect(ruledBrokers(null)).toEqual([]);
  });
  it('an expiry of one month ends on the month\'s last day where the day is missing (B10-F4)', () => {
    const at = (s: string) => expiryOf('month', '', new Date(s))!.slice(0, 16);
    expect(at('2027-01-31T03:00:00Z')).toBe('2027-02-28T03:00'); expect(at('2026-12-26T03:00:00Z')).toBe('2027-01-26T03:00');
    expect(at('2027-01-30T18:30:00Z')).toBe('2027-02-27T18:30');                                      // 31 January 01:30 WIB: 28 February 01:30 WIB
    expect(at('2028-01-31T03:00:00Z')).toBe('2028-02-29T03:00');
  });
});
