/* Agent E (EXEC-MCAP check round 2026-12-15): shared helpers of the visual check. Read-only towards the repository. */
import { createRequire } from 'node:module';
export const { chromium } = createRequire('/home/user/saniti/apps/edge-bff/screener/package.json')('playwright');
export const SIZES = [[1440, 950, '1440'], [900, 900, '900'], [390, 844, '390']];
export const SHOTS = '/home/user/saniti/verification/mcap/check_20261215/shots';
/** the document's sideways scroll and every visible text element whose box is wider than its scrolling parent's clip */
export const overflow = page => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, side: document.documentElement.scrollWidth > innerWidth }));
/** elements (leaf text nodes' parents) whose own text is cut: scrollWidth > clientWidth with overflow hidden/ellipsis; or whose box leaves the viewport horizontally */
export const clipped = (page, rootSel = 'body') => page.evaluate(rootSel => {
  const out = [], root = document.querySelector(rootSel);
  if (!root) return out;
  for (const el of root.querySelectorAll('*')) {
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const cut = (cs.overflow !== 'visible' || cs.overflowX !== 'visible') && el.scrollWidth > el.clientWidth + 1;
    const off = r.right > innerWidth + 1 || r.left < -1;
    if (cut || off) out.push({ tag: el.tagName, cls: String(el.className).slice(0, 40), text: el.textContent.trim().slice(0, 50), cut, off, sw: el.scrollWidth, cw: el.clientWidth, l: Math.round(r.left), r: Math.round(r.right), ts: cs.textOverflow });
  }
  return out;
}, rootSel);
/** pairs of visible text elements whose text boxes overlap. An element counts only when its text is really visible: the point at the
    centre of one of its text rects hits the element or a descendant (elementFromPoint), so text hidden behind an overlay, scrolled out or
    clipped by an ancestor is left out. */
export const overlaps = (page, rootSel = 'body') => page.evaluate(rootSel => {
  const root = document.querySelector(rootSel); if (!root) return [];
  const rectsOf = el => { const g = document.createRange(); g.selectNodeContents(el); return [...g.getClientRects()].filter(q => q.width > 1 && q.height > 1) };
  const vis = [];
  for (const el of root.querySelectorAll('*')) {
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
    const rs = rectsOf(el).filter(q => q.bottom > 0 && q.top < innerHeight && q.right > 0 && q.left < innerWidth);
    const shown = rs.filter(q => { const h = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, q.left + q.width / 2)), Math.min(innerHeight - 1, Math.max(0, q.top + q.height / 2))); return h && (el === h || el.contains(h) || h.contains(el)) });
    if (shown.length) vis.push({ el, rs: shown });
  }
  const out = [];
  for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) {
    const a = vis[i], b = vis[j]; if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    for (const p of a.rs) for (const q of b.rs) {
      const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (w > 1.5 && h > 2) out.push({ a: a.el.textContent.trim().slice(0, 30), b: b.el.textContent.trim().slice(0, 30), w: +w.toFixed(1), h: +h.toFixed(1) });
    }
  }
  return out.slice(0, 20);
}, rootSel);
