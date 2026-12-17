/* EXEC-CHART-PATTERNS F3, as the Leaderboard page's (leaderboard/tests/styles.test.mjs): the page's copies of the EDGE design
   system hold the system's own rules as they are; the page sheet loads the system first, names no literal colour, draws
   its focus marks with --focus-ring (decision 13, never blue), the page draws no rail and no theme button of its own and
   asks no outside host. */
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
    const css = src('styles/pattern_scan.css');
    expect(css.indexOf("@import './spec-v1.2.css'")).toBeLessThan(css.indexOf("@import './edge-canonical.css'"));
    expect(css.replace(/\/\*[\s\S]*?\*\//g, '')).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
  it('no focus mark in blue (decision 13): the page\'s own focus rules draw with --focus-ring', () => {
    const css = src('styles/pattern_scan.css').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/:focus/.test(sel)) expect(body, sel).not.toMatch(/--blue|#0070f3/);
  });
  it('the pattern area is a neutral blue tint, never red (the user 2026-12-17)', () => {
    expect(src('chart.ts')).toMatch(/fill="var\(--blue-bg\)"/);
  });
  it('draws no rail or theme button of its own, forces no theme and asks no outside host', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).not.toMatch(/apprail|<nav\b|id="thm"/);
    for (const f of [...files(''), ...files('styles/')]) expect(src(f), f).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    expect(src('main.ts')).toContain('edge-auth-monitor-theme');
    for (const f of files('')) expect(src(f), f).not.toMatch(/dataset\.theme\s*=\s*['"]light['"]/);
  });
});
