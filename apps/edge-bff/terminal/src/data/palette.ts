/* A bar or a line coloured per bar from its registry palette (indRegistry.json outs and flowRegistry.json draw: `palette`,
   `paletteFrom`): the series whose value at a bar is the palette index (0: the first colour, 1: the second, ...).
   `paletteFrom` names that series:
     - an output's key, always the same one (Alpha KAMA's colour index, FL54's spike: orange on a spike, grey otherwise);
     - `{ "param": key }`, the parameter whose value names the output, so the user picks it (FL53, EXEC-ALPHA-GROUP, the
       user 2026-12-06: "tambahkan opsi Untuk display bar, sesuai dengan warna yang dipilih user, ketika bar tersebut break
       average atau percentile sesuai dengan yang dipilih oleh user"; answered "Setiap batang di atas garis"). A value that
       names no output ("none") colours no bar: every bar keeps its first colour.
   A display choice only: the outputs, and so the Screener's and the Backtest's values, never change with it. */
export type PaletteFrom = string | { param: string };

export function paletteSource(o: { palette?: unknown; paletteFrom?: PaletteFrom }, params: Record<string, unknown> | undefined,
  disp: Record<string, ArrayLike<number | null | undefined> | undefined> | undefined): ArrayLike<number | null | undefined> | null {
  if (!Array.isArray(o.palette) || !o.paletteFrom) return null;
  const key = typeof o.paletteFrom === 'string' ? o.paletteFrom : typeof o.paletteFrom.param === 'string' ? params?.[o.paletteFrom.param] : null;
  return typeof key === 'string' ? disp?.[key] ?? null : null;
}
