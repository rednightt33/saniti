/* ERRORS M632 (EXEC-MULTI-TIMEFRAME): a condition that reads an intraday timeframe counts that timeframe's bars, never
   sessions, in every text the page shows of it, and a daily condition reads exactly as before (shared/bar-words.ts, one
   rewrite where the text is shown, used by the Screener and the Backtest pages).
   - onTimeframe itself: what it rewrites on an intraday timeframe, and that daily (or none) leaves every text as it is;
   - the cell texts (an event's age, a window's count, the cell's tooltip) on 1h against daily;
   - a text about the whole screen (a loaded preset's description): in the bars of the one timeframe all its conditions
     read, its own words when they read several (a Flow condition stays daily);
   - the preview chart's caption: the window it draws, about 6 months on daily, its bars on an intraday timeframe;
   - derived from the fixture catalog, so a label added later is covered without a list: every condition of every
     indicator and pattern, and every operator (measure x test) of four indicators, names no session on 1h, while
     enough of them do on daily for the sweep to mean something. Flow stays daily (core dailyonly.ts) and is not swept. */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { CatalogResponse, Cell } from '../../src/core/contract.ts';
import { entriesOf, type Entry } from '../../src/entries.ts';
import { condText, newCard } from '../../src/forms.ts';
import { ctx, freshUniverse, S } from '../../src/state.ts';
import { defaultOp, measuresFor, plainOffered, testsFor, withMeasure, withTest } from '../../src/operators.ts';
import { cellNote, cellText } from '../../src/cell-text.ts';
import { cellTitle, eventText } from '../../src/texts.ts';
import { resetRules } from '../../src/add-condition.ts';
import { onTimeframe } from '../../../shared/bar-words.ts';
import { screenWords } from '../../src/timeframes.ts';
import { CHART_BARS, chartSpan } from '../../src/preview.ts';
import { fixtureApi } from '../fixture/api.ts';

const SESSION = /\bsessions?\b/i;
let catalog: CatalogResponse;
beforeAll(async () => {
  const c = await fixtureApi().catalog(null); if (c.status !== 200) throw new Error('fixture catalog');
  catalog = c.body;
});
beforeEach(() => {
  ctx.catalog = catalog; ctx.entries = entriesOf(catalog); ctx.byKey = new Map(ctx.entries.map(e => [e.key, e]));
  ctx.metrics = []; S.universe = freshUniverse(); S.cards = []; S.errors = {}; S.timeframe = 'daily';
  resetRules();
});
const entry = (id: string) => ctx.byKey.get(id) as Entry;
const cell = (x: Partial<Cell>): Cell => ({ id:'c', status:'pass', eval_date:'2026-12-09', reason:null, remark:null, ...x });

describe('onTimeframe', () => {
  const T = ['SMA rising (vs 5 sessions ago)', 'Above its 20-session EMA', 'Sessions back', 'Detected on at least 3 of the last 10 sessions',
    "the stock's own trading sessions", 'Close above upper (prior session)', 'Event 2026-12-09 (1 session ago)'];
  it('writes every count of sessions as bars on an intraday timeframe', () => {
    expect(T.map(t => onTimeframe(t, '1h'))).toEqual(['SMA rising (vs 5 bars ago)', 'Above its 20-bar EMA', 'Bars back',
      'Detected on at least 3 of the last 10 bars', "the stock's own bars", 'Close above upper (prior bar)', 'Event 2026-12-09 (1 bar ago)']);
    expect(onTimeframe('Change over N sessions', '5m')).toBe('Change over N bars');
  });
  it('leaves every text as it is on daily, or without a timeframe', () => {
    for (const t of T) { expect(onTimeframe(t, 'daily')).toBe(t); expect(onTimeframe(t, undefined)).toBe(t); expect(onTimeframe(t, null)).toBe(t) }
  });
  it('touches only the word session, never a word that contains it', () => {
    expect(onTimeframe('Enable Linear Regression', '1h')).toBe('Enable Linear Regression');
    expect(onTimeframe('a possession', '4h')).toBe('a possession');
  });
});

