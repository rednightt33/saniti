/* The one chart legend (EXEC-UI-CONSISTENCY decision 10, the user 2026-12-12: "10 OK"): above the chart, one button per
   series (swatch + name), a click hides or shows that series; a hidden series' button keeps its place with a hollow swatch
   and grey text (aria-pressed=false). At least one series stays shown: the last shown one cannot be hidden.
   Its look is `legend.css`. A page keeps which series are hidden and redraws only the chart on a toggle. */
export interface LegendItem { key: string; label: string; color: string; on: boolean; dash?: boolean }
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);
/** the legend's markup (for a page that writes its card as one string) */
export const legendHtml = (items: LegendItem[], aria = 'Series') =>
  `<div class="xlg" role="group" aria-label="${esc(aria)}">` + items.map(i =>
    `<button type="button" class="xlg-i${i.on ? '' : ' off'}" data-k="${esc(i.key)}" aria-pressed="${i.on}" title="${i.on ? 'Hide' : 'Show'} ${esc(i.label)}">`
    + `<i class="xlg-sw${i.dash ? ' dash' : ''}" style="--c:${esc(i.color)}"></i>${esc(i.label)}</button>`).join('') + '</div>';
/** wires the legend inside `root`: `toggle(key, on)` is called with the series' new state */
export function wireLegend(root: ParentNode, toggle: (key: string, on: boolean) => void) {
  root.querySelectorAll<HTMLButtonElement>('.xlg-i').forEach(b => {
    b.onclick = () => {
      const on = b.getAttribute('aria-pressed') !== 'true';
      if (!on && root.querySelectorAll('.xlg-i[aria-pressed="true"]').length <= 1) return;   // the last shown series stays
      b.setAttribute('aria-pressed', String(on)); b.classList.toggle('off', !on);
      b.title = (on ? 'Hide ' : 'Show ') + (b.textContent || '');
      toggle(b.dataset.k as string, on);
    };
  });
}
