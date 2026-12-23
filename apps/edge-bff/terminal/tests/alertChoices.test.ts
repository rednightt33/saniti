/* ERRORS M843, M844 (the visual check of 2026-12-17 against ALERTS_MOCKUP.html, UD342 "Perbaiki semua 7"): what the
   alert dialog shows of a condition's source and of a drawing's level, from app/alertModel.ts (pure, no DOM).
   - the output's own name comes first, so a field too narrow for "Alpha KAMA (89, 0.66, 0.0645, T3, 3, 14, 20)" still
     tells ENTER LONG from the KAMA line, and a smoothing line keeps the parameters its own title adds;
   - an indicator's outputs open on its first signal, then its first state, category, line (box 4: signals first);
   - a drawing's level is written in the unit of the place it is drawn on (a price rounded, a percent with its sign). */
import { describe, expect, it } from 'vitest';
import { OUTPUT_GROUPS, PLACEHOLDERS, PLACEHOLDER_WORDS, messageOf, messageParts, messageWords, outputLabel, preferred, valueWords } from '../src/app/alertModel';

describe('the alert dialog choices', () => {
  it('names an output by itself, with the parameters only its own title adds', () => {
    const kama = 'Alpha KAMA (89, 0.66, 0.0645, T3, 3, 14, 20)';
    expect(outputLabel('ENTER LONG', kama, kama)).toBe('ENTER LONG');
    expect(outputLabel('RSI', 'RSI (14, close)', 'RSI (14, close)')).toBe('RSI');
    expect(outputLabel('Smoothing MA', 'RSI (14, close, SMA, 14, 2)', 'RSI (14, close)')).toBe('Smoothing MA (SMA, 14, 2)');
    expect(outputLabel('Level', 'Institutional vs Retail Net (Regular, 20D, change vs 1D ago) · Level',
      'Institutional vs Retail Net (Regular, 20D, change vs 1D ago)')).toBe('Level');
    expect(outputLabel('Upper', 'Another title', 'BB (20, 2)')).toBe('Upper · Another title');   // nothing shared: both
    /* ERRORS M977: since UD457 an output's title names only its own settings, so the indicator's title may hold more (FL34's
       change line while it is drawn): the Level output is "Level", the Change output too; a setting of its own still shows */
    const fl34 = 'Institutional vs Retail Net (Regular, 20D, change vs 1D ago)';
    expect(outputLabel('Level', 'Institutional vs Retail Net (Regular, 20D)', fl34)).toBe('Level');
    expect(outputLabel('Change', fl34, fl34)).toBe('Change');
    expect(outputLabel('Signal', 'Institutional vs Retail Net (Regular, 20D, SMA 14)', fl34)).toBe('Signal (SMA 14)');
    expect(outputLabel('Smoothing MA', 'RSI (14, close, SMA, 14, 2)', 'RSI (14, close, change vs 1D ago)')).toBe('Smoothing MA (SMA, 14, 2)');
  });

  it('opens an indicator on its first signal, then state, category, line, in that order', () => {
    expect(OUTPUT_GROUPS.map(([k]) => k)).toEqual(['event', 'state', 'category', 'value']);
    const kama = [{ id: 'kama', kind: 'value' as const }, { id: 'colour', kind: 'category' as const }, { id: 'long', kind: 'event' as const }, { id: 'short', kind: 'event' as const }];
    expect(preferred(kama)?.id).toBe('long');
    expect(preferred([{ id: 'rsi', kind: 'value' as const }, { id: 'ma', kind: 'value' as const }])?.id).toBe('rsi');
    expect(preferred([{ id: 'ob', kind: 'state' as const }, { id: 'k', kind: 'value' as const }])?.id).toBe('ob');
    expect(preferred([])).toBeUndefined();
  });

  it('writes a level in its unit: a price rounded with commas, a percent, another value at most two decimals', () => {
    expect(valueWords(3779.5044, 'price')).toBe('3,780');
    expect(valueWords(9860, 'price')).toBe('9,860');
    expect(valueWords(12.8, '%')).toBe('12.8%');
    expect(valueWords(-3.084, 'percent_signed')).toBe('\u22123.08%');
    expect(valueWords(70, 'index_0_100')).toBe('70');
    expect(valueWords(0.61834, 'ratio')).toBe('0.6183');
    expect(valueWords(Number.NaN, 'price')).toBe('');
  });

  // ERRORS M850 (the user 2026-12-17: "di alert box masih ada tulisan {{}}?"): the message is shown in words, its template kept
  it('reads a message template as text and placeholders, and writes it back as the server reads it', () => {
    const t = '{{ticker}}, {{ interval }} Close Crossing 3,440 at {{close}}';
    const parts = messageParts(t);
    expect(parts).toEqual([{ p: 'ticker' }, { text: ', ' }, { p: 'interval' }, { text: ' Close Crossing 3,440 at ' }, { p: 'close' }]);
    expect(messageOf(parts)).toBe('{{ticker}}, {{interval}} Close Crossing 3,440 at {{close}}');
    expect(messageParts('{{price}} is not a placeholder')).toEqual([{ text: '{{price}} is not a placeholder' }]);   // as app/alerts.py
    expect(messageParts('')).toEqual([]);
  });

  it('shows a message in words: each placeholder its example, or its word, never a code', () => {
    const t = '{{ticker}}, {{interval}} RSI above {{target}} ({{value}}) at {{time}}';
    const words = messageWords(t, { ticker: 'BBRI', interval: '1D', target: '70' });
    expect(words).toBe('BBRI, 1D RSI above 70 (Source value) at Bar time (WIB)');
    expect(words).not.toMatch(/\{\{|\}\}/);
    expect(PLACEHOLDERS.every(p => PLACEHOLDER_WORDS[p] && !/[{}]/.test(PLACEHOLDER_WORDS[p]))).toBe(true);
  });
});


