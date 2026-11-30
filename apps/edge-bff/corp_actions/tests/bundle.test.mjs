/* EXEC-CORP-ACTION F5 (plain JS: node types are not in the page tsconfig): the production build (`npm run build` ->
   ../static/corp_actions-app) carries no fixture code or made-up document, no outside host, no rail of its own, its one
   data path and the Open in Terminal of the shell. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const dir = new URL('../../static/corp_actions-app/assets/', import.meta.url);
describe.skipIf(!existsSync(dir))('the production bundle', () => {
  const js = () => readdirSync(dir).filter(n => n.endsWith('.js')).map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  it('has no fixture entry, made-up document or bucket address', () => {
    const t = js();
    expect(t).not.toContain('tests/fixture');
    expect(t).not.toContain('PT Contoh');
    expect(t).not.toContain('__heal');
    expect(t).not.toMatch(/storageapi\.dev|X-Amz-|assets\.stockbit\.com/);
    expect(t).toMatch(/["'`]\/api\/v1\/corp_actions["'`]/);
    expect(t).toContain('corp_actions-events');
    expect(t).toContain('/api/terminal/v1/reference/logos');
  });
  it('keeps the decisions: the shell\'s Terminal, no rail, no fixed "today", no snapshot wording', () => {
    const t = js();
    expect(t).toContain('edge-nav');
    expect(t).toContain(' in Terminal');
    expect(t).not.toMatch(/edge:navigate|edge:open-terminal|data-apprail/);
    expect(t).not.toMatch(/2026-11-29|2026-11-09/);                                   // D3: no date written in the code
    expect(t).not.toMatch(/Snapshot, not live data|Monthly prices/);
  });
  it('the page is served under its base', () => {
    const html = readFileSync(new URL('../index.html', dir), 'utf8');
    expect(html).toMatch(/<script src="\/corp_actions-app\/assets\/[^"]+\.js"><\/script>\s*<\/body>/);
    expect(html).not.toMatch(/<script type="module"/);
  });
});
