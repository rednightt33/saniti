/* EXEC-INDICATOR-BOARD stage 3: the windows that add a column and a ticker */
import { COLUMNS, defaultsOf, figuresOf } from '../../../terminal/src/app/lab/board/columns.ts';
import { said, shownOf } from '../../../terminal/src/app/lab/board/words.ts';
import { esc } from '../tables.ts';
import { code, type Ctx, has } from './ctx.ts';
import { column, groupOf, nameOf, TFS, titleOf } from './model.ts';
import { icon, openWindow, option } from './ui.ts';

const search = (words: string) => `<label class="srch">${icon('search')}<input type="search" placeholder="${words}" aria-label="${words}"></label>`, head = (words: string) => `<div class="wh"><b>${words}</b><span class="sp"></span><button class="x" type="button" data-x="1" aria-label="Close">${icon('x')}</button></div>`;

/** one column for each timeframe chosen */
export function addIndicator(x: Ctx, host: HTMLElement) {
  const { st } = x; let key = COLUMNS[0], k = figuresOf(key, defaultsOf(key))[0].k, all = true, find = ''; const tfs = new Set(['1h']), name = code(st.pick.ticker);
  const { box, close, on } = openWindow(host, 'ind-add', 'Add indicator', `${head('Add indicator')}<div class="bd"><div class="lf">${search('Search indicators')}<div class="ls"></div></div><div class="rt"></div></div><div class="fo"><button class="btn" type="button" data-x="1">Cancel</button><button class="btn primary" type="button" data-add="1"></button></div>`, () => document.querySelector('#indAdd'));
  const figs = (q: string) => figuresOf(q, defaultsOf(q)), list = () => {
    const L = COLUMNS.filter(q => `${titleOf(q)} ${figs(q).map(f => f.name).join(' ')}`.toLowerCase().includes(find)), by = new Map<string, string[]>(); for (const q of L) (by.get(groupOf(q)) ?? by.set(groupOf(q), []).get(groupOf(q))!).push(q);
    box.querySelector('.ls')!.innerHTML = [...by].map(([g, M]) => `<h6>${esc(g)}</h6>${M.map(q => `<button type="button" data-i="${q}" class="${q === key ? 'on' : ''}" aria-pressed="${q === key}">${esc(titleOf(q))}</button>`).join('')}`).join('') || '<p>No indicator has this name.</p>' };
  const right = (focus = '') => {
    const L = figs(key), p = defaultsOf(key), set = shownOf(key, p).filter(f => f.k !== 'legend'), missing = !all && !has(x, { key }, st.pick.ticker);
    box.querySelector('.rt')!.innerHTML = `<h4>${esc(titleOf(key))}</h4>${L.length > 1 ? `<label class="f">Value<select>${L.map(f => option(f.k, f.name, f.k === k)).join('')}</select></label>` : ''}<div class="f">Candles, one column each<div class="seg sm" role="group" aria-label="Candles">${TFS.map(f => `<button type="button" data-tf="${f}" aria-pressed="${tfs.has(f)}">${f}</button>`).join('')}</div></div><div class="f">Tickers<div class="seg sm" role="group" aria-label="Tickers"><button type="button" data-co="1" aria-pressed="${all}">All tickers</button><button type="button" data-co="0" aria-pressed="${!all}">${esc(name)} only</button></div></div>${missing ? `<p>${esc(name)} has no futures data.</p>` : ''}<div class="f">Settings<dl>${set.map(f => `<dt>${esc(f.label)}</dt><dd>${esc(said(f, p[f.k]))}</dd>`).join('') || '<dt>None</dt><dd></dd>'}</dl></div>`;
    const b = box.querySelector<HTMLButtonElement>('[data-add]')!; b.disabled = !tfs.size || missing; b.textContent = tfs.size > 1 ? `Add ${tfs.size} columns` : 'Add column'; if (focus) box.querySelector<HTMLElement>(focus)?.focus() };
  on('input', e => { const q = e.target as HTMLInputElement; if (q.type === 'search') { find = q.value.trim().toLowerCase(); list() } }); on('change', e => { const q = e.target as HTMLSelectElement; if (q.matches('select')) { k = q.value; right('select') } });
  on('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b || !box.contains(b)) return; const d = b.dataset;
    if (d.i) { key = d.i; k = figs(key)[0].k; box.querySelectorAll<HTMLElement>('.ls button').forEach(q => { q.classList.toggle('on', q === b); q.setAttribute('aria-pressed', String(q === b)) }); right() } else if (d.tf) { if (!tfs.delete(d.tf)) tfs.add(d.tf); right(`[data-tf="${d.tf}"]`) } else if (d.co) { all = d.co === '1'; right(`[data-co="${d.co}"]`) }
    else if (d.add) { const L = TFS.filter(f => tfs.has(f)).map(f => column(key, k, f, {}, all ? null : [st.pick.ticker])); st.columns = [...st.columns, ...L]; x.save(); close(); x.pick(has(x, L[0], st.pick.ticker) ? st.pick.ticker : st.tickers.find(t => has(x, L[0], t)) ?? st.pick.ticker, L[0].u, true); x.toast(`${nameOf(L[0])} added`) }
  });
  list(); right(); box.querySelector<HTMLElement>('input')!.focus({ preventScroll: true });
}
/** a press puts a ticker in the table or takes it out */
export function addTicker(x: Ctx, host: HTMLElement) {
  const { st } = x; let find = '', coins: Awaited<ReturnType<Ctx['assets']>> | undefined;
  const { box, on } = openWindow(host, 'ind-tik', 'Add ticker', `${head('Add ticker')}${search('Search code or name')}<div class="ls"></div><div class="fo"><span></span><button class="btn primary" type="button" data-x="1">Close</button></div>`, () => document.querySelector('#indTk')), ls = box.querySelector<HTMLElement>('.ls')!;
  const list = () => {
    const L = coins?.filter(a => `${code(a.ticker)} ${a.name}`.toLowerCase().includes(find));
    ls.innerHTML = L === undefined ? `<p>${coins === null ? 'The list of coins could not be read. <button class="lk" type="button" data-again="1">Try again</button>' : 'Loading the coins…'}</p>` : L.map(a => `<button type="button" class="tk_" data-tk="${esc(a.ticker)}" aria-pressed="${st.tickers.includes(a.ticker)}"><b>${esc(code(a.ticker))}</b><span>${esc(a.name)}</span><small>${a.contract ? '' : 'Price only'}</small>${icon('check', '')}</button>`).join('') || '<p>No coin has this name.</p>'; box.querySelector('.fo span')!.textContent = `${st.tickers.length} ${st.tickers.length === 1 ? 'ticker' : 'tickers'} in the table` };
  const read = () => { coins = undefined; list(); void x.assets().then(a => { coins = a; if (ls.isConnected) list() }) };
  on('input', e => { find = (e.target as HTMLInputElement).value.trim().toLowerCase(); list() });
  on('click', e => { const d = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset; if (d?.again) return read(); if (!d?.tk) return; const top = ls.scrollTop; st.tickers = st.tickers.includes(d.tk) ? st.tickers.filter(t => t !== d.tk) : [...st.tickers, d.tk]; x.changed(); list(); ls.scrollTop = top; box.querySelector<HTMLElement>(`[data-tk="${CSS.escape(d.tk)}"]`)?.focus({ preventScroll: true }) });
  read(); box.querySelector<HTMLElement>('input')!.focus({ preventScroll: true });
}
