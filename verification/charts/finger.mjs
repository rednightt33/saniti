/* CHART_INTERACTIONS C12: what a finger does on a chart of the shared module (apps/edge-bff/shared/chart-zoom.ts `fingers`), with a real touch of the browser. `fingers(page, selector)` gives the
   gestures; `fingerCheck` tries them all on one chart and answers what was wrong, for the look check of every page that has one. Touches go through the browser's own input, so what it takes for a scroll
   of the page is taken as on a phone. */
const rest = (p, ms) => p.waitForTimeout(ms);
export async function fingers(p, sel) {
  const cdp = await p.context().newCDPSession(p), send = (type, L) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: L.map(([x, y], id) => ({ x, y, id })) });
  /** the plot: the chart's box without its axes, on the screen */
  const box = async () => p.$eval(sel, e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height } });
  /** the view the chart holds: its dates, or both axes of a scatter (the module keeps it on the chart's box). The value axis of a date chart may follow live prices by itself */
  const view = () => p.$eval(sel, e => { const z = e.__glide.z(); return [z.x0, z.x1, ...(e.querySelector(':scope > canvas') ? [z.y0, z.y1] : [])].map(v => +v.toPrecision(8)).join() });
  /** where the crosshair's upright line stands in the chart, null without one */
  const line = () => p.$eval(sel, e => { const g = e.querySelector('g.axh'); if (!g || getComputedStyle(g).display === 'none' || g.getAttribute('visibility') === 'hidden' || g.style.opacity === '0') return null; const l = [...g.querySelectorAll('line,path')].map(q => q.getBoundingClientRect()).find(r => r.height > 20 && r.width < 3); return l ? l.left - e.getBoundingClientRect().left : null });
  const still = async () => { await rest(p, 60); await p.waitForFunction(q => { const e = document.querySelector(q); return e && !e.dataset.glide && !e.dataset.drag }, sel, { timeout: 5000 }); await rest(p, 60) };
  const slide = async (from, dx, dy, { steps = 8, ms = 16, hold = 120, first = 0 } = {}) => { await send('touchStart', [from]); if (first) await rest(p, first); for (let i = 1; i <= steps; i++) { await send('touchMove', [[from[0] + dx * i / steps, from[1] + dy * i / steps]]); await rest(p, ms) } if (hold) { await send('touchMove', [[from[0] + dx, from[1] + dy]]); await rest(p, hold) } await send('touchEnd', []); await still() };
  const pinch = async (at, a, b, { steps = 8 } = {}) => { const L = d => [[at[0] - d / 2, at[1]], [at[0] + d / 2, at[1]]]; await send('touchStart', [L(a)[0]]); await send('touchStart', L(a)); for (let i = 1; i <= steps; i++) { await send('touchMove', L(a + (b - a) * i / steps)); await rest(p, 16) } await send('touchEnd', []); await still() };
  const tap = async at => { await send("touchStart", [at]); await rest(p, 40); await send("touchEnd", []); await rest(p, 120) };
  return { box, view, line, still, slide, pinch, tap };
}
/** every gesture on one chart. `plot`: the part of the chart's box a finger is laid on, [left, top] of 0 to 1; `reads`: its crosshair is drawn by the module's axHover */
export async function fingerCheck(p, sel, { plot = [.5, .35], reads = true } = {}) {
  await p.locator(sel).first().scrollIntoViewIfNeeded(); await p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await rest(p, 250);
  const f = await fingers(p, sel), wrong = [], ok = (w, c, v) => { if (!c) wrong.push(v === undefined ? w : `${w} ${JSON.stringify(v)}`) }, b = await f.box(), at = [b.x + b.w * plot[0], b.y + b.h * plot[1]], page = () => p.evaluate(q => { let y = scrollY; for (let e = document.querySelector(q); e; e = e.parentElement) y += e.scrollTop; return Math.round(y) }, sel);
  const wide = Math.min(b.w * .6, 220); ok('the page may scroll up and down over it, and nothing else', await p.$eval(sel, e => getComputedStyle(e).touchAction) === 'pan-y');
  const a0 = await f.view(); await f.pinch(at, 60, wide); const a1 = await f.view(); ok('two fingers apart come nearer', a1 !== a0);
  const y0 = await page(); await f.slide(at, Math.min(90, b.w * .3), 0); const a2 = await f.view(); ok('a finger sideways moves the view', a2 !== a1); ok('and leaves the page where it is', await page() === y0, [y0, await page()]);
  /* up, or down where the page is at its end */
  await f.slide(at, 0, -120, { hold: 0 }); await rest(p, 400); let y1 = await page(); if (y1 === y0) { await f.slide(at, 0, 120, { hold: 0 }); await rest(p, 400); y1 = await page() } const a3 = await f.view(), can = await p.evaluate(q => { for (let e = document.querySelector(q); e; e = e.parentElement) if (e.scrollHeight > e.clientHeight + 130) return true; return false }, sel); if (can) ok('a finger up or down scrolls the page', y1 !== y0, [y0, y1]); ok('and does not move the view', a3 === a2);
  wrong.push(...await axisCheck(p, sel, f, plot[1]));
  await p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await rest(p, 350); const c = await f.box(), to = [c.x + c.w * plot[0], c.y + c.h * plot[1]];
  if (reads) {
    const was = await f.view(), d = Math.min(60, c.w * .2); await f.slide(to, -d, 0, { first: 320 }); const x1 = await f.line(); ok('a finger that rests first takes the crosshair along', x1 !== null && Math.abs(x1 - (to[0] - c.x - d)) < 30, [x1, to[0] - c.x - d]); ok('and leaves the view', await f.view() === was);
    await f.slide(to, c.w, 0, { first: 320 }); ok('to the edge of the plot and no farther', await f.line() !== null); await f.tap(to); if (await p.$(sel)) { const x0 = await f.line(); ok('a tap shows the crosshair', x0 !== null && Math.abs(x0 - (to[0] - c.x)) < 30, [x0, to[0] - c.x]) } else { /* the tap chose what stands there, and the card was drawn again with another box */ const [x, y] = to; ok('a tap that draws the card again keeps the crosshair', await p.evaluate(([x, y]) => { for (let e = document.elementFromPoint(x, y); e; e = e.parentElement) if (e.__fingersOn) return [...e.querySelectorAll('g.axh line,g.axh path')].some(l => l.getBoundingClientRect().height > 20); return false }, [x, y])); return wrong }
  }
  await f.pinch(to, wide, 60); await f.pinch(to, wide, 60); await f.pinch(to, wide, 60); ok('two fingers together go back', await f.view() !== a3); return wrong;
}
/** a value axis under a finger (C4; the user 2026-12-31: "chart lainnya samakan juga"): down widens it, up narrows it, the page and the dates stay, two taps give it back. A chart without one is left */
export async function axisCheck(p, sel, f, high = .35) {
  await p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await rest(p, 300); const wrong = [], ok = (w, c, v) => { if (!c) wrong.push(`the value axis: ${w}${v === undefined ? '' : ' ' + JSON.stringify(v)}`) };
  const at = await p.$eval(sel, (e, high) => { const r = e.getBoundingClientRect(), y = r.top + r.height * high, on = x => !!e.__onAxis?.({ clientX: x, clientY: y }) && !!document.elementFromPoint(x, y) && e.contains(document.elementFromPoint(x, y));
    for (const [from, step] of [[r.left + 2, 3], [r.right - 2, -3]]) { const L = []; for (let x = from; Math.abs(x - from) < 70; x += step) if (on(x)) L.push(x); if (L.length > 2) return [L[Math.floor(L.length / 2)], y] } return null }, high);
  if (!at) return wrong;
  const view = () => p.$eval(sel, e => { const z = e.__glide.z(); return { x: [z.x0, z.x1], v: z.y1 - z.y0, r: z.r1 === undefined ? 0 : z.r1 - z.r0, page: scrollY } }), wide = (a, b) => Math.max(b.v / a.v, a.r ? b.r / a.r : 0), slim = (a, b) => Math.min(b.v / a.v, a.r ? b.r / a.r : 1);
  await f.slide(at, 0, 40); await f.still(); const a = await view(); await f.slide(at, 0, 45); await f.still(); const b = await view(); await f.slide(at, 0, -90); await f.still(); const c = await view();
  ok('down widens it', wide(a, b) > 1.1 || wide(a, b) === 1 && slim(b, c) < .9, [a, b]); ok('up narrows it', slim(b, c) < .8, [b, c]); ok('the page stays', a.page === b.page && b.page === c.page, [a.page, b.page, c.page]);
  const near = (m, n) => Math.abs(m - n) < 1e-6 * Math.max(1, Math.abs(m)); ok('and the dates, or the other axis', near(a.x[0], c.x[0]) && near(a.x[1], c.x[1]), [a.x, c.x]);
  await f.tap(at); await rest(p, 600); ok('one tap leaves it', near((await view()).v, c.v)); await f.tap(at); await f.tap(at); await rest(p, 200); await f.still(); await rest(p, 300); const d = await view(); ok('two taps give it back', wide(c, d) > 1.05 || slim(c, d) < .95, [c, d]); return wrong;
}
/** the same chart under a mouse: what a finger's gestures must not have changed. The wheel zooms, a drag moves the view, Shift and the wheel too, a value axis stretches and its double-click gives it back, the
    crosshair follows and leaves with the pointer */