/* EXEC-ALERT-LINE-GAP (ALERT_LINE_GAP_MOCKUP boxes 1-2, the user 2026-12-18 "aight G thats good"): Above By and Below By
   close Cross & compare, read a price (not the volume) against a line, and send the shared grammar's transform gap. */
import { GAP_OFF, GAP_NO_LINE, LINE_GROUPS, drawingOps, gapBars, gapLineLabel, justBelow, lineCondition, lineName, lineOps } from '../src/app/alertModel';

describe('Above By and Below By', () => {
  const close = { kind: 'price' as const, field: 'close' as const }, low = { kind: 'price' as const, field: 'low' as const };
  const sma = { kind: 'indicator' as const, indicator: 'I01', output: 'sma', params: { length: 20 } };
  const fl43 = { kind: 'flow' as const, metric: 'FL43', output: 'vwap', params: {} };
  const label = (s: any) => s.kind === 'price' ? s.field : s.kind === 'flow' ? 'VWAP Rolling (20)' : 'SMA (20, close)';

  it('close Cross & compare, eight in all, after Less Than (UD516: Above or Below By)', () => {
    expect(LINE_GROUPS[0].ops.map(o => o.label)).toEqual(['Crossing', 'Crossing Up', 'Crossing Down', 'Greater Than', 'Less Than', 'Above By', 'Below By', 'Above or Below By']);
  });

  it('are offered on a price with a line on the price chart, off with the reason elsewhere', () => {
    const off = (s: any, unit: string | null, lines = true) => Object.fromEntries(lineOps(s, unit, lines).filter(o => o.op.endsWith('_by')).map(o => [o.op, o.off]));
    expect(off(close, 'price')).toEqual({ above_by: null, below_by: null, either_by: null });
    expect(off(low, 'price')).toEqual({ above_by: null, below_by: null, either_by: null });
    expect(off({ kind: 'price', field: 'volume' }, 'raw_volume')).toEqual({ above_by: GAP_OFF, below_by: GAP_OFF, either_by: GAP_OFF });
    expect(off({ kind: 'indicator', indicator: 'I13', output: 'rsi', params: {} }, 'index_0_100')).toEqual({ above_by: GAP_OFF, below_by: GAP_OFF, either_by: GAP_OFF });
    expect(off(close, 'price', false)).toEqual({ above_by: GAP_NO_LINE, below_by: GAP_NO_LINE, either_by: GAP_NO_LINE });
  });

  it('send the transform gap: at least the amount above, at most minus it below, the bars only for Std dev', () => {
    expect(lineCondition({ source: close, op: 'above_by', target: fl43, amount: 2, gapUnit: 'sd', gapN: 20 })).toEqual({ kind: 'test', test: { kind: 'value',
      metric: { kind: 'transform', fn: 'gap', of: fl43, args: { unit: 'sd', base: 'close', length: 20 } }, op: 'ge', value: 2 } });
    expect(lineCondition({ source: low, op: 'below_by', target: sma, amount: 3, gapUnit: 'pct' })).toEqual({ kind: 'test', test: { kind: 'value',
      metric: { kind: 'transform', fn: 'gap', of: sma, args: { unit: 'pct', base: 'low' } }, op: 'le', value: -3 } });
    expect((lineCondition({ source: close, op: 'below_by', target: sma, amount: -150, gapUnit: 'price' }).test as any).value).toBe(-150);   // the sign is the op's
  });

  /* UD516 (the user 2026-12-23: "ketika price sudah keluar dari 2 standard deviation dari indikator by VWAP rolling ini";
     "Go, bangun keduanya"): the distance on either side of the line, in one alert */
  it('Above or Below By sends the distance outside the amount on both sides, the amount itself included', () => {
    const t = (lineCondition({ source: close, op: 'either_by', target: fl43, amount: 2, gapUnit: 'sd', gapN: 20 }).test as any);
    expect(t.metric).toEqual({ kind: 'transform', fn: 'gap', of: fl43, args: { unit: 'sd', base: 'close', length: 20 } });
    expect([t.kind, t.op, t.value]).toEqual(['value', 'outside', -t.value2]);
    expect(t.value2 < 2 && 2 - t.value2 < 1e-12).toBe(true);                    // `outside` is past its bounds: 2 itself is met
    expect(justBelow(100)).toBe(99.99999999999999); expect(justBelow(0)).toBe(0);
    expect(lineName({ source: close, op: 'either_by', target: fl43, amount: 2, gapUnit: 'sd', gapN: 20 }, label)).toBe('Close Above or Below By 2 std dev VWAP Rolling (20)');
    expect(lineName({ source: close, op: 'either_by', target: sma, amount: 3, gapUnit: 'pct' }, label)).toBe('Close Above or Below By 3% SMA (20, close)');
  });

  it('keep the bars of Std dev whole and from 5 to 250, 20 when not given', () => {
    expect([gapBars(20), gapBars(3), gapBars(400), gapBars(12.6), gapBars(''), gapBars('x')]).toEqual([20, 5, 250, 13, 20, 20]);
  });

  it('name the alert as the mockup writes it', () => {
    expect(lineName({ source: low, op: 'below_by', target: sma, amount: 3, gapUnit: 'pct' }, label)).toBe('Low Below By 3% SMA (20, close)');
    expect(lineName({ source: close, op: 'above_by', target: fl43, amount: 2, gapUnit: 'sd', gapN: 20 }, label)).toBe('Close Above By 2 std dev VWAP Rolling (20)');
    expect(lineName({ source: close, op: 'above_by', target: sma, amount: 2, gapUnit: 'sd', gapN: 50 }, label)).toBe('Close Above By 2 std dev over 50 bars SMA (20, close)');
    expect(lineName({ source: close, op: 'above_by', target: sma, amount: 150, gapUnit: 'price' }, label)).toBe('Close Above By 150 SMA (20, close)');
  });

  it('check round r2 I-02: name the line as its list shows it, never "SMA (20, close) · SMA"', () => {
    const lines = [
      { id: 'sma', source: sma, label: 'SMA (20, close) · SMA', group: 'ind:1', groupLabel: 'SMA (20, close)', outLabel: 'SMA' },
      { id: 'bbu', source: { kind: 'indicator' as const, indicator: 'I07', output: 'upper', params: {} }, label: 'BB (20, 2) · Upper', group: 'ind:2', groupLabel: 'BB (20, 2)', outLabel: 'Upper' },
      { id: 'bbl', source: { kind: 'indicator' as const, indicator: 'I07', output: 'lower', params: {} }, label: 'BB (20, 2) · Lower', group: 'ind:2', groupLabel: 'BB (20, 2)', outLabel: 'Lower' },
      { id: 'fl', source: fl43, label: 'Sell VWAP · Rolling · Rolling', group: 'ind:3', groupLabel: 'Sell VWAP · Rolling', outLabel: 'Rolling' }];
    const word = (s: any) => gapLineLabel(lines, s) ?? label(s);
    expect(lineName({ source: low, op: 'below_by', target: sma, amount: 3, gapUnit: 'pct' }, word)).toBe('Low Below By 3% SMA (20, close)');
    expect(lineName({ source: close, op: 'above_by', target: lines[1].source, amount: 1, gapUnit: 'sd', gapN: 20 }, word)).toBe('Close Above By 1 std dev BB (20, 2) Upper');
    expect(lineName({ source: close, op: 'above_by', target: fl43, amount: 2, gapUnit: 'pct' }, word)).toBe('Close Above By 2% Sell VWAP · Rolling');
    expect(gapLineLabel(lines, close)).toBeUndefined();
  });
  it('are not offered on a drawing (the worker reads no such op on one)', () => {
    expect(drawingOps('trend-line').map(o => o.op)).toEqual(['crosses', 'crosses_above', 'crosses_below', 'gt', 'lt']);
    expect(drawingOps('fib-retracement').some(o => o.op.endsWith('_by'))).toBe(false);
  });
});

