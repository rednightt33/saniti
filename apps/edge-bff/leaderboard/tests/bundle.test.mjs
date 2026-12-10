/* EXEC-LEADERBOARD (plain JS: node types are not in the page tsconfig): the production build (`npm run build` ->
   ../static/leaderboard-app) carries no fixture code or made-up data (decision 14: no dummy or preview mode), no outside
   host, no recorded session of the prototype (AUDIT D-25), its data paths, the shell's Open in Terminal and theme, and no
   date of its own (decision 12: the date is the newest data). */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../../static/leaderboard-app/assets/', import.meta.url);
describe.skipIf(!existsSync(dir))('the production bundle', () => {
  const js = () => readdirSync(dir).filter(n => n.endsWith('.js')).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  it('has no fixture, preview or dummy machinery and no outside host', () => {
    const t = js();
    expect(t).not.toContain('tests/fixture');
    expect(t).not.toMatch(/Example Tbk|fakeSha|useFixture|exportExt|edge-pack-data|EdgeLeaderboard|Preview · dummy|dummy where marked/);
    expect(t).not.toMatch(/owner_key":|csrf_token":"[A-Za-z0-9]/);
    expect(t).not.toMatch(/storageapi\.dev|X-Amz-|fonts\.googleapis|https?:\/\/(?!www\.w3\.org)/);
  });
  it('reads edge-bff\'s Leaderboard routes and the contract\'s files', () => {
    const t = js();
    expect(t).toMatch(/["'`]\/api\/v1\/leaderboard["'`]/);
    for (const f of ['leaderboard-day', 'leaderboard-nonreg', 'overview-meta', 'overview-series', 'overview-stocks']) expect(t).toContain(f);
    expect(t).toMatch(/\/group`|\/group["']/); expect(t).toMatch(/\/custom`|\/custom["']/);
  });
  it('keeps the decisions: the shell\'s Terminal and theme, Open in Terminal, no date picker, no date in the code', () => {
    const t = js();
    expect(t).toContain('edge-nav'); expect(t).toContain('ml.symbol'); expect(t).toContain('edge-auth-monitor-theme');
    expect(t).toContain('Open in Terminal'); expect(t).not.toContain('Open in Screener');
    expect(t).not.toMatch(/2026-11-09|2026-12-0[0-9]|2026-11-1[0-9]/);
    expect(t).not.toMatch(/Acc\. days/);                                                  // decision 4
    expect(t).not.toContain('Last 20 sessions');                                          // the approved sp-cons window
    expect(t).not.toContain('lightweight-charts');
  });
  it('the page is served under its base', () => {
    const html = readFileSync(new URL('../index.html', dir), 'utf8');
    expect(html).toMatch(/<script src="\/leaderboard-app\/assets\/[^"]+\.js"><\/script>\s*<\/body>/);
    expect(html).not.toMatch(/<script type="module"/);
  });
});
