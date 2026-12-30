/* The production build carries no made-up data, no outside host, its own data path, and no setting of EDGE Volatile (UD666). */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const dir = new URL('../../static/strategy_monitor-app/assets/', import.meta.url);
describe.skipIf(!existsSync(dir))('the production bundle', () => {
  const js = () => readdirSync(dir).filter(n => n.endsWith('.js')).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  it('no fixture, no example control of the mockup, no outside host', () => { const t = js(); expect(t).not.toMatch(/__set|tests\/look|Made up|mockbar|example data/i); expect(t).not.toMatch(/https?:\/\/(?!www\.w3\.org)/) });
  it('reads edge-bff alone and leaves the indicators\' formulas and settings to the engine', () => { const t = js(); expect(t).toContain('/api/strategy/v1'); expect(t).not.toMatch(/alpha_volatile|ma_length|lookback|z_multiplier|pullback_tuner/) });
  it('served under its base, one classic script at the end of the body', () => { const h = readFileSync(new URL('../index.html', dir), 'utf8'); expect(h).toMatch(/<script src="\/strategy_monitor-app\/assets\/[^"]+\.js"><\/script>\s*<\/body>/); expect(h).not.toMatch(/type="module"|mockbar/) });
});
/* EXEC-INDICATOR-BOARD stage 3 */
const lab = new URL('../../static/strategy_monitor-app-lab/assets/', import.meta.url);
describe.skipIf(!existsSync(dir) || !existsSync(lab))('the Indicators tab', () => {
  const read = (d, ends) => readdirSync(d).filter(n => n.endsWith(ends)).map(f => readFileSync(new URL(f, d), 'utf8')).join('\n');
  it('is in the admin\'s build alone, with a worker of its own', () => { expect(read(dir, '.js')).not.toMatch(/data-t="ind"|dv_trap|Add indicator/); expect(read(dir, '.css')).not.toContain('tabInd'); expect(readdirSync(dir).some(n => /worker/.test(n))).toBe(false); expect(read(lab, '.js')).toContain('data-t="ind"'); expect(readdirSync(lab).filter(n => /^worker-.*\.js$/.test(n))).toHaveLength(1) });
  it('is served under its own base, without an outside host', () => { expect(readFileSync(new URL('../index.html', lab), 'utf8')).toMatch(/<script src="\/strategy_monitor-app\/lab\/assets\/[^"]+\.js"><\/script>\s*<\/body>/); expect(read(lab, '.js')).not.toMatch(/https?:\/\/(?!www\.w3\.org)/); expect(read(lab, '.js')).not.toMatch(/tests\/look|made-up/) });
  it('styles itself alone', () => { const css = readFileSync(new URL('../src/board/board.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@[^{]+\{/g, ''), own = /^(:root\.dark )?(#tabInd|#actInd|#toast button|:is\(#tabInd|:is\(\.ind-|\.dialog\.ind-|\.dr-menu\.ctx\.ind-|\.ind-)/; let n = 0; for (const [, sel] of css.matchAll(/([^{}]+)\{[^{}]*\}/g)) for (const q of sel.split(/,(?![^(]*\))/)) { n++; expect(q.trim(), q).toMatch(own) } expect(n).toBeGreaterThan(120) });
});
describe('the page\'s sheet', () => {
  const css = f => readFileSync(new URL(`../src/styles/${f}`, import.meta.url), 'utf8').replace(/\/\*[^]*?\*\//g, '');
  it('comes after Pattern Scan\'s and the shared parts', () => expect([...css('strategy_monitor.css').matchAll(/@import '([^']+)'/g)].map(m => m[1])).toEqual(['../../../pattern_scan/src/styles/pattern_scan.css', '../../../shared/legend.css', '../../../shared/even-gaps.css', '../../../shared/telegram-link.css', './page.css', './ai.css']));
  it('the AI Trader tab styles itself alone: its rules reach no other tab (its .cs and .pv once moved the Setups and the chart, 2026-12-28)', () => {
    const own = ['#tabAi', '.aid', '.pg', '#tabs ', '.actions[hidden]', '.wk[hidden]'], all = css('ai.css').replace(/\/\*[\s\S]*?\*\//g, '').replace(/@[^{]+\{/g, ''); let n = 0;
    for (const [, sel] of all.matchAll(/([^{}]+)\{[^{}]*\}/g)) for (const s of sel.split(/,(?![^(]*\))/)) { n++; expect(own.some(o => s.trim().startsWith(o)), s).toBe(true) } expect(n).toBeGreaterThan(80);
  });
  it('draws no focus in blue and hides nothing of the mockup\'s strip', () => { for (const [, sel, body] of css('page.css').matchAll(/([^{}]+)\{([^{}]*)\}/g)) if (/:focus/.test(sel)) expect(body, sel).not.toMatch(/--blue/); expect(css('page.css')).not.toContain('mockbar') });
});
