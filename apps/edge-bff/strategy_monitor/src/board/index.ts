/* EXEC-INDICATOR-BOARD stage 3 (the agreed mockup v17, verification/strategy_monitor/mockup/indicators): the Indicators tab of the Strategy Monitor: which tickers are extreme now, on the
   indicators the user chose. The alias '@edge-lab-board' of the lab build only (vite.config.ts). Its worker (worker.ts) reads the coins and computes; here is what is seen. */
import './board.css';
import { onSeen, seen } from '../../../shared/seen.ts';
import { makeSplit } from '../../../pattern_scan/src/split.ts';
import type { Asset } from '../../../terminal/src/app/lab/board/door.ts';
import type { Api } from '../types.ts';
import { esc } from '../tables.ts';
import { addIndicator, addTicker } from './add.ts';
import { makeChart } from './chart.ts';
import { code, columnOf, type Ctx, FIRST_TICKERS, has, late, type Shown, shows, standing } from './ctx.ts';
import { makeLayouts } from './layouts.ts';
import { makeLists } from './lists.ts';
import { makeMenus } from './menus.ts';
import { ago, alsoColumn, alsoText, type Column, FIRST, limitText, nameOf, ruleOf, signal, TFS, when, yesNo } from './model.ts';
import type { Frame, FromWorker, ToWorker } from './protocol.ts';
import { openSettings } from './rule.ts';
import { boardStore, type Kept } from './store.ts';
import { makeTable } from './table.ts';
import { held, icon, item, makeMenu } from './ui.ts';

const PANEL = `<section class="pn ind-top" aria-label="Indicators"><div class="ph"><button class="lay_" type="button" id="indLy" aria-haspopup="menu"><b></b><svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg></button><span class="n" id="indN"></span><span class="sp"></span><span class="seg sm" id="indF" role="group" aria-label="Shown"><button type="button" data-o="0" title="Every ticker in the table">All tickers</button><button type="button" data-o="1" title="Hides the tickers without a coloured cell">Coloured only</button></span><button class="btn sm" type="button" id="indTk">${icon('plus')}Add ticker</button><button class="btn primary sm" type="button" id="indAdd">${icon('plus')}Add indicator</button></div>
<p class="ind-warn" id="indW" role="status" hidden></p><div class="tw" id="indT" aria-label="Indicators of each ticker"></div>
<div class="ift"><span class="k"><i class="lit k-g"></i>High, longs, oversold</span><span class="k"><i class="lit k-r"></i>Low, shorts, overbought</span><span class="k"><span class="dp"><i class="lit k-g d0"></i><i class="lit k-g d2"></i><i class="lit k-g d5"></i></span>Farther out, stronger</span><span class="k"><small>9c</small>9 candles ago</span><span class="k"><i class="ow">98</i>Own settings</span><span class="k" id="indQ" hidden><i class="qt"></i>No newer price or futures figure</span><span class="end"><span class="mouse">Right-click a cell or a title to edit</span><span class="touch">Hold a cell, a title or a ticker to edit</span></span></div></section>
<div class="spl spl-h" id="indSh" role="separator" aria-orientation="horizontal" tabindex="0" aria-label="Border between the table and the chart" title="Drag to resize; double-click for the default size"></div>
<div class="ind-low"><section class="pn ind-lists" aria-label="Extremes"><div class="lth"><div class="tabs" role="tablist" aria-label="Extremes" id="indL"><button role="tab" type="button" data-p="ev">Latest</button><button role="tab" type="button" data-p="map">24h map</button></div><span class="seg sm" id="indE" role="group" aria-label="Tickers"><button type="button" data-v="0">All tickers</button><button type="button" data-v="1"></button></span></div><div class="bdy" id="indB"></div></section>
<div class="spl spl-v" id="indSv" role="separator" aria-orientation="vertical" tabindex="0" aria-label="Border between the list and the chart" title="Drag to resize; double-click for the default size"></div>
<section class="pn ind-chart" aria-label="Chart"><div class="ph"><b id="indCT"></b><span class="sp"></span><span class="seg sm" id="indTf" role="group" aria-label="Timeframe of the candles">${TFS.map(f => `<button type="button" data-f="${f}">${f}</button>`).join('')}</span><button class="btn sm" type="button" id="indO" title="Open in Terminal" aria-label="Open in Terminal">${icon('terminal')}<span>Open in Terminal</span></button></div><div class="cinf" id="indCi"></div><div id="indC" tabindex="0" aria-label="Chart. Scroll to zoom, drag to move, drag an axis to stretch it, double-click an axis to reset it, right-click for the menu; arrow keys move, plus and minus zoom, 0 resets"></div><div class="ky" id="indK" hidden></div></section></div>`;
const since = (ago: number) => ago ? `${ago} ${ago > 1 ? 'candles' : 'candle'} ago` : 'now';
const LISTS_MS = 1000, STACKED = '(max-width:1010px)';

