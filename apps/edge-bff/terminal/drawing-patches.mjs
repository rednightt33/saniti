/* The build-time patches of the drawing library (vite.config.ts drawingInk), kept apart so a test reads them without the build's
   own imports (tests/data/drawing_patches.test.ts). */
/* EXEC-REFINE-17DEC RF44 (ERRORS M1006): the library made a new Intl formatter on every call of two formatters that run on
   every frame of a pan or a zoom (a drawing's time label on the time axis, a drawing badge's number): the Terminal's own rule
   is one formatter per locale and option set, made once (src/data/intlCache.ts, tests/data/intl_cache.test.ts), so the same
   cache is put in its place here, with the same text. Each replacement must also be found exactly once. */
export const DRAWING_FORMATTERS = 'const __tmDtf = new Map(), __tmNf = new Map();\n'
  + 'const __tmMonth = (l) => { let f = __tmDtf.get(l); if (!f) __tmDtf.set(l, f = new Intl.DateTimeFormat(l, { month: "short", timeZone: "UTC" })); return f; };\n'
  + 'const __tmFixed = (t) => { let f = __tmNf.get(t); if (!f) __tmNf.set(t, f = new Intl.NumberFormat("en-US", { minimumFractionDigits: t, maximumFractionDigits: t })); return f; };\n';
export const DRAWING_PATCHES = [
  ['accent constant', 'const Eo = "#1e53e5";', 'const Eo = "#171717";'],
  ['time label formatter', 'h = new Intl.DateTimeFormat(c.localization.locale, { month: "short", timeZone: "UTC" }).format(f)', 'h = __tmMonth(c.localization.locale).format(f)'],
  ['fixed number formatter', 'const n = Math.abs(e).toLocaleString("en-US", { minimumFractionDigits: t, maximumFractionDigits: t });', 'const n = __tmFixed(t).format(Math.abs(e));'],
];
