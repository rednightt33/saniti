/* A small label drawn on the chart by Loaders' views: the Terminal's font (its token) at weight 500, and a text's width and ink
   on the alphabetic baseline, so it stands in the middle of its box from the font's own ink. */
let family = '';
export const labelFont = (px: number) => `500 ${px}px ${family || (family = getComputedStyle(document.documentElement).getPropertyValue('--mono').trim() || 'Inter, sans-serif')}`;
const seen = new Map<string, { w: number; asc: number; desc: number }>();
export function measureLabel(c: CanvasRenderingContext2D, font: string, text: string) {
  const k = font + '|' + text; let m = seen.get(k);
  if (!m) { if (seen.size > 600) seen.clear(); const f = c.font; c.font = font; const w = c.measureText(text).width, h = c.measureText('H0'); c.font = f; seen.set(k, m = { w, asc:h.actualBoundingBoxAscent, desc:h.actualBoundingBoxDescent }) }
  return m;
}
