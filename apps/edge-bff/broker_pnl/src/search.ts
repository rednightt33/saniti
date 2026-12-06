/* The Broker P&L's ticker search (the user 2026-12-06: "kita type keyboard kita, bisa nggak kamu buat seolah-olah muncul
   ticker atau box seperti terlampir. Ini adalah box yang ada di terminal ketika kita search ticker"): the Terminal's search
   box (terminal/src/app/search.ts, read, not imported: "Terminal jangan disentuh") on the design system's tokens.

   It opens with a letter or a digit typed anywhere on the page (seeded with it) or with Ctrl K / ⌘ K, unless the focus is
   in a field (an input, a textarea, a select, an editable text) or a popover or a window holds the keyboard; Escape closes
   it and gives the focus back. Its list is the page's universe (the meta file's stocks: ticker, name, sector), ranked: the
   exact ticker, then tickers that start with the text, then tickers that hold it, then names (a word that starts with it
   first), then sectors. Arrow keys move the highlight (the list follows it), Enter or a click picks the stock: the page
   selects it as a row click does (app.ts setSel), or, when the filters leave it out of the table, opens its stock window.
   A dialog with a combobox and a listbox (aria-activedescendant); Tab stays inside; the optional Group by sector is kept
   per browser (shared/edge-session.ts STORAGE). */
import { esc } from './model.ts';
import { W } from './words.ts';

export interface Stock { t: string; name: string; sector: string }
/** the stocks that match `q`, best first (pure: the tests read it); an empty text lists every stock by ticker */
export function rankStocks(list: readonly Stock[], q: string): Stock[] {
  const n = q.trim().toLowerCase();
  if (!n) return [...list].sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
  const score = (s: Stock) => {
    const t = s.t.toLowerCase(), name = s.name.toLowerCase();
    if (t === n) return 0;
    if (t.startsWith(n)) return 1;
    if (t.includes(n)) return 2;
    if (name.startsWith(n) || name.split(/[\s.,()&-]+/).some(w => w.startsWith(n))) return 3;
    if (name.includes(n)) return 4;
    if (s.sector.toLowerCase().includes(n)) return 5;
    return -1;
  };
  return list.map(s => [score(s), s] as const).filter(([k]) => k >= 0)
    .sort((a, b) => a[0] - b[0] || (a[1].t < b[1].t ? -1 : a[1].t > b[1].t ? 1 : 0)).map(([, s]) => s);
}
/** what a key opens (pure: the tests read it): '' (Ctrl K / ⌘ K: an empty search), the character typed, or null (nothing:
    a field has the focus, a popover or a window holds the keyboard, a modifier other than Ctrl/⌘ K, Alt+B, a composing
    input method, a key that is not a letter or a digit) */
export function opensOn(e: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'isComposing' | 'defaultPrevented'> & { target: EventTarget | null }, busy: boolean): string | null {
  if (busy || e.defaultPrevented || e.isComposing) return null;
  const k = e.key ?? '';
  if ((e.ctrlKey || e.metaKey) && !e.altKey && k.toLowerCase() === 'k') return '';
  if (e.ctrlKey || e.metaKey || e.altKey || !/^[a-z0-9]$/i.test(k)) return null;
  const t = e.target as (HTMLElement & { isContentEditable?: boolean }) | null;
  // a page window (.fw) is a dialog the search may open over; a popover or picker dialog is not
  if (t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName ?? '') || t.isContentEditable || t.closest?.('[contenteditable="true"],[role="dialog"]:not(.fw)'))) return null;
  return k;
}

export const GROUP_KEY = 'edge.broker_pnl.search_group';
const readGroup = () => { try { return localStorage.getItem(GROUP_KEY) === '1' } catch { return false } };
const keepGroup = (v: boolean) => { try { localStorage.setItem(GROUP_KEY, v ? '1' : '0') } catch { /* storage off: this page only */ } };
const ICON = '<svg viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="9" cy="9" r="5.5"/><path d="M13.2 13.2L17 17"/></svg>';

let LAYER: HTMLElement | null = null;
export const searchOpen = () => !!LAYER;
export function searchClose(back = true) { if (!LAYER) return false; const l = LAYER as HTMLElement & { _back?: HTMLElement | null }; LAYER = null; l.remove(); if (back && l._back?.isConnected) l._back.focus(); return true }

