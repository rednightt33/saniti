/* the mockup's own checks: equal gaps, whole rows, nothing cut, no sideways page scroll */
const { chromium } = require('playwright');
const url = 'file://' + __dirname + '/screener_mockup.html';
const W = process.argv[2] ? process.argv[2].split(',').map(Number) : [1384, 1096, 1128, 1160, 1192, 1224, 1256, 1288, 1310, 1320, 1352, 1416, 1480, 1864];
let bad = 0;
const say = (ok, t) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', t); };

function read() {
  const t = document.querySelector('.tw table'), tw = document.querySelector('.tw'), box = tw.getBoundingClientRect();
  const fp = document.querySelector('.fp-b'), fb = fp.getBoundingClientRect();
  const txt = c => {
    const e = c.firstElementChild;
    if (e && e.matches('.spk,.stk')) { const r = e.getBoundingClientRect(); return [r.left, r.right]; }
    const g = document.createRange(); g.selectNodeContents(c); const r = g.getBoundingClientRect(); return [r.left, r.right];
  };
  const med = a => { const s = [...a].sort((x, y) => x - y); const h = Math.floor(s.length / 2); return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  const rows = [...t.tBodies[0].rows], n = t.rows[0].cells.length, gaps = [], wid = [];
  for (let c = 0; c < n; c++) wid.push(med(rows.map(r => { const [l, x] = txt(r.cells[c]); return x - l; })));
  for (let c = 0; c < n - 1; c++) {
    const A = rows[0].cells[c], B = rows[0].cells[c + 1], a = txt(A), b = txt(B);
    const end = A.classList.contains('l') ? a[0] + wid[c] : a[1], start = B.classList.contains('l') ? b[0] : b[1] - wid[c + 1];
    gaps.push(+(start - end).toFixed(1));
  }
  const cutRow = (els, y) => Math.max(0, ...els.map(e => { const r = e.getBoundingClientRect(); return r.top < y - 0.6 && r.bottom > y + 0.6 ? r.bottom - y : 0; }));
  const cut = [...document.querySelectorAll('.page *')].filter(e => !e.children.length && e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== 'visible' && !e.matches('.sub,input,select')).map(e => e.textContent.slice(0, 30));
  return {
    gaps, over: tw.scrollWidth - tw.clientWidth, row: cutRow(rows, box.top + tw.clientTop + tw.clientHeight), panel: cutRow([...fp.querySelectorAll('.g,.f,.sg')], fb.bottom),
    side: document.documentElement.scrollWidth - innerWidth, bottoms: document.querySelector('.fp').getBoundingClientRect().bottom - document.querySelector('.rs').getBoundingClientRect().bottom, cut
  };
}

(async () => {
  const b = await chromium.launch();
  await Promise.all([0, 1, 2].map(async k => {
    const p = await b.newPage();
    p.on('pageerror', e => say(false, 'page error ' + e.message));
    for (const w of W.filter((_, i) => i % 3 === k)) {
      await p.setViewportSize({ width: w, height: w > 1300 ? 820 : 680 });
      await p.goto(url); await p.waitForTimeout(350);
      for (const s of ['start', 'ready screen 4']) {
        if (s !== 'start') { await p.click('#scrb'); await p.click('[data-p="r3"]'); await p.waitForTimeout(200); }
        const r = await p.evaluate(read), spread = Math.max(...r.gaps) - Math.min(...r.gaps);
        say((r.over > 0 || spread <= 1.5 || (w < 1352 && r.gaps.filter(g => g - Math.min(...r.gaps) <= 1.5).length >= 3)) && r.row === 0 && r.panel === 0 && r.side <= 0 && !r.cut.length,
          `${w} ${s}: gaps ${r.gaps} | table wider by ${r.over} | row cut ${r.row.toFixed(1)} | panel cut ${r.panel.toFixed(1)} | page sideways ${r.side} | bottoms ${r.bottoms.toFixed(1)} | text cut ${r.cut}`);
      }
    }
    await p.close();
  }));
  await b.close();
  console.log(bad ? bad + ' FAIL' : 'all ok');
  process.exit(bad ? 1 : 0);
})();
