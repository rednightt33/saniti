/* EXEC-INDICATOR-BOARD stage 3: the table: a row per ticker, a column per indicator and timeframe (UI_TABLES_LAYOUT T10, T12). A cell is coloured where its figure is extreme by its own
   settings, paler when that was a few candles ago; the picked cell is filled (the user 2026-12-29: "di fill aja ... fontnya putih") and nothing changes under the pointer. */
import { num } from '../../../shared/fmt.ts';
import { sortClick, sortMark, sortNote } from '../../../shared/table-sort.ts';
import { logo } from '../logo.ts';
import { ud } from '../model.ts';
import { esc, sorted } from '../tables.ts';
import { priceText } from './chart.ts';
import { code, columnOf, type Ctx, has, late, shows } from './ctx.ts';
import { chipOf, type Column, formOf, limitText, nameOf, ruleOf, sentence, signal, when, yesNo, ago } from './model.ts';
import type { Cell } from './protocol.ts';

const DOTS = '<svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><circle cx="3.5" cy="8" r="1.3"/><circle cx="8" cy="8" r="1.3"/><circle cx="12.5" cy="8" r="1.3"/></svg>', NARROW = '(max-width:1010px)', WAIT: Cell = { s: 'wait', text: '…', last: '', x: null, far: null, v: null, r: null, old: false }, TOUCH = '(hover:none)', WIDTH = { value: 104, sd: 98, pct: 88, ratio: 84 };
export const plain = (L: [string, boolean][]) => L.map(q => q[0]).join('');
export const change = (v: number, d = 2) => `${v > 0 ? '+' : ''}${num(v, d)}%`;

