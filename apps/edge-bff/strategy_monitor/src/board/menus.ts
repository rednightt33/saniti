/* EXEC-INDICATOR-BOARD stage 3: the right-click menus. A title's settings are every ticker's; a cell's can be that ticker's alone ("Setting for specific coin"). What is changed most is one press
   away, the rest stands in the settings window. */
import { esc } from '../tables.ts';
import { fieldsOf } from '../../../terminal/src/app/lab/board/words.ts';
import { code, columnOf, type Ctx } from './ctx.ts';
import { ago, choosesSide, coloured, type Column, FORMS, formOf, formsOf, hasLine, kindOf, limitText, nameOf, ownOf, ruleOf, setParam, sidesOf, signal, TFS, VIEW, yesNo } from './model.ts';
import { choice, item, type makeMenu } from './ui.ts';

const SHORT: Record<string, string> = { Average: 'Avg', Percentile: 'Pct', 'Standard deviation': 'SD', 'Bollinger Bands': 'BB' }, QUICK: Record<string, string[]> = { alpha_price_structure_v2: ['show'], price_action_buy: ['dir', 'level'], price_structure_break: ['dir'] };
const near = (L: number[], v: number): [number, number][] => (L.includes(v) ? L : [...L, v].sort((a, b) => a - b)).map(n => [n, n]), line = (words: string, control: string) => `<div class="r"><span>${esc(words)}</span>${control}</div>`;
export const sideChoice = (c: Column): [string, string][] => [['high', sidesOf(c)[0]], ['low', sidesOf(c)[1]], ['both', 'Both']];
export const keepWords = (c: Column) => yesNo(c) ? 'Y up to (candles ago)' : signal(c) ? 'New up to (candles ago)' : 'Stay coloured (candles)';
const asChoice = (c: Column) => choice('as', formOf(c), formsOf(c).map(f => [f, ...FORMS[f]] as const), 'Show as');
/** `own`: these are one ticker's: what the column shows is not among them */
function quick(c: Column, own: boolean): string {
  const p = c.p, kind = kindOf(c.key, p), pick = (k: string, words: string, L: number[]) => line(words, choice(`p|${k}`, p[k], near(L, p[k]), words));
  return (formsOf(c).length ? line('Show as', asChoice(c)) : '') + fieldsOf(c.key).filter(f => QUICK[c.key]?.includes(f.k) && !(own && VIEW.has(f.k))).map(f => line(f.label, choice(`p|${f.k}`, p[f.k], f.opts, f.label))).join('')
    + (hasLine(c.key) ? line('Reference line', choice('p|ref', p.ref, fieldsOf(c.key).find(f => f.k === 'ref')!.opts.map(([o]) => [o, SHORT[o] ?? o, o]), 'Reference line')) : '')
    + (kind === 'percentile' ? pick('ref_pct', 'Percentile', [90, 95, 97, 99]) : kind === 'deviation' ? pick('ref_sd', 'Standard deviations', [1.5, 2, 2.5, 3]) : kind === 'average' ? pick('ref_avg', 'Average of (candles)', [10, 20, 50]) : kind === 'bands' ? pick('ref_avg', 'Average of (candles)', [10, 20, 50]) + pick('ref_sd', 'Standard deviations', [1.5, 2, 2.5, 3]) : kind === 'flow' ? pick('big_pct', 'Large flow, percentile', [90, 95, 97, 99]) : kind === 'usual' ? pick('sd', 'Standard deviations', [1.5, 2, 2.5, 3]) : kind === 'count' ? pick('mark', 'Mark from (signs)', [2, 3, 4]) : kind === 'levels' ? line('Reference lines', `<span class="tx">${esc(limitText(c))}</span>`) : '')
    + (choosesSide(c) ? line('Side', choice('side', c.side, sideChoice(c), 'Side')) : '') + (coloured(c) ? line(keepWords(c), choice('keep', c.keep, near(signal(c) ? [0, 1, 3, 5, 10] : [0, 3, 10, 20], c.keep).map(([v]) => [v, v || 'Now']), keepWords(c))) : '');
}
/** where there is no pointer to drag a column or a row with (table.ts), its menu moves it by one place */
const touch = () => matchMedia('(hover:none)').matches;
function moved<T>(L: readonly T[], one: T, by: number): T[] { const i = L.indexOf(one), j = i + by; if (i < 0 || j < 0 || j >= L.length) return [...L]; const M = [...L]; M.splice(i, 1); M.splice(j, 0, one); return M }
/** a value a menu gives back as text, in the form the setting has */
const typed = (p: Record<string, any>, k: string, v: string) => typeof p[k] === 'number' ? +v : v;

