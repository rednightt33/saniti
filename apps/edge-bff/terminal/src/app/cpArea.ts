/* I68 Chart Patterns: how strongly a pattern's area is shaded (the user 2026-12-18, CP80 option 2: "Semua pola diberi
   arsiran ... pola yang tidak disorot tidak dipudarkan sekeras sekarang, misalnya tetap minimal 8%"). The pattern clicked
   or under the pointer is the strongest; an active one stands above a closed one (failed, reached, expired); none is drawn
   below CP_AREA_MIN, also while another is in focus (before: 22% of its own, as little as 1%, so an area seemed missing). */
export const CP_AREA_FOCUS = 0.22, CP_AREA_ACTIVE = 0.14, CP_AREA_CLOSED = 0.09, CP_AREA_MIN = 0.08;
/** the area's opacity: `focus` the pattern in focus (clicked, else under the pointer) or null, `g` this pattern's,
    `closed` it ended, `quietAll` the indicator shows Every pattern (a closed one quieter there) */
export function cpAreaAlpha(focus: number | null, g: number, closed: boolean, quietAll: boolean): number {
  if (focus === g) return CP_AREA_FOCUS;
  const own = closed ? (quietAll ? 0.05 : CP_AREA_CLOSED) : CP_AREA_ACTIVE;
  return Math.max(CP_AREA_MIN, own * (focus === null ? 1 : 0.22));
}
/* the user 2026-12-19 (a selected Continuation Down beside other patterns still in colour): "ketika select pattern, bukan
   hanya warnanya tambah contrast, tapi warna lain harus termute". A pattern SELECTED by a click mutes every other one:
   grey, its area faint, its lines thin in ink, no labels, no target. A pattern only under the pointer keeps the others in
   their colours (CP80, at least CP_AREA_MIN). */
export const CP_MUTED = '#a3a3a3', CP_AREA_MUTED = 0.05, CP_LINE_MUTED = 0.35;
/** the selection: one pattern's number, or several (CP92: Ctrl+click adds, a lock keeps one), or none */
export type CpSel = number | null | undefined | ReadonlySet<number>;
export const cpHas = (sel: CpSel, g: number) => sel instanceof Set ? sel.has(g) : sel !== null && sel !== undefined && sel === g;
export const cpAny = (sel: CpSel) => sel instanceof Set ? sel.size > 0 : sel !== null && sel !== undefined;
/** whether pattern `g` is muted: another pattern is selected and not this one */
export const cpMuted = (sel: CpSel, g: number) => cpAny(sel) && !cpHas(sel, g);
