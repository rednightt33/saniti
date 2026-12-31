/* CHART_INTERACTIONS C4, C5 and C12 on a lightweight-charts chart of the shared module (apps/edge-bff/shared/smooth-nav.ts): what a finger does on its axes (ERRORS M1888). `axisFinger(page, frame, selector)`
   tries one chart with real touches of the browser and answers what was wrong; the chart's box is the element the module is attached to. `free`: nothing around the chart scrolls, so up and down in the
   plot moves the prices once an axis is set by hand. Used by verification/mobile_look/terminal_check.mjs and axis_check.mjs. */
const rest = ms => new Promise(r => setTimeout(r, ms));
export async function axisFinger(page, frame, sel, { free = true, side = 'left', pane = 0 } = {}) {
  const wrong = [], ok = (w, c, v) => { if (!c) wrong.push(v === undefined ? w : `${w} ${JSON.stringify(v)}`) }, cdp = await page.context().newCDPSession(page);
  const send = (type, L) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: L.map(([x, y], id) => ({ x, y, id })) });
  /* steps of 10 px: slower than that at its start is a finger that rests, which the library reads with (240 ms) */
  const slide = async ([x, y], dx, dy) => { await send('touchStart', [[x, y]]); const n = Math.max(4, Math.round(Math.hypot(dx, dy) / 10)); for (let i = 1; i <= n; i++) { await send('touchMove', [[x + dx * i / n, y + dy * i / n]]); await rest(12) } await rest(110); await send('touchEnd', []); await rest(450) };
  const tap = async at => { await send('touchStart', [at]); await rest(40); await send('touchEnd', []) };
  const read = () => frame.evaluate(([q, side, k]) => { const n = document.querySelector(q).__smoothNav, s = n.chart.priceScale(side, k), v = s.getVisibleRange(), t = n.chart.timeScale().getVisibleLogicalRange(); return !v ? null : { p: [v.from, v.to], hand: !s.options().autoScale, d: [t.from, t.to] } }, [sel, side, pane]);
  const where = () => frame.evaluate(([q, side, k]) => { const e = document.querySelector(q), n = e.__smoothNav, b = e.getBoundingClientRect(), r = n.chart.panes()[k].getHTMLElement().getBoundingClientRect(), panes = n.chart.panes(), last = panes.at(-1).getHTMLElement().getBoundingClientRect(), w = n.chart.priceScale(side, k).width();
    let x = 0, y = 0; for (let win = window; win !== win.parent; win = win.parent) { const f = win.frameElement.getBoundingClientRect(); x += f.left; y += f.top }
    return { axis: [x + (side === 'left' ? b.left + w / 2 : b.right - w / 2), y + r.top + r.height * .5], dates: [x + b.left + b.width * .6, y + (last.bottom + b.bottom) / 2], plot: [x + b.left + b.width * .6, y + r.top + r.height * .5], h: r.height } }, [sel, side, pane]); let at = await where();
  const span = ([a, b]) => b - a, step = Math.min(70, at.h * .4), near = (a, b, t = .02) => Math.abs(a - b) <= t * Math.max(Math.abs(a), Math.abs(b), 1e-9);
  const a = await read(); if (!a) return ['nothing on that axis']; await slide(at.axis, 0, step); const b = await read(); ok('a finger down the price axis widens it, as the mouse does', b.hand && near(span(b.p) / span(a.p), Math.exp(step * .005)), [span(a.p), span(b.p)]); ok('and leaves the dates', near(span(b.d), span(a.d)), [a.d, b.d]);
  await slide(at.axis, 0, -step * 1.8); const c = await read(); ok('up narrows it', span(c.p) < span(b.p) * .85, [span(b.p), span(c.p)]);
  await slide(at.axis, step, 0); const c2 = await read(); ok('sideways on it does nothing', near(span(c2.p), span(c.p)) && near(span(c2.d), span(c.d)), [c, c2]);
  await slide(at.plot, 0, 60); const d = await read(); ok(free ? 'up and down in the plot then moves the prices' : 'up and down in the plot stays the page\'s scroll', free ? d.p[0] > c.p[0] && near(span(d.p), span(c.p)) : near(d.p[0], c.p[0], .001), [c.p, d.p]); if (!free) { await rest(500); at = await where() }      // the page has scrolled
  await tap(at.axis); await rest(500); ok('one tap leaves it', (await read()).hand); await tap(at.axis); await rest(110); await tap(at.axis); await rest(1100); const e = await read(); ok('two taps give it back', !e.hand && near(span(e.p), span(a.p), .12), [a.p, e.p]);
  await slide(at.dates, -50, 0); const f = await read(); ok('a finger to the left on the dates\' axis widens them', span(f.d) > span(a.d) * 1.1 || span(a.d) >= a.d[1] - 1.5 && near(span(f.d), span(a.d)), [a.d, f.d]); ok('and leaves the prices to follow', !f.hand);
  await slide(at.dates, 90, 0); const g = await read(); ok('to the right narrows them', span(g.d) < span(f.d) * .8, [f.d, g.d]);
  await tap(at.dates); await rest(110); await tap(at.dates); await rest(1200); const h = await read(); ok('two taps give the first view back', near(span(h.d), span(a.d), .05), [a.d, h.d]);
  await slide(at.plot, 80, 0); const i = await read(); ok('a finger sideways in the plot moves the dates as before', near(span(i.d), span(h.d)) && (i.d[0] < h.d[0] || h.d[0] <= 1.5), [h.d, i.d]);
  ok('no drag is left behind', await frame.evaluate(() => !/nav-/.test(document.documentElement.className))); await tap(at.dates); await rest(110); await tap(at.dates); await rest(900); return wrong;
}
