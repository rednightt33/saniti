/* EXEC-INDICATOR-BOARD stage 3: the settings window of a column. "Applies to" says whose settings these are: every ticker's, or those of one ticker alone; then the indicator's own settings in
   the Terminal's words and order. Nothing changes before Save settings. */
import { COLUMNS, defaultsOf, type Figure, figuresOf } from '../../../terminal/src/app/lab/board/columns.ts';
import { type Field, said, shownOf } from '../../../terminal/src/app/lab/board/words.ts';
import { esc } from '../tables.ts';
import { code, columnOf, type Ctx, has } from './ctx.ts';
import { keepWords, sideChoice } from './menus.ts';
import { type Also, alsoColumn, choosesSide, coloured, column, type Column, groupOf, hasLine, type Ink, inksOf, KEEP, ownOf, type Rule, ruleOf, sentence, setParam, sidesOf, signal, TFS, titleOf, twoSided, VIEW } from './model.ts';
import { choice, icon, openWindow, option } from './ui.ts';

const TONES: [Ink, string][] = [['g', 'Green'], ['r', 'Red'], ['a', 'Amber'], ['v', 'Violet']];
const sized = (f: Field, v: number) => { const x = Math.min(f.max, Math.max(f.min, v)); return f.kind === 'whole' ? Math.round(x) : x };
/** every figure another indicator can be asked to be extreme on, by its group */
const figures = (): Map<string, { key: string; f: Figure }[]> => { const by = new Map<string, { key: string; f: Figure }[]>(); for (const key of COLUMNS) for (const f of figuresOf(key, defaultsOf(key))) if (coloured(column(key, f.k, '1h', hasLine(key) ? { ref: 'Percentile' } : {}))) (by.get(groupOf(key)) ?? by.set(groupOf(key), []).get(groupOf(key))!).push({ key, f }); return by };

