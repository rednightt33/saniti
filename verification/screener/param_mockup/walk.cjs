/* opens every filter, picks every choice, compares the page's count with the list in the data; lists odd texts */
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(), part = +(process.argv[2] || 0), of = +(process.argv[3] || 1), p = await b.newPage({ viewport: { width: 1384, height: 900 } });
  const err = []; p.on('pageerror', e => err.push(e.message));
  await p.goto('file://' + __dirname + '/screener_mockup.html'); await p.waitForTimeout(300);
  const r = await p.evaluate(([part, of]) => {
    const out = { filters: 0, choices: 0, wrong: [], shown: {}, slow: 0, texts: [], heads: [], wrapH: [] }, bits = s => [...atob(s)].reduce((n, c) => { let x = c.charCodeAt(0), k = 0; while (x) { k += x & 1; x >>= 1; } return n + k; }, 0);
    document.querySelector('[data-clear]').click();
    for (const f of F) {
      if (f.off || f.own || f.i % of !== part) continue; out.filters++;
      openG.clear(); openG.add(f.g); openU = 'f' + f.i; panel();
      for (let k = 0; k < f.c.length; k++) {
        const c = document.querySelector(`[data-c="${k}"]`); if (!c) { out.wrong.push([f.id, k, 'no button']); continue; }
        const left = c.querySelector('.k').textContent, t0 = performance.now(); c.click(); out.slow = Math.max(out.slow, performance.now() - t0); out.choices++;
        const got = document.querySelector('#big').firstChild.textContent.trim().split(' ')[0];
        const key = f.st.map(s => s.d).join('.') + '|' + k, j = f.keys && f.keys[key];
        const want = f.calc ? f.calc(k).reduce((a, x) => a + x, 0) : D.J.d[j] ? bits(D.J.d[j][0]) : null;
        if (String(want) !== got || left !== got) out.wrong.push([f.id, f.c[k], want, got, left]);
        const col = cols.find(x => x.k[0] === 'u'); if (col && order.length && !out.shown[f.id]) { const td = document.querySelector(`.tw tbody td:nth-child(${cols.indexOf(col) + 1})`); out.shown[f.id] = col.l + ' = ' + td.textContent.trim() + ' [' + f.c[k] + ']'; }
        document.querySelector(`[data-c="${k}"][aria-checked="true"]`).click();
      }
    }
    return out;
  }, [part, of]);
  console.log('filters', r.filters, 'choices', r.choices, 'wrong', r.wrong.length, JSON.stringify(r.wrong.slice(0, 10)), 'slowest click ms', Math.round(r.slow), 'errors', err.length, err.slice(0, 3));
  console.log(Object.entries(r.shown).map(([k, v]) => k + ': ' + v).join('\n'));
  await b.close();
})();
