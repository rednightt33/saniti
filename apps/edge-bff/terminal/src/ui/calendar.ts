/* EXEC-TERMINAL-PANELS D1 (user 2026-10-26: "set melalui kalender satu ... opsi lagi adalah kita draw atau bikin range di
   main chart"): one calendar that picks a range (first click = start, second click = end). Only the days in `dates`
   (sessions with broker data) used to be pickable; since EXEC-TERMINAL-PANELS-2 (user 2026-10-27: "buat saja warnanya
   normal dan clickable") every day is, and the panel maps it to its sessions. The footer offers "Select on chart". */
import { dateFormat } from '../data/intlCache';
import { onEveryDispose } from '../app/life';
import { ASIDE_MARK, markFloating } from './aside';

export interface RangeCalendar { from: string; to: string }
export interface CalendarOptions {
  anchor: HTMLElement;
  dates: string[];                       // the sessions, 'YYYY-MM-DD', ascending (they bound the months shown)
  from: string; to: string;              // the current range
  onPick: (from: string, to: string) => void;
  onChart?: () => void;                  // "Select on chart"
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (y: number, m: number, d: number) => `${y}-${pad(m + 1)}-${pad(d)}`;
/* formatted once per date (2026-11-22): toLocaleDateString in a legend title ran on every crosshair move and pan frame */
const longDays = new Map<string, string>();
export const longDay = (t: string) => {
  let s = longDays.get(t);
  if (s === undefined) { s = dateFormat('en-GB', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(t + 'T00:00:00Z')).replace('Sept', 'Sep'); longDays.set(t, s) }
  return s;
};

/** the weeks (Monday first) of one month: each cell is a 'YYYY-MM-DD' or '' outside the month */
export function monthGrid(y: number, m: number): string[][] {
  const first = (new Date(Date.UTC(y, m, 1)).getUTCDay() + 6) % 7, days = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  const cells = [...Array(first).fill(''), ...Array.from({ length:days }, (_, i) => ymd(y, m, i + 1))];
  while (cells.length % 7) cells.push('');
  return Array.from({ length:cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

let open: { pop: HTMLElement; close: () => void } | null = null;
onEveryDispose(() => { open = null });                  // EXEC-TERMINAL-SESSION-TOGGLE

export function closeRangeCalendar() { open?.close() }

export function openRangeCalendar(o: CalendarOptions) {
  closeRangeCalendar();
  if (!o.dates.length) return;
  const lo = o.dates[0], hi = o.dates[o.dates.length - 1];
  const loY = +lo.slice(0, 4), hiY = +hi.slice(0, 4);
  let y = +o.to.slice(0, 4), m = +o.to.slice(5, 7) - 1;
  let start: string | null = null, hover: string | null = null;
  const pop = document.createElement('div');
  pop.className = 'rc-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Choose a period');
  markFloating(pop);                                     // RF35 (ui/aside.ts): a pick on the chart steps it aside
  document.body.appendChild(pop);

  const inMonthRange = (yy: number, mm: number) => ymd(yy, mm, 31) >= lo && ymd(yy, mm, 1) <= hi;
  function render() {
    const a = start ? (hover && hover < start ? hover : start) : o.from;
    const b = start ? (hover && hover > start ? hover : start) : o.to;
    const years = Array.from({ length:hiY - loY + 1 }, (_, i) => loY + i);
    pop.innerHTML = `
      <div class="rc-head">
        <button type="button" class="rc-nav" data-nav="-1" aria-label="Previous month" ${inMonthRange(m ? y : y - 1, (m + 11) % 12) ? '' : 'disabled'}>‹</button>
        <strong>${MONTHS[m]} ${y}</strong>
        <button type="button" class="rc-nav" data-nav="1" aria-label="Next month" ${inMonthRange(m === 11 ? y + 1 : y, (m + 1) % 12) ? '' : 'disabled'}>›</button>
      </div>
      <div class="rc-years" role="group" aria-label="Year">${years.map(v => `<button type="button" data-year="${v}" class="${v === y ? 'active' : ''}">${v}</button>`).join('')}</div>
      <div class="rc-grid" role="grid">
        ${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<span class="rc-dow">${d}</span>`).join('')}
        ${monthGrid(y, m).flat().map(t => !t ? '<span></span>'
          : `<button type="button" data-day="${t}" class="rc-day${t >= a && t <= b ? ' in' : ''}${t === a || t === b ? ' edge' : ''}">${+t.slice(8)}</button>`).join('')}
      </div>
      <div class="rc-foot">
        <span class="rc-note">${start ? `From ${longDay(start)} · pick the last day` : o.from === o.to ? longDay(o.from) : `${longDay(o.from)} – ${longDay(o.to)}`}</span>
        ${o.onChart ? '<button type="button" class="rc-chart" data-chart="1">Select on chart</button>' : ''}
      </div>`;
  }
  function place() {
    const r = o.anchor.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + 'px';
    pop.style.top = (r.bottom + 6 + h > innerHeight - 8 ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
  }
  pop.addEventListener('click', (e: any) => {
    e.stopPropagation();
    const nav = e.target.closest('[data-nav]'), yr = e.target.closest('[data-year]'), day = e.target.closest('[data-day]');
    if (nav) { m += +nav.dataset.nav; if (m < 0) { m = 11; y-- } if (m > 11) { m = 0; y++ } }
    else if (yr) {
      y = +yr.dataset.year;
      if (ymd(y, m, 31) < lo) m = +lo.slice(5, 7) - 1;                 // stay inside the data
      if (ymd(y, m, 1) > hi) m = +hi.slice(5, 7) - 1;
    } else if (day) {
      const t = day.dataset.day;
      if (!start) start = t;
      else { const [f, g] = t < start ? [t, start] : [start, t]; close(); o.onPick(f, g); return }
    /* RF35: the focus goes back to the button that opened the calendar, so the pick brings it back there when it ends */
    } else if (e.target.closest('[data-chart]')) { close(); o.anchor.focus({ preventScroll:true }); o.onChart!(); return }
    else return;
    render(); place();
  });
  pop.addEventListener('pointerover', (e: any) => {
    const day = e.target.closest('[data-day]');
    if (start && day && day.dataset.day !== hover) { hover = day.dataset.day; render() }
  });
  // RF35: while stepped aside for a pick on the chart, a press on the chart is the pick's, not a press outside
  const outside = (e: Event) => { if (!pop.hasAttribute(ASIDE_MARK) && !pop.contains(e.target as Node) && !o.anchor.contains(e.target as Node)) close() };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); o.anchor.focus() } };
  function close() {
    pop.remove(); document.removeEventListener('pointerdown', outside, true); document.removeEventListener('keydown', key);
    removeEventListener('resize', place); if (open?.pop === pop) open = null;
  }
  document.addEventListener('pointerdown', outside, true); document.addEventListener('keydown', key);
  addEventListener('resize', place);
  open = { pop, close };
  render(); place();
  return close;
}
