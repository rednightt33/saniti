/* The storage register without the texts no page reads (shared/slim-session.mjs): every key keeps what the code acts on. */
import { expect, it } from 'vitest';
import code from '../../shared/edge-session.ts?raw';
import { slimmed } from '../../shared/slim-session.mjs';
/** the entries of the register as the browser reads them */
const ENTRY = /^\s*(\{ (?:key:|\.\.\.__).*\}),?\s*(?:\/[/*].*)?$/, KINDS = { user: { match: 'exact', area: 'local', kind: 'user' }, browser: { match: 'exact', area: 'local', kind: 'browser' } }, read = (t: string): any[] => t.split('\n').flatMap(l => { const m = ENTRY.exec(l); return m ? [new Function('__user', '__browser', `return ${m[1]}`)(KINDS.user, KINDS.browser)] : [] });
it('loses where and what of every key, says the usual three once, and nothing else', () => {
  const s = slimmed(code), was = read(code), now = read(s); expect(was.length).toBe(code.split('\n').filter((l: string) => /^\s*\{ key:/.test(l)).length); expect(was.length).toBeGreaterThan(40); expect(now).toEqual(was.map(({ where, what, ...x }) => x)); expect(code.length - s.length).toBeGreaterThan(12_000);
  // the two it is said with are the module's own, and every other line is as it was
  const [head, ...rest] = s.split('\n'); expect(new Function(`${head} return [__user, __browser]`)()).toEqual([KINDS.user, KINDS.browser]); const other = (xs: string[]) => xs.filter(l => !/^\s*\{ (key:|\.\.\.__)/.test(l)); expect(other(rest)).toEqual(other(code.split('\n')));
});
it('refuses a register written another way', () => { expect(() => slimmed("export const STORAGE = [\n  { key:'a', what:'x', where:'y' },\n]")).toThrow(/0 of 1 entries/) });
