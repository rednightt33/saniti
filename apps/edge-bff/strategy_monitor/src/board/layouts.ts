/* EXEC-INDICATOR-BOARD, layouts (the user 2026-12-30: "minta opsi untuk save layout. Layout isinya table-table saja"): several tables, each with a name. The name of the open one stands over the
   table and opens the menu, as in the Terminal. What is changed is kept in the open layout at once; "Save as new layout" keeps it beside. A layout is its table alone (its columns with their
   settings, its tickers and their order): not the chart, the lists or the sizes of the panels. */
import { esc } from '../tables.ts';
import type { Ctx } from './ctx.ts';
import type { boardStore, Kept } from './store.ts';
import { icon, item, type makeMenu, openWindow } from './ui.ts';

const some = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** `table`: the open table as it stands. `opened`: another layout is open now */
export function makeLayouts(x: Ctx, store: ReturnType<typeof boardStore>, menu: ReturnType<typeof makeMenu>, modal: () => HTMLElement, button: HTMLElement, table: () => Kept, first: () => Kept, opened: () => void) {
  /** the open layout's name over the table */
  const draw = () => { const b = button.querySelector('b')!; if (b.textContent !== store.name) b.textContent = store.name; button.title = `Layout ${store.name}. Press for the others`; button.setAttribute('aria-label', `Layout ${store.name}`) };
  /* what "Undo" would bring back is of the layout that is left */
  const turned = () => { document.querySelector<HTMLElement>('#toast')!.hidden = true; opened(); draw() };
  /** asks for a name; `done` answers whether it was kept */
  function ask(title: string, press: string, name: string, words: string, done: (name: string) => boolean): void {
    const { box, close, on } = openWindow(modal(), 'ind-nam', title, `<div class="wh"><b>${title}</b><span class="sp"></span><button class="x" type="button" data-x="1" aria-label="Close">${icon('x')}</button></div><div class="bd"><label>Name<input type="text" autocomplete="off" value="${esc(name)}"></label><p>${esc(words)}</p></div><div class="fo"><button class="btn" type="button" data-x="1">Cancel</button><button class="btn primary" type="button" data-ok="1">${press}</button></div>`, () => button);
    const field = box.querySelector('input')!, ok = box.querySelector<HTMLButtonElement>('[data-ok]')!, save = () => { const to = field.value.trim(); if (!to) return; close(); if (!done(to)) x.toast('This browser keeps no settings, so the layout was not saved') };
    on('input', () => { ok.disabled = !field.value.trim() }); on('keydown', e => { if (e.key === 'Enter' && e.target === field) { e.preventDefault(); save() } }); ok.onclick = save; field.focus({ preventScroll: true }); field.select();
  }
  const add = (title: string, name: string, s: () => Kept, words: string) => ask(title, title === 'New layout' ? 'Create layout' : 'Save layout', name, words, to => { const kept = store.add(to, s()); if (kept) turned(); return kept });
  function open(): void {
    const r = button.getBoundingClientRect(), L = store.list(), here = table(), size = (columns: number, tickers: number) => `${some(columns, 'indicator')}, ${some(tickers, 'ticker')}`;
    menu.open(r.left, r.bottom + 4, () => `<div class="h">Layouts<span>saved as you change them</span></div><div class="lys">${L.map(l => `<button class="dr-mi" type="button" role="menuitemradio" aria-checked="${l.id === store.open}" data-a="go|${l.id}"><span class="ly">${esc(l.name)}</span>${l.id === store.open ? icon('check') : `<span class="v">${size(l.columns, l.tickers)}</span>`}</button>`).join('')}</div><hr>${item('new', 'New layout')}${item('copy', 'Save as new layout')}${item('name', 'Rename')}${L.length > 1 ? item('del', 'Delete layout') : ''}`, ([k, id]) => {
      if (k === 'go') { if (id !== store.open) { store.go(id); turned() } } else if (k === 'new') setTimeout(() => add('New layout', `Layout ${L.length + 1}`, first, 'It begins with EDGE\'s first table.'));
      else if (k === 'copy') setTimeout(() => add('Save as new layout', `${store.name} copy`, table, `${size(here.columns.length + here.aside.length, here.tickers.length)}, with their settings.`));
      else if (k === 'name') setTimeout(() => ask('Rename layout', 'Rename layout', store.name, 'Its table stays as it is.', to => { const kept = store.rename(to); draw(); return kept }));
      else { const was = store.name, back = store.remove(); turned(); x.toast(`${was} deleted`, () => { back(); turned() }) }
    });
  }
  button.onclick = open; draw(); return { draw };
}
