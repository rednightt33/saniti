/* UD665: the EDGE mark beside an indicator's name follows the registries' EDGE collection, not the name: its ids are built into the page. */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { expect, it } from 'vitest';
const at = p => new URL(p, import.meta.url), out = at('../../static/screener2-app/assets/'), rows = k => { const r = JSON.parse(readFileSync(at(`../../terminal/src/data/${k}Registry.json`), 'utf8')); return r.indicators ?? r };

it.skipIf(!existsSync(out))('the built page holds the ids of the EDGE collection', () => {
  const own = [...rows('ind'), ...rows('flow')].filter(r => r.collections?.includes('EDGE')).map(r => r.id);
  expect(own).toContain('I67');                                             // "3-Timeframe Momentum" in the new Screener's catalog
  const js = readdirSync(out).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL(f, out), 'utf8')).join('');
  const lists = [...js.matchAll(/["`'](?:I\d+|FL\d+)["`'](?:,["`'](?:I\d+|FL\d+)["`'])+|["`'](?:I|FL)\d+(?:[.,|](?:I|FL)\d+)+["`']/g)].map(m => m[0].match(/(?:I|FL)\d+/g));
  expect(lists).toContainEqual(own);
});
