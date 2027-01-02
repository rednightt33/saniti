/* Pattern Scan for a Guest and for Free, the picture of 2027-01-01: red asks to sign in (rules.json), blue is pressed and zoomed as it is, green is closed. A stock is four dots and an eye (closed.js);
   the columns of its prices are blurred under a button. No other text on the page may name a stock either. */
EdgeVisitor.start(() => { const V = EdgeVisitor; const SHUT = new Set(['c', 'b', 'tob', 't', 'tot', 'i', 'val']), codes = V.codes;
  const stock = () => V.dots(4, 'cl-stk');
  const sheet = document.createElement('style'); document.head.append(sheet); document.head.insertAdjacentHTML('beforeend', '<style>#cT .cl-stk{vertical-align:-2px}</style>');
  const tables = () => [['#t', document.querySelector('#t')], ['.allc table', document.querySelector('.allc table')]].filter(x => x[1]);
  const names = () => { for (const td of document.querySelectorAll('.tkc')) { if (td.querySelector('.cl-nm')) continue; const t = td.querySelector('b')?.textContent.trim(); if (!codes.has(t)) continue; td.replaceChildren(stock()); td.closest('td').removeAttribute('title') }
    document.querySelectorAll('#cT img').forEach(e => e.remove()); const open = document.getElementById('bOpen'); if (open) for (const x of open.childNodes) if (x.nodeType === 3 && /Open [A-Z]{4} in/.test(x.data)) x.data = x.data.replace(/Open [A-Z]{4} in/, 'Open in');
    V.unsaid(stock);
    const css = tables().map(([q, t]) => [...t.querySelectorAll('thead th')].map((h, i) => SHUT.has(h.dataset.k) ? `${q} tbody tr[data-k]>td:nth-child(${i + 1})` : '').filter(Boolean).join()).filter(Boolean).join(); const now = css ? `:is(${css}){filter:blur(6px);user-select:none}` : ''; if (sheet.textContent !== now) sheet.textContent = now };
  const areas = () => { for (const [q, t] of tables()) { const sc = t.parentElement, s = sc.getBoundingClientRect(), th = [...t.querySelectorAll('thead th')], shut = th.filter(h => SHUT.has(h.dataset.k)), head = t.tHead.getBoundingClientRect().bottom, runs = []; for (const h of shut) { const r = runs.at(-1); if (r && th.indexOf(h) === th.indexOf(r.at(-1)) + 1) r.push(h); else runs.push([h]) }
      for (let i = 0; i < 4; i++) { const r = runs[i], key = 'run' + i; if (!r) { V.cover(sc.parentElement, key, null); continue } V.cover(sc.parentElement, key, { left: Math.max(s.left, r[0].getBoundingClientRect().left), right: Math.min(s.right, r.at(-1).getBoundingClientRect().right), top: head, bottom: Math.min(s.bottom, t.getBoundingClientRect().bottom) }, () => sc) } } };
  areas.now = names; V.watch(areas) });
