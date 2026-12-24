// EXEC-TERMINAL-REFINE R4 (the user 2026-12-15: removing AK gave CC the colour AK had): a broker's colour in Broker inventory
// is its own (data/brokerColors.ts), the same on the right panel, its window, FL23 and FL52, and never moves when another
// broker leaves a list. R3: the line a pointer is on (app/invSpot.ts nearestLine).
import { describe, expect, it } from 'vitest';
import { brokerColors, INV_PALETTE } from '../../src/data/brokerColors';
import { nearestLine } from '../../src/app/invSpot';

const cols = (c: ReturnType<typeof brokerColors>, codes: string[]) => Object.fromEntries(codes.map(b => [b, c.color(b)]));

describe('broker colours (R4)', () => {
  it('a list takes the palette in its order, as before', () => {
    const c = brokerColors(); c.hold('panel', ['LG', 'AK', 'CC', 'YU']);
    expect(cols(c, ['LG', 'AK', 'CC', 'YU'])).toEqual({ LG:INV_PALETTE[0], AK:INV_PALETTE[1], CC:INV_PALETTE[2], YU:INV_PALETTE[3] });
  });
  it('taking a broker off never changes another broker\'s colour (the user\'s AK and CC)', () => {
    const c = brokerColors(); c.hold('panel', ['LG', 'AK', 'CC', 'YU', 'ZP', 'DX']);
    const before = cols(c, ['LG', 'CC', 'YU', 'ZP', 'DX']);
    c.hold('panel', ['LG', 'CC', 'YU', 'ZP', 'DX']);
    expect(cols(c, ['LG', 'CC', 'YU', 'ZP', 'DX'])).toEqual(before);
    expect(c.color('CC')).not.toBe(INV_PALETTE[1]);
  });
  it('a broker added takes a free colour, never one a listed broker has', () => {
    const c = brokerColors(); c.hold('panel', ['LG', 'AK', 'CC']); c.hold('panel', ['LG', 'CC']);
    c.hold('panel', ['LG', 'CC', 'BK']);
    const used = new Set([c.color('LG'), c.color('CC')]);
    expect(used.has(c.color('BK'))).toBe(false);
  });
  it('a broker that comes back (an undo) takes its colour again while it is free', () => {
    const c = brokerColors(); c.hold('panel', ['LG', 'AK', 'CC']); const ak = c.color('AK');
    c.hold('panel', ['LG', 'CC']); c.hold('panel', ['LG', 'AK', 'CC']);
    expect(c.color('AK')).toBe(ak);
  });
  it('the panel and an indicator (FL23, FL52) agree on a broker both hold', () => {
    const c = brokerColors(); c.hold('panel', ['LG', 'AK', 'CC']); c.hold('ind1', ['CC', 'ZP', 'AK']);
    expect(c.color('CC')).toBe(INV_PALETTE[2]); expect(c.color('AK')).toBe(INV_PALETTE[1]);
    expect(new Set(['LG', 'AK', 'CC', 'ZP'].map(b => c.color(b))).size).toBe(4);
    c.hold('panel', ['LG', 'CC']);                                       // AK leaves the panel, the indicator still holds it
    expect(c.color('AK')).toBe(INV_PALETTE[1]);
    c.release('ind1'); c.hold('panel', ['LG', 'CC', 'YU']);              // the indicator removed: AK's colour is free again
    expect(c.color('YU')).toBe(INV_PALETTE[1]);
  });
  it('ten brokers on one list have ten colours; a list past the palette keeps them distinct where it can', () => {
    const ten = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'A9', 'B0'];
    const c = brokerColors(); c.hold('fl52', ten);
    expect(new Set(ten.map(b => c.color(b))).size).toBe(10);
    c.hold('panel', ['Z1', 'Z2', 'Z3']);                                 // every colour in use: Z1..Z3 distinct among themselves
    expect(new Set(['Z1', 'Z2', 'Z3'].map(b => c.color(b))).size).toBe(3);
    const a5 = c.color('A5'); c.hold('panel', ['Z1', 'Z3']);             // still no colour moves when one leaves
    expect(c.color('A5')).toBe(a5);
  });
  it('a page built again (clear) keeps the remembered colours for the same brokers', () => {
    const c = brokerColors(); c.hold('panel', ['LG', 'AK', 'CC']); c.hold('panel', ['LG', 'CC']); const cc = c.color('CC');
    c.clear(); c.hold('panel', ['CC', 'LG']);
    expect(c.color('CC')).toBe(cc);
  });
});

describe('the line under the pointer (R3)', () => {
  it('the nearest line within 6 px, none farther', () => {
    expect(nearestLine([10, 40, 42, null], 41)).toBe(1);
    expect(nearestLine([10, 40, 43, null], 42.6)).toBe(2);
    expect(nearestLine([10, 40], 25)).toBe(-1);
    expect(nearestLine([null, NaN, 100], 106)).toBe(2);
    expect(nearestLine([], 0)).toBe(-1);
  });
});