export function makeBoard(api: Pick<Api, 'terminal' | 'ask'>, toast: (words: string, undo?: () => void) => void) {
  const $ = <T extends HTMLElement = HTMLElement>(q: string) => document.querySelector(q) as T;
  document.querySelector('#tabs')!.insertAdjacentHTML('beforeend', '<button role="tab" type="button" data-t="ind">Indicators</button>'); $('.head').insertAdjacentHTML('beforeend', '<div class="actions" id="actInd" hidden><span class="pill" id="indP"></span></div>');
  const root = document.createElement('div'); root.id = 'tabInd'; root.hidden = true; root.innerHTML = PANEL; $('#view').append(root);
  /** the table of a person who changed nothing yet */
  const first = (): Kept => ({ tickers: [...FIRST_TICKERS], columns: FIRST(), keys: [], last: false, aside: [] });
  /* a table changed on another device or in another tab takes this one's place; the shell has put the changes of both together (store.ts) */
  const load = () => { menu.close(); Object.assign(st, store.get()); st.tf = st.event = null; settle(); want(); if (on) { table.draw(); head() } }, store = boardStore(first, gone => { load(); layouts.draw(); if (gone) toast(`${gone} was deleted on another device`) }), begin = store.get();
  const st: Shown = { ...begin, unkept: '', only: false, pick: { ticker: begin.tickers[0] ?? '', u: begin.columns[0]?.u ?? '' }, tf: null, list: 'ev', one: false, event: null, eventKeys: [] };
  let F: Frame | null = null, worker: Worker | null = null, asked = 0, on = false, broken = false, coins: Asset[] | null = null, listed = 0, find: ((a: Asset[] | null) => void)[] = []; const tell = (m: ToWorker) => worker?.postMessage(m), modal = () => $('#modal');

  /* ---- the worker: it starts with the tab, and rests while the tab is not seen ---- */
  function start(): void {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); worker.onerror = () => { broken = true; pill() };
    worker.onmessage = ({ data: m }: MessageEvent<FromWorker>) => {
      if ('frame' in m) { if (m.frame.of !== asked) return; const drawn = 'drawn' in m.frame; F = { ...m.frame, drawn: drawn ? m.frame.drawn : F?.drawn }; took(drawn) }
      else if ('ask' in m) void api.ask(m.path, m.body).then(answer => tell({ said: m.ask, answer }));
      else { coins = m.assets; for (const f of find) f(coins); find = [] }
    };
    want();
  }
  /** a list that was asked for is drawn with the first picture of it, live prices only once a second */
  const want = () => { listed = 0; tell({ want: { id: ++asked, tickers: st.tickers, columns: st.columns, pick: columnOf(st, st.pick.u) ? st.pick : null, tf: st.tf, list: st.list, now: st.last } }) };
  const shownNow = () => tell({ seen: on && seen() }); onSeen(shownNow);

  /* ---- the parts ---- */
  const x: Ctx = { st, frame: () => F, toast, terminal: api.terminal, changed, save, pick, assets: () => coins ? Promise.resolve(coins) : new Promise(done => { find.push(done); if (find.length === 1) tell({ assets: true }) }) };
  const table = makeTable(x, $('#indT'), $('.ind-top'), { note: $('#indN'), filter: $('#indF'), warn: $('#indW'), quiet: $('#indQ') }), chart = makeChart($('#indC'), $('#indK')), menu = makeMenu(new AbortController().signal);
  const settings = (u: string, ticker: string | null) => openSettings(x, modal(), u, ticker, () => { changed(); toast('Settings saved') }), menus = makeMenus(x, menu, { settings, addIndicator: () => addIndicator(x, modal()), addTicker: () => addTicker(x, modal()), reset, draw: () => { table.draw(); save() } });
  const layouts = makeLayouts(x, store, menu, modal, $('#indLy'), () => { const { tickers, columns, keys, last, aside } = st; return { tickers, columns, keys, last, aside } }, first, load);
  const lists = makeLists(x, $('#indB'), $('#indL'), $('#indE'), e => { pick(e.ticker, e.u); st.event = e.at; chart.open(e.ago); lists.draw() });

  /** the picked cell stands on a column and a ticker that are there */
  function settle(): void { if (!st.tickers.includes(st.pick.ticker)) st.pick.ticker = st.tickers[0] ?? ''; const c = columnOf(st, st.pick.u) ?? st.columns[0]; if (c) { st.pick.u = c.u; if (!shows(x, c, st.pick.ticker)) st.pick.ticker = st.tickers.find(t => shows(x, c, t)) ?? st.pick.ticker } st.keys = st.keys.filter(k => ['t', 'c'].includes(k.k) || columnOf(st, k.k.replace('x:', ''))) }
  function changed(): void { settle(); save(); want(); table.draw(); head() }
  function save(): void { const { tickers, columns, keys, last, aside } = st, was = st.unkept; st.unkept = store.put({ tickers, columns, keys, last, aside }); if (was !== st.unkept) table.fill() }
  function reset(): void { const { tickers, columns, keys, last, aside } = st; Object.assign(st, first()); changed(); toast('The table is as it was at first', () => { Object.assign(st, { tickers, columns, keys, last, aside }); changed() }) }
  function pick(ticker: string, u: string, focus = false): void { const added = !$(`#indT th[data-u="${u}"]`); st.pick = { ticker, u }; st.tf = null; st.event = null; chart.open(); want(); if (added) table.draw(); else table.fill(); head(); if (focus || added) { const e = table.focus(); if (focus) e?.focus({ preventScroll: true }); e?.scrollIntoView({ block: 'nearest', inline: 'nearest' }) } }
  function took(drawn: boolean): void { table.take(); pill(); head(); detail(); if (drawn) chart.draw(F!.drawn ?? null); const t = Date.now(); if (drawn || t - listed >= LISTS_MS) { listed = t; lists.draw() } }

  const picked = (): Column | null => { const c = columnOf(st, st.pick.u); return c ? ruleOf(c, st.pick.ticker) : null };
  function head(): void { const c = picked(); $('#indCT').textContent = c ? `${code(st.pick.ticker)} ${nameOf(c)}` : 'Pick a cell'; const now = st.tf ?? c?.tf; $('#indTf').querySelectorAll<HTMLElement>('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.f === now))) }
  /** the line over the chart: the figure, how it stands among its last 300, and each condition of the column */
  function detail(): void {
    const c = picked(), d = F?.detail, el = $('#indCi'), name = code(st.pick.ticker), q = c && F?.cells[`${c.u}|${st.pick.ticker}`]; if (!c || !d) { el.innerHTML = !c ? '' : `<div class="r"><span>${q?.s === 'no' ? has(x, c, st.pick.ticker) ? `Not shown for ${esc(name)}` : `${esc(name)} has no futures data` : q?.s === 'lost' ? `The history of ${esc(name)} could not be read. EDGE tries again.` : q?.s === 'ok' ? 'No figure yet' : 'Loading its history…'}</span></div>`; return }
    const sig = signal(c), at = d.place, own = columnOf(st, c.u)?.own[st.pick.ticker], met = (y: boolean, words: string) => `<span class="cd${y ? ' y' : ''}">${icon(y ? 'check' : 'x', '')}${esc(words)}</span>`;
    /* the candles drawn may be of another timeframe than the column: the figures here are the column's */
    const lag = late(F, st.pick.ticker);
    el.innerHTML = `<div class="r">${st.tf && st.tf !== c.tf ? `<span>The ${c.tf} column:</span>` : ''}${d.old ? `<span>At the end of its history <b>${esc(d.now)}</b></span><span>Live figures are not here yet</span>` : `<span>Now <b>${esc(d.now)}</b></span>${sig ? '' : `<span>Last close <b>${esc(d.last)}</b></span>`}`}${lag ? `<span>${esc(`${lag[0].toUpperCase()}${lag.slice(1)}`)}</span>` : ''}${!at ? '' : `<span>${at.above >= at.below ? `Higher than ${Math.min(99, Math.floor(at.above * 100))}%` : `Lower than ${Math.min(99, Math.floor(at.below * 100))}%`} of the last 300</span>`}${sig ? `<span>${yesNo(c) ? 'Y' : 'Coloured'}: ${esc(when(c))}, ${ago(c.keep)}</span>` : ''}${d.x?.ago ? `<span>${sig ? 'Seen' : 'Extreme'} ${since(d.x.ago)}</span>` : ''}${d.far ? `<span>${d.far.ago === d.x!.ago ? 'There' : `Farthest out ${since(d.far.ago)}:`} <b>${esc(d.far.text)}</b>${d.far.times ? `, ${d.far.times} its line` : ''}</span>` : ''}${own ? `<span>${esc(name)}'s own settings: ${esc(limitText(c))}</span>` : ''}</div>${c.also.length ? `<div class="r">${met(d.met[0], `${nameOf(c)} extreme`)}${c.also.map((w, i) => met(!!d.met[i + 1], `${nameOf(alsoColumn(w))} ${w.tf} ${alsoText(w)}`)).join('')}</div>` : ''}`;
  }
  /** how fresh the figures are, at the right of the page's head */
  function pill(): void {
    const p = $('#indP'), [cls, words, title] = broken ? ['neg', 'Stopped', 'The figures could not be computed. Reload the page.'] : standing(F);
    const html = `<span class="dot"></span>${words}`; if (p.innerHTML !== html) p.innerHTML = html; p.className = `pill ${cls}`; p.title = title;
  }

  /* ---- what is pressed ---- */
  $('#indT').addEventListener('click', e => table.click(e, menus.column)); $('.ind-top').addEventListener('contextmenu', menus.open); held($('.ind-top'), menus.at);
  /* one over the other, the chart is out of sight of what was pressed: it comes into view */
  root.addEventListener('click', e => { if (matchMedia(STACKED).matches && (e.target as HTMLElement).closest('td.v,td.s1,[data-ev],[data-h]')) $('.ind-chart').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }) }); $('#indF').addEventListener('click', e => { const v = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset.o; if (v) { st.only = v === '1'; table.draw() } });
  $('#indTk').onclick = () => addTicker(x, modal()); $('#indAdd').onclick = () => addIndicator(x, modal()); $('#indO').onclick = () => api.terminal(st.pick.ticker);
  $('#indTf').addEventListener('click', e => { const f = (e.target as HTMLElement).closest<HTMLElement>('button')?.dataset.f; if (f) { st.tf = f === picked()?.tf ? null : f; st.event = null; chart.open(); want(); head(); lists.draw() } });
  const chartMenu = (px: number, py: number) => menu.open(px, py, () => item('rst', 'Reset chart view', 'Alt + R') + item('term', `Open ${code(st.pick.ticker)} in Terminal`), ([k]) => { if (k === 'rst') chart.reset(); else api.terminal(st.pick.ticker) }); held($('#indC'), (_, px, py) => chartMenu(px, py));
  $('#indC').addEventListener('contextmenu', e => { e.preventDefault(); const b = $('#indC').getBoundingClientRect(); chartMenu(e.clientX || b.left + 12, e.clientY || b.top + 12) });
  document.addEventListener('keydown', e => { if (on && e.altKey && e.code === 'KeyR') { e.preventDefault(); chart.reset() } });
  settle(); const redraw = () => { if (on) { table.draw(); lists.resized() } };
  makeSplit($('.ind-low'), root, $('#indSv'), $('#indSh'), (_, rests) => { if (rests) redraw() }, 'edge.pattern_split.ind', { chart: 300, table: 420, chartH: 170, heat: 240 });
  let size = ''; new ResizeObserver(() => { const now = `${root.clientWidth}x${root.clientHeight}`; if (now !== size && root.clientWidth) { size = now; redraw() } }).observe(root); void document.fonts.ready.then(redraw);

  return { show(yes: boolean) { root.hidden = $('#actInd').hidden = !yes; if (yes === on) return; on = yes; if (!on) menu.close(); if (on && !worker) { pill(); start() } shownNow(); redraw(); head() } };
}
