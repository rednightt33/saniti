/* EXEC-TERMINAL-REFINE R9 (the user 2026-12-15: "Saat ini yang sifatnya drop down, yang menunjukkan daftar broker. Tidak
   konsisten ... Kita akan gunakan opsi 1 ya, dalam hal bagaimana nama broker di-show ini skopnya hanyalah untuk menu-menu
   kalau kita menambahkan broker saja. Jadi cek juga module2 lain"): the broker of a Backtest preset ("Broker net buy") was
   a native list of codes only. It is now a button that opens the list every add-broker menu shows (option 1, the
   Terminal's broker filter): a search, then each broker as a row with the dot of its class, its code and its name in grey
   cut with "…", in two columns (shared/broker-picker.ts brokerRow, shared/broker-row.css). A press on a row chooses it and
   closes the list. The brokers are the Backtest catalog's (env.ts BROKER_CODES, as before); their names and classes come
   from the Screener catalog the page already reads (grammar.ts SC.brokers), so a broker without them still lists by code.
   The field keeps a hidden input with the caller's own attributes (the condition window's data-cwk, the builder's data-c),
   and a choice fires its change event, so each caller's handler reads it as it read the list. */
import { esc } from './format.ts';
import { BROKER_CODES, catalogReady } from './env.ts';
import { SC } from './grammar.ts';
import { anyClass, brokerRow, brokerTitle } from '../../shared/broker-picker.ts';

interface Shown { code: string; name: string; cls?: string; type?: string }
/** the brokers the field offers, each with its name and class where the Screener catalog has them */
function brokers(): Shown[] {
  const by = new Map(SC.brokers.map(b => [b.code, b]));
  return BROKER_CODES().map(code => { const b = by.get(code); return { code, name: b?.name ?? '', ...(b?.cls ? { cls: b.cls } : {}), ...(b?.type ? { type: b.type } : {}) } });
}
const titleOf = (b: Shown) => [brokerTitle(b), b.type].filter(Boolean).join(' · ');

/** the field: the chosen broker as its row, and the hidden input the caller's handler reads (`attrs` its attributes) */
export function brokerFieldHtml(value: string, attrs: string, label: string, cls = ''): string {
  const all = brokers(), b = all.find(x => x.code === value) ?? { code: value, name: '' };
  return `<span class="bkf"><input type="hidden" value="${esc(value)}" ${attrs}><button type="button" class="sel bkf-btn ${cls}" data-bkfopen aria-haspopup="dialog" aria-expanded="false" aria-label="${esc(`${label}: ${brokerTitle(b)}`)}" title="${esc(titleOf(b))}"><span class="brow">${brokerRow(b, anyClass(all))}</span></button></span>`;   // the page's .sel draws the arrow
}

