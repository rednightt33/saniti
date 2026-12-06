/* EXEC-BROKER-PNL P6, as the Corporate Actions page's (corp_actions/tests/styles.test.mjs): the page's copies of the EDGE
   design system (src/styles/spec-v1.2.css and edge-canonical.css) hold the system's own rules as they are
   (.claude/skills/edge-design-system/assets); the page sheet loads the system first, names no literal colour (the
   prototype's #7928ca, #d62839, #f5a623, rgba shadows are tokens now), draws its focus marks with --focus-ring (decision
   13, never blue), and the page draws no rail and no theme button of its own (D-07, D-08) and asks no outside host. */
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
  it('loads the system first and names no literal colour', () => {
    const css = src('styles/broker_pnl.css');
    expect(css.indexOf("@import './spec-v1.2.css'")).toBeLessThan(css.indexOf("@import './edge-canonical.css'"));
    const own = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(own).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    expect(own).not.toMatch(/min-width:\s*1024px/);                                 // D-17: no fixed desktop width
  });
  it('no focus mark in blue (decision 13): the page\'s own focus rules draw with --focus-ring', () => {
    const css = src('styles/broker_pnl.css').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/:focus/.test(sel)) expect(body, sel).not.toMatch(/--blue|#0070f3/);
  });
  it('draws no rail or theme button of its own and asks no outside host', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).not.toMatch(/apprail|<nav\b|id="thm"/);
    for (const f of [...files(''), ...files('styles/')]) expect(src(f), f).not.toMatch(/https?:\/\//);
  });
  it('every word the page shows is in words.ts: no sentence in the drawing modules', () => {
    for (const f of ['app.ts', 'cards.ts', 'windows.ts', 'controls.ts', 'groups.ts', 'lw.ts', 'search.ts', 'logos.ts']) {
      const code = src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code.match(/>[A-Z][a-z]+ [a-z]+ [a-z]+[^<]*</g) ?? [], f).toEqual([]);
    }
  });
});
