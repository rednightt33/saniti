/* C1207-J02 (check C1207, 2026-12-07): the toolbar holds every control on its line on a window wider than 900 px. The
   steps that make the bar narrower (QA round 3 and 4: the Indicators, Events and Broker activity buttons show their icons
   only, the search box drops its key hint, then tighter dividers, symbol pill, Layout name and Price | Return pill) were
   taken at fixed bar widths (900 and 780 px, @container tvbar in terminal.css). The bar's content is not fixed: an intraday
   chart adds more timeframes and the Session lines pill, so with the right panel open (1440 px: a 1080 px bar) Session
   lines, Search and Full screen ended past the bar's right edge, under the panel, and on D the search box was squeezed to
   57 px (its key hint left, no icon, no words). The steps are now also taken by measure: `tb-fit1` to `tb-fit4` are added
   one by one while the bar's controls are wider than the bar, or the search box is narrower than SEARCH_MIN (the search
   gives way to its icon only after the labels did); `tb-fit3` hides the Session lines pill's words (the switch, its name
   for screen readers and its tooltip stay), `tb-fit4` tightens the timeframe buttons. A bar still too
   narrow after the last step scrolls sideways, as a window of 900 px or less always does (EXEC-UI-AUDIT-FIX F3). */
export const FIT_LEVELS = ['tb-fit1', 'tb-fit2', 'tb-fit3', 'tb-fit4'] as const;
/** the search box's least width before the bar takes a step: its icon and a few letters with the key hint */
export const SEARCH_MIN = 120;
export interface BarState { over: boolean; search: number | null }
/** how many steps the bar needs: the first count whose state fits (no control past the edge, the search box at least
    SEARCH_MIN wide when shown), else every step */
export function fitLevel(state: (level: number) => BarState, levels = FIT_LEVELS.length): number {
  for (let k = 0; k <= levels; k++) { const s = state(k); if (!s.over && (s.search === null || s.search >= SEARCH_MIN)) return k }
  return levels;
}
/** keeps `bar` fitted: on its own resize, a change of its content (the timeframes, the Session lines pill, the Layout
    name) and once now */
export function fitToolbar(bar: HTMLElement | null, win: Window = window): void {
  if (!bar || bar.dataset.fit) return;
  bar.dataset.fit = '1';
  let raf = 0;
  const set = (k: number) => FIT_LEVELS.forEach((c, j) => bar.classList.toggle(c, j < k));
  const state = (k: number): BarState => {
    set(k);
    const s = bar.querySelector('.mk-search') as HTMLElement | null;
    return { over:bar.scrollWidth > bar.clientWidth + 0.5, search:s && s.offsetWidth ? s.getBoundingClientRect().width : null };
  };
  const fit = () => { raf = 0; set(win.matchMedia('(max-width: 900px)').matches ? 0 : fitLevel(state)) };
  const ask = () => { if (!raf) raf = win.requestAnimationFrame(fit) };
  new ResizeObserver(ask).observe(bar);
  new MutationObserver(ask).observe(bar, { childList:true, subtree:true, characterData:true });
  fit();
}
