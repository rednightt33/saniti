/* EXEC-BROKER-PNL P6 (plain JS: node types are not in the page tsconfig): the production build (`npm run build` ->
   ../static/broker_pnl-app) carries no fixture code or made-up data, no outside host, no rail or theme button of its own,
   no Client filter (UD118), no KPI tiles (D-06), its data paths and the shell's Open in Terminal. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../../static/broker_pnl-app/assets/', import.meta.url);
describe.skipIf(!existsSync(dir))('the production bundle', () => {
  const js = () => readdirSync(dir).filter(n => n.endsWith('.js')).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  it('has no fixture entry, made-up data or bucket address', () => {
    const t = js();
    expect(t).not.toContain('tests/fixture');
    expect(t).not.toMatch(/PT Contoh|__heal|__calls|fixtureSnapshot|Dummy data/);
    expect(t).not.toMatch(/storageapi\.dev|X-Amz-|fonts\.googleapis/);
    expect(t).toMatch(/["'`]\/api\/v1\/broker_pnl["'`]/);
    expect(t).toMatch(/["'`]\/api\/v1\/broker_pnl_lab["'`]/);
    expect(t).toContain('broker_pnl-meta');
    expect(t).toContain('broker_pnl_lab.custom');
  });
  it('keeps the decisions: the shell\'s Terminal and theme, no Client filter, no KPI tiles, no date in the code', () => {
    const t = js();
    expect(t).toContain('edge-nav');
    expect(t).toContain('edge-auth-monitor-theme');
    // UD118: the Client filter (Institution / Individual) is gone; UD162's broker class "Institutional-heavy" is not it
    expect(t).not.toMatch(/\bInstitution\b|Individual|clientType/);
    expect(t).not.toMatch(/kpiHtml|Stocks underwater|Foreign share/);               // D-06
    expect(t).not.toMatch(/2026-11-09|2026-12-0[0-9]/);                              // the dates come from the files
    expect(t).toContain('lightweight-charts');
  });
  it('names no Accumulation criterion: the criteria come from edge-bff (catalog/broker_pnl_criteria.json)', () => {
    const t = js(), file = JSON.parse(readFileSync(new URL('../../catalog/broker_pnl_criteria.json', import.meta.url), 'utf8'));
    expect(t).toMatch(/["'`]\/criteria["'`]|\/criteria`/);
    for (const c of file.criteria) for (const text of [c.label, c.tip, c.why]) expect(t, `${c.id}: ${text}`).not.toContain(text);
    expect(t).not.toMatch(/Bought on weakness|Steady buying|Net buy ≥/);
  });
  it('names no price-return horizon: the columns come from broker_pnl-returns (UD129, the publisher\'s RETURNS)', () => {
    const t = js();
    expect(t).toContain('broker_pnl-returns');
    expect(t).not.toMatch(/["'`]1W["'`]|r_1w|r_ytd/);
    expect(t).toContain('edge.broker_pnl.scatter');                                // UD130, shared/edge-session.ts STORAGE
    expect(t).toContain('edge.broker_pnl.search_group');                           // the ticker search's Group by sector
    expect(t).toContain('/api/terminal/v1/reference/logos');                       // the issuer logos (shared/issuer-logos.ts)
  });
  it('the page is served under its base', () => {
    const html = readFileSync(new URL('../index.html', dir), 'utf8');
    expect(html).toMatch(/<script src="\/broker_pnl-app\/assets\/[^"]+\.js"><\/script>\s*<\/body>/);
    expect(html).not.toMatch(/<script type="module"/);
  });
});
