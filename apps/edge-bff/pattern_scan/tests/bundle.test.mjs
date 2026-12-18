/* EXEC-CHART-PATTERNS F3 (plain JS: node types are not in the page tsconfig): the production build (`npm run build` ->
   ../static/pattern_scan-app) carries no fixture code or made-up data, no outside host, its data paths (CONTRACT.md section
   3), the shell's Open in Terminal and theme, and no date or ticker of its own. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../../static/pattern_scan-app/assets/', import.meta.url);
describe.skipIf(!existsSync(dir))('the production bundle', () => {
  const js = () => readdirSync(dir).filter(n => n.endsWith('.js')).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  it('has no fixture machinery, made-up data or outside host', () => {
    const t = js();
    expect(t).not.toMatch(/tests\/fixture|tests\/look|make\.mjs|LAST_DAY|Example data|__set|csrf-look/);
    expect(t).not.toMatch(/storageapi\.dev|X-Amz-|fonts\.googleapis|https?:\/\/(?!www\.w3\.org)/);
    expect(t).not.toMatch(/20\d\d-\d\d-\d\d/);                                         // no date of its own: the data's
  });
  it('reads edge-bff\'s Pattern Scan routes, the candles from the published files (CP70 B) and the Terminal\'s logos', () => {
    const t = js();
    expect(t).toContain('/api/pattern-scan/v1');
    expect(t).toContain('/scan'); expect(t).not.toContain('/bars?ticker=');
    expect(t).toContain('/api/terminal/v1'); expect(t).toContain('/bundle');
    expect(t).toContain('/api/terminal/v1/logo/'); expect(t).toContain('/api/terminal/v1/reference/logos');
  });
  it('keeps the decisions: Potential names, no score, the shell\'s Terminal and theme', () => {
    const t = js();
    expect(t).toContain('Potential '); expect(t).not.toMatch(/\bScore\b|Conviction/);
    expect(t).toContain('edge-nav'); expect(t).toContain('ml.symbol'); expect(t).toContain('edge-auth-monitor-theme');
    expect(t).not.toContain('lightweight-charts');
  });
  it('the page is served under its base, one classic script at the end of the body', () => {
    const html = readFileSync(new URL('../index.html', dir), 'utf8');
    expect(html).toMatch(/<script src="\/pattern_scan-app\/assets\/[^"]+\.js"><\/script>\s*<\/body>/);
    expect(html).not.toMatch(/<script type="module"/);
    expect(html).not.toMatch(/Example data/);
  });
});
