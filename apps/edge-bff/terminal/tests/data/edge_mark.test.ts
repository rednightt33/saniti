/* UD665: the EDGE mark stands beside the names of the EDGE collection's indicators and no others, in the three lists. The new Screener's
   catalog has names of its own (I67 is "3-Timeframe Momentum"), so it asks the registries too (screener2/tests/edge_mark.test.mjs). */
// @ts-ignore node types are not part of the app's compile
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { EDGE_COLLECTION, EDGE_MARK, edgeMark } from '../../../shared/edge-mark';

const read = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
// read as text: an import here passes the public build's filter, which leaves the lab entries out
const rows = (p: string) => { const r = JSON.parse(read(`../../src/data/${p}.json`)); return r.indicators ?? r };
const all: { id: string; name: string; collections?: string[] }[] = [...rows('indRegistry'), ...rows('flowRegistry')];
const own = new Set(all.filter(r => r.collections?.includes(EDGE_COLLECTION)).map(r => r.id));

describe('the EDGE mark (UD665)', () => {
  it('is drawn for the collection only', () => {
    expect(own.size).toBeGreaterThan(10);
    expect(edgeMark(['EDGE'])).toBe(EDGE_MARK); expect(edgeMark(['Other'])).toBe(''); expect(edgeMark()).toBe('');
  });
  it('an indicator named EDGE is in the collection, and the other way round', () => {
    expect(all.filter(r => /^EDGE /.test(r.name) !== own.has(r.id)).map(r => `${r.id} ${r.name}`)).toEqual([]);
  });
  it('is the tab icon, at the address the shell asks for', () => {
    expect(read('../../../static/index.html')).toContain(`href="${EDGE_MARK.match(/src="([^"]+)"/)![1]}"`);
  });
});
