/* opens every filter once: is it shown whole, and is a row cut at the top of the list */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1384, height: 900 } });
  await p.goto('file://' + __dirname + '/screener_mockup.html'); await p.waitForTimeout(300);
  const r = await p.evaluate(() => {
    const bad = []; let n = 0, whole = 0;
    for (const f of F) {
      if (f.off) continue;
      openG = new Set([f.g]); openU = null; panel(); $('.fp-b').scrollTop = 0;
      const e2 = act.find(a => a.f === f.i), u = e2 ? e2.u : 'f' + f.i;
      $(`[data-open="${u}"]`).click(); n++;
      const bx = $('.fp-b'), v = bx.getBoundingClientRect(), bd = $('.bd').getBoundingClientRect(), gh = $('.g', $('.bd').closest('.gs')), g = gh.getBoundingClientRect();
      const top = v.top + (g.top <= v.top + 1 ? g.height : 0);
      const cut = $$('.g,.f,.sg', bx).filter(e => e !== gh).map(e => e.getBoundingClientRect()).filter(q => q.top < top - 1.2 && q.bottom > top + 1.2);
      if (bd.bottom <= v.bottom + 1) whole++;
      const low = $$('.g,.f,.sg', bx).map(e => e.getBoundingClientRect()).filter(q => q.top < v.bottom - 1.2 && q.bottom > v.bottom + 1.2); cut.push(...low);
      if (cut.length) bad.push([f.n, cut.map(c => [+(c.top - top).toFixed(1), +(c.bottom - top).toFixed(1)])]);
    }
    return { n, whole, bad };
  });
  console.log('opened', r.n, 'shown whole', r.whole, 'top or bottom row cut', r.bad.length, JSON.stringify(r.bad.slice(0, 6)));
  await b.close();
})();
