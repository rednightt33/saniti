/* EXEC-LEADERBOARD, as the Broker P&L page's (broker_pnl/tests/styles.test.mjs): the page's copies of the EDGE design
   system hold the system's own rules as they are; the page sheet loads the system first, names no literal colour, draws
   its focus marks with --focus-ring (decision 13, never blue), the page draws no rail and no theme button of its own,
   asks no outside host, and every word it shows is in words.ts (decision 8). */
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
    const css = src('styles/leaderboard.css');
    expect(css.indexOf("@import './spec-v1.2.css'")).toBeLessThan(css.indexOf("@import './edge-canonical.css'"));
    const own = css.replace(/\/\*[\s\S]*?\*\//g, '');
    expect(own).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });
  it('no focus mark in blue (decision 13): the page\'s own focus rules draw with --focus-ring', () => {
    const css = src('styles/leaderboard.css').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/:focus/.test(sel)) expect(body, sel).not.toMatch(/--blue|#0070f3/);
  });
  it('draws no rail or theme button of its own, forces no theme and asks no outside host', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    expect(html).not.toMatch(/apprail|<nav\b|id="thm"/);
    for (const f of [...files(''), ...files('styles/')]) expect(src(f), f).not.toMatch(/https?:\/\/(?!www\.w3\.org)/);
    expect(src('main.ts')).toContain('edge-auth-monitor-theme');                       // D-22: the shell's theme
    for (const f of files('')) expect(src(f), f).not.toMatch(/dataset\.theme\s*=\s*['"]light['"]/);
  });
  it('every sentence the page shows is in words.ts: none in the drawing modules', () => {
    for (const f of ['app.ts', 'cards.ts', 'windows.ts', 'charts.ts', 'table.ts', 'dialogs.ts']) {
      const code = src(f).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code.match(/>[A-Z][a-z]+ [a-z]+ [a-z]+ [a-z]+[^<]*</g) ?? [], f).toEqual([]);
    }
  });
  it('every fetch is in the data module (one place for the wire names)', () => {
    for (const f of files('')) if (f !== 'data.ts') expect(src(f), f).not.toMatch(/\bfetch\(|edge\.send\(/);
    for (const f of files('')) if (f !== 'data.ts' && f !== 'types.ts') expect(src(f), f).not.toMatch(/fnet_1d|top3_score|value_1m|prem_pct|inst_top_broker/);
  });
});
