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
