/* EXEC-TERMINAL-MULTICHART (the user 2026-12-14: "tambahkan fitur ... kalau saya type 15 misalkan, maka timeframe
   langsung switch ke 15 mins (liat SS tapi tanpa kotak border biru)"): a digit typed anywhere outside a text field opens
   "Change interval" over the selected chart; Enter applies what it reads, Esc closes, a value the Terminal has no
   timeframe for is said in red. Its field takes the Terminal's selected state, not a blue ring. */
import { minutesTf } from '../../data/timeframe';
/** the timeframes every IDX security has; an instrument's own may hold more (a coin's 30M): `has` below */
export const TF_LIST = ['5m', '15m', '1h', '4h', 'D', 'W', 'M'];
/* EXEC-CRYPTO-PAGES T2: which counts of minutes are a timeframe is the chart's own answer (`has`: its buttons), not a list here;
   without one (a test, a chart not built yet) the timeframes every IDX security has */
const offered = (tf: string, has?: (tf: string) => boolean) => has ? has(tf) : TF_LIST.includes(tf);
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** what a typed interval means: the Terminal's timeframe and its words, or why it is none */
export function parseInterval(raw: string, has?: (tf: string) => boolean): { tf?: string; hint: string } {
  const t = raw.trim(); let m: RegExpMatchArray | null;
  if (!t) return { hint:'' };
  if ((m = t.match(/^(\d+)\s*(m|min)?$/))) { const n = +m[1], say = n >= 60 && n % 60 === 0 ? plural(n / 60, 'hour') : plural(n, 'minute'); return n > 0 && offered(minutesTf(n), has) ? { tf:minutesTf(n), hint:say } : { hint:`${say} · not available` } }
  if ((m = t.match(/^(\d+)\s*[hH]$/))) { const n = +m[1]; return n > 0 && offered(minutesTf(n * 60), has) ? { tf:minutesTf(n * 60), hint:plural(n, 'hour') } : { hint:`${plural(n, 'hour')} · not available` } }
  if ((m = t.match(/^(\d*)\s*([dD])$/))) return (m[1] || '1') === '1' ? { tf:'D', hint:'1 day' } : { hint:`${plural(+m[1], 'day')} · not available` };
  if ((m = t.match(/^(\d*)\s*([wW])$/))) return (m[1] || '1') === '1' ? { tf:'W', hint:'1 week' } : { hint:`${plural(+m[1], 'week')} · not available` };
  if ((m = t.match(/^(\d*)\s*M$/))) return (m[1] || '1') === '1' ? { tf:'M', hint:'1 month' } : { hint:`${plural(+m[1], 'month')} · not available` };
  return { hint:'Type minutes, or 1h, 4h, 1D, 1W, 1M' };
}

/** a key that opens the box: a digit, no modifier, not typed into a field */
export function opensInterval(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  const typing = !!t && (/^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable);
  return !typing && !e.ctrlKey && !e.metaKey && !e.altKey && /^[0-9]$/.test(e.key);
}

export interface IntervalBox { open(first: string): void; isOpen(): boolean }
/** the box, on the main page (outside <body>, so a new build of the page keeps it) */
export function intervalBox(opts: { where: () => { x: number; y: number; w: number; h: number }; apply: (tf: string) => void; signal: AbortSignal; has?: (tf: string) => boolean }): IntervalBox {
  /* the dialog role is on the element that is hidden: the Terminal's Esc handlers read [role=dialog]:not([hidden]) as
     "a dialog is open" (look_check11: a closed box kept Esc from clearing the broker highlight) */
  const box = document.createElement('div'); box.className = 'mc-ivl'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Change interval');
  box.innerHTML = `<div class="mc-ivl-card"><div class="mc-ivl-h"><b>Change interval</b>
    <span class="mc-ivl-i" title="Type minutes (5, 15, 60, 240) or 1h, 4h, 1D, 1W, 1M, then Enter. Esc closes.">i</span></div>
    <input class="mc-ivl-in" type="text" autocomplete="off" spellcheck="false" aria-label="Interval"><div class="mc-ivl-hint"></div></div>`;
  document.documentElement.appendChild(box);
  const card = box.firstElementChild as HTMLElement, input = box.querySelector('input') as HTMLInputElement, hint = box.querySelector('.mc-ivl-hint') as HTMLElement;
  const paint = () => { const r = parseInterval(input.value, opts.has); hint.textContent = r.hint; hint.classList.toggle('bad', !!input.value.trim() && !r.tf) };
  const close = () => { box.hidden = true };
  const sig = { signal:opts.signal };
  input.addEventListener('input', paint, sig);
  input.addEventListener('keydown', e => { e.stopPropagation();
    if (e.key === 'Escape') { e.preventDefault(); close() }
    if (e.key === 'Enter') { e.preventDefault(); const r = parseInterval(input.value, opts.has); if (!r.tf) { paint(); return } close(); opts.apply(r.tf) } }, sig);
  input.addEventListener('blur', () => setTimeout(close, 120), sig);
  return {
    isOpen:() => !box.hidden,
    open(first: string) {
      box.hidden = false; window.focus(); input.value = first; paint(); input.focus(); input.setSelectionRange(input.value.length, input.value.length);
      const c = opts.where();
      card.style.left = `${Math.round(c.x + c.w / 2 - card.offsetWidth / 2)}px`; card.style.top = `${Math.round(c.y + Math.min(120, c.h / 3))}px`;
    } };
}
