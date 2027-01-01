/* The user 2027-01-01, on a picture of a Broker P&L window: "cek lg modul2 lain yg sifatnya button, salah satunya di broker P&L leaderboards and sector
   analysis / akan disamakan dengan yg sudah dibuat". On a phone the controls over a window's chart (`.fw-k`, up to 159 px of 612) are one row that is pushed
   sideways, a button per control saying its choice, as the page's own filters (phone-filters.ts); a press shows the choices from below (phone-sheet.ts).

   They are the window's own controls: a choice made here presses the button or sets the list that stands in the window, so what a page greys, draws anew or adds
   is here without a word. A search field and dates keep a line of their own over the row. A page gives it to its windows (`openExpandWindow({ controls: phoneStrip })`). */
import { boxPhone } from './phone-box.ts';
import { closeSheet, phoneSheet, SHEET_ICON } from './phone-sheet.ts';

const TYPED = 'input:not([type=checkbox]):not([type=radio])';
const words = (e: Element | null | undefined) => e?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
const named = (c: Element) => words(c.closest('.g,label')?.querySelector('.plab')) || (c.getAttribute('aria-label') ?? '').split(': ').pop()!.trim();
const on = (b: Element) => b.classList.contains('on') || b.getAttribute('aria-pressed') === 'true' || b.getAttribute('aria-checked') === 'true';

/** the controls of the strip, in their order: a group of buttons, a list, a button alone; a kept line (`TYPED`) holds none of the row's */
function parts(k: HTMLElement): HTMLElement[] {
  const kept = (e: Element) => { let x: Element = e; while (x.parentElement !== k) x = x.parentElement!; return !!x.querySelector(TYPED) };
  return [...k.querySelectorAll<HTMLElement>('.seg,select,button')].filter(e => !e.closest('.xs-row') && !e.parentElement!.closest('.seg') && !kept(e));
}
function chip(c: HTMLElement): HTMLButtonElement {
  const b = document.createElement('button'), label = named(c); b.type = 'button'; b.className = 'btn xs-chip';
  const say = (l: string, v: string, more: boolean) => { if (l) { const s = document.createElement('span'); s.textContent = l; b.append(s) } const t = document.createElement('b'); t.textContent = v; b.append(t); if (more) { b.insertAdjacentHTML('beforeend', SHEET_ICON.down); b.setAttribute('aria-haspopup', 'dialog') } };
  const list = (rows: { t: string; on: boolean; off: boolean; why: string; run: () => void }[], now: string) => {
    say(label, now || '—', true);
    b.onclick = () => phoneSheet({ title: label || now, top: true, body: (at, close) => { for (const r of rows) { const l = document.createElement('button'); l.type = 'button'; l.className = `ps-li${r.on ? ' on' : ''}`; l.disabled = r.off; l.setAttribute('aria-pressed', String(r.on)); l.append(r.t); if (r.off && r.why) { const e = document.createElement('em'); e.textContent = r.why; l.append(e) } l.onclick = () => { close(); r.run() }; at.append(l) } } });
  };
  if (c instanceof HTMLSelectElement) list([...c.options].map(o => ({ t: o.text, on: o.selected, off: o.disabled, why: '', run: () => { c.value = o.value; c.dispatchEvent(new Event('change', { bubbles: true })) } })), c.selectedOptions[0]?.text ?? '');
  else if (c.matches('.seg')) { const xs = [...c.querySelectorAll<HTMLButtonElement>('button')]; list(xs.map(x => ({ t: words(x), on: on(x), off: x.disabled, why: x.title, run: () => x.click() })), xs.filter(on).map(words).join(', ')) }
  else { const x = c as HTMLButtonElement, l = words(x.closest('.g')?.querySelector('.plab')); say(l, words(x) || (x.getAttribute('aria-label') ?? ''), x.hasAttribute('aria-haspopup')); b.disabled = x.disabled; b.onclick = e => { e.stopPropagation(); x.click() } }
  return b;
}
/** what the strip only says: a period's dates, a day */
const notes = (k: HTMLElement) => [...k.querySelectorAll<HTMLElement>('.fw-pv,.acc-note,.nt,.g')].filter(e => !e.closest('.xs-row') && (!e.matches('.g') || !e.querySelector('.seg,select,button,input')) && words(e)).map(e => [...e.childNodes].map(n => n.textContent?.trim()).filter(Boolean).join(' · '));

export function phoneStrip(win: HTMLElement): () => void {
  const known = new Set<HTMLElement>();
  const draw = () => {
    for (const k of known) {
      const old = k.querySelector<HTMLElement>(':scope>.xs-row'), ps = boxPhone() ? parts(k) : [];
      if (!ps.length) { old?.remove(); k.classList.remove('xs-on'); continue }
      const r = document.createElement('div'), chips = document.createElement('div'), at = old?.firstElementChild?.scrollLeft ?? 0, say = notes(k); r.className = 'xs-row'; chips.className = 'xs-chips'; chips.append(...ps.map(chip)); r.append(chips);
      if (say.length) { const n = document.createElement('div'); n.className = 'xs-note'; n.textContent = say.join(' · '); r.append(n) }
      k.classList.add('xs-on'); if (old) old.replaceWith(r); else k.append(r); chips.scrollLeft = at;
    }
    seen.takeRecords();
  };
  /* the strip alone is watched, not the chart and the tables beside it; the page writes the window's parts after it is opened */
  const seen = new MutationObserver(draw), find = () => { for (const k of win.querySelectorAll<HTMLElement>(':scope>.fw-k')) if (!known.has(k)) { known.add(k); seen.observe(k, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-pressed', 'aria-checked', 'disabled'] }) } draw() };
  const parts0 = new MutationObserver(find); parts0.observe(win, { childList: true }); find(); addEventListener('resize', draw);
  return () => { seen.disconnect(); parts0.disconnect(); removeEventListener('resize', draw); closeSheet() };
}