/* ERRORS M995 (the user 2026-12-19: "kalau di drawing/ apapun itu sudah ada alert, maka klik kanan harusnya merubah jadi edit
   alert, bukan add alert lagi"): a drawing's menu and Alt+A open the alert the drawing already has on this page (the newest
   when several), a new one only when it has none; an alert on a drawing the page does not show is not offered. */
describe('M995: the alert a drawing already has', () => {
  it('is the newest of those it has on this page, none when it has none', async () => {
    const { alertOfDrawing } = await import('../src/app/alerts');
    const a = (id: string, at: string, drawing: Record<string, unknown>) => ({ alert_id: id, ticker: 'ANTM', created_at: at,
      conditions: [{ kind: 'drawing', subject: {}, op: 'gt', drawing }] }) as never;
    const all = [a('one', '2026-12-19T08:41:00Z', { set_id: 'chart', drawing_id: 'd1' }), a('two', '2026-12-19T08:50:00Z', { set_id: 'chart', drawing_id: 'd1' }),
      a('other', '2026-12-19T09:00:00Z', { set_id: 'chart', drawing_id: 'd2' })];
    const shown = () => true;
    expect((alertOfDrawing(all, 'ANTM', 'chart', 'd1', shown) as { alert_id: string } | null)?.alert_id).toBe('two');
    expect(alertOfDrawing(all, 'ANTM', 'chart', 'd3', shown)).toBeNull();
    expect(alertOfDrawing(all, 'BBRI', 'chart', 'd1', shown)).toBeNull();
    expect(alertOfDrawing(all, 'ANTM', 'chart', 'd1', () => false)).toBeNull();          // a set this page does not show
  });
});
