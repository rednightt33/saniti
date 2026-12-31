/* A bar or a line coloured per bar from its registry palette (indRegistry.json outs and flowRegistry.json draw: `palette`,
   `paletteFrom`): the series whose value at a bar is the palette index (0: the first colour, 1: the second, ...).
   `paletteFrom` names that series:
     - an output's key, always the same one (EDGE KAMA's colour index, FL54's spike: orange on a spike, grey otherwise);
     - `{ "param": key }`, the parameter whose value names the output, so the user picks it (FL53, EXEC-ALPHA-GROUP, the
       user 2026-12-06: "tambahkan opsi Untuk display bar, sesuai dengan warna yang dipilih user, ketika bar tersebut break
       average atau percentile sesuai dengan yang dipilih oleh user"; answered "Setiap batang di atas garis"). A value that
       names no output ("none") colours no bar: every bar keeps its first colour.
     - `{ "of": key, "level": number }`, the side of a fixed level the output `of` is on (data/flowLook.json, the user
       2026-12-25, option B for Trade Flow Ticket Size Ratio: navy at or above 1, burgundy below): 0 at or above the level
       (the first colour), 1 below it (the second), no index where the output has no value.
   A display choice only: the outputs, and so the Screener's and the Backtest's values, never change with it. */
export type PaletteFrom = string | { param: string } | { of: string; level: number };

/* the side series of one output array and level, kept while that array lives (a redraw asks for it again) */
const SIDES = new WeakMap<object, Map<number, (number | null)[]>>();
function sideOf(a: ArrayLike<number | null | undefined>, level: number): (number | null)[] {
  let byLevel = SIDES.get(a as object);
  if (!byLevel) SIDES.set(a as object, byLevel = new Map());
  let out = byLevel.get(level);
  if (!out) { out = Array.from(a, v => v === null || v === undefined || Number.isNaN(v) ? null : v >= level ? 0 : 1); byLevel.set(level, out) }
  return out;
}

export function paletteSource(o: { palette?: unknown; paletteFrom?: PaletteFrom }, params: Record<string, unknown> | undefined,
  disp: Record<string, ArrayLike<number | null | undefined> | undefined> | undefined): ArrayLike<number | null | undefined> | null {
  if (!Array.isArray(o.palette) || !o.paletteFrom) return null;
  const from = o.paletteFrom as any;
  if (typeof from === 'object' && typeof from.of === 'string' && typeof from.level === 'number') {
    const a = disp?.[from.of];
    return a ? sideOf(a, from.level) : null;
  }
  const key = typeof o.paletteFrom === 'string' ? o.paletteFrom : typeof from.param === 'string' ? params?.[from.param] : null;
  return typeof key === 'string' ? disp?.[key] ?? null : null;
}

/** a colour the user chose, as pale beside its full self as the bars' own pairs are (#089981 and #a5d8cf): opaque, for one bar can stand on another */
export const paleOf = (hex: string): string => { const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex); return m ? '#' + m.slice(1).map(x => Math.round(parseInt(x, 16) + .63 * (255 - parseInt(x, 16))).toString(16).padStart(2, '0')).join('') : hex };
