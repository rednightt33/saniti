/* EXEC-TERMINAL-FULL (user 2026-10-27: "tambahkan opsi full screen di kotak hitam terlampir, ketika fullscreen maka
   tampilan akan seperti screenshot B"; EXEC-TERMINAL-FULL-2: "bukan benar-benar literally full screen. Full screen
   basically hanya meng-hide indikator sebelah kiri, sebelah kanan, dan panel di bawah"), live: a button right of Search
   markets. Full screen folds Statistics, Broker activity and the Flow Timeline (their own buttons do it, so widths,
   renders and the shared time range follow) and hides the folded Flow bar and the footer; the browser window stays as
   it is. Leaving (the button or Esc) opens again what was open. The folding is not remembered: the stored panel choices
   are put back as they were.
   ERRORS M679 (the user 2026-12-14: "full size --> refresh atau type new timeframe atau change timeframe lewat menu atas
   --> balik jadi tidak full size"; "M679 juga di benarkan"): full screen itself is kept (FULL_KEY), so a new life (a
   timeframe switch builds the page again) and a reload start in full screen again; the panels' stored choices stay as
   they are, so leaving still opens what was open.
   EXEC-REFINE-17DEC RF27 (UD484 B, ERRORS M993): the folding is ui/panelHold.ts's, shared with the maximised pane: the right
   rail stays and opens its panel inside Full screen, leaving keeps open what the user opened meanwhile, and the stored value
   is '1' followed by the letters of the panels the user opened in it (panelHold.ts mineText), so the next life opens them
   again. */
import { $, store } from '../app/context';
import { hold, letGo, mineFrom, mineText } from './panelHold';

/** full screen on (shared/edge-session.ts STORAGE): read at every start, so it outlives a timeframe switch and a reload */
export const FULL_KEY = 'ml.full';
/** the stored value: '1' and the letters of the panels opened in Full screen ('1', '1r', '1rs'); null when off */
export const fullValue = (v: string | null) => v && v[0] === '1' ? { mine:mineFrom(v.slice(1)) } : null;
const ICON_IN = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4"/></svg>';
const ICON_OUT = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.5 3.5v4h-4M16.5 7.5h-4v-4M12.5 16.5v-4h4M3.5 12.5h4v4"/></svg>';

/** EXEC-REFINE-17DEC RF45 (ERRORS M1002, KNOWN SLOP KS-33): the button drawn with the page's first paint (main.ts chromeFirst),
    as Full screen kept in this browser (FULL_KEY) will show it, so the toolbar does not grow it once the chart is drawn;
    initFullscreen takes it over */
export function fullButtonFirst(): void {
  const search = $('symSearch') as HTMLElement | null;
  if (!search || document.getElementById('fullBtn')) return;
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'icon-btn ml-full-btn'; btn.id = 'fullBtn';
  const on = !!fullValue(store.get(FULL_KEY)), t = on ? 'Exit full screen' : 'Full screen';
  btn.innerHTML = on ? ICON_OUT : ICON_IN; btn.title = t; btn.setAttribute('aria-label', t); btn.setAttribute('aria-pressed', String(on));
  search.after(btn);
}

export function initFullscreen() {
  fullButtonFirst();
  const btn = document.getElementById('fullBtn') as HTMLButtonElement | null;
  if (!btn || btn.getAttribute('data-live')) return;        // this build's button is there already
  btn.setAttribute('data-live', '1');
  let on = false;
  const paint = () => {
    btn.innerHTML = on ? ICON_OUT : ICON_IN;
    const t = on ? 'Exit full screen' : 'Full screen';
    btn.title = t; btn.setAttribute('aria-label', t); btn.setAttribute('aria-pressed', String(on));
  };
  /** `mine`: the panels the user had opened in Full screen before this life (M679's next life) */
  function enter(mine: ReturnType<typeof mineFrom> = []) {
    if (on) return;
    on = true;
    hold('full', ['stats', 'right', 'flow'], mine, m => { if (on) store.set(FULL_KEY, '1' + mineText(m)) });
    document.documentElement.classList.add('ml-full');
    paint();
  }
  function leave() {
    if (!on) return;
    on = false;
    letGo('full');
    document.documentElement.classList.remove('ml-full');
    store.remove(FULL_KEY);
    paint();
  }
  btn.addEventListener('click', () => on ? leave() : enter());
  // Esc leaves it too, unless something else on the page (a menu, a dialog, a text field) is using the key
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && on && !e.defaultPrevented && !/^(INPUT|SELECT|TEXTAREA)$/.test((e.target as HTMLElement).tagName)
        && !document.querySelector('.dr-menu:not([hidden]),.rc-pop,.rs-layer,[role=dialog]:not([hidden])')) leave();
  });
  paint();
  const kept = fullValue(store.get(FULL_KEY));
  if (kept) enter(kept.mine);                          // M679: this life starts in full screen again, RF27 with the user's panels
}
