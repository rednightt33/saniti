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