/* ---- the open list ---- */
let pop: HTMLElement | null = null, owner: HTMLButtonElement | null = null, q = '';
function shownList(): Shown[] {
  const s = q.trim().toUpperCase(), all = brokers();
  const hit = all.filter(b => !s || b.code.includes(s) || b.name.toUpperCase().includes(s));
  // an exact code first, then codes that start with the text, then the rest (the Terminal's box A, A6-01)
  const rank = (b: Shown) => !s ? 2 : b.code === s ? 0 : b.code.startsWith(s) ? 1 : 2;
  return hit.map((b, k) => [b, k] as const).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).map(x => x[0]);
}
function draw() {
  if (!pop || !owner) return;
  const L = shownList(), all = brokers(), dots = anyClass(all), cur = owner.parentElement?.querySelector<HTMLInputElement>('input[type="hidden"]')?.value;
  const l = pop.querySelector('.bkf-l') as HTMLElement;
  l.classList.toggle('brow-grid', L.length > 0);
  l.innerHTML = !all.length ? `<div class="bkf-none">${catalogReady() ? 'No broker in the published broker data.' : 'Loading brokers…'}</div>`
    : !L.length ? `<div class="bkf-none">No broker matches “${esc(q)}”</div>`
    : L.map(b => `<button type="button" class="brow bkf-o${b.code === cur ? ' on' : ''}" data-bkf="${esc(b.code)}" aria-pressed="${b.code === cur}" title="${esc(titleOf(b))}">${brokerRow(b, dots)}</button>`).join('');
}
/** under its button, kept whole inside the window (above it when there is more room there) */
function place() {
  if (!pop || !owner) return;
  if (!owner.isConnected) { close(false); return }
  const r = owner.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  const x = Math.min(Math.max(8, r.left), innerWidth - w - 8);
  let y = r.bottom + 4; if (y + h > innerHeight - 8 && r.top - h - 4 > 8) y = r.top - h - 4;
  pop.style.left = Math.round(x) + 'px'; pop.style.top = Math.round(Math.max(8, y)) + 'px';
}
function open(btn: HTMLButtonElement) {
  close(false);
  owner = btn; q = '';
  pop = document.createElement('div'); pop.className = 'bkf-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Choose a broker');
  pop.innerHTML = `<label class="searchbox bkf-q"><input type="text" placeholder="Search code or name" autocomplete="off" spellcheck="false" aria-label="Search brokers by code or name"></label><div class="bkf-l"></div>`;
  document.body.appendChild(pop);
  btn.setAttribute('aria-expanded', 'true');
  draw(); place();
  const qi = pop.querySelector('input') as HTMLInputElement;
  qi.addEventListener('input', () => { q = qi.value; draw(); place() });
  // Enter takes the best match (the code itself, then a code that starts with the text, then the first shown)
  qi.addEventListener('keydown', e => { if (e.key !== 'Enter') return; e.preventDefault(); const b = shownList()[0]; if (b) choose(b.code) });
  qi.focus({ preventScroll: true });
}
function close(back = true) {
  if (!pop) return;
  pop.remove(); pop = null;
  owner?.setAttribute('aria-expanded', 'false');
  if (back && owner?.isConnected) owner.focus({ preventScroll: true });
  owner = null;
}
function choose(code: string) {
  const inp = owner?.parentElement?.querySelector<HTMLInputElement>('input[type="hidden"]');
  close();
  if (!inp || inp.value === code) return;
  inp.value = code;
  // the caller's own handler (onchange) draws the field again: the focus goes to the new field of the same attributes
  const same = [...inp.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}="${CSS.escape(a.value)}"]`).join('');
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  const again = same ? document.querySelector<HTMLInputElement>(`input[type="hidden"]${same}`) : null;
  again?.parentElement?.querySelector<HTMLElement>('[data-bkfopen]')?.focus({ preventScroll: true });
}
export const brokerFieldOpen = () => !!pop;

let bound = false;
/** one set of page listeners (the fields are drawn again often; their list is one, over the page) */
export function bindBrokerField() {
  if (bound) return; bound = true;
  document.addEventListener('click', e => {
    const t = e.target as HTMLElement, b = t.closest<HTMLButtonElement>('[data-bkfopen]');
    if (b) { e.preventDefault(); e.stopPropagation(); if (pop && owner === b) close(); else open(b); return }
    const o = pop?.contains(t) ? t.closest<HTMLElement>('[data-bkf]') : null;
    if (o) { e.stopPropagation(); choose(o.dataset.bkf!) }
  }, true);
  // a press outside the list closes it; inside it, nothing behind it hears it (the condition window, a card's click)
  document.addEventListener('pointerdown', e => {
    if (!pop) return;
    const t = e.target as HTMLElement;
    if (pop.contains(t)) { e.stopPropagation(); return }
    if (!t.closest('[data-bkfopen]')) close(false);
  }, true);
  document.addEventListener('keydown', e => { if (pop && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close() } }, true);
  addEventListener('resize', () => place());
  document.addEventListener('scroll', e => { if (pop && !pop.contains(e.target as Node)) place() }, true);
}