export function makeTable(x: Ctx, el: HTMLElement, card: HTMLElement, at: { note: HTMLElement; filter: HTMLElement; warn: HTMLElement; quiet: HTMLElement }) {
  const { st } = x; let shown = '', over = false, whole = false; const drawn = new Map<string, string>(), cell = (c: Column, t: string): Cell => x.frame()?.cells[`${c.u}|${t}`] ?? WAIT, coloured = (t: string) => st.columns.some(c => cell(c, t).x);
  const value = (t: string, k: string): unknown => { if (k === 't') return code(t); if (k === 'c') return x.frame()?.about[t]?.change ?? null; const far = k.startsWith('x:'), c = columnOf(st, far ? k.slice(2) : k); return !c ? null : far ? cell(c, t).r : cell(c, t).v };
  const rows = () => { const L = st.tickers.filter(t => !st.only || coloured(t)); return st.keys.length ? sorted(L, st.keys, value) : L };
  const heading = (k: string) => { if (k === 't') return 'Ticker'; if (k === 'c') return '24h'; const c = columnOf(st, k.replace('x:', '')); return c ? `${nameOf(c)} ${c.tf}` : '' };

  /** the narrowest a column can be: its longest figure with how long ago it was, and the chip of a ticker's own settings */
  const least = (c: Column) => signal(c) ? 76 : (st.last ? 142 : Math.max(...[c, ...Object.keys(c.own).map(t => ruleOf(c, t))].map(r => WIDTH[formOf(r)]))) + (Object.keys(c.own).length ? 20 : 0);
  /** the whole table; the keyboard keeps its place */
  function draw(): void {
    const L = rows(), W = el.clientWidth; if (!W) return; const phone = innerWidth < 760, first = phone ? 96 : 116, second = 70, share = Math.min(st.last ? 170 : 160, Math.floor((W - 8 - first - second) / Math.max(1, st.columns.length))), wides = st.columns.map(c => Math.max(least(c), share)), left = el.scrollLeft, top = el.scrollTop;
    const a = document.activeElement as HTMLElement | null, held = a && el.contains(a) ? a.closest<HTMLElement>('td.v,th[data-k]') : null, back = !held ? '' : held.dataset.k ? `th[data-k="${held.dataset.k}"]` : `tr[data-t="${CSS.escape(held.closest('tr')!.dataset.t!)}"] td[data-u="${held.dataset.u}"]`;
    const moves = matchMedia(TOUCH).matches ? '' : 'draggable="true"';        /* a finger held on what can be dragged begins to drag it, and no menu comes */
    shown = L.join(); whole = st.tickers.every(t => x.frame()?.about[t]?.live && st.columns.every(c => cell(c, t).s !== 'wait')); drawn.clear(); const by = (k: string) => st.keys.find(q => q.k === k || q.k === `x:${k}`), mark = (k: string) => { const q = by(k); return q ? `<span class="ar">${sortMark(st.keys, q.k)}</span>` : '' };
    const th = (k: string, cls: string, body: string, more = '') => `<th class="${cls}${by(k) ? ' on' : ''}" data-k="${k}" aria-sort="${by(k) ? by(k)!.dir > 0 ? 'ascending' : 'descending' : 'none'}" tabindex="0" ${more}>${body}</th>`;
    el.innerHTML = `<table class="ht" style="width:${first + second + wides.reduce((a, b) => a + b, 0) + 8}px"><colgroup><col style="width:${first}px"><col style="width:${second}px">${wides.map(w => `<col style="width:${w}px">`).join('')}<col style="width:8px"></colgroup><thead><tr>${th('t', 's1', `<span class="nm">Ticker${mark('t')}</span>`)}${th('c', 'ch', `<span class="nm">24h${mark('c')}</span>`)}${st.columns.map((c, i) => th(c.u, 'ic_', `<span class="nm">${esc(nameOf(c).replace(/ (\d+)$/, '\u00a0$1'))}${mark(c.u)}</span><span class="rl"><i class="tfc">${c.tf}</i>${esc(limitText(c, wides[i] < 100))}</span><button class="dots" type="button" data-m="${c.u}" tabindex="-1" aria-label="Edit the settings of ${esc(nameOf(c))} ${c.tf}" title="Edit the settings (or right-click)">${DOTS}</button>`, `data-u="${c.u}" ${moves} title="${esc(`${plain(sentence(c, '', Object.keys(c.own).length > 0))} Press to sort, right-click to edit`)}"`)).join('')}<th class="end"></th></tr></thead><tbody>${L.map(t => `<tr data-t="${esc(t)}" ${moves}><td class="s1"><span class="w">${logo(t, 18)}<b>${esc(code(t))}</b></span></td><td class="ch"></td>${st.columns.map(c => `<td data-u="${c.u}" tabindex="-1"></td>`).join('')}<td class="end"></td></tr>`).join('')}</tbody></table>${L.length && st.columns.length ? '' : `<p class="nt_">${st.only ? 'Nothing is extreme right now.' : 'Add a ticker and an indicator to begin.'}</p>`}`;
    fill(); el.style.maxHeight = '';
    /* the card takes what its rows need; a table longer than its room scrolls, and ends on a whole row */
    if (!matchMedia(NARROW).matches) { const y = el.querySelector('table')!.getBoundingClientRect().top, ends = [...el.querySelectorAll('tr[data-t]')].map(r => r.getBoundingClientRect().bottom - y), room = el.clientHeight; if (ends.length && el.scrollHeight > room + 2) el.style.maxHeight = `${Math.ceil([...ends].reverse().find(e => e <= room) ?? ends[0])}px` }
    el.scrollLeft = left; el.scrollTop = top; if (back) el.querySelector<HTMLElement>(back)?.focus({ preventScroll: true });
  }
  function hint(c: Column, t: string, q: Cell): string {
    const name = code(t), own = !!st.columns.find(k => k.u === c.u)?.own[t], s = q.x; if (q.s === 'no') return has(x, c, t) ? `Not shown for ${name}` : `${name} has no futures data`; if (q.s === 'wait') return `${name}: its history is on its way`; if (q.s === 'lost') return `The history of ${name} could not be read. EDGE tries again`;
    if (q.old) return `${name} ${nameOf(c)} ${c.tf}: ${q.text} at the end of its history. Live figures are not here yet`;
    return `${name} ${nameOf(c)} ${c.tf}: ${signal(c) ? q.text : q.far?.ago && !st.last ? `farthest out of the last ${c.keep} candles ${q.far.ago} ${q.far.ago > 1 ? 'candles' : 'candle'} ago, ${q.text}. Last close ${q.last}` : `now ${q.text}, last close ${q.last}`}. ${s ? s.ago ? `${signal(c) ? 'Seen' : 'Extreme'} ${s.ago} ${s.ago > 1 ? 'candles' : 'candle'} ago. ` : `${signal(c) ? 'Seen' : 'Extreme'} now. ` : ''}${own ? `${name}'s own settings` : 'Settings of every ticker'}: ${limitText(c) === 'Off' ? 'no colour' : `${yesNo(c) ? 'Y when' : 'coloured when'} ${when(c)}${c.keep || signal(c) ? `, ${ago(c.keep)}` : ''}`}`;
  }
  /** what changed in the cells, and nothing else: prices move several times a second */
  function fill(): void {
    const F = x.frame(); let now = 0, before = 0, still = 0; if (!el.querySelector(`th.pk[data-u="${st.pick.u}"]`)) for (const h of el.querySelectorAll<HTMLElement>('th[data-u]')) h.classList.toggle('pk', h.dataset.u === st.pick.u);
    for (const tr of el.querySelectorAll<HTMLElement>('tr[data-t]')) {
      const t = tr.dataset.t!, a = F?.about[t], v = a?.change ?? null, [s1, ch] = tr.children as unknown as HTMLElement[], id = `${t}|`, lag = late(F, t), sign = JSON.stringify([a?.name, a?.price, v, a?.hole, lag]); if (lag) still++;
      if (drawn.get(id) !== sign) { drawn.set(id, sign); ch.textContent = v === null ? '' : change(v); ch.className = `ch ${v === null ? '' : ud(Number(v.toFixed(2)))}`; s1.title = [a?.name, a?.price ? priceText(a.price, a.decimals) : '', a?.hole ? 'there is a gap in its history' : '', lag].filter(Boolean).join(', '); s1.classList.toggle('gap', !!a?.hole); s1.classList.toggle('late', !!lag) }
      for (const td of tr.querySelectorAll<HTMLElement>('td[data-u]')) {
        const column = columnOf(st, td.dataset.u!); if (!column) continue; const c = ruleOf(column, t), q = cell(column, t), me = st.pick.ticker === t && st.pick.u === c.u, own = column.own[t] ? chipOf(column, c) : '', s = q.far, small = st.last ? q.last : s && !signal(c) ? s.ago ? `${s.ago}c` : 'now' : ''; if (q.x) { if (q.x.ago) before++; else now++ }
        const cls = q.s === 'no' || !shows(x, column, t) ? 'no' : `v${s ? ` lit k-${s.side > 0 ? c.up : c.down}${s.deep !== null ? ` d${s.deep}` : s.ago ? s.ago === 1 ? ' f1' : ' f2' : ''}` : signal(c) ? '' : ' in_'}${own ? ' own' : ''}${me ? ' me' : ''}${q.text === 'N' ? ' no_y' : ''}${q.s === 'ok' && !q.old ? '' : ' wt'}`, title = hint(c, t, q), key = `${t}|${c.u}`, sig = [cls, q.text, small, own, title].join('\n'); if (drawn.get(key) === sig) continue; drawn.set(key, sig);
        td.className = cls; td.title = title; td.tabIndex = me ? 0 : -1; if (own) td.dataset.own = own; else delete td.dataset.own; td.innerHTML = cls === 'no' ? '' : `<b>${esc(q.s === 'lost' ? '–' : q.text)}</b>${small ? `<small>${esc(small)}</small>` : ''}`;
      }
    }
    const put = (e: Element | null, t: string) => { if (e && e.textContent !== t) e.textContent = t }; put(at.note, sortNote(st.keys, heading) || `${now} extreme now, ${before} just before`); at.quiet.hidden = !still; put(at.filter.querySelector('[data-o="0"]'), `All tickers ${st.tickers.length}`); put(at.filter.querySelector('[data-o="1"]'), `Coloured only ${st.tickers.filter(coloured).length}`);
    at.filter.querySelectorAll<HTMLElement>('button').forEach(b => b.setAttribute('aria-pressed', String((b.dataset.o === '1') === st.only)));
    const gaps = st.tickers.filter(t => F?.about[t]?.hole), lost = st.tickers.filter(t => st.columns.some(c => cell(c, t).s === 'lost')), names = (L: string[]) => L.map(code).join(', ');
    const words = [gaps.length ? `The history of ${names(gaps)} ends more than 3 days ago, so candles are missing and ${gaps.length > 1 ? 'their' : 'its'} figures can be wrong.` : '', lost.length ? `The history of ${names(lost)} could not be read. EDGE tries again.` : '', st.aside.length ? `${st.aside.length > 1 ? `${st.aside.length} columns` : '1 column'} of your table cannot be shown by this version of the page. ${st.aside.length > 1 ? 'They are' : 'It is'} kept.` : '', st.unkept].filter(Boolean).join(' '); put(at.warn, words); at.warn.hidden = !words;
  }
  /** a new picture. Rows change places only while the pointer is elsewhere, so that a press never meets another row; an order made before every figure was here is no order yet and is not held */
  function take(): void { if ((!over || !whole) && (st.keys.length || st.only) && rows().join() !== shown) draw(); else fill() }
  el.addEventListener('pointerenter', () => { over = true }); el.addEventListener('pointerleave', () => { over = false; take() });

  const sort = (k: string) => { st.keys = sortClick(st.keys.map(q => q.k === `x:${k}` ? { ...q, k } : q), k, k === 't'); draw(); x.save(); el.querySelector<HTMLElement>(`th[data-k="${k}"]`)?.focus({ preventScroll: true }) };
  /** answers whether the click was on a column's menu */
  function click(e: MouseEvent, menu: (u: string, x: number, y: number) => void): void {
    const q = e.target as HTMLElement, b = q.closest<HTMLElement>('button[data-m]'), h = q.closest<HTMLElement>('th[data-k]'), v = q.closest<HTMLElement>('td.v'), s = q.closest<HTMLElement>('td.s1'), t = q.closest('tr')?.dataset.t;
    if (b) { const r = b.getBoundingClientRect(); menu(b.dataset.m!, r.left, r.bottom + 4) } else if (h) sort(h.dataset.k!); else if (v && t) x.pick(t, v.dataset.u!, true); else if (s && t) { const was = columnOf(st, st.pick.u), c = was && shows(x, was, t) ? was : st.columns.find(k => shows(x, k, t)); if (c) x.pick(t, c.u) }
  }
  el.addEventListener('keydown', e => {
    const h = (e.target as HTMLElement).closest<HTMLElement>('th[data-k]'); if (h && e.target === h && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); sort(h.dataset.k!); return }
    const d = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, number[]>)[e.key]; if (!d || !(e.target as HTMLElement).matches('td.v')) return; e.preventDefault(); e.stopPropagation();
    const L = shown.split(','); let i = L.indexOf(st.pick.ticker), k = st.columns.findIndex(c => c.u === st.pick.u); do { i += d[0]; k += d[1] } while (L[i] && st.columns[k] && !shows(x, st.columns[k], L[i])); if (L[i] && st.columns[k]) x.pick(L[i], st.columns[k].u, true);
  });
  /* a column or a ticker dragged to another place */
  let from: { u?: string; t?: string } | null = null; const clear = () => el.querySelectorAll('.drop').forEach(q => q.classList.remove('drop')), target = (e: DragEvent) => (e.target as HTMLElement).closest<HTMLElement>(from?.u ? 'th[data-u]' : 'tr[data-t]');
  el.addEventListener('dragstart', e => { const h = (e.target as HTMLElement).closest<HTMLElement>('th[data-u]'), r = (e.target as HTMLElement).closest<HTMLElement>('tr[data-t]'); from = h ? { u: h.dataset.u } : r ? { t: r.dataset.t } : null; if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', '') } });
  el.addEventListener('dragover', e => { const q = from && target(e); clear(); if (q) { e.preventDefault(); q.classList.add('drop') } }); el.addEventListener('dragend', () => { from = null; clear() });
  el.addEventListener('drop', e => {
    const q = from && target(e); if (!q || !from) return; e.preventDefault(); const place = <T>(L: T[], a: T, b: T) => { const M = L.filter(z => z !== a); M.splice(M.indexOf(b), 0, a); return M };
    if (from.t && q.dataset.t !== from.t) { const L = rows(); st.tickers = place([...L, ...st.tickers.filter(t => !L.includes(t))], from.t, q.dataset.t!); st.keys = [] } else if (from.u && q.dataset.u !== from.u) st.columns = place(st.columns, columnOf(st, from.u)!, columnOf(st, q.dataset.u!)!); from = null; x.changed();
  });
  return { draw, fill, take, click, focus: () => el.querySelector<HTMLElement>('td.me'), card };
}
