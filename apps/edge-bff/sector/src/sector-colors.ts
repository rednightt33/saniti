/* EXEC-REFINE-17DEC RF8/RF13 (the user 2026-12-17, UD401 "2A": one fixed colour per sector everywhere; UD419 "Setuju,
   jalankan": the eleven colours of the swatch): a sector's colour is a design-system token, one per IDX-IC sector
   (.claude/skills/edge-design-system/assets/edge-canonical.css, "sector colours"), named from the sector's name: lower case,
   every run of other characters one hyphen ("Properties & Real Estate" -> --sec-properties-real-estate). The page holds no
   list of sectors: a sector the tokens do not name is drawn in --text-3. The Overview carries the same tokens and the same
   rule (overview/src/model.ts sectorColor). */
export const secSlug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
/** the CSS colour of a sector (a variable with its fallback; SVG, HTML and the canvas of smooth-scatter take it) */
export const secC = (name: string) => `var(--sec-${secSlug(name)},var(--text-3))`;