export function openSettings(x: Ctx, host: HTMLElement, u: string, ticker: string | null, done: () => void) {
  const { st } = x, base = structuredClone(columnOf(st, u)!); let t = ticker, more = false; if (t && !base.own[t]) base.own[t] = ownOf(base);
  const { box, close, on } = openWindow(host, 'ind-rul', 'Settings', '', () => document.querySelector<HTMLElement>(ticker ? `#indT tr[data-t="${CSS.escape(ticker)}"] td[data-u="${u}"]` : `#indT th[data-k="${u}"]`));
  const part = (): Rule => t ? base.own[t] : base, full = (): Column => t ? ruleOf(base, t) : base, set = (k: string, v: unknown) => { if (t) base.own[t].p[k] = v; else setParam(base, k, v) }, fieldOf = (k: string) => shownOf(base.key, full().p).find(f => f.k === k);
  const row = (words: string, control: string, cls = '', hint = '') => `<div class="f_ ${cls}"><span${hint ? ` title="${esc(hint)}"` : ''}>${esc(words)}</span><div class="c_">${control}</div></div>`, number = (k: string, v: number, words: string) => `<input type="number" step="any" min="0" data-n="${k}" value="${v}" aria-label="${esc(words)}">`;
  const tones = (k: 'up' | 'down', now: Ink) => `<span class="sw_" role="group" aria-label="Colour">${TONES.map(([v, w]) => `<button type="button" class="k-${v}" data-ink="${k}.${v}" aria-pressed="${v === now}" aria-label="${w}" title="${w}"></button>`).join('')}</span>`;
  /** a ticker's setting that is not the column's says so, and goes back with one press */
  const back = (k: string, own: unknown, every: unknown, words: string) => t && String(own) !== String(every) ? `<button class="df_" type="button" data-un="${k}" title="Back to ${esc(words)}">All tickers: ${esc(words)}</button>` : '';
  const field = (f: Field) => { const v = full().p[f.k], b = back(f.k, v, base.p[f.k], said(f, base.p[f.k])); return row(f.label, b + (f.kind === 'switch' ? `<input type="checkbox" data-b="${f.k}" ${v ? 'checked' : ''} aria-label="${esc(f.label)}">` : f.kind === 'choice' ? f.seg ? choice(`p|${f.k}`, v, f.opts, f.label) : `<select data-p="${f.k}" aria-label="${esc(f.label)}">${f.opts.map(([o, w]) => option(o, w, o === v)).join('')}</select>` : `<input type="number" data-p="${f.k}" min="${f.min}" max="${f.max}" step="${f.step}" value="${v}" aria-label="${esc(f.label)}">`), b ? 'ch_' : '', f.hint) };
  function keepRow(): string { const k = part().keep, b = back('keep', k, base.keep, String(base.keep || 'Now')); return signal(base) ? row(keepWords(base), b + number('keep', k, 'Candles ago, 0 is only the running candle'), b ? 'ch_' : '', '0: only the running candle. 5: also when it happened in one of the 5 candles before it') : row('Stay coloured (candles)', b + number('keep', k, 'Stay coloured, candles'), b ? 'ch_' : '') }
  function terms(): string {
    const all = shownOf(base.key, full().p), same = t ? all.filter(f => VIEW.has(f.k) && f.k !== 'legend').map(f => f.label) : []; return all.filter(f => !t || !VIEW.has(f.k)).map(field).join('') + (same.length ? `<p class="nb_">${esc(same.join(' and '))} ${same.length > 1 ? 'are' : 'is'} the same for every ticker.</p>` : '');
  }
  const groups = figures();
  const condition = (w: Also, i: number) => `<div class="cr"><select data-w="${i}.i" aria-label="Indicator">${[...groups].map(([g, L]) => `<optgroup label="${esc(g)}">${L.map(q => option(`${q.key}.${q.f.k}`, q.f.name, q.key === w.key && q.f.k === w.k)).join('')}</optgroup>`).join('')}</select><select data-w="${i}.t" aria-label="Candles">${TFS.map(f => option(f, f, f === w.tf)).join('')}</select><select data-w="${i}.s" aria-label="High or low">${option('high', 'High', w.side === 'high')}${twoSided(alsoColumn(w)) ? option('low', 'Low', w.side === 'low') : ''}</select>${hasLine(w.key) ? `<input type="number" min="0.1" max="50" step="any" data-w="${i}.n" value="${+(100 - w.n).toFixed(2)}" aria-label="Percent" title="Percent of its last candles"><span>%</span>` : '<span></span><span></span>'}<button class="x_" type="button" data-rc="${i}" aria-label="Remove this condition" title="Remove">${icon('x')}</button></div>`;
  function options(): string {
    const r = part(), c = full(), [high, low] = sidesOf(c), chosen = base.only;
    return `<details ${more ? 'open' : ''}><summary>${more ? 'Hide' : 'Show'} table options</summary>${choosesSide(c) ? row('Side', choice('side', r.side, sideChoice(c), 'Side')) : ''}${signal(c) ? '' : keepRow()}${row('Colour', !twoSided(c) ? tones('up', r.up) : `${r.side !== 'low' ? `<span>${high}</span>${tones('up', r.up)}` : ''}${r.side !== 'high' ? `<span>${low}</span>${tones('down', r.down)}` : ''}`)}${t ? '' : row('Shown for', choice('only', chosen ? 'some' : 'all', [['all', 'All tickers'], ['some', 'Chosen']], 'Shown for') + (chosen ? `<span class="chs">${st.tickers.filter(q => has(x, base, q)).map(q => `<button type="button" data-tk="${esc(q)}" aria-pressed="${chosen.includes(q)}">${esc(code(q))}</button>`).join('')}</span>` : ''), chosen ? 'top' : '')}${row('Only if also', `${r.also.map(condition).join('')}<button class="lk" type="button" data-ac="1">${icon('plus')}Add condition</button>`, r.also.length ? 'full' : '')}</details>`;
  }
  function scope(): string {
    const own = Object.keys(base.own), free = st.tickers.filter(q => !base.own[q] && has(x, base, q) && (!base.only || base.only.includes(q)));
    return `<div class="sc_"><span>Applies to</span><div role="group" aria-label="Applies to"><button type="button" data-sc="" aria-pressed="${!t}">${own.length ? 'All other tickers' : 'All tickers'}</button>${own.map(q => `<button type="button" data-sc="${esc(q)}" aria-pressed="${t === q}">${esc(code(q))} only</button>`).join('')}${free.length ? `<select data-oa="1" aria-label="Give a ticker its own settings">${option('', '+ One ticker', true)}${free.map(q => option(q, code(q))).join('')}</select>` : ''}</div></div>`;
  }
  function paint(focus = ''): void {
    const at = box.querySelector('.bd')?.scrollTop ?? 0, G = figuresOf(base.key, base.p);
    box.innerHTML = `<div class="wh"><b>${esc(titleOf(base.key))}</b><span>${base.tf}</span><span class="sp"></span><button class="x" type="button" data-x="1" aria-label="Close">${icon('x')}</button></div>${scope()}<div class="bd"><p class="say"></p>${t ? '' : row('Candles', choice('tf', base.tf, TFS.map(f => [f, f]), 'Candles')) + (G.length > 1 ? row('Value', `<select data-fig="1" aria-label="Value">${G.map(f => option(f.k, f.name, f.k === base.k)).join('')}</select>`) : '')}${signal(base) ? `<div class="tm">${keepRow()}</div>` : ''}<div class="tm">${terms()}</div>${options()}</div><div class="fo">${t ? `<button class="lk" type="button" data-rm="1">Remove ${esc(code(t))}'s own settings</button>` : '<button class="lk" type="button" data-df="1">Reset settings</button>'}<span class="sp"></span><button class="btn" type="button" data-x="1">Cancel</button><button class="btn primary" type="button" data-ok="1">Save settings</button></div>`;
    box.querySelector('.bd')!.scrollTop = at; const d = box.querySelector('details')!; d.ontoggle = () => { more = d.open; d.firstElementChild!.textContent = `${more ? 'Hide' : 'Show'} table options` }; say(); if (focus) box.querySelector<HTMLElement>(focus)?.focus({ preventScroll: true });
  }
  /** the settings as a sentence, while they are typed */
  function say(): void { box.querySelector('.say')!.innerHTML = sentence(full(), t ? code(t) : '', Object.keys(base.own).length > 0).map(([w, strong]) => strong ? `<b>${esc(w)}</b>` : esc(w)).join(''); box.querySelector<HTMLButtonElement>('[data-ok]')!.disabled = !!base.only && !base.only.length }

  on('input', e => {
    const q = e.target as HTMLInputElement, d = q.dataset, v = +q.value; if (q.type !== 'number' || q.value === '' || !Number.isFinite(v)) return;
    if (d.w) { if (v > 0 && v <= 50) part().also[+d.w.split('.')[0]].n = +(100 - v).toFixed(4) } else if (d.n) part().keep = Math.max(0, Math.round(v)); else if (d.p) { const f = fieldOf(d.p); if (f && v >= f.min && v <= f.max) set(d.p, sized(f, v)) } say();
  });
  /** a number that was typed is taken when it is left, and its row alone drawn again: the press that leaves it is on its way to a button of the window */
  function typed(q: HTMLInputElement): void {
    if (!q.isConnected) return; const d = q.dataset, f = d.p ? fieldOf(d.p) : undefined; if (d.w) { q.value = String(+(100 - part().also[+d.w.split('.')[0]].n).toFixed(2)); return }
    if (f && q.value !== '') set(f.k, sized(f, +q.value)); const r = q.closest('.f_')!, next = document.createElement('div'); next.innerHTML = f ? field(f) : keepRow(); r.replaceWith(next.firstElementChild!); say();
  }
  on('keydown', e => { const q = e.target as HTMLInputElement; if (e.key !== 'Enter' || q.type !== 'number') return; e.preventDefault(); q.blur(); box.querySelector<HTMLElement>('[data-ok]')!.click() });
  on('change', e => {
    const q = e.target as HTMLInputElement; if (q.type === 'number') { typed(q); return } const d = q.dataset, by = d.p ? `[data-p="${d.p}"]` : d.b ? `[data-b="${d.b}"]` : d.w ? `[data-w="${d.w}"]` : '[data-fig]';
    if (d.b) set(d.b, q.checked); else if (d.oa) { if (!q.value) return; base.own[q.value] = ownOf(base); t = q.value } else if (d.fig) { const was = inksOf(base); base.k = q.value; const now = inksOf(base); for (const r of [base, ...Object.values(base.own)]) if (r.up === was.up && r.down === was.down) Object.assign(r, now) } else if (d.p) set(d.p, q.value);
    else if (d.w) { const [i, k] = d.w.split('.'), w = part().also[+i]; if (k === 'i') { [w.key, w.k] = q.value.split('.'); if (!twoSided(alsoColumn(w))) w.side = 'high' } else if (k === 't') w.tf = q.value; else w.side = q.value as Also['side'] } paint(by);
  });
  on('click', e => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b || !box.contains(b)) return; const d = b.dataset; let keep = '';
    if (d.a) { const [k, v, w] = d.a.split('|'); keep = `[data-a="${CSS.escape(d.a)}"]`; if (k === 'only') base.only = v === 'all' ? null : [has(x, base, st.pick.ticker) ? st.pick.ticker : st.tickers.find(q => has(x, base, q))!]; else if (k === 'tf') base.tf = v; else if (k === 'p') set(v, w); else if (k === 'side') part().side = v as Rule['side'] }
    else if (d.sc !== undefined) { t = d.sc || null; keep = `[data-sc="${CSS.escape(d.sc)}"]` } else if (d.un) { if (d.un === 'keep') part().keep = base.keep; else delete base.own[t!].p[d.un] } else if (d.rm) { delete base.own[t!]; t = null } else if (d.ink) { const [k, v] = d.ink.split('.'); part()[k as 'up' | 'down'] = v as Ink; keep = `[data-ink="${d.ink}"]` }
    else if (d.tk) { const L = base.only!; base.only = L.includes(d.tk) ? L.filter(q => q !== d.tk) : st.tickers.filter(q => q === d.tk || L.includes(q)); keep = `[data-tk="${CSS.escape(d.tk)}"]` } else if (d.rc) part().also.splice(+d.rc, 1); else if (d.ac) { part().also.push({ key: 'dv_short_interest', k: 'short', tf: '1h', side: 'low', n: 95 }); keep = `[data-w="${part().also.length - 1}.i"]` }
    else if (d.df) { const n = column(base.key, base.k, base.tf); Object.assign(base, { p: n.p, k: n.k, up: n.up, down: n.down, side: n.side, also: [], keep: KEEP }) } else if (d.ok) { st.columns = columnOf(st, u) ? st.columns.map(c => c.u === u ? base : c) : [...st.columns, base]; close(); done(); return } else return;
    paint(keep);
  });
  paint('[data-ok]');
}
