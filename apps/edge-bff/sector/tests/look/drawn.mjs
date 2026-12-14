/* EXEC-SMOOTH-SCATTER (opsi B, go 2026-12-14): the page's scatters draw on a canvas (shared/smooth-scatter.ts), so a check
   reads what the last frame drew from the host's `__drawn` instead of svg elements. These run in the page: pass the source
   to page.evaluate and call it with `(0, eval)(DRAWN)`.
   drawn(host) -> { texts: [{ t, tag, seq, op, box }], dots: [{ n, tag, seq, x, y, r, box }] } in the page's px (box: left,
   right, top, bottom); a text's box is measured with the font the canvas used, its letter spacing included. */
export const DRAWN = `(host) => {
  const h = typeof host === 'string' ? document.querySelector(host) : host, D = h && h.__drawn, cv = h && h.querySelector(':scope > canvas.ssc');
  if (!D || !cv) return null;
  const o = cv.getBoundingClientRect(), c = document.createElement('canvas').getContext('2d');
  const texts = D.texts.map(x => { c.font = x.font; c.letterSpacing = (x.ls || 0) + 'px'; const m = c.measureText(x.t), w = m.width, l = o.left + (x.a === 'end' ? x.x - w : x.a === 'middle' ? x.x - w / 2 : x.x);
    return { ...x, box: { left: l, right: l + w, top: o.top + x.y - m.actualBoundingBoxAscent, bottom: o.top + x.y + m.actualBoundingBoxDescent, width: w } } });
  const dots = D.dots.map(d => ({ ...d, cx: o.left + d.x, cy: o.top + d.y, box: { left: o.left + d.x - d.r, right: o.left + d.x + d.r, top: o.top + d.y - d.r, bottom: o.top + d.y + d.r, width: 2 * d.r } }));
  return { texts, dots };
}`;
