/* EXEC-CORP-ACTION F5, as the Sector page's (sector/tests/styles.test.mjs): the page's copies of the EDGE design system
   (src/styles/spec-v1.2.css and edge-canonical.css) hold the system's own rules as they are
   (.claude/skills/edge-design-system/assets); only the leading usage note may differ (EDGE's own Inter, never Google
   Fonts). The page sheet loads the system first and names none of the prototype's literal colours, and the page draws no
   rail of its own (D8) and asks no outside logo host (D7). */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const rules = (text) => text.replace(/^\s*\/\*[\s\S]*?\*\/\s*/, '');
const system = new URL('../../../../.claude/skills/edge-design-system/assets/', import.meta.url);
describe.skipIf(!existsSync(system))('the design system copies', () => {
  for (const name of ['spec-v1.2.css', 'edge-canonical.css']) {
    it(`${name} is the system's own`, () => {
      const copy = readFileSync(new URL(`../src/styles/${name}`, import.meta.url), 'utf8'), own = readFileSync(new URL(name, system), 'utf8');
      expect(rules(copy).length).toBeGreaterThan(1000);
      expect(rules(copy)).toBe(rules(own));
      expect(copy).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
    });
  }
});
const src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const files = (dir) => readdirSync(new URL(`../src/${dir}`, import.meta.url)).filter(f => /\.(ts|css)$/.test(f)).map(f => `${dir}${f}`);
describe('the page sheet and sources', () => {
  it('loads the system first and names no literal colour of the prototype', () => {
    const css = src('styles/corp_actions.css');
    expect(css.indexOf("@import './spec-v1.2.css'")).toBeLessThan(css.indexOf("@import './edge-canonical.css'"));
    const own = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(own).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);                    // every colour is a token
  });
  it('no focus mark in blue (decision 13): the page\'s own focus rules draw with --focus-ring', () => {
    const css = src('styles/corp_actions.css').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/:focus/.test(sel)) expect(body, sel).not.toMatch(/--blue|#0070f3/);
  });
  it('draws no rail of its own (D8) and asks no outside logo host (D7)', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).not.toMatch(/apprail|<nav\b/);
    for (const f of [...files(''), ...files('styles/')]) expect(src(f), f).not.toMatch(/assets\.stockbit\.com|https?:\/\//);
  });
});