export async function pointerCheck(p, sel, { plot = [.5, .4], drag = true } = {}) {
  await p.evaluate(q => document.querySelector(q).scrollIntoView({ block: 'center' }), sel); await rest(p, 250); const f = await fingers(p, sel), wrong = [], ok = (w, c, v) => { if (!c) wrong.push(v === undefined ? w : `${w} ${JSON.stringify(v)}`) }, b = await f.box(), at = [b.x + b.w * plot[0], b.y + b.h * plot[1]], page = () => p.evaluate(() => scrollY);
  await p.mouse.move(...at); await rest(p, 120); ok('the pointer shows the crosshair', await f.line() !== null); const y0 = await page(), v0 = await f.view(); for (let i = 0; i < 3; i++) { await p.mouse.wheel(0, -120); await rest(p, 40) } await f.still(); const v1 = await f.view(); ok('the wheel zooms', v1 !== v0); ok('and leaves the page', await page() === y0);
  await p.mouse.move(...at); await p.mouse.down(); await p.mouse.move(at[0] + 40, at[1] + 6, { steps: 6 }); await rest(p, 150); await p.mouse.up(); await f.still(); const v2 = await f.view(); if (drag) ok('a drag moves the view', v2 !== v1); else { ok('a drag picks, and leaves the view', v2 === v1); await p.keyboard.down('Shift'); await p.mouse.move(...at); await p.mouse.down(); await p.mouse.move(at[0] + 40, at[1], { steps: 6 }); await rest(p, 150); await p.mouse.up(); await p.keyboard.up('Shift'); await f.still(); ok('with Shift it moves', await f.view() !== v2) }
  const v3 = await f.view(); await p.mouse.move(...at); await p.keyboard.down('Shift'); await p.mouse.wheel(0, -240); await p.keyboard.up('Shift'); await f.still(); ok('Shift and the wheel move it', await f.view() !== v3); await p.mouse.move(2, 2); await rest(p, 150); ok('nothing stays once the pointer leaves', await f.line() === null); return wrong;
}
