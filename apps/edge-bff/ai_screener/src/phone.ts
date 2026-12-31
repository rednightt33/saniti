/* EXEC-MOBILE-LOOK stage 4 (the user 2026-12-31: "bagian AI screen juga terlalu sempit, border atas doesnt seem useful karna no function at all"; the mock-up of that day,
   verification/mobile_look/mockup_final_v2.html): the AI Screener on a phone, while EDGE's bar draws its head. The conversation takes the whole screen, New question stands
   in the bar, the history and what the page is behind its name, the box is one line, and the models come from below. Every button presses the page's own: nothing here
   asks, keeps or draws an answer. The look: styles/phone.css. A file of its own: the page's one script is as large as it may be (tests/bundle.test.mjs). */
import { phoneHead } from '../../shared/phone-head.ts';
import { phoneSheet, type PhoneSheet } from '../../shared/phone-sheet.ts';
import type { Start } from './api.ts';

const day = (d: string, year: boolean) => new Date(d.slice(0, 10) + 'T00:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(year ? { weekday: 'short', year: 'numeric' } : {}) }).replace(',', '');
/** the field's hint: on a phone it has one line beside the model and the button (page.ts writes it the same way at first) */
const HINT = (phone: boolean) => `Ask${phone ? '' : ' in your own words'}, @ for a stock or sector…`;

export function phone(s: Start): void {
  const root = document.documentElement, card = document.getElementById('card')!, hist = document.getElementById('hist')!, models = document.getElementById('models')!, field = card.querySelector('textarea')!;
  const press = (a: string) => card.querySelector<HTMLElement>(`[data-a="${a}"]`)!.click(), bar = () => root.dataset.head === 'bar';

  const say = phoneHead(id => {
    if (id === 'history') { if (hist.hidden) press('hist') }
    else if (id === 'new') { if (!hist.hidden) press('hist'); press('new') }
  });
  const { price, broker } = s.dates ?? {}, date = (name: string, d: string, tone: 'pos' | 'warn') => ({ name, at: `to ${day(d, true)}`, short: `${name} ${day(d, false)}`, tone });
  say({ about: card.querySelector('.cp-n')!.textContent!, dates: [...(price ? [date('Prices', price, 'pos')] : []), ...(broker ? [date('Broker', broker, price && broker < price ? 'warn' : 'pos')] : [])],
    acts: [{ id: 'new', label: 'New question', icon: 'new', bar: true }, { id: 'history', label: 'Open the history', icon: 'history' }] });

  /* the list of models: the page opens and closes it, a sheet holds it meanwhile */
  let sheet: PhoneSheet | null = null;
  const follow = () => {
    if (models.hidden || !bar()) { sheet?.close(); return }
    if (sheet) return;
    sheet = phoneSheet({ title: 'AI model', body: at => at.append(models), closed: () => { sheet = null; document.body.append(models); if (!models.hidden) press('model') } });
    // a press on the sheet beside the list is no press beside the list (page.ts closes it by that)
    sheet.el.addEventListener('click', e => { if (!models.contains(e.target as Node)) e.stopPropagation() });
  };
  new MutationObserver(follow).observe(models, { attributes: true, attributeFilter: ['hidden'] });
  new MutationObserver(() => { field.placeholder = HINT(bar()); follow(); dispatchEvent(new Event('resize')) /* the box and the tables fit again */ }).observe(root, { attributes: true, attributeFilter: ['data-head'] });
}
