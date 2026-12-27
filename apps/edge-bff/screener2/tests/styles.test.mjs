/* As the other pages' (pattern_scan/tests/styles.test.mjs): the copies of the EDGE design system hold the system's own rules, the page's sheets come
   after it, name no colour of their own, ask no outside host, and the mockup's strip is not in them. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const system = new URL('../../../../.claude/skills/edge-design-system/assets/', import.meta.url), at = new URL('../src/styles/', import.meta.url), read = f => readFileSync(new URL(f, at), 'utf8'), bare = t => t.replace(/\/\*[\s\S]*?\*\//g, '');
describe.skipIf(!existsSync(system))('the design system copies', () => { for (const f of ['spec-v1.2.css', 'edge-canonical.css']) it(`${f} is the system's own`, () => { const rules = t => t.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, ''); expect(rules(read(f)).length).toBeGreaterThan(1000); expect(rules(read(f))).toBe(rules(readFileSync(new URL(f, system), 'utf8'))) }) });
describe('the page\'s sheets', () => {
  const own = readdirSync(at).filter(f => !['spec-v1.2.css', 'edge-canonical.css', 'screener2.css'].includes(f));
  it('every one is imported once, the system first', () => { const m = [...read('screener2.css').matchAll(/@import '([^']+)'/g)].map(x => x[1]); expect(m.slice(0, 2)).toEqual(['./spec-v1.2.css', './edge-canonical.css']); for (const f of own) expect(m.filter(x => x === './' + f)).toHaveLength(1) });
  it('no literal colour in the sheets written for this page, no outside host, no strip of the mockup', () => { for (const f of ['page.css', 'menus.css', 'window.css']) expect(bare(read(f)).match(/#[0-9a-f]{3,8}\b(?![^{]*\{)|rgba?\(/gi) ?? [], f).toEqual([]); for (const f of own) expect(read(f), f).not.toMatch(/https?:\/\/(?!www\.w3\.org)|\.mock\b|#thm\b/) });
  it('no focus mark in blue', () => { for (const f of own) for (const [, sel, body] of bare(read(f)).matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/:focus/.test(sel)) expect(body, `${f} ${sel}`).not.toMatch(/outline[^;]*--blue|box-shadow[^;]*--blue/) });
});
