/* The page as the AI chat of the Terminal's right panel (EXEC UD1034; `?chart=1`, in a frame of the Terminal's; the user 2026-12-29: "Jadi kita membangun fungsi AI terminal ini on top of the existing screener AI"). The conversation, the history,
   the models, the names after an @ and every kind of answer are the page's own (page.ts). What stands here is what a chart beside it adds: the stock in front goes with each question (`on`), the field names it and the days picked with Alt+B,
   an answer that names prices or days draws them on the chart until the person keeps or clears them, and another stock's are never drawn on this one's: a button opens it. The look is the Terminal's panels' (beside-look.ts). A file of its own
   (cards-load.ts), so the page itself does not carry it. */
import { CHAT_HOST, type ChatChart, type ChatHost, type Likeness, type Shape } from '../../shared/chart-chat.ts';
import { cls, int, num, pct, price } from '../../shared/fmt.ts';
import { alikeNote, alikeSaid, comparedBy, isLike, nameOf, periods, stocks, stocksNote, stocksSaid } from './beside-alike.ts';
import { LOOK } from './beside-look.ts';
import { bigFound, periodsOf, periodsSentence, periodsTable, testFound, whoFound, type At, type Found, type Mark, type Period } from './beside-past.ts';
import { coinFound, finerNote, helloCoin, readsOn, type Asked as OfCoin } from './beside-coin.ts';
import { type Net, netBy } from './broker-sides.ts';
import type { Api, Reply, Turn } from './api.ts';
import { loadDays } from './cards-load.ts';
import { median, type Series } from './past.ts';
import type * as OverDays from './over-days.ts';
import { FIRST, daysSentence, esc, face, figure, svg } from './view.ts';

type Of<K extends Reply['kind']> = Extract<Reply, { kind: K }>;
/** what an answer has to do with a chart */
interface State { r: Reply; q: string; last: boolean; /** the stock it is of, where it is of one */ t: string | null; /** the chart it was asked over, and the days picked then; null of an answer from the history */ on: ChatChart | null; shapes: Shape[] | null; /** lines taken off one by one */ off: Set<string>; at: 'on' | 'kept' | 'off'; /** all rows of its table are shown */ all?: boolean; marks?: { on: Mark[]; from: string; to: string; tf: string; /** days in a row as one, where there are such */ rows?: Period[] | null } | null; /** what the chart itself answered: its big days, a broker's trail, a test; null where it cannot */ past?: Found | null; /** of a coin: when it was worked out, by the chart's clock; an older one is worked out again by a press (the user 2026-12-30: "A dgn tombol updaye") */ asof?: string; /** the row looked at */ row?: string; reading?: Promise<void>; sides?: Map<string, Net> | null; /** the times like the days picked, found once on the chart as it stood; which of them is looked at */ like?: Likeness | null; sel?: number; /** the names of the indicators shown when it was asked, by their ids; how many candles were picked */ names?: Map<string, string>; picked?: number | null }
const host = (): ChatHost | null => { try { return (window.parent as any)[CHAT_HOST] ?? null } catch { return null } };
export const besideChart = (): boolean => window.parent !== window && !!host() && new URLSearchParams(location.search).has('chart');