describe('the cell texts', () => {
  it("an event's age: sessions and today on daily, bars and the last bar on an intraday timeframe", () => {
    expect([eventText(cell({ bars_ago:0 })), eventText(cell({ bars_ago:3 })), eventText(cell({ bars_ago:1 }), 'daily')]).toEqual(['today', '3 sessions ago', '1 session ago']);
    expect([eventText(cell({ bars_ago:0 }), '1h'), eventText(cell({ bars_ago:3 }), '1h'), eventText(cell({ bars_ago:1 }), '15m')]).toEqual(['last bar', '3 bars ago', '1 bar ago']);
  });
  it("the cell's tooltip names the event's age in the bars of the timeframe", () => {
    const x = cell({ event_date:'2026-12-09', bars_ago:3 });
    expect(cellTitle(x, [], '2026-12-09')).toContain('(3 sessions ago)');
    expect(cellTitle(x, [], '2026-12-09', false, '1h')).toContain('(3 bars ago)');
  });
  it("a window operator's count, and an event card's cell, on 1h", () => {
    const e = entry('I13'), ops = e.ops!;
    const op = { ...withTest(ops, e, defaultOp(ops, e), 'at_least'), n:10 as const, k:3 as const };
    const c = newCard(e, [], { op }), x = cell({ value:4 });
    expect(cellNote(e, c, x)).toBe('Passed on 4 of the last 10 sessions (3 needed)');
    expect(cellNote(e, c, x, '1h')).toBe('Passed on 4 of the last 10 bars (3 needed)');
    const ev = e.opts.find(o => o.kind === 'event')!, ce = newCard(e, [], { opt:ev.key });
    expect(cellText(e, ce, cell({ bars_ago:2 }))).toBe('2 sessions ago');
    expect(cellText(e, ce, cell({ bars_ago:2 }), '4h')).toBe('2 bars ago');
  });
});

describe('every condition text on an intraday timeframe (derived from the catalog)', () => {
  it('no condition of an indicator or a pattern names a session on 1h', () => {
    let n = 0, daily = 0;
    for (const e of ctx.entries.filter(x => x.available && !x.flow)) for (const o of e.opts) {
      const c = newCard(e, [], { opt:o.key });
      if (SESSION.test(condText(e, c))) daily++;
      expect(condText(e, c, '1h'), `${e.key} ${o.key}`).not.toMatch(SESSION);
      n++;
    }
    expect(n).toBeGreaterThan(200);
    expect(daily).toBeGreaterThan(5);   // the daily words do count sessions, so the sweep tests something
  });
  it('no operator (measure x test) of RSI, MACD, SMA or OBV names a session on 1h', () => {
    let n = 0, daily = 0;
    for (const id of ['I13', 'I06', 'I01', 'I40']) {
      const e = entry(id), ops = e.ops!;
      for (const out of e.indicator!.outputs) for (const m of [...(plainOffered(ops, e, out.key) ? [{ fn:'none' }] : []), ...measuresFor(ops, e, out.key)]) {
        const op0 = withMeasure(ops, e, defaultOp(ops, e, out.key), m.fn);
        for (const t of testsFor(ops, e, op0)) {
          const c = newCard(e, [], { op:{ ...withTest(ops, e, op0, t.key), value:1 } });
          if (SESSION.test(condText(e, c))) daily++;
          expect(condText(e, c, '1h'), `${id}.${out.key}.${m.fn}.${t.key}`).not.toMatch(SESSION);
          n++;
        }
      }
    }
    expect(n).toBeGreaterThan(100);
    expect(daily).toBeGreaterThan(20);
  });
});

describe('a text about the whole screen (a loaded preset)', () => {
  const WHY = 'The 50-session SMA crossed above the 200-session SMA within the last 20 sessions.';
  it('counts the bars of the one timeframe every condition reads, and stays as it is on daily', () => {
    S.cards = [newCard(entry('I13'), []), newCard(entry('I01'), [])];
    expect(screenWords(WHY)).toBe(WHY);
    S.timeframe = '1h';
    expect(screenWords(WHY)).toBe('The 50-bar SMA crossed above the 200-bar SMA within the last 20 bars.');
  });
  it('keeps its own words when the conditions read several timeframes (a Flow condition stays daily)', () => {
    const flow = ctx.entries.find(x => x.flow && x.available)!;
    S.timeframe = '1h'; S.cards = [newCard(entry('I13'), []), newCard(flow, [])];
    expect(screenWords(WHY)).toBe(WHY);
  });
});

describe("the preview chart's window", () => {
  const bars = (n: number) => ({ d: Array.from({ length: n }, (_, i) => String(i)) }) as never;
  it('is 6 months on daily, as before, and the bars it draws on an intraday timeframe', () => {
    expect(chartSpan({ timeframe: 'daily', bars: bars(260) })).toBe('6 months');
    expect(chartSpan({ timeframe: undefined, bars: bars(260) } as never)).toBe('6 months');
    expect(chartSpan({ timeframe: '1h', bars: bars(260) })).toBe(`the last ${CHART_BARS} 1h bars`);
    expect(chartSpan({ timeframe: '5m', bars: bars(40) })).toBe('the last 40 5m bars');
  });
});
