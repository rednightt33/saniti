/* Sector Analysis for a Guest and for Free (the user 2027-01-01: "semua yang ada ticker. Di bagian expandable table, maybe kita hide dan show hanya top 10"; of three looks "Spt ini tapi just tombol mmata"): in every expanded panel the table of stocks can be read
   to its tenth row, in the order the panel stands in; twelve rows after it are blurred under the count of what is left, with an eye, and the table ends there. */
(() => { document.head.insertAdjacentHTML('beforeend', '<style>.xv-tw tr.cl-un{pointer-events:none;user-select:none} .xv-tw tr.cl-un>td{filter:blur(6px)} .xv-tw tr.cl-far{display:none}</style>');
  addEventListener('scroll', e => { if (e.target.matches?.('.xv-tw')) f() }, true);
  // a long table holds a helper row above and below the rows in sight: the stocks are counted, not the rows
  const f = () => { const sc = document.querySelector('.xw .xv-tw'); if (!sc) return; const rows = [...sc.querySelectorAll('tbody tr')], own = rows.filter(r => r.querySelector('.tk')), at = rows.indexOf(own[0]), set = (r, c, on) => { if (r.classList.contains(c) !== on) r.classList.toggle(c, on) };
    rows.forEach((r, i) => { const k = own.indexOf(r); set(r, 'cl-un', k >= 10); set(r, 'cl-far', k >= 22 || (k < 0 && i > at)) });
    const a = own[10]?.getBoundingClientRect(), s = sc.getBoundingClientRect(), end = sc.querySelector('table').getBoundingClientRect().bottom, head = sc.querySelector('thead')?.getBoundingClientRect().bottom || s.top;
    CLOSED.cover(sc.parentElement, 'stocks', a && a.top < s.bottom - 8 ? { left: s.left, right: s.left + sc.clientWidth, top: Math.max(head, a.top), bottom: Math.min(s.top + sc.clientHeight, end) } : null, () => sc, `+${Math.max(1, own.length - 10 + Math.round(rows.filter(r => !r.querySelector('.tk') && rows.indexOf(r) > at).reduce((n, r) => n + (parseFloat(r.style.height || r.firstElementChild?.style.height) || 0), 0) / (own[0]?.getBoundingClientRect().height || 36)))} more stocks`) };
  f.now = f; CLOSED.watch(f) })();
