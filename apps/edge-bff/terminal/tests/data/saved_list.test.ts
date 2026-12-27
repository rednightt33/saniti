/* ERRORS M1101 (the check of 2026-12-24, A10-F1): the indicators of chart 1 are one list for every open tab; a tab writes its own
   difference on what is stored now, never its whole copy. */
import { describe, expect, it } from 'vitest';
import { mergeSaved, pairUp, type Mine } from '../../src/data/savedList';

const e = (def: string, params: object = {}, id?: string) => JSON.stringify({ def, params, on:true, ...(id ? { pid:id } : {}) });
const ema = e('ema', { n:20 }), rsi = e('rsi', { n:14 }, 'a'.repeat(16)), fl34 = e('FL34', {}, 'b'.repeat(16)), fl31 = e('FL31', {}, 'c'.repeat(16)), fl52 = (t: string) => e('FL52', { brokers:['AK'], brokers_ticker:t });
const kept = (held: string[], mine: string[] = held): Mine[] => mine.map(json => { const was = held.indexOf(json); return was < 0 ? { json } : { json, was } });

describe('one list, several tabs', () => {
  it('what another tab added stays when this one adds', () => {
    const held = [ema, rsi];
    expect(mergeSaved(held, [...kept(held), { json:fl31 }], [ema, rsi, fl34])).toEqual([ema, rsi, fl34, fl31]);
  });
  it('and in the middle of the list it stays after the entry it stood after', () => {
    expect(mergeSaved([ema, rsi], kept([ema, rsi]), [fl34, ema, fl31, rsi])).toEqual([fl34, ema, fl31, rsi]);
  });
  it('what another tab removed is not brought back, what this tab removed goes', () => {
    expect(mergeSaved([ema, rsi, fl34], kept([ema, rsi, fl34]), [ema, fl34])).toEqual([ema, fl34]);
    expect(mergeSaved([ema, rsi, fl34], kept([ema, rsi, fl34], [ema, fl34]), [ema, rsi, fl34, fl31])).toEqual([ema, fl34, fl31]);
  });
  it('a setting changed elsewhere stays, one changed here wins', () => {
    const rsi9 = e('rsi', { n:9 }, 'a'.repeat(16)), rsi21 = e('rsi', { n:21 }, 'a'.repeat(16));
    expect(mergeSaved([ema, rsi], kept([ema, rsi]), [ema, rsi9])).toEqual([ema, rsi9]);
    expect(mergeSaved([ema, rsi], [{ json:ema, was:0 }, { json:rsi21, was:1 }], [ema, rsi9])).toEqual([ema, rsi21]);
  });
  it('an entry without an id whose settings each tab resolves for its ticker is one entry, not two', () => {
    const mine = e('FL52', { brokers:['ZP'], brokers_ticker:'MIKA', from:'2026-01-02' });
    expect(mergeSaved([fl52('MIKA')], [{ json:mine, was:0 }], [fl52('ANTM')])).toEqual([mine]);
    expect(pairUp([ema, ema], [ema, e('ema', { n:50 }), rsi])).toEqual([0, 1]);
  });
  it('the order this tab gave is kept, the same list gives itself', () => {
    expect(mergeSaved([ema, rsi, fl34], [{ json:fl34, was:2 }, { json:ema, was:0 }, { json:rsi, was:1 }], [ema, rsi, fl34])).toEqual([fl34, ema, rsi]);
    expect(mergeSaved([ema, ema, rsi], [{ json:ema, was:0 }, { json:ema, was:1 }, { json:rsi, was:2 }], [ema, ema, rsi])).toEqual([ema, ema, rsi]);
  });
});
