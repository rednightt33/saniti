/* opens every filter, picks every ready choice, and types a limit in every way a filter offers; each count is compared with want.json */
const { chromium } = require('playwright'), W = require('./want.json');
(async () => {
  const b = await chromium.launch(), parts = 4;
  const R = await Promise.all([...Array(parts).keys()].map(async part => {
    const p = await b.newPage({ viewport: { width: 1384, height: 900 } }), err = []; p.on('pageerror', e => err.push(e.message));
    await p.goto('file://' + __dirname + '/screener_mockup.html'); await p.waitForTimeout(300);
    const r = await p.evaluate(([W, part, parts]) => {
      const out = { filters: 0, choices: 0, typed: 0, wrong: [], slow: 0, slowType: 0, texts: [] }, big = () => +document.querySelector('#big').firstChild.textContent.trim().split(' ')[0];
      document.querySelector('[data-clear]').click();
      for (const f of F) {
        if (f.off || f.own || f.i % parts !== part) continue; out.filters++;
        const open = () => { act = []; draft.clear(); openG.clear(); openG.add(f.g); openU = 'f' + f.i; draw(); };
        for (let k = 0; k < f.c.length; k++) {
          open(); const c = document.querySelector(`[data-c="${k}"]`), left = c.querySelector('.k').textContent, t0 = performance.now(); c.click(); out.slow = Math.max(out.slow, performance.now() - t0); out.choices++;
          const want = f.calc ? f.calc(k).reduce((a, x) => a + x, 0) : W.ready[f.id + '|' + k];
          if (want !== undefined && (want !== big() || left !== String(want))) out.wrong.push([f.id, f.c[k], want, big(), left]);
          if (want === undefined && left !== String(big())) out.wrong.push([f.id, f.c[k], 'count beside the choice', big(), left]);
        }
        for (const t of W.typed.filter(t => t.id === f.id)) {
          open(); const q = s => document.querySelector(s), set = (e, v, ev) => { e.value = v; e.dispatchEvent(new Event(ev, { bubbles: true })); }, x = f.m[t.m];
          if (q('[data-om]') && +q('[data-om]').value !== t.m) set(q('[data-om]'), t.m, 'change');
          const op = t.op === 'between' ? 'between' : opsOf(f, t.m)[t.op === 'hi' ? 0 : 1][0]; set(q('[data-op]'), op, 'change');
          const say = v => String(x.x === 'high' ? -v : x.x === 'rank' && t.op === 'hi' ? +(100 - v).toFixed(6) : v), t0 = performance.now();
          if (t.op === 'between') { const [lo, hi] = x.x === 'high' ? [t.b, t.a] : [t.a, t.b]; set(q('[data-own="v"]'), say(lo), 'input'); set(q('[data-own="w"]'), say(hi), 'input'); }
          else set(q('[data-own="v"]'), say(t.op === 'hi' ? t.a : t.b), 'input');
          out.slowType = Math.max(out.slowType, performance.now() - t0); out.typed++;
          const left = q('.own .k')?.textContent; if (big() !== t.n || left !== String(t.n)) out.wrong.push([f.id, x.l || '', t.op, t.a, t.b, 'want ' + t.n, 'page ' + big(), left]);
          if (t.op !== 'lo') out.texts.push(f.n + ': ' + document.querySelector('.chip b').textContent + ' ' + document.querySelector('.chip button').textContent.slice(document.querySelector('.chip b').textContent.length) + ' | ' + (document.querySelector('.tw tbody tr') ? [...document.querySelectorAll('.tw thead th')].map((h, i) => [h, i]).filter(([h]) => cols[h.cellIndex].k[0] === 'u').map(([h, i]) => h.textContent + ' ' + document.querySelector('.tw tbody tr').cells[i].textContent.trim()).join() : ''));
        }
      }
      return out;
    }, [W, part, parts]);
    return { ...r, err };
  }));
  const sum = k => R.reduce((a, r) => a + r[k], 0), wrong = R.flatMap(r => r.wrong), err = R.flatMap(r => r.err);
  console.log('filters', sum('filters'), 'ready choices', sum('choices'), 'typed limits', sum('typed'), 'wrong', wrong.length, 'page errors', err.length, 'slowest click', Math.round(Math.max(...R.map(r => r.slow))), 'ms, slowest typed limit', Math.round(Math.max(...R.map(r => r.slowType))), 'ms');
  wrong.slice(0, 14).forEach(w => console.log(JSON.stringify(w))); err.slice(0, 3).forEach(e => console.log(e));
  require('fs').writeFileSync(__dirname + '/walk-texts.txt', R.flatMap(r => r.texts).join('\n')); await b.close(); process.exit(wrong.length || err.length ? 1 : 0);
})();
