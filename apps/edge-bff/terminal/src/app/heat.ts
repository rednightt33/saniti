/* UD664 (the user 2026-12-26: "saya tidak mau membuat indikator ini publik in terms of how we visualize it"; "di indikator edge
   volatile ini ada dua opsi, mau display as is atau mendisplay as suhu pasar"; go "Bangun sekarang": "Original hanya untuk
   admin"; mockup edge_volatile_streak_logo_v2, part 1): the display "Market temperature" of an indicator whose registry entry
   says `served`. Its bars come from the site (data/volatile.ts, app/volatile.py), so the page knows how far, never of what.
     Whole market   the share of liquid IDX stocks oversold (green, up) and overbought (red, down) that session
     This stock     the stock's own level, 1 to 5: green up below its usual range, red down above it
   The public build holds this display alone (shared/release-filter.mjs puts the entry's `served` part over it); the lab build,
   the admin's, has both under one indicator, the setting Display choosing. */
import type { VolatileMarket, VolatileStock } from '../data/volatile';

export const MARKET = 'Whole market', STOCK = 'This stock', ORIGINAL = 'Original', TEMPERATURE = 'Market temperature';
/** a level's colours, the lightest first: oversold 1..5, overbought 1..5, then the ink of a normal session's word */
const LEVEL_INKS = ['#a9e6d6', '#6fd3ba', '#33b89b', '#0c9479', '#076a4d', '#ffc3c8', '#ff97a0', '#fb6472', '#e23446', '#a81c2c', '#6b6b6b'];
export const GREY = LEVEL_INKS.length - 1;

/** the session each candle stands for (a weekly or monthly one its last) -> what the candle shows; null: not measured */
export function marketValues(m: VolatileMarket | null, ends: readonly string[]): { up: (number | null)[]; dn: (number | null)[] } {
  const at = new Map((m?.d ?? []).map((d, i) => [d, i])), read = (a?: (number | null)[]) => ends.map(d => { const i = at.get(d); return i === undefined ? null : a?.[i] ?? null });
  return { up:read(m?.up), dn:read(m?.dn) };
}
export function stockValues(s: VolatileStock | null, ends: readonly string[]): { lv: (number | null)[]; ink: (number | null)[] } {
  const at = new Map((s?.d ?? []).map((d, i) => [d, s!.v[i]]));
  const lv = ends.map(d => at.get(d) ?? (s && d >= s.from && d <= s.through ? 0 : null));
  return { lv, ink:lv.map(v => v === null ? null : v > 0 ? v - 1 : v < 0 ? 4 - v : GREY) };
}
export const levelWords = (v: number): string => v > 0 ? `Oversold ${v}` : v < 0 ? `Overbought ${-v}` : 'Normal';
export const shareWords = (v: number): string => `${Math.abs(v) >= 9.95 ? Math.round(Math.abs(v)) : Math.abs(v).toFixed(1)}%`;

/** the axis: whole steps without a decimal, both sides counted from the middle */
export const shareAxis = (v: number): string => `${+Math.abs(v).toFixed(1)}%`;

export const isStockView = (p: any): boolean => p?.show === STOCK;
const bar = { r:'histogram', role:'histogram', vis:true, w:1, rule:'', cond:'', noBadge:true, oneInk:true };
/** the drawn outputs of a view; `axis`: the axis' own words for a value */
export const outsOf = (p: any): any[] => isStockView(p)
  ? [{ ...bar, k:'lv', label:'Level', fmt:levelWords, axis:() => '', bare:true, palette:LEVEL_INKS, paletteFrom:'ink', paletteFixed:true }, { k:'ink', r:'state', label:'', vis:false }]
  : [{ ...bar, k:'up', label:'Oversold', fmt:shareWords, axis:shareAxis, colors:['#089981'] }, { ...bar, k:'dn', label:'Overbought', fmt:shareWords, axis:shareAxis, mirror:true, colors:['#f23645'] }];
export const ALL_OUTS = [...outsOf({ show:MARKET }), ...outsOf({ show:STOCK })];
/** the pane's range: the zero in the middle, the five levels whole, the shares as high as the view's highest */
export const rangeOf = (p: any, lo: number, hi: number): { minValue: number; maxValue: number } => { const r = isStockView(p) ? 5 : Math.max(Math.abs(lo), Math.abs(hi), 1); return { minValue:-r, maxValue:r } };
