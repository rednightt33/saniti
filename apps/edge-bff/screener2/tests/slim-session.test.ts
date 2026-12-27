/* The storage register without the texts no page reads (shared/slim-session.mjs): every key keeps what the code acts on. */
import { expect, it } from 'vitest';
import code from '../../shared/edge-session.ts?raw';
import { slimmed } from '../../shared/slim-session.mjs';
it('loses where and what of every key, and nothing else', () => {
  const s = slimmed(code), keys = (t: string) => [...t.matchAll(/^\s*\{ key:\s*'([^']+)'/gm)].map(m => m[1]); expect(keys(s)).toEqual(keys(code)); expect(keys(s).length).toBeGreaterThan(40); expect(s).not.toMatch(/^\s*\{ key:.*\b(where|what):/m); expect(code.length - s.length).toBeGreaterThan(9_000);
  expect(s.split('\n').filter(l => !/^\s*\{ key:/.test(l))).toEqual(code.split('\n').filter((l: string) => !/^\s*\{ key:/.test(l)));
});
it('refuses a register written another way', () => { expect(() => slimmed("export const STORAGE = [\n  { key:'a', what:'x', where:'y' },\n]")).toThrow(/0 of 1 entries/) });
