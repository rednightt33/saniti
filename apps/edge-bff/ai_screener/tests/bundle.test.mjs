/* The built page (../static/ai_screener-app, npm run build): one classic script, no inline script (the sub-app policy forbids it), light, and neither a list of indicators nor a figure in it. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const out = new URL('../../static/ai_screener-app/', import.meta.url);
describe.skipIf(!existsSync(out))('the build', () => {
  const html = existsSync(out) ? readFileSync(new URL('index.html', out), 'utf8') : '', assets = existsSync(out) ? readdirSync(new URL('assets/', out)) : [];
  it('is one script and one sheet, both named by their content', () => { expect(assets.sort().map(f => f.replace(/-[\w-]{8}\./, '-*.'))).toEqual(['index-*.js', 'style-*.css']); expect(html.match(/<script\b[^>]*>/g)).toEqual([expect.stringMatching(/^<script src="\/ai_screener-app\/assets\/index-[\w-]+\.js">$/)]) });
  it('stays light, and asks no model itself', () => { const js = readFileSync(new URL('assets/' + assets.find(f => f.endsWith('.js')), out), 'utf8'); expect(js.length).toBeLessThan(100_000) /* 94 KB, 34 KB as sent, with the answers about one stock (UD934, UD935) */; expect(js).not.toMatch(/openrouter|Klinger|Supertrend/i) });
});
