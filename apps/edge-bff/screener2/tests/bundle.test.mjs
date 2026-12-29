/* The built page (../static/screener2-app, npm run build): one classic script, no inline script (the sub-app policy forbids it), nothing invented in it. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
const out = new URL('../../static/screener2-app/', import.meta.url);
describe.skipIf(!existsSync(out))('the build', () => {
  const html = existsSync(out) ? readFileSync(new URL('index.html', out), 'utf8') : '', assets = existsSync(out) ? readdirSync(new URL('assets/', out)) : [];
  it('is one script and one sheet, and one file for what a press opens, each named by its content', () => { expect(assets.sort().map(f => f.replace(/-[\w-]{8}\./, '-*.'))).toEqual(['index-*.js', 'press-*.js', 'style-*.css']); expect(html.match(/<script\b[^>]*>/g)).toEqual([expect.stringMatching(/^<script src="\/screener2-app\/assets\/index-[\w-]+\.js">$/)]) });
  it('stays light, and carries neither a list of indicators nor the mockup\'s stocks', () => { const js = readFileSync(new URL('assets/' + assets.find(f => f.startsWith('index-')), out), 'utf8'); expect(html).not.toMatch(/press-/) /* asked for once the page stands */; expect(js.length).toBeLessThan(172_000) /* 170 KB, 64 KB as sent, 10 KB of it the Columns menu in groups (UD1031); 160,000 before it. The user 2026-12-29, UD1043: "Kirim dan naikkan batas" */; expect(js).not.toMatch(/Data buatan|Klinger|Supertrend/); expect(html).not.toMatch(/Data buatan/) });
});