export interface SearchUse {
  stocks: readonly Stock[];
  /** the stock is a row of the table (the filters keep it): picked, it is selected there, else its window opens */
  listed(t: string): boolean;
  pick(t: string): void;
  logo(t: string, size: number): string;
}
export function openSearch(seed: string, use: SearchUse) {
  if (LAYER) return;
  const back = document.activeElement as HTMLElement | null;
  let q = seed, grouped = readGroup(), active = 0, shown: Stock[] = [];
  const layer = document.createElement('div') as HTMLElement & { _back?: HTMLElement | null };
  layer.className = 'sp-back'; layer._back = back && back !== document.body ? back : null; LAYER = layer;
  layer.innerHTML = `<div class="sp-dlg" role="dialog" aria-modal="true" aria-label="${esc(W.search.label)}">
      <div class="sp-bar">${ICON}<input type="text" class="sp-in" role="combobox" aria-expanded="true" aria-controls="sp-list" aria-autocomplete="list" aria-label="${esc(W.search.label)}" placeholder="${esc(W.search.placeholder)}" autocomplete="off" spellcheck="false">
        <span class="sp-keys" aria-hidden="true"><kbd>Ctrl K</kbd><span>/</span><kbd>⌘ K</kbd></span></div>
      <div class="sp-head"><span class="sp-lab"></span><button type="button" class="sp-tog" aria-pressed="false"><span>${esc(W.search.group)}</span><span class="sp-trk" aria-hidden="true"><span class="sp-knob"></span></span></button></div>
      <div class="sp-list" id="sp-list" role="listbox" aria-label="${esc(W.search.results)}"></div>
      <div class="sp-foot"><span>${esc(W.search.keys)}</span><span>${esc(W.search.by)}</span></div></div>`;
  document.body.appendChild(layer);
  const input = layer.querySelector('.sp-in') as HTMLInputElement, list = layer.querySelector('.sp-list') as HTMLElement, tog = layer.querySelector('.sp-tog') as HTMLButtonElement;
  const row = (s: Stock, i: number) => `<div class="sp-row" role="option" id="sp-o${i}" data-i="${i}" aria-selected="false">${use.logo(s.t, 32)}<span class="sp-meta"><span class="sp-t">${esc(s.t)}${use.listed(s.t) ? '' : `<span class="sp-cur" title="${esc(W.search.outsideTip)}">${esc(W.search.outside)}</span>`}</span><span class="sp-n">${esc(s.name)}</span></span><span class="sp-sec">${esc(s.sector)}</span></div>`;
  /** the highlight moved: the marks and the combobox's pointer only (the list is not drawn again) */
  const mark = (scroll: boolean) => {
    list.querySelectorAll('.sp-row.on').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-selected', 'false') });
    const cur = list.querySelector(`#sp-o${active}`) as HTMLElement | null;
    if (cur) { cur.classList.add('on'); cur.setAttribute('aria-selected', 'true'); input.setAttribute('aria-activedescendant', cur.id); if (scroll) cur.scrollIntoView({ block: 'nearest' }) }
    else input.removeAttribute('aria-activedescendant');
  };
  function draw() {
    const found = rankStocks(use.stocks, q);
    if (grouped) {
      const by = new Map<string, Stock[]>(); found.forEach(s => (by.get(s.sector) ?? by.set(s.sector, []).get(s.sector) as Stock[]).push(s));
      const secs = [...by.keys()].sort((a, b) => (a < b ? -1 : 1));
      shown = secs.flatMap(k => by.get(k) as Stock[]);
      let i = 0;
      list.innerHTML = secs.map(k => `<div role="group" aria-label="${esc(k)}"><div class="sp-grp" aria-hidden="true">${esc(k)}</div>${(by.get(k) as Stock[]).map(s => row(s, i++)).join('')}</div>`).join('');
    } else {
      shown = found; list.innerHTML = found.map(row).join('');
    }
    if (!shown.length) list.innerHTML = `<p class="sp-empty" role="status">${esc(W.search.none(q.trim()))}</p>`;
    (layer.querySelector('.sp-lab') as HTMLElement).textContent = q.trim() ? W.search.results : W.search.all;
    tog.classList.toggle('on', grouped); tog.setAttribute('aria-pressed', String(grouped));
    active = Math.min(active, Math.max(shown.length - 1, 0));
    list.scrollTop = 0; mark(false);
  }
  const choose = (s: Stock | undefined) => { if (!s) return; searchClose(false); use.pick(s.t) };
  input.addEventListener('input', () => { q = input.value; active = 0; draw() });
  layer.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); searchClose(); return }
    if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === input ? tog : input).focus(); return }        // the keyboard stays inside
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && shown.length) { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : -1) + shown.length) % shown.length; mark(true); return }
    if (e.key === 'Enter' && e.target === input && shown[active]) { e.preventDefault(); choose(shown[active]) }
  });
  list.addEventListener('mousemove', e => { const b = (e.target as HTMLElement).closest('.sp-row') as HTMLElement | null; if (b && +(b.dataset.i as string) !== active) { active = +(b.dataset.i as string); mark(false) } });
  list.addEventListener('mousedown', e => e.preventDefault());                       // the input keeps the focus
  list.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('.sp-row') as HTMLElement | null; if (b) choose(shown[+(b.dataset.i as string)]) });
  tog.addEventListener('click', () => { grouped = !grouped; keepGroup(grouped); active = 0; draw(); input.focus() });
  layer.addEventListener('mousedown', e => { if (e.target === layer) { e.preventDefault(); searchClose() } });
  input.value = q; draw(); input.focus(); input.setSelectionRange(q.length, q.length);
}
