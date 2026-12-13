/* ---- Trade list and the CSV export, generated in the browser from the result's trades (backtest.html section 11) ---- */
import { esc, keyText, pctf, toast } from '../format.ts';
import { cls, num, rp } from '../../../shared/fmt.ts';
import { S } from '../state.ts';
import { DAYS } from './svg.ts';
import type { PageTrade } from '../api/adapt.ts';
import { tap } from '../../../shared/touch-words.ts';   // UD81: touch words on a touch screen
import { logo } from '../logos.ts';
import { sortClick, sortMark, sortNote, sortRows, type SortKey } from '../../../shared/table-sort.ts';

/* EXEC-PRICE-DISTORTION (user 2026-11-24, UD41 A: "value harus tetap ditampilkan as is dengan badge"): a trade that read
   a distorted value carries a badge beside its ticker; the values are as computed. The words follow the Screener's row
   badges (screener/src/texts.ts remarkBadge) and the run's warnings (PRICE_DISTORTIONS, FLOW_BASIS_CHANGE). */
const DIST_BADGE: Record<PageTrade['dist'][number]['kind'], string> = { flow:'Flow distorted', unadjusted:'Price break', uncertain:'Possible break', anomaly:'Price anomaly' };
const DIST_WHY: Record<PageTrade['dist'][number]['kind'], string> = {
  flow:'a Flow value on the signal day reads broker lots across a corporate action whose broker basis is not settled yet',
  unadjusted:'a split, bonus share or rights issue whose price jump is still in the published history',
  uncertain:'a corporate action too small to measure from the prices, so the history may not be adjusted for it',
  anomaly:'a one-day move beyond 35 % with no corporate action recorded',
};
/** The trade's badges, one per kind, its title naming the dates (empty when it read nothing distorted). */
export function distBadges(t: Pick<PageTrade, 'dist'>): string {
  const by = new Map<string, string[]>();
  for (const d of t.dist) by.set(d.kind, [...(by.get(d.kind) ?? []), d.date]);
  return [...by].map(([k, ds]) => { const kind = k as PageTrade['dist'][number]['kind'];
    return ` <span class="pill warn" title="${esc(`${DIST_BADGE[kind]} on ${ds.join(', ')}: ${DIST_WHY[kind]}. The trade is computed with the values as published.`)}">${esc(DIST_BADGE[kind])}</span>` }).join('');
}

/** a trade's Ticker cell: the issuer logo (its monogram where there is none; logos.ts, the user 2026-12-06), the ticker
    and the trade's distortion badges */
export const tickerTd = (t: Pick<PageTrade, 'tk' | 'dist'>) => `<td class="l">${logo(t.tk)}<b>${esc(t.tk)}</b>${distBadges(t)}</td>`;

/* EXEC-UI-CONSISTENCY 1A (UI_TABLES_LAYOUT.md T9, multiple): a header click adds its column to the order (figures highest
   first, text A to Z), a second turns it round, a third takes it out (shared/table-sort.ts); none = the default order,
   by entry, whose mark the Entry header shows */
const BASE: SortKey[] = [{ k:'ei', dir:1 }], TEXT = new Set(['tk', 'why']);
let SORT: SortKey[] = [];
export const tabList = (el: HTMLElement) => {
  const ks = SORT.length ? SORT : BASE, T = sortRows(S.result.trades as unknown as Record<string, unknown>[], ks) as unknown as typeof S.result.trades;
  const tm = S.result.raw.meta.timeframe ? 'time' : 'date';   // an intraday trade opens and closes at a bar's time
  const cols = [['tk','Ticker','l'],['ei',`Entry ${tm}`,'l'],['entry','Entry'],['xi',`Exit ${tm}`,'l'],['exit','Exit'],['sh','Lots'],['bars',S.result.raw.meta.timeframe ? 'Bars' : 'Days'],['ret','Return'],['pnl','P&L'],['mae','MAE'],['mfe','MFE'],['why','Exit reason','l']];
  const label = (k: string) => (cols.find(c => c[0] === k) || [k, k])[1];
  const note = sortNote(SORT, label);   // T9 as the Leaderboard's tables: named with two keys or more, Clear sort alone with one
  const th = ([k,l,c]: string[]) => { const mk = sortMark(ks, k);
    return `<th class="${c||''}" data-s="${k}" tabindex="0" aria-sort="${!mk ? 'none' : mk.includes('▲') ? 'ascending' : 'descending'}">${l}<span class="sar" aria-hidden="true">${mk}</span></th>` };
  el.innerHTML = `${SORT.length ? `<div class="snote" role="status">${note ? `${esc(note)} · ` : ''}<button type="button" class="lnk" data-sclear>Clear sort</button></div>` : ''}<div class="trwrap"><table class="trtbl"><thead><tr>${cols.map(th).join('')}</tr></thead><tbody>${T.map(t=>`<tr>${tickerTd(t)}<td class="l">${esc(keyText(DAYS[t.ei]))}</td><td>${num(t.entry,0)}</td><td class="l">${esc(keyText(DAYS[t.xi]))}</td><td>${num(t.exit,0)}</td><td>${num(t.sh/100,0)}</td><td>${t.bars}</td><td class="${cls(t.ret)}">${pctf(t.ret,2)}</td><td class="${cls(t.pnl)}">${rp(t.pnl)}</td><td class="down">${pctf(t.mae,1)}</td><td class="up">${pctf(t.mfe,1)}</td><td class="l">${esc(t.why)}</td></tr>`).join('')}</tbody></table></div><div class="note">${tap('Click', 'Tap')} a column to sort. Prices include slippage; returns include buy/sell fees.</div>`;
  const by = (k: string) => { SORT = sortClick(SORT, k, TEXT.has(k)); tabList(el) };
  el.querySelectorAll<HTMLElement>('[data-s]').forEach((th: HTMLElement) => { th.onclick = () => by(th.dataset.s!); th.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); by(th.dataset.s!); (el.querySelector(`[data-s="${th.dataset.s}"]`) as HTMLElement | null)?.focus() } } });
  const clr = el.querySelector('[data-sclear]') as HTMLElement | null; if (clr) clr.onclick = () => { SORT = []; tabList(el) };
};
export const exportCsv = () => { const T = S.result.trades, rows = [['ticker',...(S.result.raw.meta.timeframe ? ['entry_bar','entry_price','exit_bar','exit_price','shares','bars'] : ['entry_date','entry_price','exit_date','exit_price','shares','days']),'return','pnl','mae','mfe','exit_reason','distortions']].concat(T.map(t=>[t.tk,DAYS[t.ei],t.entry.toFixed(2),DAYS[t.xi],t.exit.toFixed(2),t.sh,t.bars,t.ret.toFixed(5),Math.round(t.pnl),t.mae.toFixed(4),t.mfe.toFixed(4),t.why,(t.dist ?? []).map(d=>`${d.kind} ${d.date}`).join('; ')] as any[]));
  const blob = new Blob([rows.map(r=>r.join(',')).join('\n')], {type:'text/csv'}); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'backtest_trades.csv'; a.click(); setTimeout(()=>URL.revokeObjectURL(a.href), 1000); toast('CSV downloaded') };
