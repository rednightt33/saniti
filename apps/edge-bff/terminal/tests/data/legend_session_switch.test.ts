// UD251 (the user 2026-12-14): the Session lines switch is in the legend line only (app/chart.ts legendSessionSwitch), on
// 5M, 15M and 1H; "Opsi A — saklar tidak ditampilkan di 4H" (4H draws its lines only zoomed in, so a switch there seemed
// broken); a daily, weekly or monthly chart has no session lines, so no switch. The look of the switch, its place right
// after the date and the toolbar without one are measured in the browser (look_check11.mjs, multichart_check.mjs).
import { describe, expect, it } from 'vitest';
import { legendSessionSwitch } from '../../src/app/chart';

const ctx = (tf: string, lines = true) => ({ M:{ tf }, sessionLines:lines ? { on:() => true, set:() => {} } : undefined }) as any;

describe('the legend\'s Session lines switch (UD251)', () => {
  it('none on 4H, whatever its case', () => {
    expect(legendSessionSwitch(ctx('4h'))).toBeNull();
    expect(legendSessionSwitch(ctx('4H'))).toBeNull();
  });
  it('none on a chart without session lines (D, W, M)', () => {
    for (const tf of ['D', 'W', 'M']) expect(legendSessionSwitch(ctx(tf, false))).toBeNull();
  });
});
