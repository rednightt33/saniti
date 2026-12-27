/* setups.json is data: what is wrong with it stops the start and is named. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { KIND_NAMES } from '../src/kinds.ts';
import { readBook } from '../src/setups.ts';
import { book } from './made-up.ts';

const copy = () => JSON.parse(JSON.stringify(book)), no = (f: (b: any) => void, why: RegExp) => { const b = copy(); f(b); assert.throws(() => readBook(b, KIND_NAMES), why) };
test('the shipped file reads: four setups on one ticker', () => { assert.deepEqual(book.watch, [{ ticker: 'CRYPTO:HYPE', setups: ['merah_a', 'merah_c', 'merah_d', 'merah_e'] }]); assert.equal(book.setups.length, 4) });
test('a wrong entry is refused by name', () => {
  no(b => { b.setups[1].id = 'merah_a' }, /merah_a.*twice/); no(b => { b.setups[0].conditions[1].kind = 'moon' }, /merah_a.*condition 2.*"moon" does not exist/); no(b => { b.setups[0].conditions[0].tf = '2h' }, /condition 1.*tf must be one of/);
  no(b => { delete b.setups[0].conditions[0].at_least }, /opens the standby/); no(b => { b.setups[0].stop.emergency_r = .5 }, /beyond the stop/); no(b => { b.setups[0].order = 'together' }, /since_first needs a sequence/);
  no(b => { b.setups[0].paper = null }, /paper.*risk_pct/); no(b => { b.watch[0].setups.push('merah_z') }, /"merah_z" does not exist/); no(b => { b.setups[2].target = { r: 0 } }, /target.*over 0/);
});
test('an IDX stock is refused with the reason, not read wrongly', () => no(b => { b.watch.push({ ticker: 'BBCA', setups: ['merah_a'] }) }, /BBCA.*closes at night/));
