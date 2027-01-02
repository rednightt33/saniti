/* The Terminal for a visitor and the Free plan (the user 2027-01-01): BBCA with its broker panels, whose brokers are not named: two dots and an eye stand for each, and the figures stay. The data begins on 1 September 2025 (apps/terminal-api/app/closed.py: what lies
   before it, and the brokers' names, are never sent); the room before it is frosted over, and a press on it asks; the wheel and a drag still move the chart. Broker summary and Foreign x Domestic map stay folded. */
(() => { const V = EdgeVisitor, {SAY, EYE, style, pill} = V, FOLDED = ['bs', 'fdmap'];
  // the page builds itself again at another timeframe and ends what was made in it since (terminal/src/app/life.ts): ours is made with the browser's own
  const Watch = window.MutationObserver, Size = window.ResizeObserver, every = window.setInterval.bind(window);
  for (const [k, v] of Object.entries({'ml.symbol': 'BBCA', 'ml.stats.collapsed': '0', 'ml.broker.collapsed': '0', 'ml.flow.collapsed': '0', 'ml.broker.order': JSON.stringify(['inv', 'ir', 'acc', 'bs', 'fdmap'])})) localStorage.setItem(k, v);      // in memory for this load (edge-visitor.js)
  style(`.veil{inset:0;overflow:hidden;backdrop-filter:blur(7px);-webkit-backdrop-filter:blur(7px);background:color-mix(in srgb,var(--surface,#fff) 42%,transparent)}
  .veil.hist{position:absolute!important;inset:0 auto auto 0;z-index:3;border-right:1px dashed var(--border-strong,#c4c4c4);background:var(--surface,#fff);backdrop-filter:none;-webkit-backdrop-filter:none}
  .veil.hist>.was{position:absolute;inset:0;width:100%;height:100%;filter:blur(7px);opacity:.34;pointer-events:none}
  .veil.hist>.k-more{position:relative}
  .veil.slim .k-more,.veil.rows .k-more,.veil.narrow:not(.slim) .k-more :is(b,u){display:none}.veil.narrow:not(.slim) .k-more{padding:8px}
  /* Top brokers: a press on a row asks, the pointer on it tells nothing */
  #accBody{position:relative}#accBody .pa-row{pointer-events:none;user-select:none}.veil.rows{inset:auto 0 auto 0;background:none;backdrop-filter:none;-webkit-backdrop-filter:none}
  .pa-b .cl-nm{gap:3px}#accBody .pa-b:last-child .cl-nm,.pw-acc td:last-child .cl-nm{flex-direction:row-reverse}
  .cl-nm{vertical-align:-2px;color:var(--text,#171717);font-weight:600}.cl-nm em{font-style:normal}
  /* the brokers' side of the big Institutional vs Retail window: blurred by the sheet itself, so a redraw never shows it for a moment, and soft at its edges */
  .ir-side{--e:32px;position:relative;-webkit-mask:linear-gradient(to right,#0000,#000 var(--e),#000 calc(100% - var(--e)),#0000),linear-gradient(#0000,#000 var(--e),#000 calc(100% - var(--e)),#0000);-webkit-mask-composite:source-in;mask-composite:intersect}
  .ir-side>*:not(.veil){filter:blur(6px);pointer-events:none;user-select:none}
  /* Broker inventory: no broker at the end of a line nor in the panel's choice */
  .iw-end{display:none!important}#invFilter .fl-v{visibility:hidden}
  #rpRail .rb[data-view=chat]{display:none}`);

  const veil = (cls, title) => { const v = document.createElement('div'); v.className = 'veil ' + cls; v.title = title; pill(v, cls === 'hist' ? 'Earlier history' : ''); return v };
  const bare = e => [...e?.childNodes || []].find(x => x.nodeType === 3 && x.textContent.trim()), name = at => at.replaceWith(V.closedName('broker'));
  const unsaid = e => { for (const x of [e, ...e.querySelectorAll('[title],[data-tip],[aria-label]')]) if (!x.closest('.cl-nm')) for (const a of ['title', 'data-tip', 'aria-label']) x.removeAttribute(a) };
  const shut = () => {
    for (const k of FOLDED) { const st = document.querySelector(`#rightScroll .st[data-sec=${k}]`); if (st && !st.classList.contains('collapsed')) { st.classList.add('collapsed'); st.querySelector('.st-head')?.setAttribute('aria-expanded', 'false') } }
    for (const b of document.querySelectorAll('#accBody .pa-b,.fw[data-win=acc] .pa-b')) { const bk = b.querySelector('.bk'); if (!bk || bk.querySelector('.cl-nm')) continue; unsaid(b); const t = bare(bk); if (t) name(t) }
    for (const e of document.querySelectorAll('#invLegend .rp-chip,.iw-chip,.iw-t tbody tr[data-k],.iw-tip>div:not(.iw-tip-h)')) { if (e.querySelector('.cl-nm')) continue;
      const t = e.matches('.rp-chip') ? bare(e) : e.matches('.iw-tip>div') ? bare(e.firstElementChild) : e.querySelector(e.matches('tr') ? 'td.l>b' : ':scope>b'); if (t) { name(t); unsaid(e) } }
    for (const h of document.querySelectorAll('.ir-side')) if (h.childElementCount && !h.querySelector(':scope>.veil')) h.append(veil('in', SAY + ' to see the brokers'));
    const body = document.getElementById('accBody'), rows = body ? [...body.querySelectorAll('.pa-row')] : []; let v = body?.querySelector('.veil'); if (!rows.length) return void v?.remove();
    if (!v) body.append(v = veil('rows', SAY + ' to see the brokers')); const top = rows[0].offsetTop, css = `top: ${top}px; height: ${rows.at(-1).offsetTop + rows.at(-1).offsetHeight - top}px;`; if (v.style.cssText !== css) v.style.cssText = css };

  /* the room before the first day: a drawing of candles that are nobody's, blurred (no price of that time is on the page) */
  const was = volume => { let y = 60, s = '', r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 64; i++) { const o = y, h = 4 + rnd() * 13; y = Math.max(14, Math.min(86, y + (rnd() - .47) * 15)); const up = y < o, x = i * 10 + 2;
      s += volume ? `<rect x="${x}" y="${100 - h * 2.4}" width="6" height="${h * 2.4}"` : `<path d="M${x + 3} ${Math.min(o, y) - h / 2}V${Math.max(o, y) + h / 2}" stroke="var(--${up ? 'green' : 'red'})" vector-effect="non-scaling-stroke"/><rect x="${x}" y="${Math.min(o, y)}" width="6" height="${Math.max(1.5, Math.abs(y - o))}"`; s += ` fill="var(--${up ? 'green' : 'red'})"/>` }
    return `<svg class="was" viewBox="0 0 640 100" preserveAspectRatio="none" aria-hidden="true">${s}</svg>` };
  let ctx; const hist = [veil('hist', SAY + ' to see earlier history'), veil('hist', SAY + ' to see earlier history')]; hist.forEach((v, k) => v.insertAdjacentHTML('afterbegin', was(k)));
  const width = chart => { const ts = chart.timeScale(), r = ts.getVisibleLogicalRange(); if (!r || r.from >= -.5) return 0; const w = ts.width(); return Math.max(0, Math.min(w, ts.logicalToCoordinate(0) - ts.options().barSpacing / 2)) };
  const place = () => { if (!ctx) return; [ctx.chart, ctx.flowChart].forEach((c, k) => { if (!c) return; let el; try { el = c.chartElement() } catch { return } const host = el.parentElement, v = hist[k]; if (!host) return;
      if (v.parentElement !== host) { if (getComputedStyle(host).position === 'static') host.style.position = 'relative'; host.append(v) }
      const w = width(c), css = w < 2 ? 'display: none;' : `left: ${c.priceScale('left').width() + el.offsetLeft}px; top: ${el.offsetTop}px; width: ${Math.round(w)}px; height: ${el.offsetHeight - c.timeScale().height()}px;`; if (v.style.cssText !== css) v.style.cssText = css; v.classList.toggle('narrow', w < 230); v.classList.toggle('slim', w < 48) }) };
  hist.forEach((v, k) => { let down = null; const main = () => ctx[k ? 'flowChart' : 'chart'];
    v.addEventListener('wheel', e => { e.preventDefault(); (main().chartElement().querySelector('canvas:last-of-type') || v).dispatchEvent(new WheelEvent('wheel', e)) }, {passive: false});
    v.addEventListener('pointerdown', e => { down = {x: e.clientX, r: ctx.chart.timeScale().getVisibleLogicalRange(), moved: false}; v.setPointerCapture(e.pointerId); e.stopPropagation() });
    v.addEventListener('pointermove', e => { e.stopPropagation(); if (!down) return; const dx = e.clientX - down.x; if (Math.abs(dx) > 4) down.moved = true; if (down.moved) { const n = dx / ctx.chart.timeScale().options().barSpacing; ctx.chart.timeScale().setVisibleLogicalRange({from: down.r.from - n, to: down.r.to - n}) } });
    for (const end of ['pointerup', 'pointercancel']) v.addEventListener(end, () => { v.dataset.moved = down?.moved ? '1' : ''; down = null }) });
  // EDGE algo, where the page has it, opens with the absorbers alone
  const algo = () => { const pop = document.querySelector('.ea-pop'), sw = pop?.querySelector('input:not([data-o])'); if (!sw || sw.disabled) return false; const set = (i, on) => { if (i.checked !== on) { i.checked = on; i.dispatchEvent(new Event('change', {bubbles: true})) } }; set(sw, true); for (const i of pop.querySelectorAll('input[data-o]')) set(i, i.dataset.o === 'abs'); return true };
  let done = false; const look = () => { const now = window.__mcChart?.ctx; if (now !== ctx && now?.dates?.length && now.chart) { ctx = now; done = false; for (const c of [ctx.chart, ctx.flowChart]) if (c) { c.timeScale().subscribeVisibleLogicalRangeChange(place); new Size(place).observe(c.chartElement()) } } shut(); place(); done ||= algo() };
  V.start(() => { new Watch(shut).observe(document.body, {childList: true, subtree: true}); shut(); every(look, 200) });
})();
