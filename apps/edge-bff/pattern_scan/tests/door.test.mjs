/* PAGE_LOAD_ARCHITECTURE.md section 3a: what this page reads while it opens is sent with the click at its next opening, when its address
   passes the shell's door (shared/opening-ask.ts READ): the kept candles' request does at its longest (CP241). Untyped JavaScript
   because it reads a source file (node:fs; the page's TypeScript has no Node typings, as bundle.test.mjs). */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { ASK_MOST } from '../src/ahead.ts';
import { candlesUrl } from '../src/api.ts';

it('the longest request of kept candles passes the door that sends a page\'s reads with the click', () => {
  const src = readFileSync(new URL('../../shared/opening-ask.ts', import.meta.url), 'utf8'), READ = new RegExp(/const READ = \/(.+)\/;/.exec(src)[1]);
  const four = Array.from({ length: ASK_MOST }, (_, i) => 'A' + String(1000 + i).slice(1));
  expect(candlesUrl('strict', { '15m': four.slice(0, 15), '1h': four.slice(15, 30), '4h': four.slice(30, 45), '1D': four.slice(45) })).toMatch(READ);
  expect(candlesUrl('loose', { '4h': ['AAAA', 'BBBB'] })).toBe('/api/pattern-scan/v1/candles?profile=loose&4h=AAAA,BBBB');
});