const X = svg('M4 4l8 8M12 4l-8 8'), PICK = svg('M3 3v10M13 3v10M5.5 8h5M7 6.5L5.5 8 7 9.5M9 6.5L10.5 8 9 9.5'), STOP = '<svg class="ic" width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><rect x="4.5" y="4.5" width="7" height="7" rx="1" fill="currentColor"/></svg>';
const M = { id: 'Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des'.split(' '), en: 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ') };
/** "19 Oct", with the hour of a candle shorter than a day, and the year where it is not that of `now` */
export const d1 = (k: string, id = false, now = ''): string => `${Number(k.slice(8, 10))} ${M[id ? 'id' : 'en'][Number(k.slice(5, 7)) - 1]}${now && now.slice(0, 4) !== k.slice(0, 4) ? ` ${k.slice(0, 4)}` : ''}${k.length > 10 ? ` ${k.slice(11, 16)}` : ''}`;
export const span = (a: string, b: string, id = false): string => a === b ? d1(a, id) : a.length > 10 && b.length > 10 ? `${d1(a, id)} – ${a.slice(0, 10) === b.slice(0, 10) ? b.slice(11, 16) : d1(b, id)}` : `${a.slice(0, 7) === b.slice(0, 7) ? Number(a.slice(8, 10)) : d1(a, id)} – ${d1(b, id)}`;
const id1 = (t: string, id: boolean) => id ? t.replace(/[.,]/g, c => c === '.' ? ',' : '.') : t;
/** the stock an answer is of: a card, its days, a table or a list of it alone */
export const stockOf = (r: Reply): string | null => r.kind === 'stock' || r.kind === 'days' ? r.stock : (r.kind === 'screen' || r.kind === 'table' || r.kind === 'test') && r.ask.uni.only?.length === 1 ? r.ask.uni.only[0] : null;
/** what happened on the days: how many, since when, and where the price stood five later. Few of them are said to be few */
export function marksSentence(m: { on: Pick<Mark, 'at' | 'later'>[]; from: string; to: string; tf: string }, t: string, id: boolean): string {
  const n = m.on.length, c = m.tf !== 'daily', unit = c ? 'candle' : id ? 'hari' : n === 1 ? 'day' : 'days', units = c && !id && n !== 1 ? 'candles' : unit, over = `${d1(m.from, id, m.to)} ${id ? 'sampai' : 'to'} ${d1(m.to, id)}`; if (!n) return id ? `${esc(t)} tidak pernah mengalaminya di chart ini, ${over}.` : `${esc(t)} never did on this chart, ${over}.`;
  const xs = m.on.map(x => x.later).filter((x): x is number => x !== null), up = xs.filter(x => x > 0).length, mid = xs.length ? median(xs) : 0, last = d1(m.on[n - 1].at, id, m.to), first = d1(m.on[0].at, id, m.to);
  return `<b>${int(n)} ${units}</b>${id ? n > 1 ? ` sejak ${first}, terakhir ${last}.` : `, ${last}.` : n > 1 ? ` since ${first}, the last on ${last}.` : `, ${last}.`}${xs.length ? id ? ` Lima ${c ? 'candle' : 'hari'} kemudian harganya naik di ${up} dari ${xs.length}, median ${id1(pct(mid, 1), true)}.${xs.length < 30 ? ' Kasusnya sedikit, jadi belum bisa jadi patokan.' : ''}` : ` Five ${c ? 'candles' : 'days'} later the price was up in ${up} of ${xs.length}, median ${pct(mid, 1)}.${xs.length < 30 ? ' These are few, so no yardstick yet.' : ''}` : ''}`;
}

/** The lines of an answer about support and resistance: both of them, and where the price is past one of them the level that comes next on that side, which is the one the answer names. Above the price a line is red, under it green */
export function lines(f: NonNullable<Of<'stock'>['facts']>): { id: string; label: string; v: number; tone: 'up' | 'down' }[] {
  const xs = f.levels ?? [], P = f.last ?? 0, own = xs.filter(l => l.k === 'res' || l.k === 'sup'), next = (under: boolean) => xs.filter(l => l.k !== 'last' && !own.includes(l) && (under ? l.v < P * (1 - 1e-6) : l.v > P * (1 + 1e-6))).sort((a, b) => under ? b.v - a.v : a.v - b.v)[0], more = [own.some(l => l.k === 'sup' && l.broken) ? next(true) : undefined, own.some(l => l.k === 'res' && l.broken) ? next(false) : undefined].filter(l => !!l);
  return [...own, ...more].sort((a, b) => b.v - a.v).map(l => ({ id: l.n, label: l.broken ? `Broken ${l.n.toLowerCase()}` : l.n, v: l.v, tone: l.v > P ? 'down' : 'up' }));
}
export function open(base: Api, Said: new (m: string) => Error): Api & { stands(): void } {
  const H = host()!, states = new WeakMap<HTMLElement, State>(), $ = (s: string) => document.querySelector<HTMLElement>(s); let chart = H.chart(), /** another stock than the chart's, asked about last */ field: string | null = null, asking: ChatChart | null = null, /** the answer whose drawings are on the chart */ cur: HTMLElement | null = null, stop: (() => void) | null = null, logos: Record<string, string> = {}, data: { of: string; x: ReturnType<ChatHost['data']> } | null = null, wait: HTMLElement | null = null;
  document.documentElement.dataset.chart = ''; const look = document.createElement('style'); look.textContent = LOOK; document.head.append(look);
  const pic = (t: string) => t === chart?.t && chart.coin ? face(chart.coin.name, chart.coin.logo ? `/api/terminal/v1/logo/${encodeURIComponent(t)}?v=${encodeURIComponent(chart.coin.logo)}` : null) : face(t, logos[t] ? `/api/terminal/v1/logo/${encodeURIComponent(t)}?v=${logos[t].slice(0, 12)}` : null), idx = () => !!chart?.idx, coin = () => chart?.coin, here = () => idx() || !!coin(), on = () => field ? { t: field, tf: 'daily' } : here() ? { t: chart!.t, tf: chart!.tf, ...(chart!.days ? chart!.days : {}), ...(coin() ? { name: coin()!.name, pair: coin()!.pair, contract: coin()!.contract, spot: coin()!.spot } : {}) } : undefined;
  /** what a person calls it: a coin has a code of its own on EDGE */
  const nm = (t: string) => t === chart?.t ? chart.coin?.name ?? chart.name : t.includes(':') ? t.split(':')[1] : t;
  const mine = (tf = '') => { const c = H.chart(), of = `${c?.t} ${c?.tf} ${c?.stamp} ${tf}`; if (data?.of !== of) data = { of, x: tf ? H.data(tf) : H.data() }; return data.x };

  /* ---- what is drawn ---- */
  /** the times like the days picked, found once on the chart as it stood when it was asked, or opened again */
  const likeOf = (s: State): Likeness | null => { const r = s.r; if (r.kind !== 'days' || !r.alike) return null; const a = r.alike; return s.like === undefined ? s.like = H.alike(a.from && a.to ? { from: a.from, to: a.to } : null, a.after ?? 5, a.ids) : s.like };
  /** the drawings of an answer on the chart in front, or none: it names no price and no day, or is of another stock */
  function shapesOf(s: State): Shape[] {
    const r = s.r; if (!s.t || s.t !== chart?.t) return []; const trend = () => { const x = H.trend(); return x ? [x] : [] };
    if (r.kind === 'stock' && r.part === 'levels') return [...H.levels(lines(r.facts!)), ...(TREND.test(s.q) ? trend() : [])];
    if (r.kind === 'days' && r.alike) return (likeOf(s)?.near ?? []).map((p, k): Shape => ({ id: `p${k + 1}`, kind: 'span', tone: 'ink', label: '', note: '', from: p.from, to: p.to, n: k + 1 }));
    if (r.kind === 'days' && (r.seek || r.coin)) return s.past?.shapes ?? [];
    if (r.kind === 'days') return H.marks(s.marks ? s.marks.rows ?? s.marks.on.map(m => m.at) : r.found.days.map(d => d.day).reverse()); if ((r.kind === 'screen' || r.kind === 'stock') && TREND.test(s.q)) return trend(); return [];
  }
  const live = (s: State) => (s.shapes ?? []).filter(x => !s.off.has(x.id));
  /** the one of its drawings that stands out without a pointer: the period looked at */
  const steady = () => { const s = cur && states.get(cur); return !s || s.at !== 'on' || s.t !== chart?.t ? null : s.like?.near.length ? `p${(s.sel ?? 0) + 1}` : s.past ? s.row ?? s.past.lead : null };
  function draw(): void { const s = cur && states.get(cur); H.show(s && s.at === 'on' && s.t === chart?.t ? live(s) : []); if (steady()) H.light(steady()) }
  const buttons = (s: State): string => {
    const far = s.t !== chart?.t, b = (a: string, t: string, p = false) => `<button type="button" class="bt${p ? ' p' : ''}" data-c="${a}">${t}</button>`; if (far) return named(s) ? `<div class="kp">${b('open', `Open ${esc(nm(s.t!))} and draw`, true)}</div>` : ''; if (!s.shapes?.length) return '';
    return `<div class="kp">${s.at === 'kept' ? `<span class="st">${svg('M3.5 8.5l3 3 6-7')}Kept on the chart</span>` : s.at === 'on' && live(s).length ? b('keep', 'Keep on chart', true) + b('clear', 'Clear') : b('draw', 'Draw on chart')}</div>`;
  };
  /** an answer that names something to draw, whichever stock it is of */
  const named = (s: State) => !!s.t && (s.r.kind === 'days' || s.r.kind === 'stock' && s.r.part === 'levels' || TREND.test(s.q) && s.r.kind === 'screen');

  /* ---- the tables, in the measures of the Terminal's own panels ---- */
  const more = (n: string) => `<button type="button" class="al" data-c="all">${n}</button>`, tone = (v: number | null) => cls(v) === 'down' ? 'dn' : cls(v);
  function levels(s: State): string {
    const f = (s.r as Of<'stock'>).facts!, here = s.t === chart?.t, all = f.levels ?? [], shown = here ? s.shapes ?? [] : lines(f).map(l => ({ ...l, kind: 'level', note: '' }) as Shape), rest = all.filter(l => l.k !== 'last' && !shown.some(x => x.id === l.n)), far = (v: number) => { const y = f.last ? (v / f.last - 1) * 100 : null; return pct(y, y !== null && Math.abs(y) >= 100 ? 0 : 1) };
    const row = (x: Shape) => { const v = x.kind === 'level' ? x.v : x.kind === 'trend' ? x.now : 0, off = s.off.has(x.id), p = price(v), note = x.kind === 'trend' ? x.tone === 'up' ? '2 bottoms' : '2 peaks' : x.note.replace(' of ', ' ').replace(/^bottom/, 'low').replace(/^turned (\d+) times$/, '$1 turns'); return `<tr data-k="${x.id}"${off ? ' class="off"' : ''}><td><i class="sw ${x.tone === 'down' ? 'dn' : x.tone}"></i><b>${x.kind === 'trend' ? x.tone === 'up' ? 'Uptrend' : 'Downtrend' : esc(x.label)}</b></td><td>${p}</td><td>${far(v)}</td>${here ? `<td title="${esc(x.kind === 'level' && x.lo !== undefined ? `${price(x.lo)} – ${price(x.hi)}, ${x.note}` : x.note)}">${esc(note)}</td><td>${s.at === 'on' ? `<button type="button" class="x" data-c="off" data-k="${x.id}" aria-label="${off ? 'Draw' : 'Take off'} ${esc(x.label)}">${off ? svg('M8 3.5v9M3.5 8h9') : X}</button>` : ''}</td>` : ''}</tr>` };
    return `<table class="t${here ? ' lv' : ''}"><thead><tr><th>${here ? 'Line' : esc(s.t!)}${f.candles && f.candles !== 'daily' ? `, ${esc(f.candles)}` : ''}</th><th>Price</th><th>From last${here ? '' : `<span class="xt"> ${price(f.last)}</span>`}</th>${here ? '<th>Note</th><th></th>' : ''}</tr></thead><tbody>${shown.map(row).join('')}${s.all ? rest.map(l => `<tr><td><i class="sw"></i>${esc(l.n)}</td><td>${price(l.v)}</td><td>${far(l.v)}</td>${here ? '<td></td><td></td>' : ''}</tr>`).join('') : ''}</tbody></table>${rest.length ? more(s.all ? 'Show less' : `Show ${rest.length} more level${rest.length === 1 ? '' : 's'}`) : ''}`;
  }
  function brokers(s: State): string {
    const b = (s.r as Of<'stock'>).facts!.brokers!, most = Math.max(...b.buy.map(x => x.v), ...b.sell.map(x => -x.v), 1e-9), n = Math.max(b.buy.length, b.sell.length), amount = (v: number) => { const a = Math.abs(v), [y, u] = a >= 1000 ? [a / 1000, 'T'] : a >= 1 ? [a, 'B'] : [a * 1000, 'M']; return `${v < 0 ? '−' : '+'}${num(y, y >= 100 ? 0 : 1)}${u}` };
    const dot = (c: string) => { const x = s.sides?.get(c); return x ? `<i class="${Math.abs(x.F) > Math.abs(x.D) ? 'f' : 'd'}" title="Mostly ${Math.abs(x.F) > Math.abs(x.D) ? 'foreign' : 'domestic'} clients"></i>` : '' }, bar = (c: string, v: number, side: 'l' | 'r') => { const x = s.sides?.get(c), way = Math.sign(v), F = x ? Math.max(0, x.F * way) : 0, D = x ? Math.max(0, x.D * way) : 1, f = F / (F + D || 1), w = Math.abs(v) / most * 100, one = (k: string, p: number) => p > 0 ? `<i class="${k}" style="width:${p.toFixed(1)}%"></i>` : ''; return `<span class="trk ${side}">${side === 'l' ? one('u f', w * f) + one('u', w * (1 - f)) : one('w', w * (1 - f)) + one('w f', w * f)}</span>` };
    const half = (x: { c: string; n: string; v: number } | undefined, side: 'l' | 'r') => !x ? '<b></b><span class="v"></span><span></span>' : side === 'l' ? `<b title="${esc(x.n)}">${dot(x.c)}${esc(x.c)}</b><span class="v up">${amount(x.v)}</span>${bar(x.c, x.v, 'l')}` : `${bar(x.c, x.v, 'r')}<span class="v dn">${amount(x.v)}</span><b title="${esc(x.n)}">${dot(x.c)}${esc(x.c)}</b>`;
    return `<div class="ph"><span><i class="u"></i>Top accumulators</span><span>Top distributors<i class="w"></i></span></div>${Array.from({ length: n }, (_, k) => `<div class="pr">${half(b.buy[k], 'l')}${half(b.sell[k], 'r')}</div>`).join('')}${s.sides ? '<div class="lg"><span><i></i>Domestic</span><span><i class="f"></i>Foreign</span></div>' : ''}`;
  }
  function days(s: State): string {
    const r = s.r as Of<'days'>, w = r.words.conds.filter(c => c.kind === 'number' && c.own !== 'd1').slice(0, 1), m = s.marks, rows = m ? m.on.map((x, k) => ({ n: k + 1, at: x.at, v: x.v, a: x.chg, b: x.later })).reverse() : r.found.days.map((d, k) => ({ n: r.found.days.length - k, at: d.day, v: d.v, a: d.chg, b: d.since })), few = s.all ? rows : rows.slice(0, 6); if (!rows.length) return ''; if (m?.rows) { const c = w[0] ?? r.words.conds.find(c => c.kind === 'number') /* the move of the day has no column of its own here */, a = c && r.ask.conds.find(y => y.id === c.id); return periodsTable(m.rows, c && a ? { head: c.head, text: c.text, low: /^(?:lt|xd)$/.test(a.op), figure: v => figure(c, { ok: true, v, ago: null }) } : null, m.to, m.tf === 'daily', !!s.all) }
    const now = m?.to ?? r.found.to ?? '', here = s.t === chart?.t; return `<table class="t dy"><thead><tr><th>${m && m.tf !== 'daily' ? 'Candle' : 'Day'}</th>${w.map(c => `<th title="${esc(c.text)}">${esc(c.head)}</th>`).join('')}<th>That ${m && m.tf !== 'daily' ? 'one' : 'day'}</th><th>${m ? `5 ${m.tf !== 'daily' ? 'candles' : 'days'} later` : 'Since'}</th></tr></thead><tbody>${few.map(x => `<tr${here ? ` data-k="${x.at}" tabindex="0"` : ''}><td>${here ? `<i class="dot">${x.n}</i>` : ''}<b>${d1(x.at, false, now)}</b></td>${w.map(c => `<td>${esc(figure(c, { ok: true, v: x.v[c.id] ?? null, ago: null }))}</td>`).join('')}<td class="${tone(x.a)}">${pct(x.a, 1)}</td><td class="${tone(x.b)}">${pct(x.b, 1)}</td></tr>`).join('')}</tbody></table>${rows.length > 6 ? more(s.all ? 'Show less' : `Show all ${int(rows.length)}`) : ''}`;
  }

  /* ---- an answer as it stands ---- */
  /** the days over the whole chart: read once, by the service's own formulas (over-days.ts) */
  async function overDays(e: HTMLElement, s: State): Promise<void> {
    const r = s.r as Of<'days'>, read = (r as any).read as OverDays.DaysRead | undefined; const none = () => { s.marks = null; s.shapes = shapesOf(s); dress(e); if (cur === e) draw() }; if (!read || s.t !== chart?.t || read.tf !== chart.tf) return none();
    try { const [O, x] = await Promise.all([loadDays(), mine()]), y = x && O.overChart(read, x as OverDays.ChartData); if (!x || !y) return none(); const c = x.c, P = s.on?.days, key = (k: number) => x.dates[k], on = y.on.filter(o => !P || key(o.k).slice(0, 10) >= P.from && key(o.k).slice(0, 10) <= P.to);
      s.marks = { tf: read.tf, from: P && P.from > key(y.from) ? P.from : key(Math.min(y.from, x.dates.length - 1)), to: P && P.to < key(y.to) ? P.to : key(y.to), on: on.map(o => ({ k: o.k, at: key(o.k), v: o.v, chg: o.k ? (c[o.k] / c[o.k - 1] - 1) * 100 : null, later: o.k + 5 < c.length ? (c[o.k + 5] / c[o.k] - 1) * 100 : null })) } }
    catch (x) { console.error(x); return none() }
    const nums = r.words.conds.filter(w => w.kind === 'number'), c0 = r.ask.conds.find(c => c.id === (nums.find(w => w.own !== 'd1') ?? nums[0])?.id); s.marks.rows = periodsOf(s.marks.on, c0 && { id: c0.id, low: /^(?:lt|xd)$/.test(c0.op) });
    s.shapes = shapesOf(s); dress(e); if (cur === e) draw();
  }
  /** what only the chart can answer (past.ts): found once, over the days picked or those the chart shows as it is asked; a test over all it has */
  async function lookBack(e: HTMLElement, s: State): Promise<void> {
    const r = s.r as Of<'days'>, k = r.seek!, done = (x: Found | null) => { s.past = x; s.shapes = shapesOf(s); dress(e); if (cur === e) draw() }; if (s.t !== chart?.t) return done(null); if (r.coin) return coinBack(s, done); const V = H.view(), P = s.on?.days, daily = chart!.tf === 'daily';
    try { const read = (r as any).read as OverDays.DaysRead | undefined, [x0, O] = await Promise.all([mine(), k.test ? loadDays() : null]), x = x0 as unknown as Series | null; if (!x || k.test && !read) return done(null); const n = x.dates.length, first = (d: string) => Math.max(0, x.dates.findIndex(y => y.slice(0, d.length) >= d)), to = (d: string) => x.dates.findLastIndex(y => y.slice(0, d.length) <= d), all = !!k.test && !P;
      const at: At = { t: r.stock, daily: k.test ? read!.tf === 'daily' : daily, a: P ? first(P.from) : all || !V ? 0 : first(V.from), z: P ? to(P.to) : all || !V ? n - 1 : to(V.to), picked: !!P, id: r.language === 'id', q: s.q }; if (at.z < at.a) return done(null);
      if (k.big) return done(bigFound(x, k.big, at)); if (k.who) return done(whoFound(x, k.who, r.whose, at)); const y = read!.tf === chart!.tf && O!.overChart(read!, x0 as OverDays.ChartData); return done(y ? testFound(y, x, k.test!, r.words.conds.map(c => c.say ?? c.text), read!.torn ?? [], read!.look ?? 0, at) : null) }
    catch (x) { console.error(x); done(null) }
  }
  /** the same of a coin (beside-coin.ts): from the chart as it stands at this moment, with the time of it */
  async function coinBack(s: State, done: (x: Found | null) => void): Promise<void> {
    const r = s.r as OfCoin['r'], V = H.view(), P = s.on?.days, tf = r.read!.tf, own = tf === chart!.tf; s.asof = H.now();
    try { const [x, O] = await Promise.all([mine(own ? '' : tf), loadDays()]); if (!x) return done(null); const n = x.dates.length, whole = !(r.seek?.big || P) /* the big candles are those the chart shows */, first = (d: string) => Math.max(0, x.dates.findIndex(y => y.slice(0, d.length) >= d.slice(0, y.length))), to = (d: string) => x.dates.findLastIndex(y => y.slice(0, d.length) <= d.slice(0, Math.max(y.length, d.length)));
      const at: At = { t: r.coin.name, daily: false, a: P ? first(P.from) : whole || !V ? 0 : first(V.from), z: P ? to(P.to) : whole || !V ? n - 1 : to(V.to), picked: !!P, id: r.language === 'id', q: s.q }; if (at.z < at.a) return done(null);
      done(coinFound({ r, x: x as unknown as OfCoin['x'], O: O as unknown as OfCoin['O'], H, at, own, trend: TREND.test(s.q) })) }
    catch (x) { console.error(x); done(null) }
  }
  /** its answer in place of the page's own card */
  function pastDress(e: HTMLElement, s: State): void {
    const r = s.r as Of<'days'>, id = r.language === 'id', p = e.querySelector('p'), x = s.past, note = r.finer ? `${esc(finerNote(r.finer, r.read!.tf, id))} ` : r.note ? `${esc(r.note)} ` : ''; if (x === undefined && !s.reading) s.reading = lookBack(e, s);
    if (p && x) p.innerHTML = note + x.say; else if (p) p.innerHTML = x === null ? r.coin ? id ? `Ini belum bisa dibaca di chart ${esc(r.coin.name)}: ${r.coin.contract ? 'data futures-nya belum termuat atau candle-nya terlalu sedikit. Tekan Update untuk mencoba lagi.' : 'koin ini tidak punya data futures.'}` : `This cannot be read on the chart of ${esc(r.coin.name)}: ${r.coin.contract ? 'its futures data has not loaded, or there are too few candles. Press Update to try again.' : 'this coin has no futures data.'}` : id ? 'Ini belum bisa dibaca di timeframe chart ini. Coba di 1D.' : 'This cannot be read on the candles of this chart. Try 1D.' : id ? `Dihitung di chart ${esc(nm(s.t!))}.` : `Worked out on the chart of ${esc(nm(s.t!))}.`;
    const own = x ? x.own(s.row ?? s.past!.lead, !!s.all, s.off) : x === undefined && s.t === chart?.t ? '<span class="wt" role="status"><i></i><span>Reading the chart…</span></span>' : ''; e.querySelectorAll('.un,.own,.rt,.kx,.wt,.dt0:not(.un0),.few,.ld0').forEach(y => y.remove());
    (p ?? e.firstElementChild)?.insertAdjacentHTML('afterend', `${x?.chips.length ? `<div class="un"><span>Understood as</span>${x.chips.map(c => `<span class="uc${/^Target/.test(c) ? ' gu' : /^Stop/.test(c) ? ' gd' : ''}">${/^(?:Target|Stop) /.test(c) ? '<i class="rd"></i>' : ''}${esc(c)}</span>`).join('')}</div>` : ''}${own ? `<div class="own">${own}</div>` : ''}${x?.note ? `<div class="dt0">${x.note}</div>` : ''}`);
  }
  async function sides(e: HTMLElement, s: State): Promise<void> { const b = (s.r as Of<'stock'>).facts!.brokers!, x = await mine().catch(() => null); s.sides = x?.rows ? netBy(x.rows as any, x.dates, b.from, b.to) : null; dress(e) }
  function dress(e: HTMLElement): void {
    const s = states.get(e); if (!s) return; const r = s.r, id = r.language === 'id', here = s.t === chart?.t, card = () => e.querySelector<HTMLElement>('.own,.kx,.rt,.wt'); e.querySelector('.who')?.remove(); e.querySelector('.kp')?.remove(); let own = '';
    e.querySelector('.un0')?.remove(); if (r.unused) e.querySelector('.by')?.insertAdjacentHTML('beforebegin', `<div class="dt0 un0">The ${r.kind === 'days' && r.coin ? 'candles' : 'days'} picked on the chart, ${span(r.unused.from, r.unused.to)}, are no part of this answer.</div>`);
    if (r.kind === 'cannot' && s.on?.coin) { const b = e.querySelector('.no0 b'); if (b) b.textContent = id ? 'Chat ini belum bisa menjawab itu.' : 'This chat cannot answer that yet.' }
    if (r.kind === 'days' && r.alike && here || isLike(r)) { alikeDress(e, s); return tail(e, s, here) } if (r.kind === 'days' && (r.seek && (here || s.past) || r.coin)) { if (here || s.past) pastDress(e, s); else { const p = e.querySelector('p'); if (p) p.innerHTML = id ? `Dihitung di chart ${esc(nm(s.t!))}.` : `Worked out on the chart of ${esc(nm(s.t!))}.`; e.querySelectorAll('.un,.own,.rt,.kx,.wt,.dt0:not(.un0),.few,.ld0').forEach(y => y.remove()) } return tail(e, s, here) }
    if (r.kind === 'stock' && r.part === 'levels' && r.facts?.levels?.length) own = levels(s); else if (r.kind === 'stock' && r.part === 'brokers' && r.facts?.brokers && (r.facts.brokers.buy.length || r.facts.brokers.sell.length)) { own = brokers(s); if (here && s.sides === undefined) { s.sides = null; void sides(e, s) } }
    else if (r.kind === 'days') { own = s.marks === undefined && here && (r as any).read ? '<span class="wt" role="status"><i></i><span>Reading the chart…</span></span>' : days(s); const p = e.querySelector('p'); if (p && s.marks) p.innerHTML = s.marks.rows ? periodsSentence(s.marks.rows, s.marks, id) : marksSentence(s.marks, r.stock, id); else if (p && !r.found.of && !s.marks) p.innerHTML = here ? id ? 'Syarat ini belum bisa dibaca di timeframe chart ini. Coba di 1D.' : 'This cannot be read on the candles of this chart. Try 1D.' : id ? `Hari-harinya dibaca di chart ${esc(s.t!)}.` : `Its days are read on the chart of ${esc(s.t!)}.`; else if (p) p.innerHTML = daysSentence(r, id, false); if (s.marks === undefined && here && !s.reading) s.reading = overDays(e, s); e.querySelector('.few')?.remove(); if (here && s.marks === null && r.found.of) e.querySelector('.by')?.insertAdjacentHTML('beforebegin', '<div class="dt0 few">The last 21 trading days. On a 1D chart all of it is read.</div>'); if (here && s.marks?.rows) e.querySelector('.by')?.insertAdjacentHTML('beforebegin', `<div class="dt0 few">${s.marks.tf === 'daily' ? 'Days in a row are one period. 5 days later: from its first day.' : 'Candles in a row are one period. 5 candles later: from its first candle.'}</div>`) }
    if (own) { const chips = e.querySelector('.un'), note = e.querySelector('.dt0:not(.un0)'); if (r.kind === 'days' && here) [...(chips?.querySelectorAll('.uc') ?? [])].find(c => c.querySelector('.hy-g'))?.remove() /* the stock of the chart */; if (r.kind === 'stock') { chips?.remove(); if (r.part === 'levels' && note) note.textContent = here ? 'Levels of the past, not a price to buy or sell at. A line you keep is your own drawing: move it, delete it, or put an alert on it.' : 'Levels of the past, not a price to buy or sell at.' } const c = card(), box = document.createElement('div'); box.className = 'own'; box.innerHTML = own; if (c) c.replaceWith(box); else (e.querySelector('.by') ?? e.lastElementChild)?.before(box) } else if (r.kind === 'days') card()?.remove() /* no day at all: nothing stands where the reading of the chart was waited for */;
    tail(e, s, here);
  }
  /** whose it is, where that is not plain, and what can be done with its drawings */
  function tail(e: HTMLElement, s: State, here: boolean): void {
    const r = s.r, p = e.querySelector('p'), far = !!s.t && (!here || s.on !== null && s.on.t !== s.t); if (far && p) p.insertAdjacentHTML('beforebegin', `<div class="who">${pic(s.t!)}<b>${esc(nm(s.t!))}</b><em>${r.kind === 'days' && r.coin ? esc(r.coin.tf) : r.kind === 'stock' && r.facts?.brokers ? span(r.facts.brokers.from, r.facts.brokers.to) : r.kind === 'stock' && r.facts?.candles && r.facts.candles !== 'daily' ? esc(r.facts.candles) : '1D'}</em></div>`);
    const b = buttons(s); if (b) { const at = e.querySelector('.own') ?? e.querySelector('.kx,.rt') ?? p; at?.insertAdjacentHTML('afterend', b) }
    e.querySelector('.lvn')?.remove(); if (r.kind === 'days' && r.coin && here && s.asof && (s.past !== undefined || r.alike)) (e.querySelector('.kp') ?? e.querySelector('.own') ?? e.querySelector('.un') ?? p)?.insertAdjacentHTML('afterend', `<div class="lvn"><i></i>As of ${d1(s.asof)} ${esc(coin()?.clock ?? '')}${r.alike || readsOn(r.read!.tf, chart!.tf) ? '<button type="button" class="bt" data-c="again">Update</button>' : ''}</div>`);
  }
  /** the times that were like the days picked, or the stocks that look so now (beside-alike.ts), in place of the page's own card */
  function alikeDress(e: HTMLElement, s: State): void {
    const r = s.r, id = r.language === 'id', p = e.querySelector('p'), more = (t: string) => `<button type="button" class="al" data-c="all">${t}</button>`; let own = '', by = '', note = ''; if (!s.names) { s.names = new Map(H.shown().map(x => [x.id, x.name])) }
    if (r.kind === 'days') { if (r.coin) s.asof ??= H.now(); const x = likeOf(s); if (p) p.innerHTML = alikeSaid(x, nm(r.stock), id); if (x) { own = periods(x, s.sel ?? 0, !!s.all, more); by = comparedBy(x); note = alikeNote(x) } }
    else if (isLike(r)) { const l = r.ask.like!, colors = H.alike(null, 5)?.by ?? []; s.picked ??= l.t === chart?.t ? H.alike({ from: l.span!.from, to: l.span!.to }, 5)?.n ?? null : null; if (p) p.innerHTML = stocksSaid(r, id); own = r.answer.rows.length || r.answer.like?.row ? stocks(r, s.names, t => pic(t), !!s.all, more) : ''; note = stocksNote(r, s.names, s.picked);
      const chips = [...e.querySelectorAll('.un .uc')].filter(c => c.querySelector('[data-x]') && !c.querySelector('[data-x="like"]')).map(c => c.outerHTML).join(''); by = `<div class="un lk"><span>Compared by</span>${l.of.map((c, k) => `<span class="uc"><i class="rd" style="background:${colors.find(b => b.id === c.i)?.color ?? '#171717'}"></i>${esc(nameOf(r, k, s.names!))}</span>`).join('')}${chips}</div>` }
    e.querySelectorAll('.un,.own,.rt,.kx,.wt,.dt0:not(.un0),.few,.ld0').forEach(x => x.remove()); (p ?? e.firstElementChild)?.insertAdjacentHTML('afterend', `${by}${own ? `<div class="own">${own}</div>` : ''}${note ? `<div class="dt0">${note}</div>` : ''}`);
  }
  const shown = (e: HTMLElement, r: Reply, q: string, last: boolean): void => {
    let s = states.get(e); if (!s || s.r !== r) { s = { r, q, last, t: stockOf(r), on: asking, shapes: null, off: new Set(), at: 'on' }; states.set(e, s); s.shapes = shapesOf(s);
      // an answer that has come to a question is the one on the chart; one of a conversation opened again stands off it until it is asked for
      if (asking) { if (s.t) field = s.t === chart?.t ? null : s.t; if (cur) { const was = states.get(cur); if (was && was.at === 'on') { was.at = 'off'; dress(cur) } } cur = named(s) ? e : null; draw(); box() } else if (named(s)) s.at = 'off' }
    s.last = last; dress(e); if (last) asking = null;
  };

  /* ---- the field ---- */
  let ctx: HTMLElement | null = null; const ta = () => $('.cp textarea') as HTMLTextAreaElement | null;
  function box(): void {
    if (!ctx) return; const t = field ?? chart?.t ?? '', c = chart, D = !field && c?.days; ctx.innerHTML = `<span class="tkr">${pic(t)}<b>${esc(field ?? c?.coin?.name ?? c?.name ?? '')}</b>${field ? `<button type="button" class="xb" data-c="back" aria-label="Back to ${esc(c?.name ?? '')}" title="Back to ${esc(c?.name ?? '')}">${X}</button>` : `<em>${esc(c?.coin && /[mh]$/.test(c.tf) ? c.tf : c?.tfName ?? '')}</em>`}</span>${field ? `<span class="far">chart: ${esc(c?.name ?? '')}</span>` : D ? `<span class="dys"><i class="sq"></i>${span(D.from, D.to)}<button type="button" class="xb" data-c="unpick" aria-label="Remove the days" title="Remove the days">${X}</button></span>` : here() ? `<button type="button" class="ab" data-c="pick" title="Select ${coin() ? 'candles on the chart' : 'days on the chart (Alt+B)'}">${PICK}Select ${coin() ? 'candles' : 'days'}</button>` : '<span class="far">not in this chat yet</span>'}`;
    const f = ta(); if (f) f.placeholder = D ? `Ask about these ${coin() ? 'candles' : 'days'}` : coin() && !field ? `Ask about ${coin()!.name}` : field || idx() ? `Ask about ${field ?? c!.name}, or @ another stock` : 'Ask about an IDX stock, with @';
  }
  const hello = (): { html: string; next: string[] } => {
    const c = chart, n = c?.name ?? '', D = c?.days, chg = c?.chg ?? 0; return c?.coin ? helloCoin(c) : idx() ? { html: `<p><b>Ask about ${esc(n)}.</b> Answers come from EDGE's own data, to ${d1(c!.to)} ${c!.to.slice(0, 4)}.</p><table class="t hi"><thead><tr><th>Data</th><th>For example</th></tr></thead><tbody>${[['Price, indicators', 'support, RSI, averages'], ['Brokers, foreigners', 'who bought, how much'], ['Trade flow', 'aggressive buying, selling'], ['Other stocks', 'which ones, or @ADRO']].map(([a, b]) => `<tr><td><b>${a}</b></td><td>${b}</td></tr>`).join('')}</tbody></table>`,
      next: D ? ['Siapa broker yang paling banyak akumulasi di sini?', 'Cari kondisi serupa seperti ini', 'Tandai hari asing beli bersih di sini'] : ['Siapa broker yang akumulasi 5 hari terakhir?', 'Gambar support dan resistance', 'Tandai hari Net Ratio di atas 10% tapi harganya turun', `Kenapa ${n} ${chg < 0 ? 'turun' : 'naik'}?`] } : { html: `<p><b>${esc(n)} is not in this chat yet.</b> It answers about IDX stocks and coins.</p>`, next: ['Saham apa yang RSI-nya di bawah 30?', 'Support dan resistance BBCA'] };
  };
  /** the chart in front is another, or stands otherwise */
  const moved = (): void => {
    const was = chart; chart = H.chart(); if (chart?.t !== was?.t) field = null; if (was && chart && was.t === chart.t && was.tf === chart.tf && (was.to === chart.to || !!chart.coin /* its candles go on, and no word of the field names the newest */) && JSON.stringify(was.days) === JSON.stringify(chart.days) && JSON.stringify(was.coin) === JSON.stringify(chart.coin) && was.name === chart.name) return draw();
    box(); if ($('.hello')) { const f = document.activeElement; ($('[data-a="new"]') as HTMLElement)?.click(); if (f !== ta()) ta()?.blur() }
    if (chart?.t !== was?.t || chart?.tf !== was?.tf) for (const e of document.querySelectorAll<HTMLElement>('.an')) { const s = states.get(e); if (!s) continue; if (s.r.kind === 'days' && !s.marks) { s.marks = undefined; s.reading = undefined } if (s.r.kind === 'days' && s.r.seek && !s.past) { s.past = undefined; s.reading = undefined } /* days that were read stand on candles of any length */ if (s.t === chart?.t && s.sides === null) s.sides = undefined; if (!s.shapes?.length) s.shapes = shapesOf(s) /* those found once stay, on candles of any length */; dress(e) }
    if (wait && states.get(wait)?.t === chart?.t) { const e = wait, s = states.get(e)!; wait = null; take(e, s) } else draw();
  };
  /** an answer's drawings onto the chart in place of those there */
  function take(e: HTMLElement, s: State): void { if (cur && cur !== e) { const w = states.get(cur); if (w && w.at === 'on') { w.at = 'off'; dress(cur) } } s.at = 'on'; s.off.clear(); if (!s.shapes?.length) s.shapes = shapesOf(s); cur = e; dress(e); draw() }
  /** worked out again from the chart as it stands now, without the model; what it said stays until the new answer is there */
  function again(e: HTMLElement, s: State): void {
    const off = new Set(s.off), of = s.r as Of<'days'>, then = () => { take(e, s); s.off = off; dress(e); draw() }; s.shapes = null; if (of.alike) { s.like = undefined; s.asof = H.now(); return then() } s.reading = lookBack(e, s).then(then);
  }
  const press = (b: HTMLElement): void => {
    const a = b.dataset.c!, e = b.closest<HTMLElement>('.an'), s = e ? states.get(e) : undefined; if (a === 'pick') return H.pick(); if (a === 'unpick') return H.unpick(); if (a === 'back') { field = null; box(); ta()?.focus(); return } if (!e || !s) return;
    if (a === 'all') s.all = !s.all; else if (a === 'off') { const k = b.dataset.k!; s.off.has(k) ? s.off.delete(k) : s.off.add(k) } else if (a === 'keep') { if (!H.keep(live(s))) return; s.at = 'kept' } else if (a === 'clear') s.at = 'off'; else if (a === 'draw') return take(e, s); else if (a === 'go') return H.open(b.dataset.t!); else if (a === 'again') return again(e, s); else if (a === 'open') { wait = e; return H.open(s.t!) } dress(e); draw();
  };

  /** once the page stands: the field with its row of what is asked about, the keys and the presses */
  function stands(): void {
    const cp = $('form.cp')!; ctx = document.createElement('div'); ctx.className = 'cxr'; cp.prepend(ctx); kept.observe($('.cp [type=submit]')!, { attributes: true, attributeFilter: ['aria-disabled'] }); box(); H.watch(moved);
    document.addEventListener('click', e => { const b = (e.target as Element).closest<HTMLElement>('[data-c]'); if (b) { e.stopImmediatePropagation(); e.preventDefault(); return press(b) } if (stop && (e.target as Element).closest('.cp [type=submit]')) { e.stopImmediatePropagation(); e.preventDefault(); stop() } const row = (e.target as Element).closest<HTMLElement>('tr[data-k]'); if (row && row.closest('.dy')) look(row) }, true);
    /** a day or a period is brought into view; of a period its figures stand beside those of the picked one */
    const look = (row: HTMLElement) => { const e = row.closest<HTMLElement>('.an'), s = e && states.get(e), k = row.dataset.k!; if (e && s?.like && k[0] === 'p') { s.sel = Number(k.slice(1)) - 1; dress(e); e.querySelector<HTMLElement>(`tr[data-k="${k}"]`)?.focus({ preventScroll: true }) } else if (e && s?.past) { s.row = k; dress(e); e.querySelector<HTMLElement>(`tr[data-k="${k}"]`)?.focus({ preventScroll: true }) } if (e === cur) H.light(k, true) };
    const lit = (e: Event) => { const row = (e.target as Element).closest?.<HTMLElement>('.own tr[data-k]'), an = row?.closest<HTMLElement>('.an'); H.light(row && an === cur ? row.dataset.k! : steady()) }; document.addEventListener('pointerover', lit); document.addEventListener('focusin', lit); document.documentElement.addEventListener('pointerleave', () => H.light(steady()));
    document.addEventListener('keydown', e => { if (e.altKey && ['KeyB', 'KeyT', 'KeyW'].includes(e.code) || (e.ctrlKey || e.metaKey) && e.code === 'KeyZ' && e.target !== ta() /* a drawing just kept is taken back */) { e.preventDefault(); e.stopImmediatePropagation(); H.key(e) } else if (e.key === 'Escape') H.key(e) /* a pick on the chart ends */; else if (e.key === 'Enter') { const row = (e.target as Element).closest?.<HTMLElement>('.dy tr[data-k],tr[data-c]'); if (row?.dataset.c) press(row); else if (row) look(row) } }, true);
    void base.logos().then(x => { logos = x; box(); document.querySelectorAll<HTMLElement>('.an').forEach(dress) }).catch(() => { /* its two letters stand */ });
  }
  /** the send button stops while a question is under way; the page itself takes it for one that waits for words */
  const kept = new MutationObserver(() => { const b = $('.cp .stop'); if (b?.ariaDisabled === 'true') b.ariaDisabled = 'false' });
  const busy = (is: boolean) => { const b = $('.cp [type=submit]'); if (!b) return; b.classList.toggle('stop', is); b.setAttribute('aria-label', is ? 'Stop' : 'Send'); if (is) { b.dataset.was = b.innerHTML; b.innerHTML = STOP; b.setAttribute('aria-disabled', 'false') } else if (b.dataset.was) { b.innerHTML = b.dataset.was; delete b.dataset.was } };
  const short = (n: string) => n.replace(/^DeepSeek /, '');
  return { ...base, hello, shown, stands, start: () => base.start().then(s => ({ ...s, models: s.models.map(m => ({ ...m, name: short(m.name) })) })), suggest: xs => xs[0] === FIRST[0] ? hello().next.slice(0, 3) : xs,
    ask: async (q: string, turns: Turn[], model: string, level: string, selected: string, chat: string) => {
      const o = on(); asking = chart; const me = [...document.querySelectorAll<HTMLElement>('.me')].pop(); if (me && o && 'from' in o && o.from) me.insertAdjacentHTML('afterbegin', `<small><i class="sq"></i>${span(o.from, o.to!)}</small>`);
      busy(true); try { return await Promise.race([base.ask(q, turns, model, level, selected, chat, o && { ...o, shown: H.shown().map(({ id, params }) => ({ id, params })) } as typeof o).then(r => (r.by ? { ...r, by: { ...r.by, name: short(r.by.name) } } : r)).then(r => r.kind === 'days' && r.alike && r.next && r.stock === chart?.t && !likeOf({ r } as State)?.near.length ? { ...r, next: { id: r.next.id.slice(0, 1), en: r.next.en.slice(0, 1) } } /* none: nothing came after them */ : r), new Promise<never>((_, no) => { stop = () => no(new Said('Stopped. The answer was not waited for.')) })]) } finally { stop = null; busy(false) } },
    go: route => { if (route === 'terminal') { let t = ''; try { t = localStorage.getItem('ml.symbol') ?? '' } catch { /* storage off */ } if (t) H.open(t) } else H.go(route) } };
}
const TREND = /\b(?:tren(?:d|nya|d-?nya)?|trend\s?line|garis tren\w*)\b/i;
