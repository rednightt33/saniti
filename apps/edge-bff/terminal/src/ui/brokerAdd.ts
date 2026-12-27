/* ==========================================================================
   EXEC-ADD-BROKER (UD651, the user 2026-12-25: "opsi nambah broker disini (di loaders juga)", "opsi tuk add broker", "opsi tuk
   add broker lewat this box juga"; mockup mk25, "Bangun sesuai mockup"): one list to add a broker to an indicator's own
   list, opened from the + of its legend row and from the Add broker button of its box (Broker Inventory on the price chart,
   Loaders). It is the Flow filters' broker list (app/flow.ts makeFilter: the search, the dot of the broker's class, its code
   and name, two columns) with a tick per broker: ticked, the broker is on the indicator's list; a tick adds it, a tick taken
   away takes it off. It lives outside the box and the row, which are drawn again at every change, and finds its button
   again after each (`anchor`); a button that is gone closes it.
   ========================================================================== */
import { floatAt } from './floatPlace';
import { onEveryDispose } from '../app/life';

export interface BrokerNames { [code: string]: { name: string; cls?: string | null } }
export interface BrokerAddAsk {
  /** which control opened it (the same one again closes it) */
  key: string;
  /** the button it stands under, read again after the page drew its row or box anew */
  anchor: () => HTMLElement | null;
  /** every broker code that can be added */
  codes: () => string[];
  has: (code: string) => boolean;
  toggle: (code: string, on: boolean) => void;
  /** the line under the search */
  hint: string;
  /** the most brokers the list holds: past it the unticked ones cannot be ticked */
  max?: number;
  names: () => BrokerNames;
}

const CLS_KEY: Record<string, string> = { 'Institutional-heavy':'inst', 'Retail-heavy':'ret', 'Mixed':'mixed', 'Niche':'niche' };   // app/flow.ts CLS_KEY
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c] as string));

let host: HTMLElement | null = null, pop: HTMLElement | null = null, ask: BrokerAddAsk | null = null;
onEveryDispose(() => { host = pop = null; ask = null });  // the list and its listeners went with the page (app/life.ts; ERRORS M1193)
const q = <T extends HTMLElement>(sel: string) => pop!.querySelector(sel) as T;

/** the brokers a search shows: by code first, then by name */
export function brokerMatches(codes: readonly string[], names: BrokerNames, text: string): string[] {
  const t = text.trim().toLowerCase(); if (!t) return [...codes];
  const by = (f: (c: string) => boolean) => codes.filter(f);
  const start = by(c => c.toLowerCase().startsWith(t)), inCode = by(c => !c.toLowerCase().startsWith(t) && c.toLowerCase().includes(t));
  /* a name by the start of one of its words: "BK" listed every "... Tbk" after broker BK (check round agents_20261226-all-r1 B2-F3) */
  const inName = by(c => !c.toLowerCase().includes(t) && ` ${(names[c]?.name || '').toLowerCase().replace(/[^\p{L}\p{N}&]+/gu, ' ')}`.includes(` ${t}`));
  return [...start, ...inCode, ...inName];
}

function draw() {
  if (!pop || !ask) return;
  const names = ask.names(), all = ask.codes(), shown = brokerMatches(all, names, q<HTMLInputElement>('.fl-search').value);
  const n = all.filter(c => ask!.has(c)).length, full = !!ask.max && n >= ask.max, dots = Object.values(names).some(v => v.cls);
  q('.fl-list').innerHTML = shown.length ? shown.map(c => { const on = ask!.has(c), off = full && !on, nm = names[c]?.name || '', k = names[c]?.cls || '';
    return `<label class="fl-opt mono${off ? ' off' : ''}"${nm ? ` title="${esc(c)} · ${esc(nm)}"` : ''}><input type="checkbox" value="${esc(c)}"${on ? ' checked' : ''}${off ? ' disabled' : ''}>${dots
      ? `<i class="fl-dot k-${CLS_KEY[k] || 'none'}" title="${esc(k || 'No class')}"></i>` : ''}<span>${esc(c)}</span>${nm ? `<em class="fl-nm">${esc(nm)}</em>` : ''}</label>` }).join('')
    : '<div class="fl-empty">No matches</div>';
  q('.fl-count').textContent = ask.max ? `${n}/${ask.max}` : '';
  pop.classList.toggle('fl-br', Object.keys(names).length > 0);
}
function place() { const a = ask?.anchor(); if (!pop || !a || !a.isConnected || !a.getBoundingClientRect().width) return false; floatAt(pop, a, { align:'left' }); return true }

