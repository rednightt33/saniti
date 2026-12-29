/* The built page (../static/ai_screener-app, npm run build): one classic script, no inline script (the sub-app policy forbids it), light, and neither a list of indicators nor a figure in it. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const out = new URL('../../static/ai_screener-app/', import.meta.url);
describe.skipIf(!existsSync(out))('the build', () => {
  const html = existsSync(out) ? readFileSync(new URL('index.html', out), 'utf8') : '', assets = existsSync(out) ? readdirSync(new URL('assets/', out)) : [];
  it('is one script and one sheet, both named by their content', () => { expect(assets.sort().map(f => f.replace(/-[\w-]{8}\./, '-*.'))).toEqual(['index-*.js', 'style-*.css']); expect(html.match(/<script\b[^>]*>/g)).toEqual([expect.stringMatching(/^<script src="\/ai_screener-app\/assets\/index-[\w-]+\.js">$/)]) });
  it('stays light, and asks no model itself', () => { const js = readFileSync(new URL('assets/' + assets.find(f => f.endsWith('.js')), out), 'utf8'); expect(js.length).toBeLessThan(149_000) /* 147 KB, 56 KB as sent, 20 KB of it (8 KB as sent) the tables (UD989 phase 2, src/tables.ts; the larger page is told and asked with its deploy, UD1001); before it 126 KB, 46 KB as sent, 11 KB of it a long answer's window (UD947: shared/expand-window.ts, the fitting of whole rows, list.ts); before it 113 KB, 41 KB as sent, 9 KB of it the search history (UD938); before it 101 KB: 94 KB with the answers about one stock (UD934, UD935), 2.5 KB of shared/table-rove.ts, which every page runs (M1469), and what @ chooses (UD936) */; expect(js).not.toMatch(/openrouter|Klinger|Supertrend/i) });
});
