/* UD657 (the user 2026-12-25: "banyak space kosong yang sebenarnya bisa digunakan untuk membuat indikator terlihat lebih jelas";
   "Bangun pilihan B"): the room an indicator's own pane keeps above its drawing (app/paneRoom.ts). */
import { describe, expect, it } from 'vitest';
import { PANE_TOP, paneTop } from '../../src/app/paneRoom';

const row = (o: Partial<Parameters<typeof paneTop>[1]> = {}) => ({ height:24, boxes:false, narrow:false, strip:false, ...o });
describe('the room above the drawing of an indicator\'s pane', () => {
  it('a title of one line with nothing opaque on it: 8 %, however low the pane', () => {
    for (const pane of [40, 73, 95, 140, 400]) expect(paneTop(pane, row())).toBe(PANE_TOP);
    expect(paneTop(73, row({ height:30 }))).toBe(PANE_TOP);                       // a finger's buttons: still one line
  });
  it('filter boxes, or words on more lines, stand above the drawing (ERRORS M1411), up to 65 % of a low pane', () => {
    expect(paneTop(100, row({ height:28, boxes:true }))).toBeCloseTo(0.37);
    expect(paneTop(100, row({ height:46 }))).toBeCloseTo(0.55);
    expect(paneTop(80, row({ height:54, boxes:true }))).toBe(0.65);
    expect(paneTop(900, row({ height:28, boxes:true }))).toBe(PANE_TOP);          // a tall pane has that room in its 8 %
  });
  it('a chart too narrow for words and drawing side by side: under the words, half of the pane at most', () => {
    expect(paneTop(80, row({ narrow:true }))).toBeCloseTo(0.35);
    expect(paneTop(40, row({ narrow:true }))).toBe(0.5);
  });
  it('a row of cells keeps the room it had: it reaches across the pane', () => {
    expect(paneTop(60, row({ strip:true }))).toBeCloseTo(0.55);
    expect(paneTop(300, row({ strip:true }))).toBe(0.2);
  });
  it('a pane without a height yet', () => { expect(paneTop(0, row({ boxes:true }))).toBe(PANE_TOP) });
});