export function makeMenus(x: Ctx, menu: ReturnType<typeof makeMenu>, act: { settings(u: string, ticker: string | null): void; addIndicator(): void; addTicker(): void; reset(): void; draw(): void }) {
  const { st } = x, soon = (f: () => void) => { setTimeout(f) };
  function column(u: string, px: number, py: number): void {
    menu.open(px, py, () => { const c = columnOf(st, u)!, own = Object.keys(c.own), by = (k: string) => st.keys[0]?.k === k ? st.keys[0].dir : 0;
      return `<div class="h">${esc(nameOf(c))}<span>every ticker</span></div>${quick(c, false)}${line('Candles', choice('tf', c.tf, TFS.map(f => [f, f]), 'Candles'))}<hr>${item('hi', 'Sort high to low', by(u) < 0)}${item('lo', 'Sort low to high', by(u) > 0)}${item('far', 'Sort by most extreme', by(`x:${u}`) < 0)}<hr>${item('set', 'Edit settings')}${own.length ? item('own', 'Clear own settings', own.map(code).join(', ')) : ''}${touch() ? item('left', 'Move left') + item('right', 'Move right') : ''}${item('del', 'Remove column')}` },
    ([k, v, w]) => { const c = columnOf(st, u)!;
      if (k === 'p') setParam(c, v, typed(c.p, v, w)); else if (k === 'side') c.side = v as Column['side']; else if (k === 'keep') c.keep = +v; else if (k === 'as') c.as = v as Column['as']; else if (k === 'tf') c.tf = v;
      else { if (k === 'hi' || k === 'lo' || k === 'far') { const n = { k: k === 'far' ? `x:${u}` : u, dir: k === 'lo' ? 1 as const : -1 as const }, was = st.keys[0]; st.keys = was?.k === n.k && was.dir === n.dir ? [] : [n]; act.draw() } else if (k === 'left' || k === 'right') { st.columns = moved(st.columns, c, k === 'left' ? -1 : 1); x.changed() } else if (k === 'set') soon(() => act.settings(u, null)); else if (k === 'own') { const was = c.own; c.own = {}; x.changed(); x.toast('Every ticker follows the column', () => { c.own = was; x.changed() }) } else if (k === 'del') { const was = st.columns; st.columns = was.filter(q => q !== c); x.changed(); x.toast('Column removed', () => { st.columns = was; x.changed() }) } return false }
      x.changed(); return true });
  }
  function cell(u: string, t: string, px: number, py: number): void {
    const name = code(t);
    menu.open(px, py, () => { const c = columnOf(st, u)!, r = ruleOf(c, t), own = !!c.own[t];
      return `<div class="h">${esc(name)}<span>${esc(nameOf(c))} ${c.tf}</span></div>${line('Change for', choice('own', own ? 1 : 0, [[0, 'All tickers'], [1, `${name} only`]], 'Change for'))}${quick(r, own)}${own ? `<p class="nb_">All other tickers: ${esc(limitText(c))}${signal(c) && r.keep !== c.keep ? `, ${ago(c.keep)}` : ''}</p>` : ''}<hr>${item('set', 'Edit settings')}${item('term', `Open ${name} in Terminal`)}` },
    ([k, v, w]) => { const c = columnOf(st, u)!, o = c.own[t];
      if (k === 'own') { if (v === '1') c.own[t] ??= ownOf(c); else delete c.own[t] } else if (k === 'p') { if (o) o.p[v] = typed(ruleOf(c, t).p, v, w); else setParam(c, v, typed(c.p, v, w)) } else if (k === 'side') (o ?? c).side = v as Column['side']; else if (k === 'keep') (o ?? c).keep = +v; else if (k === 'as') (o ?? c).as = v as Column['as'];
      else { if (k === 'set') soon(() => act.settings(u, columnOf(st, u)?.own[t] ? t : null)); else x.terminal(t); return false }
      x.changed(); return true });
  }
  function ticker(t: string, px: number, py: number): void {
    const name = code(t), mine = () => st.columns.filter(c => c.own[t]);
    menu.open(px, py, () => `<div class="h">${esc(name)}<span>${esc(x.frame()?.about[t]?.name ?? '')}</span></div>${mine().length ? item('own', 'Clear own settings', String(mine().length)) : ''}${item('term', 'Open in Terminal')}${item('add', 'Add ticker')}${touch() && !st.keys.length ? item('up', 'Move up') + item('down', 'Move down') : ''}${item('del', `Remove ${name}`)}`, ([k]) => {
      if (k === 'own') { const was = mine().map(c => [c, c.own[t]] as const); for (const [c] of was) delete c.own[t]; x.changed(); x.toast(`${name} follows the columns`, () => { for (const [c, o] of was) c.own[t] = o; x.changed() }) }
      else if (k === 'term') x.terminal(t); else if (k === 'add') soon(act.addTicker); else if (k === 'up' || k === 'down') { st.tickers = moved(st.tickers, t, k === 'up' ? -1 : 1); x.changed() } else { const was = st.tickers; st.tickers = was.filter(q => q !== t); x.changed(); x.toast(`${name} removed`, () => { st.tickers = was; x.changed() }) } });
  }
  function sheet(px: number, py: number): void {
    menu.open(px, py, () => `${item('ai', 'Add indicator')}${item('at', 'Add ticker')}<hr>${item('only', 'Show coloured only', st.only)}${item('last', 'Show last close', st.last)}${st.keys.length ? item('clr', 'Clear sort') : ''}<hr>${item('first', 'Reset table')}`, ([k]) => { if (k === 'ai') soon(act.addIndicator); else if (k === 'at') soon(act.addTicker); else if (k === 'first') act.reset(); else { if (k === 'only') st.only = !st.only; else if (k === 'last') { st.last = !st.last; x.changed(); return } else st.keys = []; act.draw() } });
  }
  /** a right-click, or the keyboard's menu key, anywhere on the table's card */
  function open(e: MouseEvent): void { const q = e.target as HTMLElement; if (q.closest('input')) return; e.preventDefault(); const b = q.getBoundingClientRect(); at(q, e.clientX || b.left + 12, e.clientY || b.bottom) }
  /** the menu of what stands at a place */
  function at(q: HTMLElement, px: number, py: number): void {
    const t = q.closest<HTMLElement>('tr[data-t]')?.dataset.t, h = q.closest<HTMLElement>('th[data-u]'), v = q.closest<HTMLElement>('td.v');
    if (v && t) cell(v.dataset.u!, t, px, py); else if (t) ticker(t, px, py); else if (h) column(h.dataset.u!, px, py); else sheet(px, py);
  }
  return { open, at, column };
}
