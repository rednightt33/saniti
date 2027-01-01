/* SYMBOL SEARCH — Ctrl/Cmd+K, the search bar or the symbol pill (reference lines 3557-3629).
   Choosing a ticker builds the page on it (app/pick.ts; the reference reloads); the list is the instrument master (live: the
   published ticker reference with its sector). */
import { SHEET_ICON } from '../../../shared/phone-sheet.ts';
import type { Ctx } from './context';
import { $, hasLogos, labelOf, logoFinal, logoHtml, onLogos, rememberLogo } from './context';
import { askLocked, lockMark } from './locked';
import { pickTicker } from './pick';
import { rankInstruments } from '../data/searchRank';

const esc0 = (t: unknown) => String(t).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' } as Record<string, string>)[c]);
export function initSearch(ctx: Ctx) {
  const { SYMBOL, INSTRUMENTS } = ctx;
  const NAME = labelOf(SYMBOL);                             // an asset's own symbol, never its CLASS:CODE (EXEC-CRYPTO-PAGES T2)
  $('symText').textContent = NAME;
  /* EXEC-TERMINAL-LOGO; ERRORS M333: drawn again when the logo list arrives after the chart */
  /* RF45: the slot drawn with the ticker (main.ts tickerKnown and drawRights, context.ts logoSlot) stays until the list arrives, and the
     same logo is not drawn again */
  onLogos(() => {
    if(!hasLogos() || !logoFinal(SYMBOL)) return;            // a stock's monogram is not drawn before the list says it has no logo
    const have = document.querySelector('#symbolPill .tk-pill'), html = logoHtml(SYMBOL, 'tk-pill');
    rememberLogo(SYMBOL);
    if(have && have.outerHTML === html) return;
    have?.remove(); $('symText').insertAdjacentHTML('beforebegin', html);
  });
  document.title = `${NAME} · Market Lab`;
  const ICON = '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2L17 17"/></svg>';
  let layer = null, opener = null;
  /* EXEC-TERMINAL-ASSETS (user 2026-10-28: "ketika kita add asset, maka yang keluar adalah search box exactly sama seperti
     kalau kita search ticker"): the same dialog adds an asset; `pick` receives the chosen row instead of opening the
     ticker, `tag` names a row's badge (Current, Added) */
  interface SearchUse { pick?: (r: any) => void; tag?: (ticker: string) => string; label?: string }
  /* EXEC-CRYPTO-PAGES T2 (the user 2026-12-25, mock-up variant A: "Pakai varian A"): where the instruments are of more than
     one market, the head of the list offers them (All, then each market the list holds: MarketData.markets, from data) as
     pills in the form of the dialog's own "Group by sector". The search opens on the market of the chart's instrument when
     that is not the exchange's own (a coin: Crypto), else on All. A page whose instruments are of one market (a visitor's
     BBCA, the stocks alone) keeps the head it had: the list's label. Sectors exist for the exchange's securities, so the
     grouping is offered on All and on that market only */
  const ALL = 'All', HOME = 'IDX';
  const MARKETS = (ctx.M.markets || []).length > 1 ? ctx.M.markets! : [];
  const marketOf = (r: any): string => r[4]?.group || HOME;
  const OWN = MARKETS.includes(marketOf(INSTRUMENTS.find(r => r[0] === SYMBOL) || [])) ? marketOf(INSTRUMENTS.find(r => r[0] === SYMBOL)) : HOME;
  function openSearch(from?, seed?, use: SearchUse = {}) {
    if(layer) return;
    opener = from || document.activeElement;
    let query = seed || '', grouped = false, active = 0, market = MARKETS.length && OWN !== HOME ? OWN : ALL;
    layer = document.createElement('div'); layer.className = 'gp-backdrop';
    const head = MARKETS.length ? `<div class="gp-markets" role="tablist" aria-label="Market">${[ALL, ...MARKETS].map(m =>
        `<button type="button" class="gp-mk" role="tab" aria-selected="false" data-m="${esc0(m)}">${esc0(m)}</button>`).join('')}</div>` : '<span class="gp-label"></span>';
    layer.innerHTML = `<div class="gp-dialog" role="dialog" aria-modal="true" aria-label="Search markets">
        <div class="gp-searchbar">${ICON}<input type="text" placeholder="${MARKETS.length ? 'Search ticker or name' : 'Search ticker or company name'}" role="combobox" aria-expanded="true" aria-controls="gp-results" autocomplete="off" spellcheck="false">
          <div class="gp-shortcuts"><kbd>Ctrl K</kbd><span>/</span><kbd>⌘ K</kbd></div><button type="button" class="gp-x" aria-label="Close">${SHEET_ICON.close}</button></div>
        <div class="gp-section-head${MARKETS.length ? ' has-markets' : ''}">${head}
          <button type="button" class="gp-toggle" aria-pressed="false"><span>Group by sector</span><span class="gp-track" aria-hidden="true"><span class="gp-knob"></span></span></button></div>
        <div class="gp-results" id="gp-results" role="listbox"></div>
        <div class="gp-foot"><span>↑↓ Navigate · Enter Select · Esc Close</span><span>${MARKETS.length ? 'Search by ticker, name or sector' : 'Search by ticker, company or sector'}</span></div></div>`;
    document.body.appendChild(layer);
    layer.querySelector('.gp-x').onclick = () => close();     // a phone has no Escape (the phone QA of 2027-01-01, finding 6)
    const input = layer.querySelector('input'), results = layer.querySelector('.gp-results'), toggle = layer.querySelector('.gp-toggle');
    const esc = esc0;
    const matches = () => rankInstruments(market === ALL ? INSTRUMENTS : INSTRUMENTS.filter(r => marketOf(r) === market), query);
    let shown = [];
    const tagOf = use.tag || (t => t === SYMBOL ? 'Current' : '');
    if(use.label) layer.querySelector('.gp-dialog').setAttribute('aria-label', use.label);
    /* the list at rest shows whole rows (UI_TABLES_LAYOUT T2): its top padding and ROWS rows, measured from a row; fewer on a
       window too short for them (never under MIN_ROWS), so the dialog's foot stays inside the window */
    const ROWS = 8, MIN_ROWS = 3;
    const wholeRows = () => { const one = results.querySelector('.gp-row') as HTMLElement | null; if(!one || !MARKETS.length) return;
      const pad = parseFloat(getComputedStyle(results).paddingTop), h = one.getBoundingClientRect().height;
      const room = innerHeight - results.getBoundingClientRect().top - (layer.querySelector('.gp-foot') as HTMLElement).offsetHeight - 16 - pad;
      results.style.maxHeight = (pad + h * Math.max(MIN_ROWS, Math.min(ROWS, Math.floor(room / h)))) + 'px' };
    /* EXEC-CRYPTO-PAGES T2 (PAGE_PERFORMANCE.md rule 4, measured by look_check_assets.mjs E1): the list is drawn a part at a
       time. Every row at once took 167-185 ms a keystroke or a market at 1,455 rows (962 stocks and 493 assets; each row also
       looked its own index up in the list), over the 100 ms of a view change. The rows are the whole list still (`shown`: the
       keys and the count read it); the page holds the first PART of them, the row in use among them, and takes the next part
       when the list is scrolled near its end */
    const PART = 60;
    let items: (any[] | string)[] = [], drawn = 0, grouping = false;
    const rowHtml = (r: any, i: number) => { const name = r[4]?.label || r[0];
      return `<button type="button" class="gp-row${i === active ? ' is-active' : ''}" role="option" aria-selected="${i === active}" data-i="${i}">
            ${hasLogos() ? `<span class="gp-avatar has-logo">${logoHtml(r[0])}</span>` : `<span class="gp-avatar">${esc(name.slice(0, 2))}</span>`}
            <span class="gp-meta"><span class="gp-ticker">${esc(name)}${tagOf(r[0]) ? `<span class="gp-cur">${tagOf(r[0])}</span>` : ''}${r[4]?.locked ? lockMark('gp-lock') : ''}</span><span class="gp-company">${esc(r[1])}</span></span>
            <span class="gp-rightmeta">${grouping && !r[4]?.place ? '' : `<span class="gp-sector">${esc(r[4]?.place || r[2])}</span>`}<span class="gp-market">${esc(r[4]?.market || 'IDX · Equity')}</span></span></button>` };
    /* draws the items up to `upTo` (a group's name is an item; a row carries its place in `shown`) */
    const draw = (upTo: number) => {
      if(upTo <= drawn) return;
      let i = 0, html = '';
      for(let k = 0; k < Math.min(upTo, items.length); k++) { const it = items[k];
        if(typeof it === 'string') { if(k >= drawn) html += `<div class="gp-group">${esc(it)}</div>` }
        else { if(k >= drawn) html += rowHtml(it, i); i++ } }
      results.insertAdjacentHTML('beforeend', html); drawn = Math.min(upTo, items.length);
    };
    /** the item that holds row `i` of `shown` */
    const itemOf = (i: number) => { if(!grouping) return i; let n = -1; for(let k = 0; k < items.length; k++) if(typeof items[k] !== 'string' && ++n === i) return k; return items.length - 1 };
    function render() {
      const sectors = !MARKETS.length || market === ALL || market === HOME;        // sectors are the exchange's own
      const on = grouping = grouped && sectors;
      const found = matches();
      const groups = on ? [...found.reduce((m, r) => m.set(r[2], [...(m.get(r[2]) || []), r]), new Map())] : [];
      shown = on ? groups.flatMap(g => g[1]) : found;
      items = on ? groups.flatMap(([sec, rows]) => [sec as string, ...rows]) : found;
      active = Math.min(active, Math.max(shown.length - 1, 0));
      results.innerHTML = shown.length ? '' : '<p class="gp-empty">No instruments found</p>'; drawn = 0;
      if(shown.length) draw(Math.max(PART, itemOf(active) + PART / 2));
      const label = layer.querySelector('.gp-label'); if(label) label.textContent = query ? 'Results' : use.label || 'Available instruments';
      layer.querySelectorAll('.gp-mk').forEach((b: any) => { const sel = b.dataset.m === market; b.classList.toggle('on', sel); b.setAttribute('aria-selected', String(sel)); b.tabIndex = sel ? 0 : -1 });
      toggle.hidden = !sectors;
      toggle.classList.toggle('active', on); toggle.setAttribute('aria-pressed', String(on));
      wholeRows();
      const cur = results.querySelector('.is-active'); if(cur) cur.scrollIntoView({ block:'nearest' });
    }
    /* track guest (decision 1 of 2026-11-19): a ticker the plan does not hold is listed and searched like any other; choosing
       it opens the box (sign in, or upgrade) instead of the chart (locked.ts) */
    const choose = r => { close(); if(r && r[4]?.locked){ askLocked({ kind:'ticker', id:r[0], name:r[1] }); return }
      if(use.pick){ if(r) use.pick(r); return } if(r) pickTicker(r[0], SYMBOL) };
    function close() { if(!layer) return; layer.remove(); layer = null; document.removeEventListener('keydown', onKey, true); if(opener && opener.focus) opener.focus() }
    const onKey = (e: any) => { if(e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); close() } else if(e.key === 'Tab'){ e.preventDefault(); input.focus() } };
    document.addEventListener('keydown', onKey, true);
    input.addEventListener('input', () => { query = input.value; active = 0; render() });
    input.addEventListener('keydown', (e: any) => {
      if((e.key === 'ArrowDown' || e.key === 'ArrowUp') && shown.length){ e.preventDefault(); mark((active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length, true) }
      else if(e.key === 'Enter' && shown[active]){ e.preventDefault(); choose(shown[active]) }
    });
    /* the row in use moves without the list being drawn again: the row before loses its mark, the new one takes it (and is
       drawn first when it lies past the part the page holds: the keys run through the whole list) */
    const mark = (i: number, show = false) => {
      active = i; draw(itemOf(i) + 1 + PART / 2);
      const was = results.querySelector('.gp-row.is-active'), now = results.querySelector(`.gp-row[data-i="${i}"]`);
      if(was && was !== now){ was.classList.remove('is-active'); was.setAttribute('aria-selected', 'false') }
      if(now){ now.classList.add('is-active'); now.setAttribute('aria-selected', 'true'); if(show) now.scrollIntoView({ block:'nearest' }) }
    };
    results.addEventListener('mousemove', (e: any) => { const b = e.target.closest('.gp-row'); if(b && +b.dataset.i !== active) mark(+b.dataset.i) });
    results.addEventListener('click', (e: any) => { const b = e.target.closest('.gp-row'); if(b) choose(shown[+b.dataset.i]) });
    results.addEventListener('scroll', () => { if(drawn < items.length && results.scrollTop + results.clientHeight > results.scrollHeight - 2 * results.clientHeight) draw(drawn + PART) }, { passive:true });
    toggle.addEventListener('mousedown', (e: any) => e.preventDefault());
    toggle.addEventListener('click', () => { grouped = !grouped; active = 0; render(); input.focus() });
    /* a market chosen: the list from its top, the typing stays in the field (the pills take no focus from it) */
    const markets = layer.querySelector('.gp-markets');
    markets?.addEventListener('mousedown', (e: any) => e.preventDefault());
    markets?.addEventListener('click', (e: any) => { const b = e.target.closest('.gp-mk'); if(!b || b.dataset.m === market) return;
      market = b.dataset.m; active = 0; render(); results.scrollTop = 0; input.focus() });
    layer.addEventListener('mousedown', (e: any) => { if(e.target === layer) close() });
    input.value = query; render(); input.focus(); input.setSelectionRange(query.length, query.length);
  }
  ctx.openTickerSearch = (from: HTMLElement | null, use: SearchUse) => openSearch(from, '', use);
  $('symSearch').addEventListener('click', (e: any) => openSearch(e.currentTarget));
  const pill = $('symbolPill');
  pill.addEventListener('click', () => openSearch(pill));
  pill.addEventListener('keydown', (e: any) => { if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); openSearch(pill) } });
  document.addEventListener('keydown', (e: any) => { if((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k'){ e.preventDefault(); openSearch() } });
  /* typing anywhere (no field focused) opens the search with that first character */
  document.addEventListener('keydown', (e: any) => {
    if(layer || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || !/^[a-z0-9]$/i.test(e.key)) return;
    const t = e.target;
    if(/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable || t.closest('[role=dialog],.cs-pop,.fl-pop,.dr-menu')) return;
    if(document.querySelector('.idlg-back:not([hidden])')) return;     // settings dialog open
    e.preventDefault(); openSearch(null, e.key);
  });
}