/** which control's list is open, or '' */
export const brokerAddOpen = () => (pop && !pop.hidden && ask ? ask.key : '');
export function closeBrokerAdd(focus = false) {
  if (!pop || pop.hidden) return;
  const a = ask?.anchor(); pop.hidden = true; a?.setAttribute('aria-expanded', 'false'); ask = null;
  if (focus) a?.focus();
}
/** after the page drew the row or the box again: the ticks as they are now, under the button where it is now */
export function refreshBrokerAdd() { if (!pop || pop.hidden || !ask) return; if (!place()) { closeBrokerAdd(); return } ask.anchor()?.setAttribute('aria-expanded', 'true'); draw(); place() }

export function openBrokerAdd(a: BrokerAddAsk) {
  if (brokerAddOpen() === a.key) { closeBrokerAdd(true); return }
  closeBrokerAdd();
  if (!host) {
    host = document.createElement('div'); host.className = 'fl ba-host';
    host.innerHTML = `<div class="fl-pop fl-float fl-br ba-pop" role="dialog" aria-label="Add broker" hidden><input class="fl-search" type="search" placeholder="Search broker code…" aria-label="Search brokers by code or name" autocomplete="off">
      <div class="fl-actions"><span class="ba-hint"></span><span class="fl-count"></span></div><div class="fl-list grid" role="group" aria-label="Brokers"></div></div>`;
    document.body.appendChild(host); pop = host.firstElementChild as HTMLElement;
    const search = q<HTMLInputElement>('.fl-search');
    search.addEventListener('input', () => { draw(); place() });
    /* Enter ticks the first broker shown */
    pop.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter' && e.target === search) { const first = q<HTMLInputElement>('.fl-list input:not(:disabled)'); if (first) { e.preventDefault(); first.click() } }
    });
    /* the list is drawn again after a tick (the count, the brokers a full list shuts): the focus stays on that broker's box */
    q('.fl-list').addEventListener('change', (e: Event) => { const cb = (e.target as HTMLElement).closest('input') as HTMLInputElement | null; if (!cb || !ask) return;
      const code = cb.value, focused = document.activeElement === cb;
      ask.toggle(code, cb.checked); refreshBrokerAdd();
      if (focused && brokerAddOpen()) ([...pop!.querySelectorAll('.fl-list input')] as HTMLInputElement[]).find(i => i.value === code)?.focus({ preventScroll:true }) });
    /* Escape closes it wherever the focus is (a row or a box drawn again may have taken it) */
    document.addEventListener('keydown', (e: KeyboardEvent) => { if (e.key === 'Escape' && brokerAddOpen()) { e.stopPropagation(); e.preventDefault(); closeBrokerAdd(true) } }, true);
    /* a press anywhere else closes it (the button itself opens and closes it by its own click) */
    document.addEventListener('pointerdown', (e: PointerEvent) => { if (!pop || pop.hidden || !ask) return; const t = e.target as Node;
      if (pop.contains(t) || ask.anchor()?.contains(t)) return; closeBrokerAdd() }, true);
    addEventListener('resize', () => { if (brokerAddOpen() && !place()) closeBrokerAdd() });
    addEventListener('scroll', (e: Event) => { if (brokerAddOpen() && !(e.target instanceof Node && pop!.contains(e.target)) && !place()) closeBrokerAdd() }, true);
  }
  ask = a; q('.ba-hint').textContent = a.hint; q<HTMLInputElement>('.fl-search').value = '';
  pop!.hidden = false; draw();
  if (!place()) { closeBrokerAdd(); return }
  a.anchor()?.setAttribute('aria-expanded', 'true');
  q<HTMLInputElement>('.fl-search').focus({ preventScroll:true });
}
