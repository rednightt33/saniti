import { readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';

it('is written for the strategies of the own research, every one of them, in plain words', () => {
    const own = JSON.parse(readFileSync(new URL('../../catalog/strategy_thesis.json', import.meta.url), 'utf8')).strategies, rules = readdirSync(new URL('../../../../scripts/strategy/rules', import.meta.url)).filter(f => /^rp_\d+\.json$/.test(f)).map(f => f.slice(0, -5));
    expect(Object.keys(own).sort()).toEqual(rules.sort());
    for (const [id, t] of Object.entries(own)) { expect(Object.keys(t).sort(), id).toEqual(['fails', 'needs', 'steps', 'why']); expect(t.steps.length, id).toBeGreaterThan(0); for (const w of [t.why, t.fails, ...t.steps, ...t.needs]) { expect(w, id).toMatch(/^[A-Z].*\.$/); expect(w.replace('RP RSI Bangkit', ''), id).not.toMatch(/\b(RSI|ATR|SMA|EMA|SMI|Keltner|Bollinger|percentile|UO|KC|%B|LIQ|stddev)\b/i) } }
  });
