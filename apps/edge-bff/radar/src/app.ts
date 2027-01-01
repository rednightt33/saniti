/* EXEC-RADAR R7 (user go 2026-11-14; D7 "bangun dari latest R10"): the Radar page, the R10 design
   (verification/radar/index-r10.html, its script ported here) on the Radar files. Routes: #/radar (board) and
   #/filter/<column>?s=<TICKER> (filter detail). Every number shown is a Feature 07 value or a hit count; the page
   evaluates no rule. Wording is the R10 page's (English, the EDGE sub-apps' language). */
import { cached, RadarError } from './api.ts';
import { keepFocusClear } from '../../shared/focus-in-view.ts';
import { tap } from '../../shared/touch-words.ts';   // check 3 EW3-2: touch words on a touch screen
import { earlyRead, newestListed } from '../../shared/early-read.ts';
import { orderRows, sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';   // T9, multiple (EXEC-UI-CONSISTENCY 1A)
import { cls as cl, int, num, pct as sg, price as px, rp as rpS, sign } from '../../shared/fmt.ts';   // rule 7 (decision 7)
import { legendHtml, wireLegend } from '../../shared/legend.ts';   // decision 10: the legend above the chart
import { axHover, type Chip } from '../../shared/chart-zoom.ts';   // C1: the crosshair and the axis chips
import {
  closesOf, columns, conditions, COND_KEYS, counts, countsIn, dayLabel, inUniverse, LEVEL_LABEL, levelOf, lists, membersOn,
  foundBy, inWords, metBits, monthOf, nameOf, runs, stockFacts, type Column, type Row, runFacts,
} from './model.ts';
import { mark } from './marks.ts';
import { ownHead } from '../../shared/phone-own-head.ts';
import { phoneFilters } from '../../shared/phone-filters.ts';
import type { Board, Days, FilterFile, FilterMeta, Gate, Meta, RadarApi, RadarIndex } from './types.ts';

const $ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => r.querySelector(s) as unknown as T;
const $$ = <T extends Element = HTMLElement>(s: string, r: ParentNode = document) => [...r.querySelectorAll(s)] as unknown as T[];
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
/* EXEC-REFINE-17DEC RF21 (the user 2026-12-17 on a 14" screen: "tampilan radar Ketika screen 14\" / 100% zoom / Bad
   alignment"; UI_TABLES_LAYOUT.md L9, KNOWN SLOP KS-36): the Candidates head holds its title group and its controls on one
   line where both fit (ct-one), else the controls as one line under the title from the left (ct-two; on a phone they wrap,
   every line from the left). Before, from a card of 1220 px the controls stood beside the title and wrapped wherever the
   browser broke them: Met, Table / Cards and the search at the right, Sort alone on a second line (1280-1504 px). Measured
   on the head as drawn (the hint and the sort's words change its need), at every render and new width */
export function fitCtHead(ch: HTMLElement) {
  const l = ch.querySelector(':scope > .card-h') as HTMLElement | null, r = ch.querySelector(':scope > .ct-r') as HTMLElement | null;
  if (!l || !r) return;
  ch.classList.remove('ct-one', 'ct-two'); ch.classList.add('ct-measure');
  const cs = getComputedStyle(ch), need = l.getBoundingClientRect().width + (parseFloat(cs.columnGap) || 0) + r.getBoundingClientRect().width
    + parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  ch.classList.remove('ct-measure');
  ch.classList.add(need + 8 <= ch.clientWidth ? 'ct-one' : 'ct-two');
}
const ic = (n: string, c = 'ic ic-sm') => `<svg class="${c}"><use href="#i-${n}"/></svg>`;
/** a stock's monogram: its first letter in a circle, where it has no logo (the Watchlist's) */
/** the board's rows (2026-11-28): a row's horizontal scrollbar is taken off its height, so its head and its stock
    cards are one height; the rows are kept apart by the tallest scrollbar. A scrollbar's thickness is the browser's
    (4 px here, classic or none elsewhere), so it is measured, not assumed. */
const SCROLLBAR_DELAY_MS = 2000;
/** the board's stock cards two to a column, the first above the second (option 10, the user 2026-11-29) */
/** UD488 A (ERRORS M981; KNOWN SLOP KS-04; EXEC-RADAR-VIEW R-V1 for the board's rows): a box that scrolls sideways fades
    at each side where more of it lies (`xs-r` more to the right, `xs-l` scrolled from the left; radar.css), none at the
    scroll's end, read again on a scroll and on any change of the box's or its content's size (a resize, logos arriving).
    `also`: boxes that show the same columns and scroll with it (the Candidates column heads copied under the stuck head) */
export function sideCue(box: HTMLElement, also: () => (HTMLElement | null)[] = () => []) {
  const cue = () => {
    const right = box.scrollLeft + box.clientWidth < box.scrollWidth - 1, left = box.scrollLeft > 1;
    for (const b of [box, ...also()]) if (b) { b.classList.toggle('xs-r', right); b.classList.toggle('xs-l', left) }
  };
  box.addEventListener('scroll', cue, { passive: true });
  if (typeof ResizeObserver === 'function') { const ro = new ResizeObserver(cue); ro.observe(box); if (box.firstElementChild) ro.observe(box.firstElementChild) }
  cue();
  return cue;
}
const pairs = (cards: string[]) => { let out = ''; for (let i = 0; i < cards.length; i += 2) out += `<div class="kcol">${cards[i]}${cards[i + 1] ?? ''}</div>`; return out };
function fitRows(kb: HTMLElement) {
  let most = 0;
  kb.querySelectorAll<HTMLElement>('.kl').forEach(l => { const sb = Math.max(0, l.offsetHeight - l.clientHeight); most = Math.max(most, sb); l.style.setProperty('--kl-sb', sb + 'px') });
  kb.style.setProperty('--sb', most + 'px');
}
/** a selector for the same control after a redraw: its id, or its tag and data attributes (check 3 RD-4) */
function focusKey(el: HTMLElement | null): string | null {
  if (!el || el === document.body || !el.closest('#view')) return null;
  if (el.id) return '#' + CSS.escape(el.id);
  const d = [...el.attributes].filter(a => a.name.startsWith('data-') && a.value !== '').map(a => `[${a.name}="${CSS.escape(a.value)}"]`);
  const host = el.closest('[data-dmet],[data-dview],[data-dseg],.mss,.sth');
  const scope = host ? (host.matches('.sth') ? '.sth ' : host.matches('.mss') ? '.mss ' : `[${[...host.attributes].find(a => a.name.startsWith('data-'))?.name}] `) : el.closest('#tb') ? '#tb ' : el.closest('#cg') ? '#cg ' : '';
  return d.length || host ? scope + el.tagName.toLowerCase() + d.join('') : null;
}
const mono = (t: string, size: number) => `<span class="slg" style="width:${size}px;height:${size}px" aria-hidden="true" data-t="${esc(t)}">${esc(t.charAt(0))}</span>`;
const SORT_TIP = tap('Click to sort · again to reverse · a third time to remove · click other columns to add sort levels (up to 3)',
  'Tap to sort · again to reverse · a third time to remove · tap other columns to add sort levels (up to 3)');
/** a change in percentage points, signed ("+3.2 pt"): the shared number with its unit word */
const pt = (x: number | null, d = 1) => (x == null ? '—' : sign(x) + num(Math.abs(x), d) + ' pt');
/** a signed rupiah amount ("+Rp 1.25T", "−Rp 116.6B"): the shared format (check 3 RD-13: trillions from Rp 1,000 B) */
const rpSigned = (x: number | null) => rpS(x, true);
/** an unsigned share in percent ("45.2%") */
const share = (x: number | null, d = 1) => (x == null ? '—' : num(x, d) + '%');
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/* an axis of at most `most` round steps between 0 (or lo) and hi */
const niceStep = (span: number, most: number) => { const raw = span / Math.max(1, most), mag = Math.pow(10, Math.floor(Math.log10(raw || 1))); return [1, 2, 2.5, 5, 10].map(n => n * mag).find(x => x >= raw) || mag * 10 };
const pc = (x: number | null) => (x == null ? '—' : 'P' + num(x, x >= 99.95 || x === Math.round(x) ? 0 : 1));

type Facts = ReturnType<typeof stockFacts>;
type Col = [string, (t: string, g: Gate, r?: Row) => string, ((t: string, g: Gate) => string)?, ((t: string, g: Gate, r?: Row) => number | null)?];

/* the filters' own columns (RADAR_PAGE_SPEC.md section 5): which Feature 07 measure each shows, formatted */
function ownColumns(column: string, F: Facts): Col[] {
  const m = (t: string, k: string) => F.measure(t, k);
  const g2 = (k: string) => (t: string, g: Gate) => m(t, `${k}_${g}`);
  // each column: its head, the printed figure, its up/down class, and its value (the column-head sort reads the value)
  const f5: Col = ['Foreign 5D', t => rpSigned(m(t, 'foreign_net_5d')), t => cl(m(t, 'foreign_net_5d')), t => m(t, 'foreign_net_5d')];
  const days: Col = ['Buy days', t => (m(t, 'buy_days_5d') == null ? '—' : `${m(t, 'buy_days_5d')}/5`), undefined, t => m(t, 'buy_days_5d')];
  const v = (k: string) => (t: string) => m(t, k);
  switch (column) {
    case 'S1': return [f5, ['of buying', t => share(m(t, 'foreign_ratio_5d')), undefined, v('foreign_ratio_5d')], ['vs own 1Y', t => pc(m(t, 'foreign_net_5d_pct252')), undefined, v('foreign_net_5d_pct252')],
                       ['z', t => num(m(t, 'foreign_net_5d_z252'), 2), undefined, v('foreign_net_5d_z252')], days];
    case 'S2': return [f5, ['Ratio now', t => share(m(t, 'foreign_ratio_5d')), undefined, v('foreign_ratio_5d')], ['5 sessions ago', t => share(m(t, 'foreign_ratio_5d_prev')), undefined, v('foreign_ratio_5d_prev')],
                       ['Change', t => pt(m(t, 'foreign_ratio_5d_change')), undefined, v('foreign_ratio_5d_change')], ['Rank', (t, g) => pc(g2('s2_rank')(t, g)), undefined, (t, g) => g2('s2_rank')(t, g)]];
    case 'S3': return [['Net buyers', t => int(m(t, 's3_net_buyers')), undefined, v('s3_net_buyers')], ['Top 3 − even', t => num(m(t, 's3_cr3_excess'), 3), undefined, v('s3_cr3_excess')],
                       ['Group rank', (t, g) => pc(g2('s3_group_rank')(t, g)), undefined, (t, g) => g2('s3_group_rank')(t, g)],
                       ['Intensity', t => (m(t, 's3_intensity') == null ? '—' : share(100 * m(t, 's3_intensity'))), undefined, v('s3_intensity')],
                       ['Rank', (t, g) => pc(g2('s3_intensity_rank')(t, g)), undefined, (t, g) => g2('s3_intensity_rank')(t, g)], f5];
    case 'S6': return [f5, ['Ratio', t => share(m(t, 'foreign_ratio_5d')), undefined, v('foreign_ratio_5d')], ['vs own 1Y', t => pc(m(t, 'foreign_ratio_5d_pct252')), undefined, v('foreign_ratio_5d_pct252')], days];
    case 'S6D': return [['Ratio', t => share(m(t, 'foreign_ratio_5d')), undefined, v('foreign_ratio_5d')], ['Ratio change', t => pt(m(t, 'foreign_ratio_5d_change')), undefined, v('foreign_ratio_5d_change')],
                        ['vs own 1Y', t => pc(m(t, 'foreign_ratio_5d_pct252')), undefined, v('foreign_ratio_5d_pct252')], ['Rank change', t => pt(m(t, 'foreign_ratio_5d_pct252_change')), undefined, v('foreign_ratio_5d_pct252_change')], f5];
    case 'S7': return [['FL34 before', t => num(m(t, 'fl34_5d_prev'), 1), undefined, v('fl34_5d_prev')], ['FL34 now', t => num(m(t, 'fl34_5d'), 1), undefined, v('fl34_5d')],
                       ['Change', t => pt(fl34d(t)), undefined, fl34d],
                       ['Institutional net', t => rpSigned(m(t, 'inst_net_5d')), t => cl(m(t, 'inst_net_5d')), v('inst_net_5d')],
                       ['of buying', t => share(m(t, 'inst_share_5d')), undefined, v('inst_share_5d')]];
    case 'S8': return [['Foreign 1D', t => rpSigned(m(t, 'foreign_net_1d')), t => cl(m(t, 'foreign_net_1d')), v('foreign_net_1d')],
                       ['Robust z', t => num(rz(t), 1), undefined, rz],
                       ['of ADV20', t => share(m(t, 'net_vs_adv20'), 0), undefined, v('net_vs_adv20')], ['vs own', t => pc(m(t, 'net_1d_pct252')), undefined, v('net_1d_pct252')],
                       ['Level', (_t, _g, r) => (r?.status === 'hit' ? (r.strong ? 'Strong' : 'Watch') : '—'), undefined, (_t, _g, r) => (r?.status === 'hit' ? (r.strong ? 2 : 1) : null)]];
    default: return [];
  }
  function fl34d(t: string) { return m(t, 'fl34_5d') == null || m(t, 'fl34_5d_prev') == null ? null : m(t, 'fl34_5d') - m(t, 'fl34_5d_prev') }
  function rz(t: string) { const a = [m(t, 'rz_foreign_ratio_1d'), m(t, 'rz_net_vs_adv20')].filter((x): x is number => x != null); return a.length ? Math.max(...a) : null }
}

interface State {
  uni: string; gate: Gate; lv: number; show: 'all' | 'new' | 'multi'; q: string; variant: string; last: string; date: string;
  detail: { sort: 'own' | 'new'; prev: '3M' | '6M' | '1Y'; q: string; day: number; col: string; view: 'table' | 'cards'; met: 'all' | 'full' | 'part'; sk: SortKey[]; hide: Set<string> };
}

export function start(api: RadarApi, view: HTMLElement, opts: { example?: boolean } = {}) {
  const files = cached(api);
  // EXEC-RADAR-VIEW (user 2026-11-28: "tambahin asset logo ya disini"): the Terminal's issuer logos, the Watchlist's list
  let LOGOS: Record<string, string> = {};
  const FAILED = new Set<string>();   // a logo whose image did not load stays a monogram (no second request)
  const slg = (t: string, size: number) => LOGOS[t] && api.logoSrc && !FAILED.has(t) ? `<img class="slg" src="${esc(api.logoSrc(t, LOGOS[t]))}" alt="" width="${size}" height="${size}" data-t="${esc(t)}">` : mono(t, size);
  document.addEventListener('error', e => { const img = e.target as HTMLImageElement; if (img?.tagName === 'IMG' && img.classList.contains('slg')) { FAILED.add(img.dataset.t || ''); img.outerHTML = mono(img.dataset.t || '?', img.width || 20) } }, true);
  let index: RadarIndex, meta: Meta, days: Days, board: Board, F: Facts, cols: Column[];
  const fileCache = new Map<string, FilterFile>();
  const ST: State = { uni: 'all', gate: 'broad', lv: 1, show: 'all', q: '', variant: '', last: 'S1', date: '',
                      detail: { sort: 'own', prev: '1Y', q: '', day: 0, col: '', view: (() => { try { return localStorage.getItem('edge.radar.view') === 'cards' ? 'cards' : 'table' } catch { return 'table' } })() as 'table' | 'cards', met: 'all', sk: [], hide: new Set<string>() } };
  let toastT = 0;
  const toast = (m: string) => { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(toastT); toastT = window.setTimeout(() => (t.hidden = true), 3200) };

  const get = async <T>(name: string, again = true): Promise<T> => {
    const e = index.files[name];
    try {
      if (!e) throw new RadarError('RADAR_FILE_NOT_PUBLISHED', `The Radar file ${name} is not published.`, 404);
      return await files.file<T>(name, e.sha256);
    } catch (err) {
      // QA 2026-11-14: a newer publication replaced the file (409) or renamed the dates (404): read the index again once
      if (again && err instanceof RadarError && (err.status === 409 || err.status === 404)) {
        index = await files.index();
        return get<T>(name, false);
      }
      throw err;
    }
  };
  const variantOf = (c: Column) => c.variants.find(v => v.id === ST.variant) || c.variants[0];
  const filterOf = (c: Column) => (c.variants.length > 1 ? variantOf(c) : c.variants[0]);
  const keepUni = (t: string) => inUniverse(meta, ST.uni)(t);
  const dateIndex = () => days.dates.indexOf(ST.date);
  const isDefault = () => ST.uni === 'all' && ST.gate === 'broad' && ST.lv === 1 && ST.show === 'all' && !ST.q;
  const hitSets = () => new Map(cols.map(c => [c.id, new Set(lists(board, filterOf(c), ST.lv, ST.gate).hits.map(h => h.t))] as [string, Set<string>]));
  const alsoIn = (c: Column, t: string, sets = hitSets()) => cols.filter(g => g !== c && sets.get(g.id)?.has(t));
  const uniLabel = () => {
    if (ST.uni === 'all') return ['All stocks', 'Universe'];
    const l = meta.lists.find(x => x.key === ST.uni);
    return l ? [l.name || l.code, l.kind === 'INDEX' ? 'Index' : 'Group'] : ['All stocks', 'Universe'];
  };
  const gateCut = (g: Gate) => { const i = dateIndex(), v = i >= 0 ? days.gate[`${g}_cut`][i] : null; return rpS(v) };

  /* ---------- shared UI (R10) ---------- */
  const sparkBars = (a: number[], w: number, h: number) => {
    const m = Math.max(1, ...a), bw = w / Math.max(1, a.length);
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true">${a.map((v, i) => { const hh = Math.max(1.5, v / m * (h - 2)); return `<rect x="${i * bw + .5}" y="${h - hh}" width="${Math.max(.5, bw - 1.5)}" height="${hh}" rx="1" fill="${i === a.length - 1 ? 'var(--text)' : 'var(--gray-300)'}"/>` }).join('')}</svg>`;
  };
  const priceSpark = (t: string) => {
    const a = F.spark(t).filter((x): x is number => x != null);
    if (a.length < 2) return '';
    const lo = Math.min(...a), hi = Math.max(...a), up = a[a.length - 1] >= a[0], W = 46, H = 16, n = a.length - 1;
    return `<svg class="ks" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${t} price, last ${a.length} sessions, ${up ? 'up' : 'down'}"><polyline fill="none" stroke="${up ? 'var(--up)' : 'var(--down)'}" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round" points="${a.map((x, i) => (i / n * (W - 2) + 1).toFixed(1) + ',' + (1 + (hi - x) / ((hi - lo) || 1) * (H - 2)).toFixed(1)).join(' ')}"/></svg>`;
  };
  /* UD659: a filter is shown by its icon, not by its code; the code stays in the icon's tooltip (RADAR_FORMULAS.md names the
     filters by it). `alone`: no name stands beside the icon, so the icon says it */
  const mk = (c: Column, px: number, alone = false) => { const m = mark(c.id, px), n = `${esc(nameOf(c))} (${esc(c.label)})`; return m ? `<span class="fmk" title="${n}"${alone ? ` role="img" aria-label="${esc(nameOf(c))}"` : ''}>${m}</span>` : `<b title="${n}">${esc(c.label)}</b>` };
  const words = (t: string) => esc(inWords(t, cols));
  const nStocks = (n: number) => `${n} stock${n === 1 ? '' : 's'}`;
  const countMark = (n: number) => `<span class="cpill${n ? '' : ' z'}" aria-hidden="true">${nStocks(n)}</span>`;
  const dayTag = (d: number | null, t: string, col: string) => { const at = d ? ` data-run="${d}" data-t="${esc(t)}" data-col="${esc(col)}"` : ''; return d === 1 ? `<span class="tag new"${at}>New</span>` : `<span class="tag"${at}>Day ${d ?? '—'}</span>` };
  const runWords = (d: number | null) => (d === 1 ? ', new today' : d ? `, day ${d}` : '');
  /* UD658 item 1 (the user 2026-12-25, a tooltip on "Day N"): what the tag counts, since when, and what the stock and IHSG did
     since. The board's tags stand in the card's button, so its name says the day as well (runWords) */
  const tip = document.createElement('div'); tip.className = 'ctip runtip'; tip.hidden = true; tip.setAttribute('role', 'tooltip'); document.body.appendChild(tip);
  let tipOf: Element | null = null;
  const hideTip = () => { tip.hidden = true; tipOf = null };
  const runHtml = (el: HTMLElement) => {
    const n = +el.dataset.run!, t = el.dataset.t!, col = cols.find(x => x.id === el.dataset.col); if (!col) return '';
    const r = runFacts(days.dates, days.ihsg, F.spark(t), dateIndex(), n), pc = (k: string, v: number | null) => (v === null ? '' : `<div class="r"><span>${k}</span><b class="${cl(v)}">${sg(v)}</b></div>`);
    return `<span class="d">${esc(t)} in ${esc(nameOf(col))}</span><p>${n === 1 ? 'New: not in this filter on the previous result day.' : `Found ${n} result days in a row, this one included.`}</p>`
      + `${r.from ? `<div class="r"><span>First day</span><b>${dayLabel(r.from)}</b></div>` : ''}${pc('Price since', r.price)}${pc('IHSG since', r.ihsg)}`;
  };
  /* UD659 (the user 2026-12-26: "seperti ini saja untuk tooltip"): the filter's name, what it looks for, and whether it found the stock */
  const foundHtml = (el: HTMLElement) => {
    const col = cols.find(x => x.id === el.dataset.fw), t = el.dataset.t!, n = el.dataset.day; if (!col) return '';
    return `<div class="fw-h">${mk(col, 20)}<b>${esc(nameOf(col))}</b></div><p>${words(filterOf(col).question)}</p><div class="fw-s">${n === undefined ? `Did not find ${esc(t)} on ${dayLabel(ST.date)}`
      : +n > 1 ? `Found ${esc(t)} ${+n} result days in a row` : `Found ${esc(t)} on ${dayLabel(ST.date)}`}</div>`;
  };
  const TIPPED = '[data-run],[data-fw]';
  const showTip = (el: HTMLElement) => {
    const over = el.dataset.fw !== undefined, html = over ? foundHtml(el) : runHtml(el); if (!html) { hideTip(); return }
    tip.classList.toggle('fwtip', over); tip.innerHTML = html; tip.hidden = false; tipOf = el;
    const b = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, up = b.top - h - 8, down = b.bottom + 8;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, b.left + b.width / 2 - w / 2)) + 'px';
    // a box's card stands over it (the button is under it), a tag's under it, each on the other side when there is no room
    tip.style.top = (over ? (up >= 8 ? up : down) : (down + h + 6 > innerHeight ? up : down)) + 'px';
  };
  // the moves too, not only the entry: a scroll puts the tooltip away while the pointer stays on the same tag
  const overTip = (ev: PointerEvent) => { if (ev.pointerType === 'touch') return; const el = (ev.target as Element).closest?.(TIPPED) as HTMLElement | null; if (el === tipOf) return; if (el) showTip(el); else hideTip() };
  addEventListener('pointerover', overTip); addEventListener('pointermove', overTip);
  // a finger: a tap on a box shows its card
  addEventListener('pointerup', ev => { const el = ev.pointerType === 'touch' ? (ev.target as Element).closest?.('[data-fw]') as HTMLElement | null : null; if (el) showTip(el) });
  addEventListener('scroll', hideTip, true); addEventListener('blur', hideTip); addEventListener('pointerdown', hideTip, true); addEventListener('keydown', e => { if (e.key === 'Escape') hideTip() });
  /** UD659: which filters found this stock on the day, each always in its place: lit with its day, or grey.
      To read, not to press (the user 2026-12-26: "tidak usah buat di clickable, ini sifatnya untuk memberikan informasi saja") */
  const foundRow = (c: Column, t: string) => {
    const at = foundBy(board, cols, filterOf, ST.lv, ST.gate, t);
    return `<div class="sec fwr"><div class="fwr-h"><span class="eyebrow2" style="margin:0">Radar filters that found ${esc(t)}</span><span class="fwr-n"><b>${at.filter(x => x.hit).length}</b> of ${at.length}</span></div><div class="fwr-7" role="list" style="grid-template-columns:repeat(${at.length},minmax(0,1fr))">${at.map((x, k) => {
      const g = cols[k], me = g === c, day = !x.hit ? '—' : x.run === 1 ? 'New' : x.run ? `Day ${x.run}` : 'Found';
      return `<div role="listitem" class="fwr-t${x.hit ? ' on' : ''}${me ? ' me' : ''}" data-fw="${esc(g.id)}" data-t="${esc(t)}"${x.hit ? ` data-day="${x.run ?? 1}"` : ''}`
        + ` aria-label="${esc(nameOf(g))}: ${x.hit ? `found${runWords(x.run)}` : 'did not find it'}${me ? ', this page' : ''}">${mark(g.id, 20, !x.hit) || `<b>${esc(g.label)}</b>`}<i>${day}</i></div>` }).join('')}</div></div>`;
  };
  const flagTag = (r: Row) => (r.flag ? `<span class="tag warn" title="${esc(r.flag)}">Outlier</span>` : '');

  function dropdown(btn: HTMLElement, items: any[], onPick: (v: string) => void, opts: { w?: number } = {}) {
    closeMenus();
    const r = btn.getBoundingClientRect(), m = document.createElement('div') as HTMLDivElement & { _btn?: HTMLElement };
    m.className = 'pop menu pf-win'; m.setAttribute('role', 'listbox'); m.setAttribute('aria-label', (btn.getAttribute('aria-label') || btn.textContent || '').split(':')[0].trim());
    m.style.cssText = `position:fixed;left:${Math.max(8, Math.min(r.left, innerWidth - (opts.w || 260) - 12))}px;top:${r.bottom + 6}px;width:${opts.w || 260}px;max-height:${Math.max(160, innerHeight - r.bottom - 24)}px;overflow:auto;z-index:var(--z-pop)`;
    m.innerHTML = items.map(it => it.title ? `<div class="menu-title">${it.title}</div>` : it.note ? `<div class="menu-note">${it.note}</div>`
      : `<button class="menu-item ${it.on ? 'on' : ''}" role="option" aria-selected="${!!it.on}" ${it.disabled ? 'disabled' : ''} data-v="${esc(it.v)}"><span>${it.label}</span>${it.right ? `<span class="mr">${it.right}</span>` : ''}</button>`).join('');
    document.body.appendChild(m); btn.setAttribute('aria-expanded', 'true');
    const os = $$<HTMLButtonElement>('.menu-item:not([disabled])', m);
    (os.find(b => b.classList.contains('on')) || os[0])?.focus();
    m.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('.menu-item') as HTMLButtonElement; if (!b || b.disabled) return; closeMenus(); onPick(b.dataset.v); btn.focus() });
    m.addEventListener('keydown', e => { const i = os.indexOf(document.activeElement as HTMLButtonElement); if (e.key === 'ArrowDown') { e.preventDefault(); os[(i + 1) % os.length].focus() } if (e.key === 'ArrowUp') { e.preventDefault(); os[(i - 1 + os.length) % os.length].focus() } if (e.key === 'Escape') { closeMenus(); btn.focus() } });
    m._btn = btn;
  }
  function closeMenus() { $$<any>('.menu').forEach(m => { m._btn?.setAttribute('aria-expanded', 'false'); m.remove() }) }
  document.addEventListener('mousedown', e => { const t = e.target as HTMLElement; if (!t.closest('.menu') && !t.closest('[aria-haspopup]')) closeMenus() });
  addEventListener('resize', closeMenus);
  // QA 2026-11-14: scrolling a long menu (about 68 stock lists) must not close it; any other scroll does
  addEventListener('scroll', e => { const t = e.target as Element; if (!(t instanceof Element && t.closest('.menu'))) closeMenus() }, true);

  function uniMenu(btn: HTMLElement, after: () => void) {
    const of = (kind: string) => meta.lists.filter(l => l.kind === kind).map(l => ({ v: l.key, label: esc(l.name || l.code), on: l.key === ST.uni }));
    dropdown(btn, [{ v: 'all', label: 'All stocks', on: ST.uni === 'all' }, { title: 'Index' }, ...of('INDEX'), { title: 'Group' }, ...of('KONGLO'),
      { note: words('Narrows the results shown. Ranks across stocks (S2, S3) stay computed on every stock that passes the gate.') }], v => { ST.uni = v; after() }, { w: 270 });
  }
  const uniBtn = (cls = 'btn uni', compact = false) => { const u = uniLabel(); return `<button class="${cls}" data-act="uni" aria-haspopup="listbox" aria-expanded="false" aria-label="Universe: ${esc(u[0])}">${compact ? '' : ic('search')}<span class="uv"><b>${esc(u[0])}</b>${compact ? '' : `<span>${u[1]}</span>`}</span>${ic('chev')}</button>` };
  const seg = (key: string, opts: [string | number, string, string?][], lbl: string, note = '') => `<div class="f g"><span class="lbl plab" id="${key}L">${lbl}</span><div class="seg sm" role="radiogroup" aria-labelledby="${key}L" data-seg="${key}">${opts.map(([v, l, t]) => `<button role="radio" aria-checked="${String((ST as any)[key]) === String(v)}" class="${String((ST as any)[key]) === String(v) ? 'on' : ''}" data-v="${v}"${t ? ` title="${esc(t)}"` : ''}>${l}</button>`).join('')}</div>${note}</div>`;
  const statusPills = () => {
    const behind = !!(days.prices_through && days.broker_through && days.broker_through < days.prices_through);
    return `<span class="pill" title="Daily prices loaded to EDGE"><span class="dot"></span>Prices to ${dayLabel(days.prices_through)}</span><span class="pill ${behind ? 'warn' : ''}" title="Broker data arrives after the price data. Results use the last date both sources have."><span class="dot"></span>Broker data to ${dayLabel(days.broker_through)}</span>`;
  };
  const ABOUT = 'Stocks picked up by the screener library, and which filters found them. Candidates to study, not buy or sell signals.';
  /* on a phone EDGE's bar draws the title, the dates and the day of the results (EXEC-MOBILE-LOOK stage 5) */
  let afterDate: () => void = () => {};
  const tellHead = ownHead({ about: () => ABOUT, pills: () => $$('.head .pill', view),
    acts: () => (ST.date ? [{ id: 'date', label: 'Choose the results', icon: 'date' as const, value: dayLabel(ST.date), options: [...days.boards].reverse().map(d => ({ id: d, label: `${dayLabel(d)} · after close`, on: d === ST.date })) }] : []),
    on: (_, v) => { if (v) pickDate(v).then(afterDate, e => toast((e as Error).message)) } });
  const dateBtn = () => `<button class="btn" data-act="date" aria-haspopup="listbox" aria-expanded="false">${ic('cal')}Results for ${dayLabel(ST.date)}${ic('chev')}</button>`;
  function bindDate(after: () => void) {
    afterDate = after; tellHead();
    const b = $('[data-act=date]');
    if (b) b.onclick = e => dropdown(e.currentTarget as HTMLElement, [...[...days.boards].reverse().map(d => ({ v: d, label: `${dayLabel(d)} · after close`, on: d === ST.date })),
      { note: 'A date has results once prices and broker data for it are both loaded.' }], v => { pickDate(v).then(after, e => toast((e as Error).message)) }, { w: 300 });
  }
  async function pickDate(d: string) {
    if (d === ST.date) return;
    board = await get<Board>(`radar-board-${d}`); ST.date = d; F = stockFacts(meta, board); ST.detail.day = 0;
  }

  /* ---------- board (R10 renderRadar / drawKanban) ---------- */
  function renderRadar() {
    document.title = 'EDGE — Radar';
    view.innerHTML = `<div class="head" data-page-head><div><h1>Radar</h1><p class="muted">${ABOUT}</p></div>
     <div class="actions">${statusPills()}${dateBtn()}</div></div>
    <div class="card bar-t tb"><div class="g uni-g"><span class="plab">Universe</span>${uniBtn()}</div>
     ${seg('gate', [['broad', 'Broad', `Drops the 50% of stocks with the smallest buying over 5 sessions. On ${dayLabel(ST.date, false)}: at least ${gateCut('broad')} over 5 sessions`], ['liquid', 'Liquid', `Drops the 80% of stocks with the smallest buying over 5 sessions. On ${dayLabel(ST.date, false)}: at least ${gateCut('liquid')} over 5 sessions`]], 'Gate', `<span class="gh muted acc-note">≥ ${gateCut(ST.gate)} / 5 days</span>`)}
     ${seg('lv', LEVEL_LABEL.map((l, i) => [i, l] as [number, string]), 'Level')}
     ${seg('show', [['all', 'All hits'], ['new', 'New today'], ['multi', 'In 2+ filters']], 'Show')}
     <span class="sp"></span><label class="srch">${ic('search')}<input id="rq" placeholder="Find a ticker in results" value="${esc(ST.q)}" aria-label="Find a ticker in results"></label></div>
    <div class="kb" id="kb"></div>`;
    drawKanban();
    ($('[data-act=uni]', view) as HTMLElement).onclick = e => uniMenu(e.currentTarget as HTMLElement, renderRadar);
    bindDate(renderRadar);
    $$('[data-seg]', view).forEach(s => (s.onclick = e => { const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement; if (!b) return; (ST as any)[s.dataset.seg] = s.dataset.seg === 'lv' ? +b.dataset.v : b.dataset.v; renderRadar(); ($(`[data-seg=${s.dataset.seg}] .on`) as HTMLElement)?.focus() }));
    const q = $<HTMLInputElement>('#rq', view);
    q.oninput = () => { ST.q = q.value.trim().toLowerCase(); drawKanban() };
    q.onkeydown = e => { if (e.key === 'Escape') { q.value = ''; ST.q = ''; drawKanban() } };
  }
  const resetAll = () => { Object.assign(ST, { uni: 'all', gate: 'broad', lv: 1, show: 'all', q: '' }); renderRadar() };
  phoneFilters({ view, bar: '.bar-t', changed: g => { const k = $('[data-seg]', g)?.dataset.seg; return k === 'gate' ? ST.gate !== 'broad' : k === 'lv' ? ST.lv !== 1 : k === 'show' ? ST.show !== 'all' : ST.uni !== 'all' }, reset: resetAll });
  function drawKanban() {
    const kb = $('#kb'); if (!kb) return;
    let tot = 0;
    const sets = hitSets(), di = dateIndex();
    kb.innerHTML = cols.map(c => {
      const f = filterOf(c);
      // the hits at this level, gate and universe, then the Show choice, then the search: the empty line names the
      // first step that left none (check 3 RB-3)
      const base = lists(board, f, ST.lv, ST.gate, keepUni).hits;
      const shown = base.filter(h => !(ST.show === 'new' && h.run !== 1) && !(ST.show === 'multi' && !alsoIn(c, h.t, sets).length));
      const hs = shown.filter(h => !ST.q || (h.t + ' ' + F.name(h.t)).toLowerCase().includes(ST.q));
      const h = counts(days, f, ST.lv, ST.gate, di, 20), d = h.length > 1 ? h[h.length - 1] - h[h.length - 2] : 0;
      tot += hs.length;
      return `<section class="card kc ${c.id === ST.last ? 'on' : ''}" aria-label="${esc(f.name)}"><button class="kh" data-open="${esc(c.id)}" aria-label="Open ${esc(f.name)}, ${nStocks(hs.length)}"><div style="display:flex;align-items:center;gap:var(--s-3)">${mk(c, 22)}<span class="grow" style="flex:1"></span>${countMark(hs.length)}</div><small>${esc(f.name)}${c.variants.length > 1 ? ` · ${esc(f.variant)}` : ''}</small>
       <div style="display:flex;align-items:center;justify-content:space-between;margin-top:var(--s-3)">${ST.uni === 'all' ? sparkBars(h, 70, 18) : `<span title="Stocks found per day over all stocks: open the filter for ${esc(uniLabel()[0])} alone">${sparkBars(h, 70, 18)}</span>`}<span class="${isDefault() ? cl(d) : ''}" style="font-size:var(--fs-xs)">${f.own_levels && ST.lv !== 1 ? '<span class="muted" title="This filter has its own levels: Strong and Watch">own levels</span>' : isDefault() ? `${sign(d)}${Math.abs(d)} vs yday` : '<span class="muted">filtered</span>'}</span></div></button>
      <div class="kl">${pairs(hs.map(hr => {
        const o = alsoIn(c, hr.t, sets), lvl = f.own_levels && !hr.strong ? '<span class="tag" title="Large and unusual, below the top 5% of its own history">Watch</span>' : '';
        // option 10 (the user 2026-11-29): logo, the ticker over its change, the price line in the middle, the tags stacked
        // at the right; two cards to a column (pairs)
        return `<button class="ki" data-open="${esc(c.id)}" data-stock="${esc(hr.t)}" aria-label="${esc(hr.t)}, ${sg(F.chg(hr.t))}${runWords(hr.run)}">${slg(hr.t, 20)}<span class="kn"><b>${esc(hr.t)}</b><span class="${cl(F.chg(hr.t))}">${sg(F.chg(hr.t))}</span></span><span class="ksp" title="Price, last 20 sessions">${priceSpark(hr.t)}</span><span class="tg">${dayTag(hr.run, hr.t, c.id)}${lvl}${o.length ? `<span class="tag" title="Also in ${esc(o.map(nameOf).join(', '))}">+${o.length}</span>` : ''}${flagTag(hr)}</span></button>`;
      })) || `<p class="empty-col">${emptyCol(base.length, shown.length)}</p>`}</div></section>`;
    }).join('');
    if (!tot) kb.insertAdjacentHTML('beforeend', `<div class="kb-empty card"><b>No stocks match these settings.</b><span class="muted">${emptyHint()}</span><button class="btn sm" id="rst">Reset settings</button></div>`);
    const r = $('#rst'); if (r) r.onclick = resetAll;
    // EXEC-RADAR-VIEW R-V1 (UD86 "1A"): a filter is a row, its stock cards scroll sideways; a fade marks the side with more
    $$('.kl', kb).forEach(l => {
      sideCue(l); keepFocusClear(l);
      // the scrollbar shows once the pointer has rested on the row 2 s (the user 2026-11-28; radar.css .kl.sb)
      let t = 0; l.addEventListener('mouseenter', () => { clearTimeout(t); t = window.setTimeout(() => l.classList.add('sb'), SCROLLBAR_DELAY_MS) });
      l.addEventListener('mouseleave', () => { clearTimeout(t); l.classList.toggle('sb', false) });
    });
    fitRows(kb); if (!kb.dataset.fit) { kb.dataset.fit = '1'; new ResizeObserver(() => fitRows(kb)).observe(kb) }
    $$('[data-open]', kb).forEach(b => (b.onclick = () => go(`#/filter/${b.dataset.open}${b.dataset.stock ? '?s=' + b.dataset.stock : ''}`)));
  }
  const emptyCol = (base: number, shown: number) => !base
    ? `None ${ST.uni !== 'all' ? `in ${esc(uniLabel()[0])} ` : ''}pass at the ${LEVEL_LABEL[ST.lv]} level${ST.gate === 'liquid' ? ' with the Liquid gate' : ''}.`
    : !shown ? (ST.show === 'new' ? 'None new on this date.' : 'None also in another filter.') : 'No match for this search.';
  /** the board's empty box: what to change, only the settings that narrow the board now */
  const emptyHint = () => {
    if (ST.q) return `No ticker or name in the results contains “${esc(ST.q)}”. Clear the search or reset the settings.`;
    const w = [ST.uni !== 'all' && 'All stocks', ST.show !== 'all' && 'All hits', ST.gate !== 'broad' && 'the Broad gate', ST.lv > 0 && 'the Loose level'].filter(Boolean) as string[];
    return w.length ? `Try ${w.length > 1 ? w.slice(0, -1).join(', ') + ' or ' + w[w.length - 1] : w[0]}.` : 'No filter found a stock on this date. Pick another date.';
  };

  /* ---------- filter detail (R10 renderDetail) ---------- */
  function renderDetail(colId: string, stock: string | null) {
    // check 3 RD-4, RD-9: the control the keyboard was on and the page's scroll position survive the redraw
    const fk = focusKey(document.activeElement as HTMLElement | null), top = view.scrollTop;
    drawDetail(colId, stock);
    if (view.scrollTop !== top && ST.detail.col === colId) view.scrollTop = top;
    // a control the redraw removed (Clear sort, once the sort is gone) hands the keyboard to the column heads or the cards
    if (fk) ((view.querySelector(fk) || (fk.startsWith('.mss') ? view.querySelector('#tb th[data-k], #cg .rc') : null)) as HTMLElement | null)?.focus({ preventScroll: true });
  }
  function drawDetail(colId: string, stock: string | null) {
    const c = cols.find(x => x.id === colId);
    if (!c) return renderMissing(`Filter ${esc(colId)}`);
    if (ST.detail.col !== colId) { ST.detail.day = 0; ST.detail.q = ''; ST.detail.col = colId; ST.detail.sk = []; ST.detail.met = 'all' }
    ST.last = colId;
    const f = filterOf(c);
    document.title = `EDGE — Radar · ${nameOf(c)}`;
    const C = conditions(meta, f, ST.lv), own = ownColumns(c.id, F);
    const qn = ST.detail.q.trim().toLowerCase(), keep = (r: Row) => !qn || (r.t + ' ' + F.name(r.t)).toLowerCase().includes(qn);
    const L = lists(board, f, ST.lv, ST.gate, keepUni);
    const allHits = L.hits.filter(keep), allNear = L.near.filter(keep);
    // the Met switch (check 3 RD-5): every candidate, the stocks that meet every condition, or those that meet only some;
    // read from each stock's conditions, so a filter whose hits need not meet all (S8's levels) is counted right too
    const full = (r: Row) => metBits(r.met, C.length).every(Boolean);
    const metOk = (r: Row) => ST.detail.met === 'all' || (ST.detail.met === 'full') === full(r);
    if (stock && ST.detail.met !== 'all') { const want = [...allHits, ...allNear].find(r => r.t === stock); if (want && !metOk(want)) ST.detail.met = 'all' }
    const nFull = [...allHits, ...allNear].filter(full).length, nAll = allHits.length + allNear.length;
    const rows = allHits.filter(metOk), nr = allNear.filter(metOk);
    if (ST.detail.sort === 'new') rows.sort((a, b) => (a.run ?? 0) - (b.run ?? 0) || (b.sort ?? -Infinity) - (a.sort ?? -Infinity));
    // the column heads' sort (UI_TABLES_LAYOUT.md T9, multiple: shared/table-sort.ts): the hits and the near misses each
    // in that order; a blank figure stands last in both directions
    const SK = ST.detail.sk, TXT: Record<string, 1> = { stock: 1 };
    const LABS: Record<string, string> = { stock: 'Stock', cond: 'Conditions', d1: '1D', run: 'In radar', also: 'Also in' };
    own.forEach((oc, i) => (LABS['o' + i] = oc[0]));
    const sets0 = hitSets();
    const val = (r: Row, k: string): any => k === 'stock' ? r.t : k === 'cond' ? metBits(r.met, C.length).filter(Boolean).length : k === 'd1' ? F.chg(r.t)
      : k === 'run' ? (r.status === 'near' ? null : r.run ?? null) : k === 'also' ? alsoIn(c, r.t, sets0).length : own[+k.slice(1)][3]?.(r.t, ST.gate, r) ?? null;
    if (SK.length) {
      // two keys or more add their ranks (orderRows, UD250)
      const cmpKey = (p: Row, q: Row, { k, dir }: SortKey) => { const a = val(p, k), b = val(q, k); if (a == null && b == null) return 0; if (a == null) return 1; if (b == null) return -1; return (TXT[k] ? String(a).localeCompare(String(b)) : a - b) * dir };
      rows.splice(0, rows.length, ...orderRows(rows, SK, cmpKey)); nr.splice(0, nr.length, ...orderRows(nr, SK, cmpKey));
    }
    const sth = (k: string, cls = '') => { const mk = sortMark(SK, k), on = !!mk;
      return `<th class="${cls}${on ? ' on' : ''}" data-k="${k}" role="button" tabindex="0" title="${esc(SORT_TIP)}" aria-sort="${on ? (mk.includes('▲') ? 'ascending' : 'descending') : 'none'}">${esc(LABS[k])}${on ? `<span class="sk">${mk}</span>` : ''}</th>` };
    // T9 as the Leaderboard's tables: "Ranked by 1D ↓ + Ratio ↓ · Clear sort" with two keys or more, "Clear sort" alone with one
    const named = sortNote(SK, k => LABS[k] || k);
    const sortLine = SK.length ? `<span class="mss">${named ? esc(named) + ' · ' : ''}<button class="rsr hit" type="button">Clear sort</button></span>` : '';
    const NEAR_LINE = f.own_levels ? 'Near misses · below its Watch level' : 'Near misses · all but one condition met';
    const emptyDetail = (qn: string, n: number) => qn ? `No candidate matches “${esc(ST.detail.q.trim())}”.` : n ? (ST.detail.met === 'full' ? 'No candidate meets every condition. Pick All or Partly met.' : 'Every candidate meets every condition. Pick All or Fully met.') : `No stock passes at the ${LEVEL_LABEL[ST.lv]} level with this gate and universe.`;
    const sel = rows.find(r => r.t === stock) || nr.find(r => r.t === stock) || rows[0] || nr[0];
    const sets = hitSets();
    view.innerHTML = `<div class="head"><div><p class="crumb"><button class="lk" data-go="#/radar">${ic('chevl')}Radar</button></p><h1 style="display:flex;align-items:center;gap:var(--s-5)">${mk(c, 24)}${esc(f.name)}</h1><p class="muted">${words(f.question)}</p></div>
     <div class="actions"><span class="hds" data-page-head>${statusPills()}${dateBtn()}</span><button class="btn" data-act="follow">${ic('saved')}Follow</button></div></div>
    <div class="note-read card">${ic('info')}<span><b>How to read it.</b> ${words(f.warning)} ${f.own_levels ? 'This filter uses its own levels, so the Level switch does not change it.' : ''}</span></div>
    <div class="top3"><div class="card"><div class="card-h chart-h"><h3>Stocks found per day</h3><span class="grow"></span><span class="hint">Last ${days.dates.length} sessions · select a bar to see that day</span></div><div class="hlg" id="h60lg">${histLegend()}</div><div class="hist" id="h60"></div></div>
     <div class="card tdy" id="tdy"></div></div>
    <div class="dg"><div class="card ct"><div class="ct-head"><div class="card-h"><h3>Candidates</h3><span class="hint">${qn ? `${allHits.length} of ${nStocks(L.hits.length)}` : nStocks(allHits.length)}${f.own_levels ? '' : ` meet${qn || allHits.length !== 1 ? '' : 's'} all ${C.length}`}${allNear.length ? ` · ${allNear.length} near miss${allNear.length > 1 ? 'es' : ''}` : ''} · ${LEVEL_LABEL[ST.lv]} · ${ST.gate === 'broad' ? 'Broad' : 'Liquid'} gate</span>${sortLine}</div>
      <div class="ct-r">${c.variants.length > 1 ? `<div class="sortg"><span class="lbl" id="dmL">Change in</span><div class="seg sm" role="radiogroup" aria-labelledby="dmL" data-dseg="variant">${c.variants.map(v => `<button role="radio" aria-checked="${v.id === f.id}" class="${v.id === f.id ? 'on' : ''}" data-v="${v.id}">${esc(v.variant)}</button>`).join('')}</div></div>` : ''}
       <div class="sortg"><span class="lbl" id="mtL">Met</span><div class="seg sm" role="group" aria-labelledby="mtL" data-dmet>${([['all', 'All', nAll], ['full', 'Fully met', nFull], ['part', 'Partly met', nAll - nFull]] as const).map(([v, l, n]) => `<button type="button" data-v="${v}" class="${ST.detail.met === v ? 'on' : ''}" aria-pressed="${ST.detail.met === v}" title="${v === 'full' ? `Meet every condition (all ${C.length})` : v === 'part' ? 'Meet some of the conditions, not all' : 'Every candidate'}">${l} <span class="mn">${n}</span></button>`).join('')}</div></div>
       <div class="seg sm vsw" role="group" aria-label="View" data-dview>${(['table', 'cards'] as const).map(v => `<button type="button" data-v="${v}" class="${ST.detail.view === v ? 'on' : ''}" aria-pressed="${ST.detail.view === v}">${ic(v === 'table' ? 'table' : 'grid')}${v === 'table' ? 'Table' : 'Cards'}</button>`).join('')}</div>
       <label class="srch">${ic('search')}<input id="cq" placeholder="Find a ticker or name" value="${esc(ST.detail.q)}" aria-label="Find a candidate" autocomplete="off"></label>${uniBtn('btn sm uni', true)}
       <div class="sortg"><span class="lbl" id="soL">Sort</span><div class="seg sm" role="radiogroup" aria-labelledby="soL" data-dseg="sort">${[['own', 'By ' + f.sort_label], ['new', 'New first']].map(([v, l]) => `<button role="radio" aria-checked="${ST.detail.sort === v}" class="${ST.detail.sort === v ? 'on' : ''}" data-v="${v}">${esc(l)}</button>`).join('')}</div></div></div></div>
      <div class="conds">${C.map(r => `<span><i>${esc(r.cond)}</i>${esc(r.label)}</span>`).join('')}</div>
      ${ST.detail.view === 'cards' ? '<div class="rcg" id="cg"></div>' : '<div class="tbl-wrap"><table class="tbl" id="tb"></table></div>'}</div>
     <div class="card pv" id="pv" aria-live="polite"></div></div>`;
    const dots = (r: Row) => { const m = metBits(r.met, C.length); return `<span class="dots" aria-label="${m.filter(Boolean).length} of ${m.length} conditions met">${m.map((x, k) => `<i class="${x ? '' : 'off'}" title="${esc(C[k]?.label)}: ${x ? 'met' : 'not met'}">${COND_KEYS[k]}</i>`).join('')}</span>` };
    const also = (t: string) => alsoIn(c, t, sets).map(g => mk(g, 16, true)).join('') || '<span class="muted">—</span>';
    const row = (r: Row, nm = false) => `<tr tabindex="0" data-s="${esc(r.t)}" class="${r === sel ? 'on' : ''} ${nm ? 'nm' : ''}" aria-selected="${r === sel}"><td class="l tk"><span class="tkr">${slg(r.t, 28)}<span class="tkt"><b>${esc(r.t)}</b><small>${esc(F.name(r.t))}</small></span></span></td><td>${dots(r)}</td><td class="${nm ? '' : cl(F.chg(r.t))}">${sg(F.chg(r.t))}</td>
      ${own.map(oc => `<td class="${oc[2] && !nm ? oc[2](r.t, ST.gate) : ''}">${oc[1](r.t, ST.gate, r)}</td>`).join('')}<td class="l">${nm ? '<span class="tag">Near miss</span>' : dayTag(r.run, r.t, c.id)}${flagTag(r)}</td><td class="l">${also(r.t)}</td></tr>`;
    const line = (t: string) => { const a = F.spark(t).filter((x): x is number => x != null); if (a.length < 2) return '<div class="nospark">No price line</div>'; const lo = Math.min(...a), hi = Math.max(...a), w = 300, h = 40;
      return `<svg class="rsp" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="${a[a.length - 1] >= a[0] ? 'var(--up)' : 'var(--down)'}" stroke-width="1.5" vector-effect="non-scaling-stroke" points="${a.map((v, i) => (i / (a.length - 1) * w).toFixed(1) + ',' + (2 + (hi - v) / (hi - lo || 1) * (h - 4)).toFixed(1)).join(' ')}"/></svg>` };
    const card = (r: Row, nm = false) => `<div class="card rc${r === sel ? ' on' : ''}${nm ? ' nm' : ''}" tabindex="0" role="button" data-s="${esc(r.t)}" aria-pressed="${r === sel}"><div class="hd">${slg(r.t, 32)}<div class="id"><b class="symb">${esc(r.t)}</b><span class="nm">${esc(F.name(r.t))}</span></div>${nm ? '<span class="tag">Near miss</span>' : (f.own_levels ? `<span class="tag" title="${r.strong ? 'Large and unusual, in the top 5% of its own history' : 'Large and unusual, below the top 5% of its own history'}">${r.strong ? 'Strong' : 'Watch'}</span>` : '') + dayTag(r.run, r.t, c.id)}</div>
      <div class="px"><b>${px(F.close(r.t))}</b><span class="chg ${cl(F.chg(r.t))}">${sg(F.chg(r.t))}</span><span class="cd">${dots(r)}</span></div>${line(r.t)}
      <div class="chips">${own.slice(0, 4).map(oc => `<span class="chip"><span>${esc(oc[0])}</span><b class="${oc[2] && !nm ? oc[2](r.t, ST.gate) : ''}">${oc[1](r.t, ST.gate, r)}</b></span>`).join('')}</div>
      <div class="ft">${flagTag(r)}<span class="grow"></span>${alsoIn(c, r.t, sets).length ? `<span class="muted al">Also in</span>${also(r.t)}` : ''}</div></div>`;
    if (ST.detail.view === 'cards') {
      $('#cg').innerHTML = (rows.map(r => card(r)).join('') || (nr.length ? '' : `<div class="card empty">${emptyDetail(qn, nAll)}</div>`))
        + (nr.length ? `<div class="rcsep">${NEAR_LINE}</div>` + nr.map(r => card(r, true)).join('') : '');
      $$('#cg .rc').forEach(el => { const pick = () => { history.replaceState(null, '', `#/filter/${encodeURIComponent(colId)}?s=${encodeURIComponent(el.dataset.s)}`); renderDetail(colId, el.dataset.s) }; el.onclick = pick; el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() } } });
    } else
    $('#tb').innerHTML = `<thead><tr>${sth('stock', 'l')}${sth('cond')}${sth('d1')}${own.map((_oc, i) => sth('o' + i)).join('')}${sth('run', 'l')}${sth('also', 'l')}</tr></thead><tbody>` +
      (rows.map(r => row(r)).join('') || (nr.length ? '' : `<tr><td colspan="${own.length + 5}" class="l muted" style="height:80px;text-align:center">${emptyDetail(qn, nAll)}</td></tr>`)) +
      (nr.length ? `<tr class="sep"><td colspan="${own.length + 5}" class="l">${NEAR_LINE}</td></tr>` + nr.map(r => row(r, true)).join('') : '') + '</tbody>';
    // the column heads: a copy hangs under the sticky Candidates head once the table's own heads scrolled under it
    { const ch = $('.ct-head', view) as HTMLElement | null, ct = $('.ct', view) as HTMLElement | null;
      if (ch && ct) { const set = () => ct.style.setProperty('--cth', ch.offsetHeight + 'px'); fitCtHead(ch); set();
        let cw = ch.clientWidth; new ResizeObserver(() => { if (ch.clientWidth !== cw) { cw = ch.clientWidth; fitCtHead(ch) } set() }).observe(ch);
        /* EXEC-TERMINAL-REFINE R11 (the user 2026-12-15: "kasih a bit padding ... Ketika scroll header tablenya sudah sampai
           bawah"): stuck, the head keeps the page's top padding above it, level with the preview card beside it (both stick at
           top 0 of the padded page box); the room above it is painted the page's colour (radar.css .ct-head.stuck::before),
           so no row shows there, and the head is drawn as the card's top (its border and rounded corners) */
        ch.style.top = ''; ch.style.setProperty('--ct-room', (parseFloat(getComputedStyle(view).paddingTop) || 0) + 'px');
        const tb = $('#tb', view) as HTMLTableElement | null, wrap = tb?.parentElement as HTMLElement | undefined;
        const cd = $('.conds', view) as HTMLElement | null; if (cd && cd.parentElement !== ch) ch.appendChild(cd);   // the same head stuck or not
        let box = ch.querySelector('.sth') as HTMLElement | null;
        if (tb && wrap) {
          if (!box) { box = document.createElement('div'); box.className = 'sth'; box.setAttribute('aria-hidden', 'true'); ch.appendChild(box) }
          const fill = () => { const ths = [...tb.querySelectorAll('thead th')] as HTMLElement[], cb = ch.getBoundingClientRect(), wb = wrap.getBoundingClientRect();
            box!.style.left = (wb.left - cb.left) + 'px'; box!.style.width = wb.width + 'px';
            // UD488 A: its two cue bands (radar.css .sth-fl, .sth-fr) stick at its edges while it scrolls with the table
            box!.innerHTML = `<i class="sth-fl"></i><table class="tbl" style="width:${Math.max(tb.offsetWidth, wrap.clientWidth)}px;table-layout:fixed"><colgroup>${ths.map(x => `<col style="width:${x.getBoundingClientRect().width}px">`).join('')}</colgroup><thead>${tb.tHead ? tb.tHead.innerHTML : ''}</thead></table><i class="sth-fr"></i>`;
            box!.scrollLeft = wrap.scrollLeft; $$('th[data-k]', box!).forEach(x => x.setAttribute('tabindex', '-1')); wireSort(box!) };
          fill(); new ResizeObserver(fill).observe(wrap);
          wrap.addEventListener('scroll', () => { box!.scrollLeft = wrap.scrollLeft }, { passive: true });
          // UD488 A (ERRORS M981): the table and its copied heads fade at the side where more columns are
          sideCue(wrap, () => [box]);
        } else if (box) box.innerHTML = '';
        const th = tb?.querySelector('thead th') as HTMLElement | null, first = (th || $('#cg', view)) as HTMLElement | null;
        ch.classList.toggle('nosth', !tb);   // Cards: no copied column heads; the head's own bottom border is its edge (RD-12)
        /* the copy shows only while the head is stuck (display:none before): a scroll of the table set while it was hidden did
           not reach it, so it takes the table's place again when it shows (ERRORS M967: the heads 136 px off their columns
           after a sideways scroll, then a scroll down; found building UD488 A) */
        const mark = () => { const was = ch.classList.contains('stuck');
          ch.classList.toggle('stuck', !!first && first.getBoundingClientRect().top < ch.getBoundingClientRect().bottom - 1);
          if (!was && ch.classList.contains('stuck') && box && wrap && tb) box.scrollLeft = wrap.scrollLeft };
        view.addEventListener('scroll', mark, { passive: true }); mark() } }
    function wireSort(root: HTMLElement) { $$('th[data-k]', root).forEach(x => { const go = () => { const k = x.dataset.k as string; ST.detail.sk = sortClick(ST.detail.sk, k, !!TXT[k]); renderDetail(colId, sel?.t || null) }; x.onclick = e => { e.stopPropagation(); go() }; x.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } } }) }
    const tbE = $('#tb', view) as HTMLElement | null; if (tbE) wireSort(tbE);
    $$('.mss .rsr', view).forEach(b => (b.onclick = () => { ST.detail.sk = []; renderDetail(colId, sel?.t || null) }));
    $$('[data-dmet] button', view).forEach(b => (b.onclick = () => { const v = b.dataset.v as 'all' | 'full' | 'part'; if (v === ST.detail.met) return; ST.detail.met = v; renderDetail(colId, null) }));
    $$('[data-dview] button', view).forEach(b => (b.onclick = () => { const v = b.dataset.v as 'table' | 'cards'; if (v === ST.detail.view) return; ST.detail.view = v; try { localStorage.setItem('edge.radar.view', v) } catch { /* storage off */ } renderDetail(colId, sel?.t || null) }));
    $$('#tb tr[data-s]').forEach(tr => {
      const pick = () => { history.replaceState(null, '', `#/filter/${encodeURIComponent(colId)}?s=${encodeURIComponent(tr.dataset.s)}`); renderDetail(colId, tr.dataset.s); ($(`#tb tr[data-s="${tr.dataset.s}"]`) as HTMLElement)?.focus() };
      tr.onclick = pick;
      tr.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() } if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); let n = (e.key === 'ArrowDown' ? tr.nextElementSibling : tr.previousElementSibling) as HTMLElement; while (n && !n.dataset.s) n = (e.key === 'ArrowDown' ? n.nextElementSibling : n.previousElementSibling) as HTMLElement; n?.focus() } };
    });
    drawToday(c, f, L, sets);
    wireLegend($('#h60lg'), (k, on) => { if (on) ST.detail.hide.delete(k); else ST.detail.hide.add(k); drawHist(c, f, true) });
    drawHist(c, f);
    void withFile(f, file => { if (ST.detail.col === colId) { if (ST.uni !== 'all') drawHist(c, f, true); drawDay(c, f, file); preview(c, f, sel, file) } });
    preview(c, f, sel, fileCache.get(f.id) || null);
    ($('[data-act=follow]') as HTMLElement).onclick = () => toast('Coming soon');
    ($('[data-go]') as HTMLElement).onclick = () => go('#/radar');
    bindDate(() => renderDetail(colId, sel?.t || null));
    const cq = $<HTMLInputElement>('#cq');
    cq.oninput = () => { const p = cq.selectionStart; ST.detail.q = cq.value; renderDetail(colId, sel?.t || null); const n = $<HTMLInputElement>('#cq'); n.focus(); n.setSelectionRange(p, p) };
    ($('[data-act=uni]') as HTMLElement).onclick = e => uniMenu(e.currentTarget as HTMLElement, () => renderDetail(colId, stock));
    $$('[data-dseg]', view).forEach(s => (s.onclick = e => { const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement; if (!b) return; if (s.dataset.dseg === 'variant') ST.variant = b.dataset.v; else { ST.detail.sort = b.dataset.v as any; ST.detail.sk = [] } renderDetail(colId, sel?.t || null); ($(`[data-dseg=${s.dataset.dseg}] .on`) as HTMLElement)?.focus() }));
  }

  async function withFile(f: FilterMeta, then: (file: FilterFile) => void) {
    if (fileCache.has(f.id)) return then(fileCache.get(f.id));
    try {
      const file = await get<FilterFile>(`radar-f-${f.id.toLowerCase()}`);
      fileCache.set(f.id, file); then(file);
    } catch (e) {
      const m = `<span class="muted">${esc((e as Error).message)}</span>`;
      const p = $('#dayp'); if (p) p.innerHTML = m;
      const pv = $('#pv .sec p.muted'); if (pv) pv.outerHTML = `<p>${m}</p>`;
    }
  }

  /* the "Stocks found per day" chart: the hits per day (bars, right axis) and IHSG (line, left axis). Its legend above
     it hides or shows a series (decision 10, shared/legend.ts); the hover is C1 (dashed crosshair, axis chips, the .ctip
     read-out); a click on a day selects it (its bar in ink, the day's members below), a click on it again or Esc gives the
     result date back (C6) */
  const HIST_SERIES = [{ key: 'n', label: 'Stocks found (right)', color: 'var(--gray-300)' }, { key: 'ihsg', label: 'IHSG (left)', color: 'var(--ihsg)' }];
  const histLegend = () => legendHtml(HIST_SERIES.map(x => ({ ...x, on: !ST.detail.hide.has(x.key) })), 'Chart series');
  function drawHist(c: Column, f: FilterMeta, noDay = false) {
    const el = $('#h60'); if (!el) return;
    const showN = !ST.detail.hide.has('n'), showI = !ST.detail.hide.has('ihsg');
    // within a universe the days come from the filter's own file; until it is read, the days show no bars (ERRORS M1105)
    const N = days.dates.length, own = ST.uni === 'all' ? null : fileCache.get(f.id), H60 = ST.uni === 'all' ? counts(days, f, ST.lv, ST.gate, N - 1, N) : own ? countsIn(own, f, ST.lv, ST.gate, days.dates, keepUni) : days.dates.map(() => 0), IH = days.ihsg.map(v => v ?? NaN);
    const cs = getComputedStyle(el), W = Math.round(el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) || 600,
      H = Math.max(112, Math.round(el.clientHeight - parseFloat(cs.paddingBottom))), m = Math.max(1, ...H60), PL = 46, PR = 28, bw = (W - PL - PR) / Math.max(1, N);
    const selI = dateIndex() - ST.detail.day, valid = IH.filter(v => !isNaN(v)),
      lo = (valid.length ? Math.min(...valid) : 0) - 40, hi = (valid.length ? Math.max(...valid) : 1) + 40, yI = (v: number) => 6 + (1 - (v - lo) / (hi - lo)) * (H - 24);
    const BASE = H - 18;
    let s = `<line x1="${PL}" x2="${W - PR}" y1="${BASE}" y2="${BASE}" stroke="var(--border)"/>`;
    const most = Math.max(2, Math.floor((H - 26) / 22)), step = Math.max(1, niceStep(m, most));   // QA: no overlapping labels
    if (showN) for (let v = 0; v <= m; v += step) s += `<text x="${W - PR + 6}" y="${H - 14 - v / m * (H - 26)}" font-size="10.5" fill="var(--text-3)" data-ax="yr">${v}</text>`;
    if (showI && valid.length) { const ist = niceStep(Math.max(...valid) - Math.min(...valid), most); for (let t = Math.ceil(Math.min(...valid) / ist) * ist; t <= Math.max(...valid); t += ist) s += `<text x="${PL - 6}" y="${yI(t) + 3.5}" text-anchor="end" font-size="10.5" fill="var(--text-3)" data-ax="yl">${int(t)}</text>` }
    if (showN) H60.forEach((v, i) => { const h = v / m * (H - 26); s += `<rect x="${PL + i * bw + (bw > 3 ? 1 : 0)}" y="${BASE - h}" width="${Math.max(1, bw - (bw > 3 ? 2 : .5))}" height="${h}" rx="${bw > 3 ? 1 : 0}" fill="${i === selI ? 'var(--text)' : i === dateIndex() ? 'var(--gray-500)' : 'var(--gray-300)'}"${i > dateIndex() ? ' fill-opacity=".45"' : ''}/>` });
    const pts = IH.map((v, i) => (isNaN(v) ? null : `${(PL + (i + .5) * bw).toFixed(1)},${yI(v).toFixed(1)}`)).filter(Boolean).join(' ');
    if (showI && pts) s += `<polyline fill="none" stroke="var(--ihsg)" stroke-width="1.5" stroke-linejoin="round" points="${pts}"/>`;
    // a day after the result date is drawn and not to be picked: the page's figures end on that date
    H60.forEach((_v, i) => { if (i <= dateIndex()) s += `<rect class="hb${i === selI ? ' on' : ''}" data-i="${i}" x="${PL + i * bw}" y="0" width="${bw}" height="${BASE}" fill="transparent"/>` });
    let lx = -99;
    days.dates.forEach((dd, i) => { if (i === 0 || monthOf(dd) !== monthOf(days.dates[i - 1])) { const x = PL + i * bw; if (x - lx > 36) { s += `<text x="${x}" y="${H - 2}" font-size="10.5" fill="var(--text-3)" data-ax="x">${monthOf(dd)}</text>`; lx = x } } });
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Stocks found per day and IHSG. Use left and right arrows to change day, Escape to go back to the result date.">${s}</svg><div class="ctip" hidden></div>`;
    el.tabIndex = 0;
    const back = (i: number) => { ST.detail.day = Math.max(0, Math.min(dateIndex(), dateIndex() - i)) };
    // C6: a click selects the day; a click on the selected day (other than the result date) gives the result date back
    $$('.hb', el).forEach(r => (r.onclick = () => { const i = +r.dataset.i; if (i === selI && ST.detail.day) ST.detail.day = 0; else back(i); drawHist(c, f) }));
    el.onkeydown = e => {
      if (e.key === 'ArrowLeft' && ST.detail.day < dateIndex()) { e.preventDefault(); ST.detail.day++; drawHist(c, f); el.focus() }
      if (e.key === 'ArrowRight' && ST.detail.day > 0) { e.preventDefault(); ST.detail.day--; drawHist(c, f); el.focus() }
      if (e.key === 'Escape' && ST.detail.day) { e.preventDefault(); ST.detail.day = 0; drawHist(c, f); el.focus() }
    };
    // C1: the crosshair at the day under the pointer (within 12 px of the IHSG line it reads the line), the axes' chips and
    // the read-out of the day
    const svg = $<SVGSVGElement>('svg', el), tip = $('.ctip', el), ax = axHover(svg, [PL, W - PR]), left = parseFloat(cs.paddingLeft) || 0;
    const hover = (mx: number, my: number) => {
      if (mx < PL || mx > W - PR || my < 0 || my > BASE) { ax.hide(); tip.hidden = true; return }
      const i = Math.max(0, Math.min(N - 1, Math.floor((mx - PL) / bw))), cx = PL + (i + .5) * bw;
      if (showI && !isNaN(IH[i]) && Math.abs(yI(IH[i]) - my) <= 12) my = yI(IH[i]);
      const chips: Chip[] = [{ ax: 'x', x: cx, y: H - 2, a: 'middle', t: dayLabel(days.dates[i], false) }];
      if (showI && valid.length) chips.push({ ax: 'yl', x: PL - 6, y: my + 3.5, a: 'end', t: int(lo + (1 - (my - 6) / (H - 24)) * (hi - lo)) });
      if (showN) chips.push({ ax: 'yr', x: W - PR + 6, y: my + 3.5, a: 'start', t: num(Math.max(0, (BASE - my) / (H - 26) * m), m < 10 ? 1 : 0) });
      ax.show({ lines: [[cx, 0, cx, BASE], [PL, my, W - PR, my]], chips });
      tip.innerHTML = `<span class="d">${dayLabel(days.dates[i])}${i === dateIndex() ? ' · result date' : ''}</span>`
        + (showN ? `<div class="r"><i style="background:${i === selI ? 'var(--text)' : 'var(--gray-500)'}"></i><span>Stocks found</span><b>${int(H60[i])}</b></div>` : '')
        + (showI ? `<div class="r"><i style="background:var(--ihsg)"></i><span>IHSG</span><b>${num(isNaN(IH[i]) ? null : IH[i], 2)}</b></div>` : '');
      tip.hidden = false;
      const tw = tip.offsetWidth;
      tip.style.left = left + (cx > (PL + W - PR) / 2 ? Math.max(PL, cx - tw - 10) : Math.min(W - PR - tw, cx + 10)) + 'px';
      tip.style.top = '4px';
    };
    const at = (e: PointerEvent) => { const r = svg.getBoundingClientRect(); hover(e.clientX - r.left, e.clientY - r.top) };
    svg.onpointermove = at; svg.onpointerdown = at;
    svg.onpointerleave = e => { if (e.pointerType === 'mouse') { ax.hide(); tip.hidden = true } };
    const anyEl = el as any;
    // the chart follows its box in both directions: the box grows taller once the filter's file has filled the Today card
    // beside it (a first visit), and the chart drawn before that stood short of it until a bar was clicked (the user
    // 2026-11-28: "bagian chart tidak fully covered di box")
    if (!anyEl._ro) { anyEl._ro = new ResizeObserver(() => { const sv = $('svg', el); const c2 = getComputedStyle(el), w = Math.round(el.clientWidth - parseFloat(c2.paddingLeft) - parseFloat(c2.paddingRight)), h = Math.max(112, Math.round(el.clientHeight - parseFloat(c2.paddingBottom))); if (sv && (+sv.getAttribute('width') !== w || +sv.getAttribute('height') !== h)) drawHist(c, f, true) }); anyEl._ro.observe(el) }
    if (!noDay && fileCache.has(f.id)) drawDay(c, f, fileCache.get(f.id));
  }

  function drawDay(c: Column, f: FilterMeta, file: FilterFile) {
    const p = $('#dayp'); if (!p) return;
    const k = ST.detail.day, di = dateIndex() - k, d = days.dates[di], today = k === 0;
    const fi = file.dates.indexOf(d), mem = fi >= 0 ? membersOn(file, f, ST.lv, ST.gate, fi) : new Map<string, number>();
    const now = new Set(lists(board, f, ST.lv, ST.gate).hits.map(h => h.t));
    const ts = [...mem.keys()].filter(keepUni).sort();
    p.innerHTML = `<div class="dh"><b>${dayLabel(d)}${today ? ' · result date' : ''}</b><span class="muted">${plural(ts.length, 'stock')}</span>${today ? '' : `<button class="lk" data-today>Back to ${dayLabel(ST.date, false)}</button>`}</div>
     <div class="dchips">${ts.map(t => `<button class="tkc ${now.has(t) ? (today && mem.get(t) === 1 ? 'nw' : '') : 'gone'}" data-t="${esc(t)}">${esc(t)}</button>`).join('') || '<span class="muted">No stocks this day.</span>'}</div>${today ? '<p class="dleg"><span class="tkc nw">BBCA</span> entered on this date <span class="tkc">BBCA</span> already in</p>' : '<p class="dleg"><span class="tkc">BBCA</span> still in on the result date <span class="tkc gone">BBCA</span> no longer in</p>'}`;   // a legend line on every date, so the card keeps one height whatever date is picked (artifact comment 2026-11-28)
    const bt = $('[data-today]', p) as HTMLElement; if (bt) bt.onclick = () => { ST.detail.day = 0; drawHist(c, f) };
    $$('.dchips .tkc', p).forEach(ch => (ch.onclick = () => { const t = ch.dataset.t; if (!now.has(t)) { toast(`${t} is not in this filter on ${dayLabel(ST.date, false)}, so it has no row in Candidates.`); return } history.replaceState(null, '', `#/filter/${encodeURIComponent(c.id)}?s=${encodeURIComponent(t)}`); renderDetail(c.id, t) }));
  }

  function drawToday(c: Column, f: FilterMeta, L: ReturnType<typeof lists>, sets: Map<string, Set<string>>) {
    const el = $('#tdy'); if (!el) return;
    const hs = L.hits, nw = hs.filter(h => h.run === 1), cont = hs.filter(h => (h.run ?? 0) > 1), C = conditions(meta, f, ST.lv);
    const avg = cont.length ? cont.reduce((a, h) => a + (h.run ?? 0), 0) / cont.length : 0;
    const ov = cols.filter(g => g !== c).map(g => [g, hs.filter(h => sets.get(g.id)?.has(h.t)).length] as [Column, number]).sort((a, b) => b[1] - a[1])[0];
    const why = (k: string | null) => k === 'gate' ? 'Fell out of the gate' : k === 'no_data' ? 'No Regular trade on the date' : `${esc(C.find(r => r.cond === k)?.label || k)} no longer met`;
    const newest = ST.date === days.boards[days.boards.length - 1];
    el.innerHTML = `<div class="card-h"><h3>${newest ? 'Today' : dayLabel(ST.date, false)} in this filter</h3><span class="hint">vs the previous session</span></div>
     <div class="hs"><div><div class="v">${nw.length}</div><div class="l">entered</div></div><div><div class="v">${cont.length}</div><div class="l">stayed${cont.length ? ` · avg ${num(avg, 1)} days` : ''}</div></div><div><div class="v">${L.left.length}</div><div class="l">left</div></div></div>
     <div class="tdl"><span class="muted">Left</span><span class="tk3">${L.left.map(o => `<span class="tkc out" title="${why(o.why)}">${esc(o.t)}<i>${o.why && o.why.length === 1 ? o.why : '·'}</i></span>`).join('') || '<span class="muted">none</span>'}</span></div>
     <div class="tdl"><span class="muted">Most overlap</span><span>${ov && ov[1] ? `${mk(ov[0], 16)} ${esc(nameOf(ov[0]))} · ${ov[1]} of ${hs.length}` : '<span class="muted">none</span>'}</span></div>
     <div class="dayp" id="dayp" aria-live="polite"><span class="ml-loading" role="status"><span class="ml-spin" aria-hidden="true"></span>Loading the filter's history</span></div>`;
  }

  function preview(c: Column, f: FilterMeta, sel: Row | undefined, file: FilterFile | null) {
    const pv = $('#pv'); if (!pv) return;
    if (!sel) { pv.innerHTML = `<div class="card-h"><h3>No stock selected</h3></div><p class="muted" style="padding:0 var(--s-8) var(--s-8)">Select a candidate to see when this filter found it.</p>`; return }
    const t = sel.t, close = F.close(t), chg = F.chg(t);
    let chart = '<p class="muted">Loading the filter\'s history…</p>', hoverOn: ((svg: SVGSVGElement) => void) | null = null;
    if (file) {
      const di = file.dates.indexOf(ST.date), N = di + 1;
      const len = Math.min(N, { '3M': 63, '6M': 126, '1Y': 250 }[ST.detail.prev]), I0 = N - len;
      const all = closesOf(file, t).slice(0, N), cc = all.slice(I0);
      const eps = runs(file, f, ST.lv, ST.gate, t).filter(e => e[0] <= di).map(e => [e[0], Math.min(e[1], di)] as [number, number]);
      const vis = eps.filter(e => e[1] >= I0), act = vis.reduce((a, e) => a + e[1] - Math.max(e[0], I0) + 1, 0);
      const valid = cc.filter((x): x is number => x != null);
      if (valid.length >= 2) {
        const pad = 16, W = Math.round(pv.clientWidth - 2 * pad) || 330, PL = 38, H = 96, BH = 22, lo = Math.min(...valid), hi = Math.max(...valid), bw = (W - PL) / len,
          xf = (k: number) => PL + (k + .5) * bw, yf = (x: number) => 4 + (hi - x) / ((hi - lo) || 1) * (H - 8);
        const raw = (hi - lo) / 3, mag = Math.pow(10, Math.floor(Math.log10(raw || 1))), stp = Math.max(1, [1, 2, 2.5, 5, 10].map(n => n * mag).find(x => x >= raw) || 1);
        let g = '';
        for (let x = Math.ceil(lo / stp) * stp; x <= hi; x += stp) g += `<text x="${PL - 6}" y="${(yf(x) + 3.5).toFixed(1)}" text-anchor="end" font-size="10" fill="var(--text-3)" data-ax="yl">${px(x)}</text>`;
        vis.forEach(e => { const a = Math.max(e[0], I0); g += `<rect x="${PL + (a - I0) * bw}" y="0" width="${(e[1] - a + 1) * bw}" height="${H}" fill="var(--gray-100)"/>` });
        g += `<polyline fill="none" stroke="var(--text)" stroke-width="1.3" stroke-linejoin="round" points="${cc.map((x, k) => (x == null ? null : xf(k).toFixed(1) + ',' + yf(x).toFixed(1))).filter(Boolean).join(' ')}"/><rect x="${PL}" y="${H + 6}" width="${W - PL}" height="${BH}" rx="3" fill="var(--gray-50)"/>`;
        vis.forEach(e => { const a = Math.max(e[0], I0); g += `<rect x="${PL + (a - I0) * bw}" y="${H + 9}" width="${Math.max(2, (e[1] - a + 1) * bw)}" height="${BH - 6}" fill="var(--text)"/>` });
        let lx = -99;
        for (let k = 0; k < len; k++) { const i = I0 + k; if (k === 0 || monthOf(file.dates[i]) !== monthOf(file.dates[i - 1])) { const x = PL + k * bw; if (x - lx > 40 && x < W - 18) { g += `<text x="${x}" y="${H + BH + 20}" font-size="10" fill="var(--text-3)" data-ax="x">${monthOf(file.dates[i])}</text>`; lx = x } } }
        const recent = vis.slice(-3).reverse().map(e => { const L2 = e[1] - e[0] + 1; return `<div class="kv2"><span>${dayLabel(file.dates[e[0]], false)}${L2 > 1 ? ' – ' + dayLabel(file.dates[e[1]], false) : ''}</span><b>${e[1] === di && sel.status === 'hit' ? '<span class="tag new">Active · day ' + (sel.run ?? L2) + '</span>' : L2 + ' day' + (L2 > 1 ? 's' : '')}</b></div>` }).join('');
        chart = `<svg width="${W}" height="${H + BH + 24}" viewBox="0 0 ${W} ${H + BH + 24}" role="img" aria-label="Price of ${t} with the days this filter found it">${g}</svg>
          <div class="kv2" style="margin-top:var(--s-3)"><span><b style="color:var(--text)">${act}</b> ${act === 1 ? 'day' : 'days'} found · <b style="color:var(--text)">${vis.length}</b> ${vis.length === 1 ? 'run' : 'runs'} in ${ST.detail.prev}</span></div><div style="margin-top:var(--s-3)">${recent}</div>`;
        // C1: the crosshair at the session under the pointer (within 12 px of the price line it reads the line) and the
        // price and date chips; no read-out card (the chips read the one series)
        hoverOn = svg => {
          const ax = axHover(svg, [PL, W]);
          const hover = (mx: number, my: number) => {
            if (mx < PL || mx > W || my < 0 || my > H) { ax.hide(); return }
            const k = Math.max(0, Math.min(len - 1, Math.floor((mx - PL) / bw))), cx = xf(k), v = cc[k];
            if (v != null && Math.abs(yf(v) - my) <= 12) my = yf(v);
            const val = hi - (my - 4) / ((H - 8) || 1) * ((hi - lo) || 1);
            ax.show({ lines: [[cx, 0, cx, H], [PL, my, W, my]], chips: [{ ax: 'yl', x: PL - 6, y: my + 3.5, a: 'end', t: px(val) }, { ax: 'x', x: cx, y: H + BH + 20, a: 'middle', t: dayLabel(file.dates[I0 + k], false) }] });
          };
          svg.onpointermove = svg.onpointerdown = e => { const r = svg.getBoundingClientRect(); hover(e.clientX - r.left, e.clientY - r.top) };
          svg.onpointerleave = e => { if (e.pointerType === 'mouse') ax.hide() };
        };
      } else chart = `<p class="muted">${t} has no price line in this filter's history${sel.status === 'near' ? ' (a near miss is not in the filter yet)' : ''}.</p>`;
    }
    pv.innerHTML = `<div class="card-h">${slg(t, 24)}<h3>${esc(t)}</h3><span class="hint">${esc(F.name(t))}</span><span class="grow"></span><b style="font-weight:var(--fw-semibold)">${px(close)}</b><span class="${cl(chg)}" style="font-size:var(--fs-12)">${sg(chg)}</span></div>
     ${sel.flag ? `<div class="flagnote">${ic('info')}<span>${esc(sel.flag)}. Check for a block trade or corporate action before reading the flow.</span></div>` : ''}
     <div class="sec"><div style="display:flex;align-items:center;gap:var(--s-4);margin-bottom:var(--s-4)"><span class="eyebrow2" style="margin:0">When this filter found it</span><span style="flex:1"></span><div class="seg sm" role="radiogroup" aria-label="Range" data-pv>${['3M', '6M', '1Y'].map(r => `<button role="radio" aria-checked="${ST.detail.prev === r}" class="${ST.detail.prev === r ? 'on' : ''}" data-v="${r}">${r}</button>`).join('')}</div></div>${chart}</div>
     ${foundRow(c, t)}
     <div class="acts"><button class="btn sm primary" data-act="term">Open ${esc(t)} in Terminal</button></div>`;
    ($('[data-act=term]', pv) as HTMLElement).onclick = () => openTerminal(t);
    const psvg = $<SVGSVGElement>('.sec svg', pv); if (psvg && hoverOn) hoverOn(psvg);
    ($('[data-pv]', pv) as HTMLElement).onclick = e => { const b = (e.target as HTMLElement).closest('button') as HTMLButtonElement; if (!b) return; ST.detail.prev = b.dataset.v as any; preview(c, f, sel, fileCache.get(f.id) || null) };
  }

  /* the Terminal opens on the stock: the symbol it reads at start (ml.symbol, as the Screener) and the shell's page
     switch (edge-nav; the shell accepts it only from its own frames, ERRORS M425) */
  function openTerminal(t: string) {
    try { localStorage.setItem('ml.symbol', t) } catch { /* storage off: the Terminal opens on its own symbol */ }
    try { parent.postMessage({ type: 'edge-nav', route: 'terminal' }, location.origin) } catch { /* not framed */ }
    if (parent === window) toast(`${t} is set for the Terminal. Open the Terminal page to see it.`);
  }

  function renderMissing(n: string) {
    document.title = 'EDGE — Radar';
    view.innerHTML = `<div class="missing card"><h1>${n}</h1><p class="muted">The Radar has no such page.</p><button class="btn primary" data-go="#/radar">Go to Radar</button></div>`;
    ($('[data-go]', view) as HTMLElement).onclick = () => go('#/radar');
  }
  function renderError(e: unknown) {
    const m = e instanceof RadarError ? e.message : 'The Radar could not be shown. Reload the page; if it stays, the Radar data is not published yet.';
    view.innerHTML = `<div class="boot"><span class="err">${ic('info')}</span><span>${esc(m)}</span><button class="btn sm" data-act="retry">Try again</button></div>`;
    ($('[data-act=retry]', view) as HTMLElement).onclick = () => void boot();
  }

  function go(h: string) { if (location.hash === h) route(); else location.hash = h }
  function route() {
    closeMenus(); hideTip();
    const h = location.hash || '#/radar', [path, qs] = h.slice(1).split('?'), p = new URLSearchParams(qs || ''), seg2 = path.split('/').filter(Boolean);
    // 3e, the example mode: the board of the example's date is the one view (a filter's page is a click)
    if (opts.example) renderRadar();
    else if (seg2[0] === 'filter') renderDetail(seg2[1], p.get('s'));
    else if (!seg2.length || seg2[0] === 'radar') renderRadar();
    else renderMissing('Page not found');
    view.scrollTop = 0;
  }

  async function boot() {
    view.innerHTML = `<div class="boot"><span class="ml-loading" role="status"><span class="ml-spin" aria-hidden="true"></span>Loading the Radar</span></div>`;
    try {
      index = await files.index();
      // ERRORS M651 (UD196 A): the newest board the index lists is read with meta and the days, not after them
      const early = earlyRead(newestListed(index.files, 'radar-board-'), d => get<Board>(`radar-board-${d}`));
      [meta, days] = await Promise.all([get<Meta>('radar-meta'), get<Days>('radar-days')]);
      cols = columns(meta);
      ST.variant = cols.find(c => c.variants.length > 1)?.variants[0].id || '';
      if (!days.boards.length) {
        view.innerHTML = `<div class="boot"><span>Results are not ready yet: the Radar has no result date published. They appear after the next broker update.</span></div>`;
        return;
      }
      ST.date = days.boards[days.boards.length - 1];
      board = await early.take(ST.date);
      F = stockFacts(meta, board);
    } catch (e) { renderError(e); return }
    route();
    // the list arrives after the first paint: the monograms already drawn take their logos in place, so a search being
    // typed, a scrolled row or an open menu is left as it is (check 3 EW3-5: a full redraw lost them)
    if (api.logos && !opts.example) void api.logos().then(m => {
      LOGOS = m || {};
      $$<HTMLElement>('span.slg[data-t]').forEach(x => { const t = x.dataset.t || ''; if (LOGOS[t] && !FAILED.has(t)) x.outerHTML = slg(t, parseInt(x.style.width, 10) || 20) });
    });
  }
  addEventListener('hashchange', route);
  return { boot, rerender: () => (meta ? route() : undefined) };
}
