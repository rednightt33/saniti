/* The new Screener's page (EXEC.md EXEC-SCREENER-SIMPLE), on the look of option B. Every filter is one sentence: an
   indicator, its settings, and one of three questions (catalog.json):
     a number  "RSI (14) less than 30"                      greater, less, between, not in, crosses above or below
     a line    "Price vs SMA (50) crosses above, 5 days"    above, below, crosses above or below
     a signal  "Hammer, 5 days"                             seen within the last n days
   It knows the catalog and the calls of api.ts, nothing else. */
import { MENUS, menuOf } from './menus.ts';
import { equalColumns } from './columns.ts';
import { esc, fmtValue, hue, nf, slug, type ValueFormat } from '../../screener/src/format.ts';
import { cls, pct, rp } from '../../shared/fmt.ts';
import { orderRows, sortClick, sortMark, sortNote, type SortKey } from '../../shared/table-sort.ts';
import { rankSearch, searchCache } from '../../shared/indicator-search.ts';
import { anyClass, brokerRow, brokerTitle } from '../../shared/broker-picker.ts';
import '../../shared/focus-modality.ts';
import '../../shared/table-rove.ts';
import { everySeen, onSeen } from '../../shared/seen.ts';
import { EDGE_MARK } from '../../shared/edge-mark.ts';
import { DAY, atTf, fits, seriesKey, unitOf as unitIn } from './keys.ts';
import { LINE_DAYS, falls, pointsOf } from './line.ts';
import { TF, inTf, optT, step } from './tf.ts';
import { Said, type Answer, type Api, type Ask, type Catalog, type Cell, type Cond, type Edge, type Filter, type Ind, type Meta, type Row, type Uni } from './api.ts';

const $ = (id: string) => document.getElementById(id) as HTMLElement, NMAX = 20, CMAX = 20, NEW = 'Untitled screen';
const store = { get: <T>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k)!) ?? d } catch { return d } }, /** whether the browser took it */ set: (k: string, v: unknown): boolean => { try { localStorage.setItem(k, JSON.stringify(v)); return true } catch { return false } } };

/** a value of an account is kept with it in 64 KB (app/preferences.py VALUE_BYTES), counted as the text of a JSON string: every quote escaped, a name in UTF-8. A longer one is not taken, so the saved screens stay under it */
const SAVED_MOST = 65_000, kept = (v: unknown) => new TextEncoder().encode(JSON.stringify(JSON.stringify(v))).length;

declare const __EDGE_IDS__: string[];                   // vite.config.ts

export async function start(api: Api, cat: Catalog, edge?: Edge) {
const byId = new Map(cat.indicators.map(i => [i.id, i])), freshUni = (): Uni => ({ idx: [], sec: [], ind: [], grp: [], cap: [null, null], adv: 1, price: 50, stale: false, brk: false, radar: {}, liquid: false });
/** the columns beside the conditions' own: these three until a person chooses (the user 2026-12-26: "add the columns by default"). They give way one after the other, the last first,
    where the table would have to be scrolled sideways or its gaps could not be equal (UI_TABLES_LAYOUT.md T1); a column a person chose never does. A choice is kept behind a mark, so one kept
    before they came does not hide them */
const USUAL = ['d5', 'line', 'vol'], CHOSEN = '2', colsOf = (xs: string[]) => [...new Set(xs[0] === CHOSEN ? xs : [...USUAL, ...xs])];
const S = { name: NEW, src: null as null | { k: 'preset' | 'mine'; id: string }, dirty: false, logic: 'all' as Ask['logic'], need: 2, cards: [] as Cond[], uni: freshUni(), q: '', sort: [] as SortKey[], page: 1, per: 25, near: false, pick: null as string | null, sel: new Set<string>(), cols: colsOf(store.get<string[]>('scrn.cols', [])) };
const V = { /** the server has another list of indicators than this page */ moved: false, /** the open screen as it was opened */ base: '', wide: 0, sig: '', busy: false, err: '', tab: 'cond', hide: false, rename: false, detail: true, open: new Set<string>(), left: null as number | null, mtab: 'grp' as 'grp' | 'ind', fit: 13, less: 0, fits: new Map<string, number>(), fitted: '', order: store.get<string[]>('scrn.order', []) };
/** M: the newest data the server told of; D: the data the stocks on the page are of (a newer table waits for the next answer) */
let M: Meta = await api.meta(false), D: Meta = M, R: Answer | null = null, lastAsk: Ask | null = null, W: Row | null = null, saved = store.get<any[]>('scrn.saved', []), watch = new Set<string>(), logos: Record<string, string> = {}, counts: Record<string, number> = {}, uid = 0;

/* ---- words ---- */
const ic = (n: string, c = '') => `<svg class="ic ${c}" aria-hidden="true"><use href="#i-${n}"/></svg>`, chevL = '<svg class="ic" style="transform:rotate(180deg)" aria-hidden="true"><use href="#i-chevr"/></svg>';
const xb = (l: string, a: string) => `<button type="button" class="iconbtn" data-a="${esc(a)}" aria-label="${esc(l)}" title="${esc(l)}">${ic('x')}</button>`;
const sw = (on: boolean, l: string, a: string) => `<button type="button" class="switch${on ? ' on' : ''}" role="switch" aria-checked="${on}" aria-label="${esc(l)}" data-a="${esc(a)}"></button>`;
const seg = (xs: [string, string][], on: string, l: string, a: string) => `<div class="seg sm" role="group" aria-label="${esc(l)}">${xs.map(([k, t]) => `<button type="button" data-a="${esc(a + ':' + k)}"${k === on ? ' class="on"' : ''} aria-pressed="${k === on}">${esc(t)}</button>`).join('')}</div>`;
const srch = (ph: string, id: string, v = '') => `<label class="srch">${ic('search')}<input class="inp" type="text" id="${id}" placeholder="${ph}" aria-label="${ph}" value="${esc(v)}" autocomplete="off" spellcheck="false"></label>`;
const opts = (xs: [string, string, boolean?][], cur: string) => xs.map(([v, t, no]) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}${no ? ' disabled' : ''}>${esc(t)}</option>`).join('');
const pl = (n: number, w: string) => `${nf(n)} ${w}${n === 1 ? '' : 's'}`, day = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', '');
const plain = (x: number) => (x < 0 ? '−' : '') + Math.abs(x).toLocaleString('en-US', { maximumFractionDigits: 4 });
const pctH = (v: number | null) => v == null ? '—' : `<span class="${cls(+v.toFixed(2))}">${pct(v)}</span>`;
/** a figure in its unit */
const FMT: Record<string, ValueFormat> = { '%': 'pct_signed', pts: 'pts', 'Rp B': 'idr', 'Rp T': 'idr', 'Rp M': 'idr', Rp: 'price', '×': 'multiple', shares: 'volume', lots: 'volume', days: 'count', brokers: 'count', SD: 'fraction' };
const fig = (x: number | null, u: string, ch = false) => x == null ? '—' : (ch && x > 0 && u !== '%' && u !== 'pts' ? '+' : '') + fmtValue(x * (u === 'Rp T' ? 1e12 : u === 'Rp B' ? 1e9 : u === 'Rp M' ? 1e6 : 1), FMT[u] ?? (Math.abs(x) < 10 ? 'fraction' : 'index'));

const ind = (c: Cond) => byId.get(c.i)!, flt = (c: Cond) => ind(c).f.find(f => f.k === c.f)!, unitOf = (c: Cond) => unitIn(ind(c), flt(c), c.p);
const isX = (c: Cond) => c.op === 'xu' || c.op === 'xd', dated = (c: Cond) => isX(c) || c.op === 'in', LINE1 = (c: Cond) => ind(c).p[0];
const OPS = (f: Filter): [string, string][] => f.kind === 'number' ? [['gt', 'Greater than'], ['lt', 'Less than'], ['bt', 'Between'], ['no', 'Outside'], ...(f.x ? [['xu', 'Crosses above'], ['xd', 'Crosses below']] as [string, string][] : [])] : f.kind === 'line' ? [['ab', 'Above'], ['be', 'Below'], ['xu', 'Crosses above'], ['xd', 'Crosses below']] : [['in', 'Appeared']];
/** a change over 5 or 10 days is compared with a number, not crossed: the 21 days kept a figure hold the value's crosses (stage 0) */
const opsOf = (c: Cond) => OPS(flt(c)).filter(o => !(c.sh && o[0][0] === 'x'));
const opT = (c: Cond) => OPS(flt(c)).find(o => o[0] === c.op)![1], ago = (n: number | null, tf: string) => n == null ? '—' : n === 0 ? tf === DAY ? 'Today' : 'Last candle' : `${pl(n, step(tf))} ago`, inN = (c: Cond) => c.n === 1 ? c.tf === DAY ? 'today' : 'on the last candle' : `within ${c.n} ${step(c.tf)}s`;
/** the indicators read on the day's candles only: broker data, a stock's own row, a rank among all stocks */
const dayOnly = (i: Ind) => i.id in M.day_only, nameOf = (c: Cond) => inTf(ind(c).n, c.tf), headOf = (c: Cond) => inTf(ind(c).h, c.tf);
const brName = (c: Cond) => c.br, setT = (c: Cond) => ind(c).p.filter(p => !(flt(c).two && p === LINE1(c))).map(p => { const o = p.o[c.p[p.k]]; return o.b ? 'Broker ' + brName(c) : p.len ? `length${/ and /.test(o.t) ? 's' : ''} ${o.t}` : optT(o, c.tf) }).concat(flt(c).two ? [`lengths ${LINE1(c).o[c.p.period].t} and ${LINE1(c).o[c.two].t}`] : []);
const uT = (u: string) => u === '%' || u === '×' ? u : u ? ' ' + u : '', val = (c: Cond, x: number | null) => x == null ? '…' : unitOf(c).startsWith('Rp') ? `Rp ${plain(x)}${x ? unitOf(c).slice(3) : ''}` : plain(x) + uT(unitOf(c));
/** the filter as a sentence, without the indicator's name */
const rule = (c: Cond) => { const f = flt(c), one = ind(c).f.length === 1; return f.kind === 'number' ? `${one ? '' : inTf(f.l, c.tf) + ': '}${c.sh ? `${c.sh}-${step(c.tf)} change ` : ''}${opT(c).toLowerCase()} ${c.op === 'bt' || c.op === 'no' ? `${val(c, c.v)} ${c.op === 'bt' ? 'and' : 'to'} ${val(c, c.v2)}` : val(c, c.v)}${isX(c) ? ', ' + inN(c) : ''}` : f.kind === 'line' ? `${f.a} ${opT(c).toLowerCase()} ${inTf(f.b!, c.tf)}${isX(c) ? ', ' + inN(c) : ''}` : `${one ? 'Appeared' : inTf(f.l, c.tf)}${f.pick ? ' ' + f.pick.find(p => p.v === c.pick)!.t : ''} ${f.st && c.n === 1 ? 'now' : inN(c)}` };
/** its data does not reach back far enough in this publication: no stock has the figure, which is not the condition's doing */
const waits = (c: Cond) => !!M.waiting?.length && M.waiting.includes(atTf(seriesKey(ind(c), { f: c.f, p: c.p, ...(flt(c).two ? { two: c.two } : {}), ...(flt(c).pick ? { pick: c.pick } : {}) }), c.tf)), noData = (c: Cond) => `${ind(c).n} has no figures with these settings yet: its data does not go back far enough.`;
const cap1 = (t: string) => t[0].toUpperCase() + t.slice(1), restN = (i: Ind) => { const p = i.n.split(' · '); return p.length > 1 ? p.filter(x => x !== i.h && x.length > 1) : [] }, sum = (c: Cond) => [cap1(rule(c)), ...(c.tf === DAY ? [] : [c.tf]), ...setT(c)].join(' · '), line = (c: Cond) => [...restN(ind(c)), sum(c)].join(' · ');
const cellT = (c: Cond, x: Cell | undefined) => { const f = flt(c); if (!x || x.na) return '—'; if (dated(c)) return x.ok ? f.st && x.ago === 0 ? 'Yes' : ago(x.ago, c.tf) : 'No'; if (f.kind === 'number') return fig(x.v, unitOf(c), !!c.sh); return x.v == null ? '—' : Math.abs(x.v) < 1e-6 || f.a !== 'Price' && f.a !== 'Volume' && !f.a!.startsWith('Fast') ? x.v > 0 ? 'Above' : 'Below' : fmtValue(x.v, 'pct_signed') };
const parts = (t: string) => t.split(' · ').map(p => p.length <= 20 ? `<em class="nb">${esc(p)}</em>` : esc(p)).join('\u00a0· ');
const bad = (c: Cond): string => { const f = flt(c); if (f.kind === 'number') { if (c.v == null) return 'Type a number.'; if (c.op === 'bt' || c.op === 'no') { if (c.v2 == null) return 'Type both numbers.'; if (c.v2 <= c.v) return 'The second number must be the higher one.' } } if (f.two && c.two <= c.p[LINE1(c).k]) return `The fast length must be the shorter one: ${LINE1(c).o[c.p[LINE1(c).k]].t} against ${LINE1(c).o[c.two].t}.`; return dated(c) && !(Number.isInteger(c.n) && c.n >= 1 && c.n <= NMAX) ? `Type a whole number of ${step(c.tf)}s from 1 to ${NMAX}.` : '' };

/* ---- conditions ---- */
const make = (i: Ind, over: Partial<Cond> = {}): Cond => { const c = { id: 'c' + ++uid, i: i.id, f: i.d, op: '', v: 0, v2: null, n: 5, p: Object.fromEntries(i.p.map(p => [p.k, p.d])), sh: 0, br: 'YP', two: 0, pick: '', tf: DAY, on: true, ...over } as Cond; return fit(c, true) };
/** another filter of the indicator: its operator and numbers start at its own */
function fit(c: Cond, first = false) {
  const f = flt(c); if (!OPS(f).some(o => o[0] === c.op)) c.op = f.kind === 'number' ? f.op! : f.kind === 'line' ? 'ab' : 'in';
  if (f.kind === 'number') { if (!first) { c.v = f.v!; c.v2 = null } else if (c.v === 0 && !('v0' in c)) c.v = c.v || f.v!; if (!f.ch) c.sh = 0 } else c.sh = 0;
  if (f.two && !c.two) { const n = LINE1(c).o.length - 1; if (c.p.period === n) c.p.period = n - 1; c.two = Math.min(n, c.p.period + 2) } if (f.pick && !f.pick.some(p => p.v === c.pick)) c.pick = f.pick[f.pick.length - 1].v; if (f.st && !first) c.n = 1; if (f.kind === 'signal' && f.st && first && !('n0' in c)) c.n = c.n === 5 ? 1 : c.n; return c;
}
const fromPre = (q: any): Cond => { const i = byId.get(q.i)!, ix = (k: string, t: string) => i.p.find(p => p.k === k)!.o.findIndex(o => o.t === t); const c = make(i, { f: q.f, op: q.op }); if (q.v != null) c.v = q.v; c.v2 = q.v2 ?? null; c.n = q.n ?? c.n; c.sh = q.sh ?? 0; for (const [k, t] of Object.entries(q.p ?? {})) c.p[k] = ix(k, t as string); if (q.br) c.br = q.br; if (q.two) c.two = ix('period', q.two); return c };
const colN = new Map<string, number>(), colorOf = (id: string) => { if (!colN.has(id)) { const used = new Set(S.cards.filter(c => c.id !== id).map(c => colN.get(c.id))); let n = 0; while (used.has(n)) n++; colN.set(id, n) } return `var(--c${colN.get(id)! % 6 + 1})` };
const act = () => S.cards.filter(c => c.on), ask = (): Ask => ({ ...(cat.shape ? { shape: cat.shape } : {}), logic: S.logic, need: Math.max(1, Math.min(S.need, act().length)), conds: act().map(c => ({ ...c, p: { ...c.p } })), uni: structuredClone(S.uni) /* kept as what the table was asked (`lastAsk`), while the filters go on changing */ });
const blocked = () => act().find(bad), presetOf = () => S.src?.k === 'preset' ? cat.presets.find(p => p.id === S.src!.id) : undefined;
const defOf = () => ({ logic: S.logic, need: S.need, cards: S.cards.map(c => ({ ...c, p: { ...c.p } })), uni: JSON.parse(JSON.stringify(S.uni)) as Uni });
function load(name: string, src: typeof S.src, d: { cards: Cond[]; uni?: Partial<Uni>; logic?: Ask['logic']; need?: number }) {
  // a saved screen may be older than the list of indicators: what the list no longer has is left out and named, a setting it does not know is the default
  const lost = new Set<string>(), cards = d.cards.flatMap(c => { const i = byId.get(c.i); if (!i?.f.some(f => f.k === c.f)) { lost.add(i ? i.n : 'an indicator that is no longer in the list'); return [] } return [{ ...c, tf: M.timeframes.includes(c.tf) ? c.tf : DAY, p: Object.fromEntries(i.p.map(q => [q.k, q.o[c.p?.[q.k]] ? c.p[q.k] : q.d])) }] });
  if (lost.size) setTimeout(() => toast(`${name} opened without ${[...lost].join(', ')}: this condition is no longer offered.`, () => {}, 'OK'));
  colN.clear(); Object.assign(S, { name, src, dirty: false, cards, uni: { ...freshUni(), ...d.uni }, logic: d.logic ?? 'all', need: d.need ?? 2, sort: [], page: 1 }); S.cards.forEach(c => colorOf(c.id)); V.open.clear(); V.tab = 'cond'; V.base = lost.size ? '' : def(); S.dirty = lost.size > 0 }
/** what a person changes of a screen, as one text: a change taken back leaves it as it was opened */
const def = () => JSON.stringify([S.logic, S.logic === 'some' ? S.need : 0, S.cards.map(({ td, ...c }) => c), S.uni]);

/* ---- the answer follows every change; a wrong number, or an answer that does not come, keeps the last one ---- */
let seq = 0, ansN = 0, held: Cond[] = [], asked = '', asking = '', leftN = 0, lookedAt = Date.now(), looking = false;
/* "Screen now", as on main (the user 2026-12-26, UD916: "Setelah Screen now"): a change does not replace the stocks; they stay,
   marked, until the button, Alt+S or Ctrl+Enter. A change taken back leaves nothing to screen. */
const askKey = () => JSON.stringify(ask()), older = () => !!R?.table && !!M.table && R.table !== M.table, pend = () => !!R && (askKey() !== asked || older()), heldNow = () => pend() ? held : held.filter(c => S.cards.some(x => x.id === c.id)), left = () => pend() ? V.left ?? R!.eligible : R?.eligible ?? M.total;
/** how many stocks the filter bar leaves is told while a person chooses, before the screen runs */
async function countLeft() { const n = ++leftN, xs = await api.counts([{ logic: 'all', need: 1, conds: [], uni: S.uni }]).catch(() => null); if (xs && n === leftN && xs[0] !== V.left) { V.left = xs[0]; bar(); if (popK) drawPop() } }
async function follow() {
  const n = ++seq, a = ask(), k = askKey(); let r: Answer, w: Row | null = null;
  try { r = await api.screen(a); if (n !== seq) return false; const o = R, h = held; R = r; held = a.conds; const xs = shown(), t = xs.some(x => x.t === S.pick) ? S.pick : xs[0]?.t ?? null; if (t) w = r.rows.find(x => x.t === t) ?? await api.why(t, a); if (n !== seq) { if (R === r) { R = o; held = h } return false } S.pick = t; W = w; ansN++; V.err = ''; asked = k; lastAsk = a; V.left = r.eligible; for (const t of [...S.sel]) if (!r.rows.some(x => x.t === t)) S.sel.delete(t); if (!r.table || r.table === M.table) D = M; else { M = await api.meta(S.uni.liquid).catch(() => M); if (r.table === M.table) { D = M; tally() } } return true }
  catch (e) { if (n !== seq) return false; V.err = e instanceof Said ? e.message : 'Check your connection, then try again.'; return true }
}
const sortVal = (r: Row, k: string): number | string | null => { if (k === 'sym') return r.t; if (k === 'last') return r.last; if (k === 'd1') return r.chg; if (k === 'adv') return r.adv; if (k === 'cap') return r.cap; if (k === 'd5') return r.d5 ?? null; if (k === 'line') return r.d30 ?? null; if (k === 'vol') return r.vol ?? null; if (k === 'sector') return r.sector; if (k === 'industry') return r.industry; if (k === 'met') return r.met; const c = held.find(x => 'c:' + x.id === k), x = c && r.cells[c.id]; return !x || x.na ? null : dated(c!) ? x.ok ? -(x.ago ?? 0) : null : x.v };
const byKey = (a: Row, b: Row, { k, dir }: SortKey) => { const x = sortVal(a, k), y = sortVal(b, k); if (x == null || y == null) return x === y ? 0 : x == null ? 1 : -1; return (typeof x === 'string' ? x.localeCompare(y as string) : x - (y as number)) * dir }, tie = (a: Row, b: Row) => (b.cap ?? 0) - (a.cap ?? 0) || a.t.localeCompare(b.t);
const sorts = (): SortKey[] => { const xs = S.sort.filter(x => !x.k.startsWith('c:') || held.some(c => 'c:' + c.id === x.k)); return xs.length ? xs : held.length ? [{ k: 'met', dir: -1 }] : [] };
function shown() { const q = S.q.trim().toLowerCase(), xs = (R?.rows ?? []).filter(r => (S.near || r.met >= R!.need) && (!q || r.t.toLowerCase().includes(q) || r.name.toLowerCase().includes(q))), o = (ys: Row[]) => orderRows(ys, sorts(), byKey, tie); return [...o(xs.filter(r => r.met >= R!.need)), ...o(xs.filter(r => r.met < R!.need))] }

/* ---- drawing: a part is written again only when its text changed, and then only the nodes that differ, so the row, the
   field in use, its cursor and the scroll places stay (PAGE_PERFORMANCE.md rule 3) ---- */
const drawn = new WeakMap<Element, string>(), tpl = document.createElement('template'), keyOf = (n: Node | null) => n instanceof Element ? n.getAttribute('data-key') || n.id || null : null;
function kids(a: Node, b: Node) {
  const want = new Set([...b.childNodes].map(keyOf).filter(Boolean)), have = new Map<string, Element>();
  for (const c of [...a.childNodes]) { const k = keyOf(c); if (k) { if (want.has(k)) have.set(k, c as Element); else c.remove() } }
  let cur: ChildNode | null = a.firstChild; const skip = () => { while (cur?.nodeName === 'COLGROUP') cur = cur.nextSibling };
  for (const n of [...b.childNodes]) { skip(); const k = keyOf(n), m = k ? have.get(k) : cur && !keyOf(cur) && cur.nodeName === n.nodeName ? cur : null;
    if (!m) { a.insertBefore(n, cur); continue } if (m === cur) cur = cur!.nextSibling; else a.insertBefore(m, cur); same(m, n) }
  while (cur) { const n: ChildNode | null = cur.nextSibling; if (cur.nodeName !== 'COLGROUP') cur.remove(); cur = n }
}
function same(a: Node, b: Node) {
  if (a.nodeType !== 1) { if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue; return }
  const x = a as HTMLInputElement, y = b as HTMLInputElement, rove = x.hasAttribute('data-rove');
  for (const t of [...y.attributes]) if (x.getAttribute(t.name) !== t.value && !(rove && t.name === 'tabindex')) x.setAttribute(t.name, t.value);
  for (const t of [...x.attributes]) if (!y.hasAttribute(t.name) && t.name !== 'style' && t.name !== 'data-rove') x.removeAttribute(t.name);
  if (x.nodeName === 'INPUT') { if (x.type === 'checkbox') x.checked = y.hasAttribute('checked'); else if (x !== document.activeElement && x.value !== (y.getAttribute('value') ?? '')) x.value = y.getAttribute('value') ?? ''; return }
  kids(x, y); if (x.nodeName === 'SELECT') { const v = [...(x as unknown as HTMLSelectElement).options].find(o => o.hasAttribute('selected'))?.value; if (v != null && x.value !== v) x.value = v }
}
const STOPS = 'button:not([disabled]),input,select,tr[tabindex]', stops = (h: Element) => [...h.querySelectorAll<HTMLElement>(STOPS)];
function draw(host: Element, html: string) {
  if (drawn.get(host) === html) return false; drawn.set(host, html); tpl.innerHTML = html; const act = document.activeElement, at = act && act !== host && host.contains(act) ? stops(host).indexOf(act as HTMLElement) : -1;
  kids(host, tpl.content); if (at >= 0 && !host.contains(document.activeElement)) land(host, at); return true;
}
/** the focus on the control nearest to the place it was lost at; without one, on the button that screens */
function land(host: Element | null, at = 0) { const xs = host ? stops(host).filter(e => e.offsetParent && e.tabIndex >= 0) : []; (xs[Math.min(at, xs.length - 1)] ?? document.querySelector<HTMLElement>('[data-a="now"]'))?.focus({ preventScroll: true }) }
const wipe = (host: Element) => { drawn.delete(host); host.innerHTML = '' };
const told = (e: unknown) => e instanceof Said ? e.message : 'Check your connection, then try again.';
let toastT = 0, undoFn: (() => void) | null = null;
function toast(t: string, undo?: () => void, label = 'Undo') { draw($('toast'), `<div class="toast" role="status"><span>${esc(t)}</span>${undo ? `<button type="button" data-a="undo">${label}</button>` : ''}</div>`); undoFn = undo ?? null; clearTimeout(toastT); toastT = window.setTimeout(() => wipe($('toast')), undo ? 6000 : 2600) }

/** the candles of the shorter timeframes have a day of their own, told when a screen uses them; the Radar's is in its menu, and here only when it is
    not the prices' (a filter chosen moves nothing: ERRORS M1241) */
const own = (d: string | null | undefined, t: string, why: string) => d ? `<span class="pill ${d < D.price ? 'warn' : 'pos'}" title="${why}"><span class="dot"></span>${t} ${day(d)}</span>` : '';
const intraday = () => { const tfs = [...new Set(act().map(c => c.tf).filter(t => t !== DAY))]; return own(tfs.map(t => D.frames[t]?.through).filter(Boolean).sort()[0], 'Intraday up to', 'The 4-hour, 1-hour and 15-minute candles come a little after the day\'s prices') }, radarOf = () => radOn().length && D.radar_date && D.radar_date < D.price ? own(D.radar_date, 'Radar of', 'The Radar\'s lists are made once a day, from prices and broker data') : '';
/** green when there is something to screen; else it says that the table is right, or why it cannot run */
function nowBtn() { const b = blocked(), wait = V.busy && asking === askKey(), go = pend() && !b && !wait; return `<button type="button" class="btn now${go ? ' ready' : ''}" data-a="now" aria-keyshortcuts="Alt+S Control+Enter"${go ? '' : ' aria-disabled="true"'} title="${esc(go ? older() && askKey() === asked ? 'Newer data is ready: read the stocks again (Alt+S)' : 'Run the screen and update the table (Alt+S)' : b ? `${ind(b).n} needs a number first` : wait ? 'Screening the conditions' : 'The table matches the screen')}">${ic('a-play')}<span>${wait ? 'Screening…' : pend() ? 'Screen now' : 'Up to date'}</span><kbd>Alt+S</kbd></button>` }
function head() {
  const p = presetOf(), kind = p ? `Preset · ${p.cat}` : S.src?.k === 'mine' ? 'My screen' : 'Custom screen';
  draw($('head'), `<div class="hd-t"><h1>Market Screener</h1><p class="scn"><span>Screen</span>${V.rename ? `<input class="inp" type="text" id="rn" value="${esc(S.name)}" maxlength="60" aria-label="Screen name">` : `<button type="button" class="ttl hit" data-a="rename" title="${esc(S.name)}. Click to rename.">${esc(S.name)}</button>`}<span class="pill cat c-${p ? p.cat : 'My'}">${kind}${S.dirty && S.src ? ' · edited' : ''}</span></p></div>
<div class="actions"><div class="pills"><span class="pill pos"><span class="dot"></span>Prices up to ${day(D.price)}</span><span class="pill warn" title="Foreign and broker figures come from broker data, which can be some days behind the prices"><span class="dot"></span>Broker data up to ${day(D.broker)}</span>${S.cards.some(c => ind(c).sub === 'Trade flow') ? `<span class="pill warn" title="Aggressive buy and sell figures come from their own data, which has its own date"><span class="dot"></span>Trade data up to ${day(D.trade)}</span>` : ''}${intraday()}${radarOf()}</div>
${nowBtn()}<button type="button" class="btn go" data-a="add" aria-haspopup="dialog" aria-keyshortcuts="Alt+T Alt+A" title="Open the list of indicators (Alt+T)">${ic('a-plus')}Add indicator<kbd>Alt+T</kbd></button><button type="button" class="btn" data-a="reset">${ic('a-reset')}Reset</button><button type="button" class="btn" data-a="save">${ic('a-save')}Save screen</button></div>`);
  if (V.rename) { const i = $('rn') as HTMLInputElement; if (document.activeElement !== i) { i.focus(); i.select() } }
}

/* ---- the builder ---- */
const wrong = (c: Cond, k: 'v' | 'v2' | 'n') => k === 'v' ? c.v == null : k === 'v2' ? c.v2 == null || c.v != null && c.v2 <= c.v : !(Number.isInteger(c.n) && c.n >= 1 && c.n <= NMAX);
const nin = (c: Cond, k: 'v' | 'v2' | 'n', l: string) => `<input class="inp num" type="number" step="${k === 'n' ? 1 : 'any'}"${k === 'n' ? ` min="1" max="${NMAX}"` : ''} data-c="${c.id}" data-k="${k}" value="${c[k] ?? ''}" aria-label="${esc(l)}"${wrong(c, k) ? ' aria-invalid="true"' : ''}>`, unit = (t: string) => t ? `<span class="unit">${esc(t)}</span>` : '';
const sel = (c: Cond, k: string, l: string, xs: [string, string, boolean?][], cur: string, cls = '') => `<select class="sel ${cls}" data-c="${c.id}" data-k="${k}" aria-label="${esc(l)}">${opts(xs, cur)}</select>`;
const KIND = { number: 'A number', line: 'Above or below a line', signal: 'A signal' };
/** the filters of an indicator, one menu: a number that can be looked at as its change is three choices */
const one1 = (c: Cond) => ind(c).p.some(p => p.o[c.p[p.k]].b), fltOpts = (i: Ind, k: string, tf: string, one1 = false): [string, string][] => { const ns = i.f.filter(f => f.kind === 'number').length; return i.f.filter(f => f.kind === k && !(one1 && f.nb)).flatMap(f => { const one = k === 'number' && ns === 1, l = one && (i.f.length === 1 || f.l === i.n) ? 'Value now' : inTf(f.l, tf), d = step(tf); return f.ch ? [[f.k + '|0', l], [f.k + '|5', one ? `5-${d} change` : `5-${d} change, ${l.toLowerCase()}`], [f.k + '|10', one ? `10-${d} change` : `10-${d} change, ${l.toLowerCase()}`]] : [[f.k + '|0', l]] as [string, string][] }) as [string, string][] };
const hasFlt = (c: Cond) => ind(c).f.length > 1 || !!ind(c).f[0].ch;
const fltSel = (c: Cond, cls = '') => { const i = ind(c), ks = (['number', 'line', 'signal'] as const).filter(k => i.f.some(f => f.kind === k)); const now = i.f.length ? fltOpts(i, flt(c).kind, c.tf).find(o => o[0] === c.f + '|' + c.sh)?.[1] ?? '' : ''; return `<select class="sel ${cls}${now.length > 17 ? ' lg' : ''}" data-c="${c.id}" data-k="f" aria-label="Filter of ${esc(i.n)}">${ks.map(k => { const o = opts(fltOpts(i, k, c.tf, one1(c)), c.f + '|' + c.sh); return ks.length > 1 ? `<optgroup label="${KIND[k]}">${o}</optgroup>` : o }).join('')}</select>` };
/** the unit, after the number: every number of a column then starts on one edge */
const unitT = (u: string) => u === 'pts' ? 'points' : u.replace(/^Rp ([MBT])$/, (_, x) => 'Rp ' + ({ M: 'million', B: 'billion', T: 'trillion' } as Record<string, string>)[x]);
/** a signal is looked for today, or in the last days a person types; a typed 1 keeps the box it is typed in */
const today = (c: Cond) => c.td ?? c.n === 1, whenSel = (c: Cond) => sel(c, 'when', 'When', [['now', c.tf === DAY ? 'Today' : 'Last candle'], ['in', 'In the last']], today(c) ? 'now' : 'in');
/** the numbers a filter takes, in the unit of its indicator */
const numbers = (c: Cond) => { const f = flt(c), u = unitT(unitOf(c)), two = c.op === 'bt' || c.op === 'no', ln = (k: 'v' | 'v2' | 'n', l: string, t: string) => `<label class="vrow" data-key="${k}">${nin(c, k, l)}${unit(t)}</label>`; return (f.kind === 'number' ? ln('v', two ? 'From' : 'Number', two ? (u + ' to').trim() : u) + (two ? ln('v2', 'To', u) : '') : '') + (isX(c) ? ln('n', cap1(step(c.tf)) + 's back', `${step(c.tf)}${c.n === 1 ? '' : 's'} back`) : f.kind === 'signal' && !today(c) ? ln('n', cap1(step(c.tf)) + 's', step(c.tf) + (c.n === 1 ? '' : 's')) : '') };
/** `len`: how far back the indicator looks ("SMA length"); it says which line or figure is meant, so it stands with the value, not among the settings (UD926) */
type Fld = { k: string; l: string; xs: [string, string, boolean?][]; cur: string; len?: 1 };
const brT = (code: string) => { const b = M.brokers.find(x => x.code === code); return b ? brokerTitle(b) : code };
const fld = (c: Cond, x: Fld) => x.k === 'br' ? `<button type="button" class="sel num brb" data-a="menu:br:${c.id}" aria-haspopup="dialog" aria-expanded="${popK === 'br:' + c.id}" aria-label="Broker: ${esc(brT(c.br))}" title="${esc(brT(c.br))}"><span>${esc(brT(c.br))}</span></button>` : sel(c, x.k, x.l, x.xs, x.cur, 'num');
/** the settings, the timeframe first where the indicator has a choice of it; in the Add window it says which ones are on the screen already */
const fields = (c: Cond): Fld[] => { const f = flt(c), i = ind(c), out: Fld[] = dayOnly(i) ? [] : [{ k: 'tf', l: 'Timeframe', xs: M.timeframes.map(t => [t, TF[t] + (A.on && t !== c.tf && added(i, t) ? ' (added)' : '')]), cur: c.tf }]; for (const p of i.p) { out.push({ k: 'p.' + p.k, len: p.len, l: f.two && p === LINE1(c) ? 'Fast ' + p.l : inTf(p.l, c.tf), xs: p.o.map((o, n) => [String(n), optT(o, c.tf), !fits(o.s, M.frames[c.tf])]), cur: String(c.p[p.k]) }); if (p.o[c.p[p.k]].b) out.push({ k: 'br', l: 'Broker', xs: [], cur: c.br }); if (f.two && p === LINE1(c)) out.push({ k: 'two', len: 1, l: 'Slow ' + p.l, xs: p.o.map((o, n) => [String(n), o.t]), cur: String(c.two) }) } return out };
const box = (c: Cond, x: Fld) => `<label class="pf${x.k === 'br' ? ' w2' : ''}" data-key="${x.k}"><span title="${esc(x.l)}">${esc(x.l)}</span>${fld(c, x)}</label>`, lens = (c: Cond) => fields(c).filter(x => x.len).map(x => box(c, x)).join(''), others = (c: Cond) => fields(c).filter(x => !x.len).map(x => box(c, x)).join('');
/** how to read it, and what its length is */
const howT = (i: Ind, tf = DAY) => (tf === DAY ? i.how ?? i.desc : (i.how ?? i.desc).split(/(?<=[.!?]) /).filter(s => !/\b(months?|a year|years|trading days)\b/.test(s)).join(' ')) + i.p.filter(p => p.len).map(p => / lengths$/.test(p.l) ? ` ${p.l}: how many days each average looks back.` : ` ${p.l}: how many days it looks back.`).join('');
const why = (i: Ind, tf = DAY) => `<button type="button" class="why hit" data-why="${esc((tf === DAY || !/\bda(y|ys|ily)\b/i.test(howT(i, tf)) ? '' : `With candles of ${TF[tf]}, “days” in this text are candles. `) + howT(i, tf) + (i.g === 'Flow' ? ` Read by the day only: ${i.sub === 'Trade flow' ? 'trade' : 'broker'} data comes once a day, sometimes later than the prices. “Today” and the price in it are those of its last day, ${day(i.sub === 'Trade flow' ? D.trade : D.broker)}.` : ''))}" data-whyt="${esc(inTf(i.n, tf))}" aria-label="How to read ${esc(i.n)}">${ic('why')}</button>`;
function editor(c: Cond) {
  const f = flt(c), i = ind(c), fs = others(c);
  return `<div class="ed"><p class="nt">${esc(inTf(i.desc, c.tf))}${why(i, c.tf)}</p>${fs ? `<div class="pgrid">${fs}</div>` : ''}
${hasFlt(c) ? `<label class="rdy"><span>Filter</span>${fltSel(c)}</label>` : ''}${f.kind === 'signal' ? whenSel(c) : sel(c, 'op', 'Operator', opsOf(c), c.op)}${f.pick ? sel(c, 'pick', inTf(f.l, c.tf), f.pick.map(p => [p.v, p.t]), c.pick) : ''}${numbers(c)}<span class="ferr" role="alert">${esc(bad(c))}</span>${lens(c)}
<div class="mm"><button type="button" class="btn ghost sm" data-a="dup:${c.id}">${ic('a-dup')}Duplicate</button></div></div>`;
}
const passed = (c: Cond) => pend() && c.on && !bad(c) && !V.busy ? 'Not screened yet' : V.busy && c.on && !bad(c) ? 'Counting…' : waits(c) ? esc(noData(c)) : !c.on ? 'Off: not used by this screen' : bad(c) ? 'Waiting for a number' : R?.pass[c.id] == null ? '—' : `<b>${nf(R.pass[c.id])}</b> of ${nf(R.eligible)} pass`;
function card(c: Cond) {
  const i = ind(c), op = V.open.has(c.id) || !!bad(c);
  return `<div class="cd${op ? ' op' : ''}${c.on ? '' : ' off'}" data-card="${c.id}" data-key="${c.id}"><i class="sq" style="background:${colorOf(c.id)}"></i><button type="button" class="nm hit" data-a="card:${c.id}" aria-expanded="${op}" title="${esc(nameOf(c) + '. ' + inTf(i.desc, c.tf))}">${esc(headOf(c))}</button>${sw(c.on, 'Use ' + i.n, 'on:' + c.id)}${xb('Remove ' + i.n, 'del:' + c.id)}<span class="sm" data-sum>${parts(line(c))}</span>${op ? editor(c) : ''}<span class="ps${c.on && !bad(c) && !pend() ? '' : ' q'}">${passed(c)}</span></div>`;
}
const QUICK = ['I13', 'I01', 'I06', 'I09', 'I27', 'I37', 'hi52', 'FL11', 'FL24'];
function builder() {
  const n = act().length, host = $('bld'); host.classList.toggle('rail', V.hide); $('g3').classList.toggle('nob', V.hide);
  if (V.hide) return draw(host, `<button type="button" class="iconbtn" data-a="hide" aria-label="Show the builder" title="Show the builder">${ic('chevr')}</button><span class="vt">${esc(S.name)} · ${pl(n, 'condition')}</span>`);
  const tab = (k: string, t: string, x: number) => `<button type="button" role="tab" data-a="tab:${k}" class="${V.tab === k ? 'on' : ''}" aria-selected="${V.tab === k}">${t}${x ? `<span class="cnt">${x}</span>` : ''}</button>`;
  const b = V.tab === 'cond' ? `<div class="mt"><span>Match</span>${seg([['all', 'All'], ['any', 'Any'], ['some', 'At least']], S.logic, 'How conditions combine', 'logic')}${S.cards.length ? `<button type="button" class="btn ghost sm" data-a="clear">Clear</button>` : ''}</div>${S.logic === 'some' ? `<div class="mt al"><span class="vrow"><select class="sel num" id="need" aria-label="At least this many conditions">${opts(Array.from({ length: Math.max(1, n) }, (_, i) => [String(i + 1), String(i + 1)]), String(Math.min(S.need, Math.max(1, n))))}</select>${unit(`of ${pl(n, 'condition')} must pass`)}</span></div>` : ''}
<button type="button" class="srch addb" data-a="add" aria-haspopup="dialog">${ic('search')}<span class="inp">Add an indicator</span><kbd>/</kbd></button>
<div class="scr" id="condList" data-sc="c">${S.cards.length ? S.cards.map(card).join('') + `<button type="button" class="btn addi" data-a="add" aria-haspopup="dialog">${ic('a-plus')}Add indicator</button>` : `<div class="none"><p>No conditions yet. Pick a preset above, or start with one of these:</p><div class="wrp">${QUICK.map(k => `<button type="button" class="btn pc" data-a="quick:${k}">${ic('a-plus')}${esc(byId.get(k)!.s || byId.get(k)!.n)}</button>`).join('')}</div></div>`}</div>`
    : `<div class="scr" data-sc="s">${saved.length ? saved.map(x => `<div class="itm" data-key="s${x.id}"><div><b title="${esc(x.name)}">${esc(x.name)}</b><small>${pl(x.d.cards.length, 'condition')}, saved ${esc(x.when)}</small></div><button type="button" class="btn sm" data-a="mine:${x.id}">Open</button>${xb('Delete ' + x.name, 'delmine:' + x.id)}</div>`).join('') : '<div class="none"><p>No screens saved yet. Build a screen, then press Save screen.</p></div>'}</div>`;
  draw(host, `<div class="bl-h"><span class="bic">${ic('filter')}</span><b>Screen builder</b><button type="button" class="iconbtn" data-a="hide" aria-label="Hide the builder" title="Hide the builder">${chevL}</button></div><div class="tabs" role="tablist">${tab('cond', 'Conditions', n)}${tab('saved', 'Saved', saved.length)}</div>${b}`);
}

/* ---- the filters and presets ---- */
const LST: Record<string, [keyof Uni, string, string, () => [string, number][]]> = { idx: ['idx', 'Index', 'All indices', () => M.idx], sec: ['sec', 'Sector', 'All sectors', () => M.sec], ind: ['ind', 'Industry', 'All industries', () => M.ind], grp: ['grp', 'Group', 'All groups', () => M.grp] };
const lbl = (k: string) => { const xs = S.uni[LST[k][0]] as string[]; return xs.length ? xs[0] + (xs.length > 1 ? ` +${xs.length - 1}` : '') : LST[k][2] }, radOn = () => Object.keys(S.uni.radar);
const CAPS: [string, number | null, number | null][] = [['Mega', 200, null], ['Big', 50, 200], ['Mid', 10, 50], ['Small', 1, 10], ['Micro', null, 1]], capT = () => { const [a, b] = S.uni.cap, k = CAPS.find(c => c[1] === a && c[2] === b); return a == null && b == null ? 'All sizes' : k ? k[0] + ' cap' : b == null ? `Cap ≥ ${plain(a!)}T` : a == null ? `Cap < ${plain(b)}T` : `Cap ${plain(a)}–${plain(b)}T` };
const sameU = (a: Uni, b: Uni) => JSON.stringify(a) === JSON.stringify(b);
function bar() {
  const u = S.uni, r = radOn().length, more = u.ind.length + u.grp.length + Number(u.stale) + Number(u.brk);
  const F: [string, string, boolean][] = [['radar', r ? `Radar ${r}` : 'Radar', r > 0], ['idx', lbl('idx'), u.idx.length > 0], ['sec', lbl('sec'), u.sec.length > 0], ['cap', capT(), capT() !== 'All sizes'], ['adv', u.adv == null ? 'Any value' : `Value ≥ ${plain(u.adv)}B`, u.adv != null], ['price', u.price == null ? 'Any price' : `Price ≥ ${plain(u.price)}`, u.price != null]];
  const n = `<span class="bx-n" id="cnt"><b>${nf(left())}</b> of ${nf(M.total)}<span class="bx-w"> stocks</span></span>`;
  const mb = (k: string, t: string, on: boolean, c = '', end = !c, title = t) => `<button type="button" class="btn fb f-${k}${on ? ' set' : ''}" title="${esc(title)}" data-a="menu:${k}" aria-haspopup="dialog" aria-expanded="${popK === k}">${c}${/ \+\d+$/.test(t) ? `<span class="fbt">${esc(t.replace(/ \+\d+$/, ''))}</span><span class="fbn">${t.match(/\+\d+$/)![0]}</span>` : `<span class="fbt">${esc(t)}</span>`}${end ? ic('chev') : ''}</button>`, rs = `<button type="button" class="bx-a hit" data-a="ureset" title="Back to the default filters"${sameU(u, freshUni()) ? ' disabled' : ''}>Reset</button>`;
  // the page's head names the screen that is open, so the button only says whether it is a ready-made one
  draw($('bar'), `<div class="bx frow">${mb('presets', 'Presets', !!presetOf(), ic('a-star'), true, presetOf()?.n)}<i class="vl" aria-hidden="true"></i>${F.map(f => mb(f[0], f[1], f[2])).join('')}<span class="fgr">${mb('more', 'More', more > 0, more ? `<span class="cnt">${more}</span>` : ic('filter'))}${n}${rs}</span></div>`);
}

/** a company's logo, else the first two letters of its code (an image that fails gives way to them) */
const face = (t: string) => logos[t] ? `<img src="${esc(edge!.logoSrc(t, logos[t]))}" alt="" loading="lazy" data-logo="${t}">` : t.slice(0, 2);

/* ---- the results ---- */
/** the usual columns that give way stay in the table, hidden (`less`, template.css): nothing is written again for them */
const colsNow = () => S.cols.filter(k => EXTRA[k] && (S.cols[0] === CHOSEN || !USUAL.slice(USUAL.length - V.less).includes(k)));
const LW = 64, LH = 24, times = (x: number | null | undefined) => x == null ? '–' : `${x >= 100 ? nf(Math.round(x)) : x.toFixed(x >= 10 ? 0 : 1)}×`;
/** a sector in its colour; '' for a stock the exchange lists without one */
const secT = (s: string | null, c = 'sec') => s ? `<span class="${c}"><i style="background:var(--sec-${slug(s)},var(--text-3))"></i>${esc(s)}</span>` : '';
const EXTRA: Record<string, { h: string; t: string; w?: string; c?: string; d: (r: Row) => string }> = {
  d5: { h: '5 days', t: 'Change over 5 days', c: 'u-d5', w: 'The change of the price over the last 5 trading days', d: r => `<td class="u-d5">${pctH(r.d5 ?? null)}</td>` },
  line: { h: `${LINE_DAYS} days`, t: `Price line, ${LINE_DAYS} days`, w: `The closes of the last ${LINE_DAYS} trading days. Sorts by the change over them`, c: 'u-line', d: r => `<td class="u-line"${r.d30 == null ? '' : ` title="${pct(r.d30)} in ${LINE_DAYS} trading days"`}>${r.line && r.line.length > 1 ? `<svg class="ln ${(r.d30 ?? (falls(r.line) ? -1 : 1)) < 0 ? 'down' : 'up'}" width="${LW}" height="${LH}" viewBox="0 0 ${LW} ${LH}" role="img" aria-label="${r.d30 == null ? 'Price line' : `${pct(r.d30)} in ${LINE_DAYS} days`}"><polyline points="${pointsOf(r.line, LW, LH)}"/></svg>` : '–'}</td>` },
  vol: { h: 'Volume', t: 'Volume against its usual', w: "Today's volume against the average of the 20 days before: 2× is twice the usual", c: 'u-vol', d: r => `<td class="u-vol">${times(r.vol)}</td>` },
  sector: { h: 'Sector', t: 'Sector', c: 'sc', d: r => `<td class="sc">${secT(r.sector) || '—'}</td>` }, industry: { h: 'Industry', t: 'Industry', c: 'sc', d: r => `<td class="sc">${esc(r.industry ?? '—')}</td>` }, cap: { h: 'Market cap', t: 'Market capitalisation', d: r => `<td>${rp(r.cap)}</td>` } };
const shortN = (c: Cond) => inTf(shortD(c), c.tf) + (c.tf === DAY ? '' : ' ' + c.tf), shortD = (c: Cond) => { const i = ind(c), f = flt(c), p = i.p[0]; if (f.two) return `${i.s} ${p.o[c.p[p.k]].t}/${p.o[c.two].t}`; const b = headB(c), other = held.filter(x => x !== c && !flt(x).two); /* two indicators may call a line or a figure the same ("Upper band", "Score"): then each is told by its own name too */ const t = !b.toLowerCase().includes(i.s.toLowerCase()) && other.some(x => x.i !== c.i && headB(x) === b) ? `${i.s}: ${b[0].toLowerCase()}${b.slice(1)}` : b; const twins = other.filter(x => x.i === c.i && headB(x) === b); if (!twins.length) return t; const by = i.p.find(q => twins.some(x => x.p[q.k] !== c.p[q.k])) ?? p; return by ? `${t} ${optT(by.o[c.p[by.k]], c.tf)}` : t };
const headB = (c: Cond) => { const i = ind(c), f = flt(c); return f.kind === 'line' ? (f.a === 'Price' ? cap1(f.b!) : f.a!) : f.kind === 'number' && !f.l.startsWith('Distance') && f.l !== i.n ? f.l : i.s && i.s.length < i.h.length ? i.s : i.h };
/** a sign stays with its word and a "5-day" in one piece where a head breaks */
const joined = (t: string) => { const w = t.replace(/([−+÷]) /g, '$1\u00a0').replace(/ (?=%)/g, '\u00a0').replace(/(\d)-(?=\p{L})/gu, '$1\u2011').replace(/ (to|of|a|in|vs|on) /g, '\u00a0$1 ').split(' ');
  while (w.length > 3) { let at = 0; w.forEach((x, k) => { if (k + 1 < w.length && (x + w[k + 1]).length < (w[at] + w[at + 1]).length) at = k }); w.splice(at, 2, w[at] + '\u00a0' + w[at + 1]) } return w.join(' ') };   // three lines at most: the shortest two neighbours share one
const NAME: Record<string, string> = { sym: 'Stock', last: 'Last', d1: '1 day', met: 'Met', adv: 'Value a day' }, colName = (k: string) => NAME[k] ?? EXTRA[k]?.h ?? (held.some(c => 'c:' + c.id === k) ? shortN(held.find(c => 'c:' + c.id === k)!) : 'Condition');
const what = (c: Cond) => { const f = flt(c); return dated(c) ? `the ${step(c.tf)} it happened` : f.kind === 'number' ? c.sh ? `the change in ${c.sh} ${step(c.tf)}s` : 'the value now' : f.a === 'Price' || f.a === 'Volume' || f.two ? 'how far above or below the line, in %' : 'above or below the line' };
$('res').innerHTML = '<span class="sro" id="say" role="status"></span><div class="rs-h" id="rsh"></div><div class="stale" id="stale" role="status" hidden></div><div class="tw" id="tw"></div><div class="ft" id="rft"></div>';
function results() {
  if (!R) return void draw($('tw'), V.err ? '<div class="empty"><b>The stocks could not be read</b><p>' + esc(V.err) + '</p><div class="wrp"><button type="button" class="btn" data-a="retry">Try again</button></div></div>' : '<div class="empty">Loading the stocks…</div>');
  const cs = heldNow(), all = shown(), pages = Math.max(1, Math.ceil(all.length / S.per)); S.page = Math.min(S.page, pages); const rows = all.slice((S.page - 1) * S.per, S.page * S.per), xs = S.cols.filter(k => EXTRA[k]), so = sorts(), w = watch;
  // the sort's mark stands in the room after the head, so a click moves no column (UI_TABLES_LAYOUT.md T9)
  const th = (k: string, t: string, c = '', title = '') => { const i = so.findIndex(x => x.k === k), on = i >= 0; return `<th data-ck="${k}" data-key="h-${k}" class="${c}${on ? ' so' : ''}" aria-sort="${on ? so[i].dir > 0 ? 'ascending' : 'descending' : 'none'}">${c === 'cc' && S.cards.some(x => 'c:' + x.id === k) ? `<button type="button" class="hv" aria-label="Change ${esc(t)}" data-a="menu:hc:${k.slice(2)}" aria-haspopup="dialog" aria-expanded="${popK === 'hc:' + k.slice(2)}" title="${esc(title)}">${ic('a-gear')}</button>` : ''}<button type="button" class="hs hit" data-a="sort:${k}"${title ? ` title="${esc(title)}"` : ''}><span>${esc(joined(t))}</span><i class="ar">${sortMark(so, k).trim()}</i></button></th>` };
  const extra = (ks: string[]) => Object.fromEntries(ks.filter(k => xs.includes(k)).map(k => [k, { h: th(k, EXTRA[k].h, EXTRA[k].c, EXTRA[k].w ?? EXTRA[k].t), d: EXTRA[k].d }]));
  const COL: Record<string, { h: string; d: (r: Row) => string }> = { last: { h: th('last', 'Last'), d: r => `<td>${nf(r.last)}</td>` }, d1: { h: th('d1', '1 day'), d: r => `<td>${pctH(r.chg)}</td>` },
    ...extra(['d5', 'line']), ...(cs.length ? { met: { h: th('met', 'Met', '', 'How many of your conditions this stock meets'), d: (r: Row) => `<td><span class="met">${cs.length <= 6 ? cs.map(c => `<i class="sq" style="background:${r.cells[c.id]?.ok ? colorOf(c.id) : 'var(--border-2)'}"></i>`).join('') : ''}<b>${r.met}/${cs.length}</b></span></td>` } } : {}),
    ...Object.fromEntries(cs.map(c => ['c:' + c.id, { h: th('c:' + c.id, shortN(c), 'cc', `${nameOf(c)}: ${sum(c)}. The column shows ${what(c)}.`), d: (r: Row) => { const x = r.cells[c.id]; return `<td class="${x?.ok ? '' : 'no'}"${ind(c).g === 'Flow' ? ` title="${ind(c).sub === 'Trade flow' ? `Trade data of ${day(D.trade)}` : `Broker data of ${day(r.late?.broker ?? D.broker)}`}"` : ''}>${esc(cellT(c, x))}</td>` } }])),
    ...extra(xs.filter(k => !['d5', 'line'].includes(k)).sort((a, b) => +(a === 'vol') - +(b === 'vol'))), adv: { h: th('adv', 'Value a day', '', 'Rupiah traded a day, average of the last 20 days'), d: r => `<td>${rp(r.adv)}</td>` } };
  const ks = Object.keys(COL), kept = V.order.filter(k => ks.includes(k)); let q = 0; const keys = kept.length ? ks.map(k => kept.includes(k) ? kept[q++] : k) : ks, near = R.near, n = R.match;
  draw($('rsh'), S.sel.size ? `<span class="big">${nf(S.sel.size)} selected</span><button type="button" class="btn" data-a="bulkw" aria-label="Add to watchlist">${ic('watch')}<span class="tx">Add to watchlist</span></button><button type="button" class="btn ghost" data-a="clearsel" aria-label="Clear selection">${ic('x')}<span class="tx">Clear selection</span></button>`
    : `<span class="big">${cs.length ? `${nf(n)} match${n === 1 ? '' : 'es'}` : pl(n, 'stock')}</span><span class="sw${near ? '' : ' none0'}" title="Stocks that meet all your conditions except one">${sw(S.near, 'Almost match', 'near')}Almost match ${nf(near)}</span>${srch('Find a stock', 'fq', S.q)}<button type="button" class="btn co" data-a="menu:cols" aria-haspopup="dialog" aria-expanded="${popK === 'cols'}" title="Columns">${ic('cols')}<span class="tx">Columns</span>${S.cols[0] === CHOSEN && xs.length ? ` <span class="cnt">${xs.length}</span>` : ''}</button>`);
  const b = blocked(), st = V.moved ? `${ic('info')}<span>The Screener has a new list of indicators. Reload the page to go on with it.</span><button type="button" class="btn sm" data-a="reload">Reload</button>` : b ? `${ic('info')}<span>${esc(ind(b).n)}: ${esc(bad(b))} The list below is from before this change.</span>` : V.err ? `${ic('info')}<span>${esc(V.err)} The list below is ${older() ? `of ${day(D.price)}` : 'from before this change'}.</span><button type="button" class="btn sm" data-a="retry">Try again</button>` : pend() ? `${ic('info')}<span>${askKey() === asked ? 'Newer data is ready' : older() ? 'Your screen changed, and newer data is ready' : 'Your screen changed'}. The table still shows the previous result.</span><button type="button" class="btn sm" data-a="now">Screen now</button>` : ''; draw($('stale'), st); $('stale').hidden = !st;
  const empty = rows.length ? '' : `<div class="empty"><b>${S.q ? `No stock here matches “${esc(S.q)}”` : cs.length && R.eligible ? `No stock meets ${cs.length === 1 ? 'this condition' : lastAsk?.logic === 'any' ? 'any of these conditions' : `${lastAsk?.logic === 'all' ? 'all' : 'at least'} ${R.need} conditions`}` : 'No stock is left after the filters'}</b><p>${S.q ? '' : cs.some(waits) ? esc(noData(cs.find(waits)!)) + ' Choose another setting or remove it.' : cs.length && R.eligible ? 'Make one of the conditions easier, or look at the stocks that almost match.' : 'Remove a filter to bring stocks back.'}</p><div class="wrp">${S.q ? '<button type="button" class="btn" data-a="clearq">Clear the search</button>' : cs.length && R.eligible ? `${near ? `<button type="button" class="btn" data-a="near">Show stocks that almost match (${nf(near)})</button>` : ''}${cs.length > 2 && lastAsk?.logic === 'all' ? `<button type="button" class="btn" data-a="loosen">Match at least ${cs.length - 1}</button>` : ''}` : '<button type="button" class="btn" data-a="ureset">Reset filters</button>'}</div></div>`;
  const hint = !empty && !S.q && !S.near && near && all.length < V.fit - 3 ? `<div class="more"><span>${nf(near)} more stock${near === 1 ? ' misses' : 's miss'} by one condition.</span><button type="button" class="btn sm" data-a="near">Show them</button></div>` : '';
  const wrote = draw($('tw'), empty || `<table class="tbl"><thead><tr><th><label class="ckb"><input type="checkbox" id="selall" aria-label="Select all"${rows.every(r => S.sel.has(r.t)) ? ' checked' : ''}></label></th><th class="wa"><span class="sro">Watchlist</span></th>${th('sym', 'Stock', 'l')}${keys.map(k => COL[k].h).join('')}</tr></thead><tbody>${rows.map(r => `<tr class="${r.t === S.pick && V.detail ? 'on' : ''}${r.met < R!.need ? ' nr' : ''}" data-key="r-${r.t}" data-a="pick:${r.t}" tabindex="0" aria-keyshortcuts="Enter Space W" data-tk="${r.t}"><td><label class="ckb"><input type="checkbox" tabindex="-1" data-sel="${r.t}" aria-label="Select ${r.t}"${S.sel.has(r.t) ? ' checked' : ''}></label></td><td class="wa"><button type="button" tabindex="-1" class="iconbtn${w.has(r.t) ? ' on' : ''}" data-a="watch:${r.t}" aria-pressed="${w.has(r.t)}" aria-label="${w.has(r.t) ? `Remove ${r.t} from` : `Add ${r.t} to`} the watchlist" title="${w.has(r.t) ? 'Remove from the watchlist' : 'Add to the watchlist'}">${ic(w.has(r.t) ? 'watch-on' : 'watch')}</button></td><td class="l"><span class="stk"><span class="logo" aria-hidden="true">${face(r.t)}</span><span><span class="tk"><span class="sym">${r.t}</span>${r.note ? `<i class="rk" title="${esc(r.note)}">${r.note.startsWith('Last') ? 'No trade' : r.note.startsWith('Its') ? 'Older data' : 'Check'}</i>` : ''}</span><span class="sub" title="${esc(r.name)}">${esc(r.name)}</span></span></span></td>${keys.map(k => COL[k].d(r)).join('')}</tr>`).join('')}</tbody></table>${hint}`);
  const say = cs.length ? `${nf(n)} match${n === 1 ? '' : 'es'} among ${pl(R.eligible, 'stock')}` : pl(n, 'stock'); if ($('say').textContent !== say) $('say').textContent = say;
  const note = sortNote(S.sort, colName);
  draw($('rft'), `<span>${all.length ? `${nf((S.page - 1) * S.per + 1)}–${nf(Math.min(all.length, S.page * S.per))} of ${nf(all.length)}` : 'No rows'}</span>${S.sort.length ? `<span class="sn">${note ? `<span class="snt" title="${esc(note)}">${esc(note)}</span> · ` : ''}<button type="button" class="btn ghost sm" data-a="clearsort">Clear sort</button></span>` : ''}<span class="pb">Updated ${esc(D.published)}</span><div class="pgn"><span>Rows</span><select class="sel sm" id="per" aria-label="Rows per page">${opts(['10', '25', '50', '100'].map(x => [x, x]), String(S.per))}</select><button type="button" class="iconbtn" data-a="page:-1" aria-label="Previous page"${S.page > 1 ? '' : ' disabled'}>${chevL}</button><span>${S.page} of ${pages}</span><button type="button" class="iconbtn" data-a="page:1" aria-label="Next page"${S.page < pages ? '' : ' disabled'}>${ic('chevr')}</button></div>`);
  const sa = $('selall') as HTMLInputElement | null; if (sa) sa.indeterminate = !sa.checked && rows.some(r => S.sel.has(r.t));
  // the columns are fitted again only when the figures or the columns changed, not for a selected row or a star
  const sig = [ansN, keys, rows.map(r => r.t), xs, !!empty, !!hint, !!st].join('|'); if (wrote && sig !== V.sig) { V.sig = sig; fitRows() }
}
const more = () => document.querySelectorAll<HTMLElement>('.scr,.dt-b').forEach(e => e.classList.toggle('oy', e.scrollHeight - e.clientHeight - e.scrollTop > 2));
const RH = 36;   // a row, px
/** The table is as tall as its rows and never taller than the window leaves for whole rows, so nothing stands empty between the
    last row and the foot (UI_TABLES_LAYOUT.md; the user 2026-12-26). The builder and the detail are as tall as what they hold too, at most to the same line. */
function fitRows() {
  const w = $('tw'); if (!w) return; const t = w.querySelector('table'), usual = S.cols[0] !== CHOSEN && !!t && t.tBodies[0].rows.length > 0, room = t ? `${w.clientWidth} ${[...t.tHead!.rows[0].cells].map(c => c.dataset.ck).join()}` : '', less = (n: number) => { V.less = n; if (w.dataset.less !== String(n)) w.dataset.less = String(n) };
  // the same rows and columns in the same width are fitted already (a panel's border and the window tell of one change more than once)
  const same = `${room}|${V.sig}|${document.fonts.status}`; if (V.fitted !== same) {
    // how many give way is found once for a width and its columns, from all three on, then known: a sort or another page changes no column
    const known = usual ? V.fits.get(room) : 0; less(known ?? 0);
    const seen: number[] = [];   // how uneven the gaps are with this many given way
    for (let uneven = equalColumns(t); usual; uneven = equalColumns(t)) {
      seen[V.less] = uneven; if (uneven <= 1.5 || known !== undefined && uneven !== Infinity) break;
      // equal with none of them (a figure much narrower than its head): the fewest whose gaps are about as even as they get
      if (V.less === USUAL.length) { const best = seen.findIndex(u => u !== undefined && u !== Infinity && u <= Math.min(...seen.filter(x => x !== undefined)) + 4); if (best >= 0 && best < V.less) { less(best); equalColumns(t) } break }
      // as many at once as the overflow asks for
      let over = w.scrollWidth - w.clientWidth, n = V.less; const wide = USUAL.map(k => t!.querySelector<HTMLElement>(`th[data-ck="${k}"]`)?.offsetWidth ?? 0); do over -= wide[USUAL.length - ++n]; while (over > 0 && n < USUAL.length); less(n);
    }
    if (usual && known !== V.less) { if (V.fits.size > 40) V.fits.clear(); V.fits.set(room, V.less) }
    V.fitted = same;
  }
  w.classList.toggle('ox', w.scrollWidth - w.clientWidth > 2); if ($('app').clientWidth <= 760) { w.style.maxHeight = ''; $('bld').style.maxHeight = $('det').style.maxHeight = ''; return }
  const HH = Math.ceil(w.querySelector('thead')?.getBoundingClientRect().height ?? 37), top = w.getBoundingClientRect().top + scrollY, n = Math.max(10, Math.floor((innerHeight - top - 48 - 24 - HH) / RH)), most = n * RH + HH + w.offsetHeight - w.clientHeight; V.fit = n; w.style.maxHeight = most + 'px';
  requestAnimationFrame(more); const fit = $('res').offsetHeight - w.offsetHeight + most; $('bld').style.maxHeight = Math.round($('res').getBoundingClientRect().top - $('bld').getBoundingClientRect().top) + fit + 'px'; $('det').style.maxHeight = $('app').clientWidth > 1275 ? fit + 'px' : '';
}

/* ---- why a stock passed ---- */
function detail() {
  const host = $('det'); $('g3').classList.toggle('nod', !V.detail); host.hidden = !V.detail; if (!V.detail) return; const look = `<div class="lk">${srch('Look up a stock', 'lkq')}${xb('Close the detail', 'closed')}</div>`, r = W;
  if (!r) return void draw(host, `<div class="dt-b">${look}<p class="nt">Pick a stock in the table, or look one up.</p></div>`);
  const cs = heldNow(), inList = R!.rows.some(x => x.t === r.t), hit = r.met >= R!.need, near = !hit && r.near, k = cs.length;
  const pill = !k ? '' : hit && inList ? `<span class="pill hit"><span class="dot"></span>Match ${r.met}/${k}</span>` : near && inList ? `<span class="pill warn">Almost ${r.met}/${k}</span>` : `<span class="pill">${r.met}/${k}</span>`, h4 = !k ? 'No conditions yet' : !inList && hit ? 'Passes, but your filters leave it out' : hit ? 'Why it passed' : near ? 'Why it almost passed' : 'Why it did not pass';
  const item = (c: Cond) => { const x = r.cells[c.id]; return `<div class="${x?.ok ? 'ok' : 'ko'}"><i class="sq" style="background:${colorOf(c.id)}"></i><span title="${esc(nameOf(c))}">${esc(headOf(c))}</span><b>${esc(cellT(c, x))}</b>${ic(x?.ok ? 'check' : 'x', x?.ok ? 'yes' : 'nop')}<small>${parts(line(c))}</small></div>` };
  const rad = Object.keys(lastAsk?.uni.radar ?? {}).map(id => { const f = cat.radar.find(x => x.id === id)!, ok = r.radar[id]; return `<div class="${ok ? 'ok' : 'ko'}"><i class="sq rad"></i><span>${esc(f.n)}</span><b>${esc(lastAsk!.uni.radar[id])}</b>${ic(ok ? 'check' : 'x', ok ? 'yes' : 'nop')}<small>Radar · ${esc(f.why)}</small></div>` }).join('');
  draw(host, `<div class="dt-b">${look}<div class="who"><span class="logo" style="background:hsl(${hue(r.t)} 45% 38%)" aria-hidden="true">${face(r.t)}</span><div><b>${r.t}</b>${secT(r.sector, 'pill sec')}<small title="${esc(r.name)}">${esc(r.name)}</small></div></div>
<div class="px"><b>${nf(r.last)}</b><span>${pctH(r.chg)}</span>${pill}</div>${r.note ? `<p class="nt">${esc(r.note)}</p>` : ''}<div class="kvs why2"><h4 role="heading" aria-level="2">${h4}</h4>${k ? cs.map(item).join('') : '<p class="nt">Add an indicator or pick a preset, to see why this stock passes.</p>'}${rad}</div></div>
<div class="dt-f"><button type="button" class="btn" data-a="copy">${ic('a-copy')}Copy</button><button type="button" class="btn sq" data-a="term" title="Open in Terminal" aria-label="Open in Terminal">${ic('a-terminal')}</button><button type="button" class="btn sq" disabled title="Test on past prices (Backtest): not available yet" aria-label="Send to Backtest, not available yet">${ic('a-send')}</button></div>`);
}

/* ---- menus ---- */
let popA: HTMLElement | null = null, popK = '', popQ = '', looks: [string, string][] = [];
const closePop = (back = false) => { if (!popK) return; const k = popK, a = popA, held = $('pop').contains(document.activeElement); popK = ''; wipe($('pop')); document.querySelectorAll(`[data-a="menu:${k}"]`).forEach(x => x.setAttribute('aria-expanded', 'false')); if (back || held) { const b = a?.isConnected ? a : document.querySelector<HTMLElement>(`[data-a="menu:${k}"]`); b ? b.focus({ preventScroll: true }) : land(null) } };
function menu(k: string, el: HTMLElement) { if (popK === k) return closePop(); closePop(); popK = k; popQ = ''; popA = el; drawPop(); el.setAttribute('aria-expanded', 'true'); ($('pop').querySelector<HTMLElement>('.srch input') ?? stops($('pop')).find(e => e.offsetParent))?.focus({ preventScroll: true }) }
function drawPop() {
  const mi = (a: string, t: string, i = '', on = false) => `<button type="button" class="menu-item${on ? ' on' : ''}" data-a="${esc(a)}"><span>${esc(t)}</span><i>${i}</i></button>`, ti = (t: string) => `<div class="menu-title">${t}</div>`, q = popQ.trim().toLowerCase(), hit = (t: string) => !q || t.toLowerCase().includes(q), u = S.uni;
  const mc = (a: string, t: string, on: boolean) => `<label class="menu-item"><input type="checkbox" data-m="${esc(a)}"${on ? ' checked' : ''}><span>${esc(t)}</span><i></i></label>`;
  const P: Record<string, () => string> = {
    radar: () => `<div class="radh"><span>${M.radar_date ? `Lists of ${day(M.radar_date)}, among` : 'Look among'}</span>${seg([['0', 'Busier half'], ['1', 'Busiest 20%']], u.liquid ? '1' : '0', 'Stocks looked at', 'liquid')}</div><div class="lsc" data-sc="p">${cat.radar.map(f => { const now = u.radar[f.id] ?? ''; return `<div class="radr${now ? ' on' : ''}"><b>${esc(f.n)}</b><small>${esc(f.why)}${now ? ` ${esc(cap1(f.lv.find(l => l[0] === now)![1]))}.` : ''}</small><div class="radl" role="group" aria-label="${esc(f.n)}">${[['', ''], ...f.lv].map(([l, w]) => `<button type="button" class="btn xs${l === now ? ' on' : ''}" aria-pressed="${l === now}" data-a="radar:${f.id}:${l}"${w ? ` title="${esc(cap1(w))}"` : ''}>${l ? `${l} <i>${nf(M.radar[f.id][l])}</i>` : 'Off'}</button>`).join('')}</div></div>` }).join('')}</div><div class="pf-f"><button type="button" class="btn ghost sm" data-a="radclr">Turn all off</button></div>`,
    na: () => { const by = new Map<string, string[]>(); cat.missing.forEach(([n, w]) => by.set(w, [...by.get(w) ?? [], n])); return `<div class="lsc nal" data-sc="p">${[...by].map(([w, xs]) => ti(esc(w)) + `<p>${esc(xs.join(', '))}</p>`).join('')}</div>` },
    cols: () => Object.entries(EXTRA).map(([k, x]) => mc('col:' + k, x.t + (S.cols.includes(k) && !colsNow().includes(k) ? ' (no room now)' : ''), S.cols.includes(k))).join('') + '<div class="none">Every condition has its own column. Drag a column head to move it, or press Shift and an arrow key on it.</div>',
    look: () => looks.map(([t, n]) => mi('look:' + t, t, esc(n)).replace('<button ', `<button title="${esc(t)} · ${esc(n)}" `)).join('') || '<div class="none">No stock found.</div>' };
  if (popK.startsWith('br:')) { const id = popK.slice(3), c = cardIn(id); if (!c) return closePop(); const xs = M.brokers.filter(b => !q || b.code.toLowerCase().startsWith(q) || b.name.toLowerCase().includes(q)), dots = anyClass(M.brokers);
    draw($('pop'), `<div class="pop mn brp" role="dialog" aria-label="Choose a broker">${srch('Search broker code or name', 'pq', popQ)}<div class="lsc"><div class="brow-grid">${xs.map(b => `<button type="button" class="brow${b.code === c.br ? ' on' : ''}" data-key="b-${b.code}" data-a="setbr:${id}:${b.code}" aria-pressed="${b.code === c.br}" title="${esc(brokerTitle(b))}">${brokerRow(b, dots)}</button>`).join('')}</div>${xs.length ? '' : '<div class="none">No broker matches the search.</div>'}</div></div>`); return placePop() }
  if (popK.startsWith('hc:')) { const c = S.cards.find(x => x.id === popK.slice(3)); if (!c) return closePop(); draw($('pop'), `<div class="pop mn hc" role="dialog" aria-label="${esc(ind(c).n)}" data-card="${c.id}"><div class="hc-h"><i class="sq" style="background:${colorOf(c.id)}"></i><b>${esc(nameOf(c))}</b></div><div class="lsc">${editor(c)}</div><div class="pf-f"><button type="button" class="btn sm" data-a="hdone">Done</button></div></div>`); return placePop() }
  if (MENUS.includes(popK)) {
    const caps = CAPS.map(([k, a, b]) => ({ k, range: a == null ? `< ${b}T` : b == null ? `≥ ${a}T` : `${a}–${b}T`, on: u.cap[0] === a && u.cap[1] === b })), now = presetOf()?.id;
    const presets = cat.presets.map(p => ({ id: p.id, n: p.n, cat: p.cat, why: p.why, count: counts[p.id] ?? null, on: p.id === now, conds: p.c.map((x: any, j: number) => ({ h: byId.get(x.i)!.h, c: `var(--c${j % 6 + 1})` })) }));
    draw($('pop'), `<div class="pop mn mo m-${popK}" role="dialog" aria-label="${popK === 'presets' ? 'Presets' : 'Filter'}">${menuOf(popK, { u, M, q, left: left(), caps, presets, mine: saved.map(x => ({ id: x.id, n: x.name, on: S.src?.id === x.id })), tab: V.mtab, esc, nf, ic, slug, seg, srch, sw })}</div>`); return placePop() }
  draw($('pop'), `<div class="pop mn m-${popK}" role="dialog" aria-label="${({ radar: 'Radar', cols: 'Columns', na: 'Not available yet', look: 'Stocks found' } as Record<string, string>)[popK] ?? 'Menu'}">${P[popK]()}</div>`); placePop();
}
function placePop() { const p = $('pop').firstElementChild as HTMLElement | null; if (!p) return; const a = popA?.isConnected ? popA : document.querySelector<HTMLElement>(popK === 'look' ? '.dt .srch' : `[data-a="menu:${popK}"]`); if (!a) return; popA = a; const r = a.getBoundingClientRect(); if (popK === 'look') p.style.width = r.width + 'px'; p.style.left = Math.max(8, Math.min(r.left, innerWidth - p.offsetWidth - 8)) + 'px'; const below = innerHeight - r.bottom - 12, h = p.scrollHeight, down = h <= below || below > r.top; p.style.top = (down ? r.bottom + 4 : Math.max(8, r.top - Math.min(h, r.top - 12) - 4)) + 'px'; p.style.maxHeight = Math.max(down ? below : r.top - 12, 160) + 'px'; if (p.matches('.mo,.m-radar')) { p.style.maxHeight = Math.min(parseFloat(p.style.maxHeight), 600) + 'px'; wholeMenu(p) } }
/** a menu's list ends on a whole row, and what stands over and under it keeps to the list's own width when it has a scroll bar */
function wholeMenu(p: HTMLElement) {
  const l = p.querySelector<HTMLElement>('.lsc')!, at = l.scrollTop; l.style.flex = l.style.height = ''; if (l.scrollHeight > l.clientHeight + 1) { const top = l.getBoundingClientRect().top - l.scrollTop, ends = [...l.querySelectorAll('.mo-tl,.mo-pr,.mo-ch,.radr')].map(x => x.getBoundingClientRect().bottom - top), h = Math.max(...ends.filter(y => y <= l.clientHeight)); if (h > 60) { l.style.flex = 'none'; l.style.height = Math.floor(h) + (p.classList.contains('mo') ? 6 : -1) + 'px' } }
  p.style.setProperty('--sb', l.offsetWidth - l.clientWidth + 'px'); l.scrollTop = at;   // measured at its full height the list may have been pushed up
}

/* ---- a small "!": what stands behind a word, on hover, focus or a tap ---- */
const tip = document.body.appendChild(Object.assign(document.createElement('div'), { className: 'ttip', id: 'whytip', hidden: true })); tip.setAttribute('role', 'tooltip'); let tipFor: HTMLElement | null = null;
function hideTip() { tipFor?.removeAttribute('aria-describedby'); tipFor = null; tip.hidden = true }
function showTip(el: HTMLElement) { hideTip(); tipFor = el; tip.innerHTML = `<span class="t">${esc(el.dataset.whyt!)}</span>${esc(el.dataset.why!)}`; tip.hidden = false; el.setAttribute('aria-describedby', 'whytip'); const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight; tip.style.left = Math.round(Math.max(8, Math.min(document.documentElement.clientWidth - w - 8, r.left + r.width / 2 - w / 2))) + 'px'; tip.style.top = Math.round(r.bottom + 6 + h > innerHeight ? r.top - h - 6 : r.bottom + 6) + 'px' }
const whyOf = (t: EventTarget | null) => t instanceof Element ? t.closest<HTMLElement>('.why') : null;

/* ---- Add a condition: every indicator with its filter, ready to add; the window stays open ---- */
const A = { on: false, nav: 0, told: '', g: 'All', q: '', sort: 'group', draft: new Map<string, Cond>(), tf: new Map<string, string>(), back: null as HTMLElement | null };
const RAIL: [string, string[]][] = [['', ['Price & size']], ['Technical', ['Trend', 'Momentum', 'Volatility', 'Volume', 'Price & volume', 'Price signals', 'Candlestick patterns']], ['Flow', ['Net buying', 'Trade flow', 'Institutions & groups', 'Broker cost', 'Concentration & share', 'Trade size & blocks', 'Activity']]], GO = RAIL.flatMap(r => r[1]);
/** the groups' names on the page, where the catalog's own is not plain */
const GNAME: Record<string, string> = {'Flow': 'Brokers & foreigners', 'Trade flow': 'Aggressive buy & sell', 'Institutions & groups': 'Who is buying', 'Broker cost': "Brokers' average price", 'Concentration & share': 'Few or many brokers', 'Trade size & blocks': 'Big trades', 'Activity': 'How busy the stock is'}, gn = (g: string) => GNAME[g] ?? g;
/** A row stands for its indicator on the timeframe chosen in it, so that an RSI by the day and one of 15 minutes are two
    conditions: another timeframe shows that one, added or not, with the choices made so far. */
const rowTf = (i: Ind) => A.tf.get(i.id) ?? S.cards.find(c => c.i === i.id)?.tf ?? DAY, dk = (i: Ind, tf = rowTf(i)) => `${i.id}^${tf}`, added = (i: Ind, tf = rowTf(i)) => S.cards.find(c => c.i === i.id && c.tf === tf);
const rowOf = (i: Ind) => added(i) ?? A.draft.get(dk(i)) ?? A.draft.set(dk(i), make(i, { tf: rowTf(i) })).get(dk(i))!;
function rowOn(i: Ind, tf: string) { const c = rowOf(i); A.tf.set(i.id, tf); if (!added(i) && !A.draft.has(dk(i))) A.draft.set(dk(i), toTf({ ...c, p: { ...c.p }, id: 'c' + ++uid }, tf)); arow(i.id) }
/** on another timeframe: a period longer than the candles kept of it gives way to the longest that fits */
function toTf(c: Cond, tf: string): Cond { c.tf = tf; for (const p of ind(c).p) if (!fits(p.o[c.p[p.k]].s, M.frames[tf])) c.p[p.k] = p.o.findLastIndex(o => fits(o.s, M.frames[tf])); return c }
const words = searchCache((i: Ind) => ({ name: i.n, short: i.s, id: i.id, outputs: i.f.map(f => f.l), synonyms: i.y, groups: [i.sub, i.g, gn(i.sub)], text: [i.desc] }));
const hits = () => { const q = A.q.trim(), xs = [...cat.indicators], o = A.sort === 'group' ? xs.sort((a, b) => GO.indexOf(a.sub) - GO.indexOf(b.sub)) : xs.sort((a, b) => a.n.localeCompare(b.n) * (A.sort === 'az' ? 1 : -1)); return q ? rankSearch(o, q, words) : o };
/** an indicator of EDGE's own, by the registries' collection (vite.config.ts) */
const EDGE_IDS = new Set(__EDGE_IDS__), isEdge = (i: Ind) => EDGE_IDS.has(i.id);
/** `card`: the row of that condition ("On the screen" lists each of them, an indicator on two timeframes twice) */
function addRow(i: Ind, card?: Cond) {
  const c = card ?? rowOf(i), f = flt(c), on = !!card || !!added(i), what = [hasFlt(c) ? fltSel(c) : '', f.kind === 'signal' ? (f.pick ? sel(c, 'pick', inTf(f.l, c.tf), f.pick.map(p => [p.v, p.t]), c.pick) : '') + whenSel(c) : sel(c, 'op', 'Operator', opsOf(c), c.op)].join('');
  return `<div role="group" tabindex="-1" aria-label="${esc(i.n)}" class="qrow${on ? ' isadd' : ''}" data-key="a-${card?.id ?? i.id}" data-ai="${i.id}" data-rg="${esc(i.sub)}"><span class="qnm"><span class="qnl"><b>${esc(nameOf(c).replace(/\S+$/, ''))}<span class="qnk">${esc(nameOf(c).match(/\S+$/)![0])}${i.beta ? '<small class="qcode">Beta</small>' : ''}${why(i, c.tf)}${isEdge(i) ? EDGE_MARK : ''}</span></b></span><small class="qdesc">${esc(inTf(i.desc, c.tf))}</small></span>
<span class="fo">${what}</span><span class="qv">${numbers(c)}<span class="ferr" role="alert">${esc(on ? bad(c) : A.told === i.id ? bad(c) : '')}</span>${lens(c)}</span><span class="qp">${others(c)}</span><button type="button" class="qact${on ? ' on' : ''}" data-a="${card ? 'del:' + card.id : (on ? 'aout:' : 'ain:') + i.id}" aria-label="${on ? 'Remove' : 'Add'} ${esc(i.n)}">${on ? `<span class="q-on">Added</span><span class="q-rm">Remove</span>` : 'Add'}</button></div>`;
}
/** the list: the rows in view first, the others right after that picture (PAGE_PERFORMANCE.md rule 4) */
let listN = 0, drawnRows = 0;
function alist(top = false, whole = false) {
  const h = $('acl'), n = ++listN, own = A.g === '__on' ? S.cards : null; if (own) { drawn.delete($('aql')); draw($('aql'), own.map(c => addRow(ind(c), c)).join('') || '<div class="none">No condition on the screen yet. Pick an indicator from a group.</div>'); drawnRows = 0; if (top) { h.scrollTop = 0; wholeRows() } return }
  const xs = hits(), out = (k: number) => { let sec = ''; return xs.slice(0, k).map(i => { const t = A.sort === 'group' && !A.q.trim() && i.sub !== sec ? (sec = i.sub, `<div class="qsec" data-key="g-${slug(i.sub)}" data-g="${esc(i.sub)}">${esc(gn(i.sub))}<span>${xs.filter(x => x.sub === i.sub).length}</span></div>`) : ''; return t + addRow(i) }).join('') };
  const put = (k: number) => { drawnRows = Math.min(k, xs.length); return draw($('aql'), out(k) || '<div class="none">No indicator found. Try another word.</div>') };
  if (!whole && xs.length > 30 && (top || !drawn.has($('aql')))) { put(14); if (top) h.scrollTop = 0; wholeRows(); requestAnimationFrame(() => setTimeout(() => { if (A.on && n === listN) { put(xs.length); cat.indicators.forEach(words) } })) } else { put(xs.length); if (top) h.scrollTop = 0; if (top) wholeRows() }
}
/** the first view ends under a whole row: the room left over goes into its rows (UI_TABLES_LAYOUT.md T2) */
function wholeRows() { const h = $('acl'), l = $('aql'); l.style.setProperty('--rx', '0px'); const H = h.getBoundingClientRect().bottom, ys = [...l.children].slice(0, 16).map(e => [e.classList.contains('qrow'), e.getBoundingClientRect().bottom] as const); let k = 0, z = 0; for (const [row, b] of ys) { if (b > H + .5) { if (k) l.style.setProperty('--rx', Math.min(24, (H - z) / k) + 'px'); return } if (row) { k++; z = b } } }
const arail = () => { const n = (g: string) => cat.indicators.filter(i => i.sub === g).length, r = (k: string, t: string, c: number, cls = '') => `<button type="button" class="qri ${cls}${A.g === k ? ' on' : ''}" data-key="g-${slug(k)}" data-a="ag:${esc(k)}" tabindex="${A.g === k ? 0 : -1}" aria-pressed="${A.g === k}"><span class="lab">${esc(t)}</span><span class="c">${c}</span></button>`; draw($('arail'), `${r('__on', 'On the screen', S.cards.length, 'q-on')}<div class="qrsep"></div>${r('All', 'All indicators', cat.indicators.length)}${RAIL.map(([t, gs]) => (t ? `<div class="qrtitle">${esc(gn(t))}</div>` : '') + gs.map(g => r(g, gn(g), n(g))).join('')).join('')}`) };
const afoot = () => draw($('afoot'), `<button type="button" class="lnk" data-a="menu:na" aria-haspopup="dialog" aria-expanded="${popK === 'na'}">${cat.missing.length} indicators are not available yet</button><span class="kh" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd>move</span><span><kbd>→</kbd>list and choices</span><span><kbd>←</kbd>back</span><span><kbd>Enter</kbd>add</span><span><kbd>Esc</kbd>close</span></span><span class="cnt2">${pl(S.cards.length, 'condition')} on the screen${R ? ` · ${pend() && !V.busy ? 'press Screen now to see the stocks' : V.busy ? 'counting…' : `${nf(R.match)} match${R.match === 1 ? '' : 'es'}`}` : ''}</span>`);
/** The groups are the list's table of contents, as in the Screener on main: a click goes to the group, and the mark follows the
    scroll, kept in sight when the groups themselves scroll. A search and a list by name have no groups: "All indicators". */
const contents = () => A.g !== '__on' && A.sort === 'group' && !A.q.trim();
let still = 0;   // the scroll of a click is not the person's
function mark(g: string) { if (A.g === g) return; A.g = g; document.querySelectorAll<HTMLElement>('#arail .qri').forEach(b => { const on = b.dataset.a === 'ag:' + g; b.classList.toggle('on', on); b.tabIndex = on ? 0 : -1; b.setAttribute('aria-pressed', String(on)); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }) }) }
const under = () => { const h = $('acl'), k = h.querySelector<HTMLElement>('.qcols'); return Math.max(h.getBoundingClientRect().top, k?.getBoundingClientRect().bottom ?? 0) };
function goGroup(g: string) {
  const was = contents(); A.sort = 'group'; ($('acs') as HTMLSelectElement).value = 'group'; A.q = ''; ($('acq') as HTMLInputElement).value = ''; mark(g); if (!was || drawnRows < cat.indicators.length) alist(true, true);
  const h = $('acl'), e = $('aql').querySelector<HTMLElement>(`.qrow[data-rg="${CSS.escape(g)}"]`), band = e?.previousElementSibling as HTMLElement | null; still = performance.now() + 200; h.scrollTop = e ? h.scrollTop + e.getBoundingClientRect().top - (band?.offsetHeight ?? 0) - under() : 0;
}
function spy() {
  if (!A.on || !contents() || performance.now() < still) return; const h = $('acl'), xs = [...$('aql').querySelectorAll<HTMLElement>('.qsec')]; if (h.scrollTop < 8) return mark('All');
  if (h.scrollTop + h.clientHeight >= h.scrollHeight - 2 && drawnRows >= cat.indicators.length) return mark(xs[xs.length - 1].dataset.g!);
  // the arrow keys stand on a row in sight: its group is the one marked
  const r = document.activeElement?.matches('.qrow') ? document.activeElement as HTMLElement : null; if (r && r.getBoundingClientRect().top >= under() && r.getBoundingClientRect().bottom <= h.getBoundingClientRect().bottom + 1) return mark(r.dataset.rg!);
  const y = under() + 2; let g = 'All'; for (const e of xs) { if (e.getBoundingClientRect().top > y) break; g = e.dataset.g! } mark(g);
}
/** The window without a mouse (the user 2026-12-26: "keyboard seperti tanda panah tanpa harus ngeklik apapun"): the arrows
    go down the groups (1), right into the list (2), down its rows, right through a row's own choices, left back again; Enter
    adds. ↑ and ↓ on a choice or a number stay its own. A letter typed on a group or a row goes to the search. */
const addOf = (row: Element | null) => { const b = row?.querySelector<HTMLElement>('.qact'); if (b && !b.classList.contains('on')) b.click() };   // Enter adds; it never takes away what is on the screen
function addKeys(e: KeyboardEvent, t: HTMLElement): boolean {
  if (e.ctrlKey || e.metaKey || e.shiftKey && e.key !== 'Tab') return false;
  const k = e.key, rail = t.closest<HTMLElement>('#arail .qri'), row = t.closest<HTMLElement>('#aql .qrow'), rows = () => [...$('aql').querySelectorAll<HTMLElement>('.qrow')], items = () => [...$('arail').querySelectorAll<HTMLElement>('.qri')], marked = () => $('arail').querySelector<HTMLElement>('.on')!;
  const done = (x?: HTMLElement | null) => { e.preventDefault(); if (x) { x.focus({ preventScroll: true }); (x.closest('.qrow') ?? x).scrollIntoView({ block: 'nearest' }); if (x.matches('.qrow') && contents()) mark(x.dataset.rg!) } return true };
  const list = () => rows().find(r => A.g === 'All' || A.g === '__on' || A.q.trim() || r.dataset.rg === A.g), step = (n: number) => { const xs = items(), at = xs.indexOf(marked()) + n; if (at < 0) return done($('acq')); if (at >= xs.length) return done(); ACT.ag(xs[at].dataset.a!.slice(3), xs[at]); return done(marked()) };
  if (t.id === 'acq') return k === 'ArrowDown' ? A.q.trim() ? done(rows()[0]) : step(1) : k === 'ArrowRight' && !A.q ? done(list()) : false;
  if (rail || t === document.body) { if (k === 'ArrowDown') return step(1); if (k === 'ArrowUp') return step(-1); if (k === 'ArrowRight' || k === 'Tab' && !e.shiftKey) return done(list()); if (k === 'Home' || k === 'End') { const xs = items(), x = xs[k === 'Home' ? 0 : xs.length - 1]; ACT.ag(x.dataset.a!.slice(3), x); return done(marked()) } }
  else if (row) {
    const xs = rows(), at = xs.indexOf(row), parts = [...row.querySelectorAll<HTMLElement>('select,input,.brb,.qact')], p = parts.indexOf(t), own = /^(SELECT|INPUT)$/.test(t.tagName), page = Math.max(1, Math.floor($('acl').clientHeight / 76) - 1), go = (n: number) => { const x = xs[Math.max(0, Math.min(xs.length - 1, n))]; return done(p < 0 ? x : x.querySelector<HTMLElement>('.qact')) };
    if (!own) { if (k === 'ArrowDown') return go(at + 1); if (k === 'ArrowUp') return at ? go(at - 1) : done($('acq')); if (k === 'PageDown') return go(at + page); if (k === 'PageUp') return go(at - page); if (k === 'Home') return go(0); if (k === 'End') return go(xs.length - 1) }
    if (k === 'ArrowRight') return done(parts[p + 1]); if (k === 'ArrowLeft') return done(p > 0 ? parts[p - 1] : p === 0 ? row : marked());
    if (k === 'Enter' && (t === row || own)) { addOf(row); return done() }
    if (k === 'Tab') { const all = [...row.querySelectorAll<HTMLElement>('.why,select,input,.brb,.qact')], q = all.indexOf(t) + (e.shiftKey ? -1 : 1); return done(q >= all.length ? $('afoot').querySelector<HTMLElement>('button') : q < 0 ? t === row ? marked() : row : all[q]) }
    if (t !== row) return false;
  } else if (t.closest('#afoot') && k === 'Tab' && e.shiftKey) return done(rows().find(r => r.getBoundingClientRect().top >= under()));
  else return false;
  if (k.length === 1 && k !== ' ' && !e.altKey) { $('acq').focus(); if (k === '/') e.preventDefault(); return true }   // the key itself lands in the search
  return false;
}
/** one row again, after a change of it */
function arow(id: string) { if (A.g === '__on') return alist(); const e = $('aql').querySelector(`[data-ai="${id}"]`); if (!e) return; tpl.innerHTML = addRow(byId.get(id)!); drawn.delete($('aql')); same(e, tpl.content.firstElementChild!) }
function addWin() {
  const h = $('overlay'); if (!A.on) { h.hidden = true; if ($('aql')) drawn.delete($('aql')); h.innerHTML = ''; return }
  if (h.hidden) { h.hidden = false; h.innerHTML = `<div class="backdrop" data-a="aback"><div class="dialog qwin nw" role="dialog" aria-label="Add a condition" aria-modal="true"${A.nav ? ` style="--qnav:${A.nav}px"` : ''}><div class="qwin-h"><div><strong>Add a condition</strong><small>Set the condition beside an indicator, then press Add. Blue values can be changed. The ! says how to read it.</small></div><button type="button" class="iconbtn sm" data-a="aclose" aria-label="Close">${ic('x')}</button></div>
<div class="qwin-t"><label class="searchbox">${ic('search')}<input id="acq" type="text" placeholder="RSI, MACD, volume" autocomplete="off" spellcheck="false" aria-label="Search indicators"></label><label class="qwin-sort">Sort <select class="sel sm" id="acs" aria-label="Sort">${opts([['group', 'Group'], ['az', 'Name A–Z'], ['za', 'Name Z–A']], A.sort)}</select></label></div>
<div class="qwin-b"><nav class="qwin-g qrail" aria-label="Groups" id="arail"></nav><div class="qwin-split" data-split aria-hidden="true"></div><div class="qwin-l" aria-label="Indicators" id="acl"><div class="qcols" aria-hidden="true"><span>Indicator</span><span>Condition</span><span>Value</span><span>Settings</span><span></span></div><div id="aql"></div></div></div><div class="qwin-f" id="afoot"></div></div></div>`; arail(); afoot(); $('acq').focus(); alist(true); const follow = perFrame<number>(spy); $('acl').addEventListener('scroll', () => follow(0), { passive: true }) } else { arail(); afoot() }
}
const openAdd = () => { closePop(); A.on = true; A.q = ''; A.g = 'All'; A.told = ''; A.draft.clear(); A.tf.clear(); A.back = document.activeElement as HTMLElement; addWin() }, closeAdd = () => { closePop(); A.on = false; addWin(); (A.back?.isConnected ? A.back : document.querySelector<HTMLElement>('[data-a="add"]'))?.focus({ preventScroll: true }) };

/* ---- a small dialog ---- */
let dlg: { t: string; p: string; b: string; ok: string; go: () => string | void; back: Element | null } | null = null;
const closeDlg = () => { const b = dlg?.back as HTMLElement | null; dlg = null; $('layer').hidden = true; $('layer').innerHTML = ''; b?.isConnected && b !== document.body ? b.focus({ preventScroll: true }) : land($('bld')) };
/** what saving under this name does; `own`: the screen that is open, saved again under its name, needs no word */
function sayName(own = false) { const n = $('snn'), name = ($('sn') as HTMLInputElement).value.trim(); n.className = 'nt'; n.textContent = saved.some(x => x.name === name && !(own && x.id === S.src?.id)) ? 'A screen with this name exists. Saving replaces it.' : '' }
function askFor(d: Omit<NonNullable<typeof dlg>, 'back'>, ready?: () => void) { closePop(); dlg = { ...d, back: document.activeElement }; const h = $('layer'); h.hidden = false; h.innerHTML = `<div class="ov"><div class="dialog sm" style="--w:440px" role="dialog" aria-modal="true" aria-label="${esc(d.t)}"><div class="dialog-head"><strong>${esc(d.t)}</strong>${xb('Close', 'dclose')}<p>${esc(d.p)}</p></div>${d.b ? `<div class="dialog-body">${d.b}</div>` : ''}<div class="dialog-foot"><span class="gr"></span><button type="button" class="btn" data-a="dclose">Cancel</button><button type="button" class="btn primary" data-a="dok">${esc(d.ok)}</button></div></div></div>`; const i = h.querySelector<HTMLInputElement>('.dialog-body input'); i ? (i.focus(), i.select()) : h.querySelector<HTMLElement>('.primary')!.focus(); ready?.() }

/* ---- changes ---- */
const controls = () => { requestAnimationFrame(more); head(); bar(); builder(); if (popK) drawPop(); if (A.on) { arail(); afoot() } }, all = () => { controls(); results(); detail() };
let busyT = 0, askT = 0;
const busy = (on: boolean) => { clearTimeout(busyT); if (on === V.busy) return; V.busy = on; $('res').classList.toggle('wait', on); $('res').setAttribute('aria-busy', String(on)); builder(); if (A.on) afoot() };
/** after any change: the control shows it at once, the stocks wait for Screen now; the first screen of the page runs by itself */
function go(edited = true, wait = 0) {
  if (edited) S.dirty = !S.src || def() !== V.base; void counted(); if (!R) return void run(); if (asking && !pend()) { seq++; asking = ''; busy(false) }   /* back to what the table shows: the answer on its way is not wanted */ V.err = ''; controls(); results(); detail(); clearTimeout(askT); askT = window.setTimeout(countLeft, wait);
}
/** the Radar's lists are counted among the busier half or the busiest fifth: read again whenever a screen brings the other choice */
let countedFor = false; async function counted() { const l = S.uni.liquid; if (countedFor === l) return; countedFor = l; try { const m = await api.meta(l); if (S.uni.liquid !== l) return; if (m.table === M.table) { M = m; if (D.table === m.table) D = m; bar(); if (popK) drawPop() } else void newer(true) } catch (e) { countedFor = !l; toast(told(e)) } }
/** asks the server; the old stocks are dimmed after a moment */
async function run() {
  const k = asking = askKey(); clearTimeout(busyT); busyT = window.setTimeout(() => { busy(true); head() }, 150); const last = await follow(); if (asking === k) asking = ''; if (last) { busy(false); all() }
}
const add = (i: Ind, c = make(i)) => { if (S.cards.length >= CMAX) return toast(`A screen takes at most ${CMAX} conditions.`); S.cards.push(c); colorOf(c.id); V.tab = 'cond'; if (!A.on) V.open.add(c.id); go(); if (A.on) arow(i.id); toast(`${nameOf(c)}${c.tf === DAY ? '' : ', ' + TF[c.tf]} added`) };
const cardIn = (id: string) => S.cards.find(c => c.id === id) ?? [...A.draft.values()].find(c => c.id === id);
function set(c: Cond, k: string, v: string) {
  if (k === 'tf' && A.on && A.g !== '__on') return rowOn(ind(c), v);
  if (k === 'f') { const [f, sh] = v.split('|'), same = c.f === f; c.f = f; c.sh = Number(sh) as Cond['sh']; if (!same) fit(c); else if (c.sh && isX(c)) c.op = flt(c).op! } else if (k === 'op') { const two = v === 'bt' || v === 'no'; c.op = v; if (two && c.v2 == null && c.v != null) c.v2 = c.v + Math.max(1, Math.abs(c.v) || 10); if (isX(c) && c.n === 1) c.n = 5 } else if (k.startsWith('p.')) { c.p[k.slice(2)] = Number(v); if (flt(c).nb && one1(c)) { c.f = ind(c).d; fit(c) } } else if (k === 'two') c.two = Number(v); else if (k === 'tf') toTf(c, v); else if (k === 'when') { c.td = v === 'now'; c.n = c.td ? 1 : c.n > 1 ? c.n : 5 } else (c as any)[k] = v;
  if (S.cards.includes(c)) go(); if (A.on) arow(c.i);
}
/** the account's own watchlist: shown at once, put back when EDGE refuses it */
function starred(ts: string[], on: boolean, said: string) {
  const mark = (x: boolean) => { ts.forEach(t => x ? watch.add(t) : watch.delete(t)); results() }; mark(on); if (edge && ts.length) edge.watch(ts, on).then(() => {}, e => { mark(!on); toast(e instanceof Said ? e.message : 'The watchlist could not be changed. Try again.') }); toast(said);
}
/** the saved screens and columns as another tab, or the account, has them now */
function reread() { saved = store.get<any[]>('scrn.saved', []) }
addEventListener('storage', e => { if (e.key === 'scrn.saved') { reread(); if (S.src?.k === 'mine' && !saved.some(x => x.id === S.src!.id)) S.src = null; head(); builder(); if (popK === 'presets') drawPop() } else if (e.key === 'scrn.cols') { S.cols = colsOf(store.get<string[]>('scrn.cols', [])); results(); if (popK === 'cols') drawPop() } });
const typedNum = (el: HTMLInputElement) => el.value.trim() === '' ? null : Number(el.value), num = (s: string) => s === '' ? null : Number(s);
let pickN = 0;   // a look-up that answers after a later pick is not wanted any more
const ACT: Record<string, (a: string, el: HTMLElement) => void> = {
  now: () => { if (pend() && !blocked() && asking !== askKey()) run() },
  add: openAdd, aclose: closeAdd, ag: g => { if (g !== '__on') return goGroup(g); A.g = g; arail(); alist(true) }, ain: id => { const i = byId.get(id)!, c = rowOf(i); A.told = id; if (bad(c)) return arow(id); A.tf.set(id, c.tf); A.draft.delete(dk(i)); add(i, c) }, aout: id => { const i = byId.get(id)!, c = added(i)!; A.tf.set(id, c.tf); S.cards = S.cards.filter(x => x !== c); A.draft.set(dk(i, c.tf), c); go(); arow(id); toast(`${ind(c).n} removed`) },
  quick: id => add(byId.get(id)!), rename: () => { V.rename = true; head() }, tab: k => { V.tab = k; builder() }, hide: () => { V.hide = !V.hide; builder(); fitRows() },
  reset: () => { load(NEW, null, { cards: [] }); S.near = false; S.q = ''; go(false); toast(pend() ? 'Screen reset. Press Screen now to see the stocks.' : 'Screen reset: no conditions, the usual filters') }, clear: () => { const { cards, name, src, dirty } = S, base = V.base; S.cards = []; if (src?.k === 'preset') { S.name = NEW; S.src = null; S.dirty = false } /* nothing of the preset is left */ V.open.clear(); go(); toast('Conditions cleared', () => { Object.assign(S, { cards, name, src, dirty }); V.base = base; go() }) },
  logic: k => { S.logic = k as Ask['logic']; if (k === 'some') S.need = Math.max(1, Math.min(S.need, act().length || 1)); go() }, loosen: () => { S.logic = 'some'; S.need = act().length - 1; go() },
  card: id => { V.open.has(id) ? V.open.delete(id) : V.open.add(id); builder() }, on: id => { const c = S.cards.find(x => x.id === id)!; c.on = !c.on; go() }, dup: id => { const c = S.cards.find(x => x.id === id)!, k = { ...c, p: { ...c.p }, id: 'c' + ++uid }; closePop(); S.cards.splice(S.cards.indexOf(c) + 1, 0, k); colorOf(k.id); V.open.delete(id); V.open.add(k.id); go(); toast(`${ind(c).n} duplicated`) },
  del: id => { const n = S.cards.findIndex(c => c.id === id), c = S.cards[n], again = () => { go(); if (A.on) alist() }; S.cards = S.cards.filter(x => x !== c); again(); toast(`${nameOf(c)} removed`, () => { S.cards.splice(n, 0, c); again() }) },
  preset: id => { const p = cat.presets.find(x => x.id === id)!; closePop(); load(p.n, { k: 'preset', id }, { cards: p.c.map(fromPre), uni: p.u }); S.near = false; go(false) }, mine: id => { const x = saved.find(s => s.id === id); closePop(); load(x.name, { k: 'mine', id }, JSON.parse(JSON.stringify(x.d))); S.cards.forEach(c => { uid = Math.max(uid, Number(c.id.slice(1))) }); go(false) },
  save: () => askFor({ t: 'Save screen', p: 'Conditions and filters are saved, not the results.', b: `<label class="fld"><span>Name</span><input class="inp" type="text" id="sn" maxlength="60" value="${esc(S.name === NEW ? '' : S.src?.k === 'preset' ? S.name + ' (mine)' : S.name)}" placeholder="My screen"></label><p class="nt" id="snn"></p>`, ok: 'Save screen', go: () => { const n = ($('sn') as HTMLInputElement).value.trim(); if (!n) return 'Give the screen a name.'; reread(); const old = saved.find(x => x.name === n), it = { id: old?.id ?? Math.random().toString(36).slice(2, 9), name: n, when: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), d: defOf() }; const next = [it, ...saved.filter(x => x !== old)]; if (kept(next) > SAVED_MOST) return 'Your saved screens are full. Delete one you no longer use, then save again.'; if (!store.set('scrn.saved', next)) return 'This browser does not allow saving. Turn on its site data for EDGE, then save again.'; saved = next; S.name = n; S.src = { k: 'mine', id: it.id }; S.dirty = false; V.base = def(); all(); toast(`${n} saved`) } }, () => sayName(S.src?.k === 'mine')),
  delmine: id => { const x = saved.find(s => s.id === id); askFor({ t: `Delete ${x.name}?`, p: 'The saved screen is removed. What is open now stays.', b: '', ok: 'Delete screen', go: () => { reread(); saved = saved.filter(s => s.id !== id); store.set('scrn.saved', saved); if (S.src?.id === id) S.src = null; all(); toast(`${x.name} deleted`) } }) },
  dclose: closeDlg, dok: () => { const m = dlg?.go(); if (m) { const n = $('snn'); n.textContent = m; n.className = 'nt bad'; return } closeDlg() },
  menu, hdone: () => closePop(true), lclear: ks => { ks.split(',').forEach(k => { if (k === 'hide') S.uni.stale = S.uni.brk = false; else if (k === 'cap') S.uni.cap = [null, null]; else if (k === 'adv' || k === 'price') S.uni[k] = null; else (S.uni as any)[LST[k][0]] = [] }); go() }, cap: n => { const c = CAPS.find(x => x[0] === n); S.uni.cap = c ? [c[1], c[2]] : [null, null]; go() }, adv: v => { S.uni.adv = num(v); go() }, price: v => { S.uni.price = num(v); go() },
  tog: a => { const [k, ...r] = a.split(':'), v = r.join(':'), f = LST[k][0], xs = (S.uni as any)[f] as string[]; (S.uni as any)[f] = xs.includes(v) ? xs.filter(x => x !== v) : [...xs, v]; go() }, hid: k => { (S.uni as any)[k] = !(S.uni as any)[k]; go() }, mtab: k => { V.mtab = k as 'grp'; drawPop() },
  radar: a => { const [id, l] = a.split(':'); if (l) S.uni.radar[id] = l; else delete S.uni.radar[id]; go() }, radclr: () => { S.uni.radar = {}; go() }, liquid: v => { S.uni.liquid = v === '1'; go() }, ureset: () => { S.uni = freshUni(); go() },
  near: () => { S.near = !S.near; S.page = 1; results() }, clearq: () => { S.q = ''; results() }, clearsort: () => { S.sort = []; results() }, sort: k => { S.sort = sortClick(S.sort, k, k === 'sym' || k === 'sector' || k === 'industry'); S.page = 1; results() }, retry: () => { run() }, setbr: a => { const [id, code] = a.split(':'), c = cardIn(id); closePop(true); if (c) set(c, 'br', code) }, page: d => { S.page += Number(d); results(); $('tw').scrollTop = 0 },
  pick: async t => { const n = ++pickN, r = R!.rows.find(r => r.t === t) ?? await api.why(t, lastAsk ?? ask()).catch(e => { if (n === pickN) toast(`${t} could not be read. ${told(e)}`); return null }); if (!r || n !== pickN) return; S.pick = t; V.detail = true; W = r; const wider = $('det').hidden; if (wider) detail(); results(); if (!wider) detail(); if (wider) fitRows() }, look: t => { closePop(); ACT.pick(t, null as any) }, closed: () => { V.detail = false; closePop(); detail(); results(); fitRows(); (document.querySelector<HTMLElement>(`tr[data-tk="${S.pick}"]`) ?? document.querySelector<HTMLElement>('[data-a="menu:cols"]'))?.focus({ preventScroll: true }) },
  watch: t => { const on = !watch.has(t); starred([t], on, `${t} ${on ? 'added to' : 'removed from'} the watchlist`) }, bulkw: () => { const ts = [...S.sel].filter(t => !watch.has(t)), n = S.sel.size; S.sel.clear(); starred(ts, true, `${pl(n, 'stock')} added to the watchlist`) }, clearsel: () => { S.sel.clear(); results() },
  copy: () => { const t = [...document.querySelectorAll('.why2>div')].map(d => `${d.querySelector('span')!.textContent}: ${d.querySelector('b')!.textContent}`).join('; '); navigator.clipboard?.writeText(`${W!.t} ${nf(W!.last)} (${D.price}). ${t}`).then(() => toast(`${W!.t} copied`), () => toast('Your browser did not allow copying')) }, term: () => { edge?.terminal(S.pick!); toast(edge ? `${S.pick} opens in the Terminal` : `In EDGE this opens ${S.pick} in the Terminal`) },
  reload: () => location.reload(),
  undo: () => { const f = undoFn, held = $('toast').contains(document.activeElement); wipe($('toast')); f?.(); if (held && document.activeElement === document.body) land($('bld')) },
};

/* ---- events ---- */
/* the wheel scrolls the page or the list; a number box just used would take it as a change of its value */
document.addEventListener('wheel', e => { const t = e.target as HTMLInputElement; if (t.type === 'number' && t === document.activeElement) t.blur() }, { passive: true, capture: true });
let dragged = false, downOn: EventTarget | null = null; document.addEventListener('pointerdown', e => { downOn = e.target }, true);
document.addEventListener('click', e => {
  const t = e.target as HTMLElement, a = t.closest<HTMLElement>('[data-a]');
  if (popK && t.isConnected && !t.closest('.mn') && !(popK === 'look' && t.closest('.lk')) && a?.dataset.a !== 'menu:' + popK) closePop();
  if (t.classList.contains('ov')) return downOn === t ? closeDlg() : undefined; if (t.classList.contains('backdrop')) return downOn === t ? closeAdd() : undefined;
  if (!a || dragged || a.dataset.a === 'aback') return; const inner = t.closest('input,select,label'); if (inner && a.contains(inner) && a !== inner) return; const [n, ...r] = a.dataset.a!.split(':'); ACT[n]?.(r.join(':'), a);
});
document.addEventListener('input', e => {
  const el = e.target as HTMLInputElement, d = el.dataset;
  if (el.type === 'number') { const v = typedNum(el); if (d.c) { const c = cardIn(d.c)!; if (d.k === 'n') c.n = v ?? NaN; else (c as any)[d.k!] = v; if (S.cards.includes(c)) go(true, 200); if (A.on) arow(c.i) } else if (d.u) { const x = v != null && v >= 0 ? v : null; if (d.u === 'cap0') S.uni.cap = [x, S.uni.cap[1]]; else if (d.u === 'cap1') S.uni.cap = [S.uni.cap[0], x]; else (S.uni as any)[d.u] = x; go(true, 200) } return }
  if (el.id === 'fq') { S.q = el.value; S.page = 1; results() } if (el.id === 'pq') { popQ = el.value; drawPop() } if (el.id === 'acq') { A.q = el.value; if (A.q.trim()) A.g = 'All'; arail(); alist(true) }
  if (el.id === 'lkq') { const q = el.value; if (!q.trim()) return closePop(); api.find(q).then(xs => { if (el.value !== q || !el.isConnected) return; looks = xs; popK = 'look'; popA = el.closest('.srch'); drawPop() }, e => toast(told(e))) }
  if (el.id === 'sn') sayName()
});
document.addEventListener('change', e => {
  const el = e.target as HTMLInputElement, d = el.dataset;
  if (d.m) { const [k, ...r] = d.m.split(':'), v = r.join(':'); if (k === 'col') { const xs = [...S.cols.filter(x => x !== CHOSEN && x !== v), ...(el.checked ? [v] : [])]; S.cols = xs.length === USUAL.length && USUAL.every(k => xs.includes(k)) ? [...USUAL] : [CHOSEN, ...xs]; /* the usual three again: they fit themselves again */ store.set('scrn.cols', S.cols); return results() } }
  if (d.sel) { el.checked ? S.sel.add(d.sel) : S.sel.delete(d.sel); return results() } if (el.id === 'selall') { document.querySelectorAll<HTMLElement>('tr[data-tk]').forEach(r => el.checked ? S.sel.add(r.dataset.tk!) : S.sel.delete(r.dataset.tk!)); return results() }
  if (el.id === 'per') { S.per = Number(el.value); S.page = 1; return results() } if (el.id === 'need') { S.need = Number(el.value); return void go() } if (el.id === 'acs') { A.sort = el.value; if (A.g !== '__on') mark('All'); return alist(true) }
  if (d.c && el.tagName === 'SELECT') { const c = cardIn(d.c); if (c) set(c, d.k!, el.value) }
});
const endRename = (keep: boolean) => { const i = $('rn') as HTMLInputElement | null; if (!V.rename || !i) return; V.rename = false; const n = i.value.trim(); if (keep && n && n !== S.name) { S.name = n; if (S.src) { S.dirty = true; V.base = '' } } head(); builder() };
document.addEventListener('focusout', e => { if ((e.target as HTMLElement).id === 'rn') setTimeout(() => endRename(true)) });
document.addEventListener('focusin', e => { const w = whyOf(e.target); if (w) showTip(w); else if (tipFor) hideTip() }); document.addEventListener('pointerover', e => { const w = whyOf(e.target); if (w) { if (w !== tipFor) showTip(w) } else if (tipFor) hideTip() }); document.addEventListener('scroll', e => { if ((e.target as HTMLElement).matches?.('.scr,.dt-b')) more(); if (tipFor) hideTip(); if (popK && !$('pop').contains(e.target as Node)) placePop() }, true);   // a menu's own scroll moves nothing under it
document.addEventListener('keydown', e => {
  // Alt with a letter by its place on the keyboard, not in a field that takes words: there it may type a letter. The page's own Alt+T wins over the shell's new tab (tests/test_shell_keys.py)
  const words = /^(INPUT|TEXTAREA)$/.test((e.target as HTMLElement).tagName) && /^(text|search|)$/.test((e.target as HTMLInputElement).type ?? ''), key = e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.repeat && !words ? e.code : '';
  const t = e.target as HTMLElement, typing = /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName) && (t as HTMLInputElement).type !== 'checkbox';
  if (t.id === 'rn' && (e.key === 'Enter' || e.key === 'Escape')) { e.preventDefault(); return endRename(e.key === 'Enter') }
  if (e.key === 'Escape') { if (tipFor) return hideTip(); if (popK) return closePop(true); if (dlg) return closeDlg(); if (A.on) return closeAdd(); return }
  if (t.id === 'pq' && e.key === 'Enter' && popK.startsWith('br:')) return $('pop').querySelector<HTMLElement>('.brow')?.click();
  // Tab past either end of a menu closes it, back on what opened it
  if (popK && e.key === 'Tab' && $('pop').contains(t)) { const xs = stops($('pop')).filter(x => x.offsetParent), i = xs.indexOf(t); if (e.shiftKey ? i <= 0 : i === xs.length - 1) { e.preventDefault(); return closePop(true) } }
  if (t.id === 'sn' && e.key === 'Enter') { e.preventDefault(); return ACT.dok('', t) } if (t.id === 'lkq' && e.key === 'Enter') return $('pop').querySelector<HTMLElement>('[data-a^="look:"]')?.click(); if (t.id === 'acq' && e.key === 'Enter') return addOf(document.querySelector('.qrow'));
  if (popK && (e.key === 'ArrowDown' || e.key === 'ArrowUp') && (t as HTMLInputElement).type !== 'number' && t.tagName !== 'SELECT') { const xs = [...$('pop').querySelectorAll<HTMLElement>('button.menu-item,.menu-item input,.mo .lsc button,.brow,.radl button')], i = xs.indexOf(t); if (xs.length) { e.preventDefault(); xs[(i + (e.key === 'ArrowDown' ? 1 : -1) + xs.length) % xs.length].focus() } return }
  const screen1 = key === 'KeyS' || (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key === 'Enter'; if (screen1 && !dlg) { e.preventDefault(); return ACT.now('', t) }
  if (A.on && !dlg && !popK && addKeys(e, t)) return;
  const win = dlg ? $('layer') : A.on ? $('overlay') : null; if (win && e.key === 'Tab') { const f = [...win.querySelectorAll<HTMLElement>('button:not([disabled]),input,select')].filter(x => x.offsetParent), a = f[0], z = f[f.length - 1]; if (e.shiftKey && t === a) { e.preventDefault(); z.focus() } else if (!e.shiftKey && t === z) { e.preventDefault(); a.focus() } return } if (win) return;
  if (key === 'KeyT' || key === 'KeyA' || e.key === '/' && !typing) { e.preventDefault(); return openAdd() }
  if (t.matches?.('tr[data-tk]')) { const k = t.dataset.tk!; if (e.key === 'Enter') return ACT.pick(k, t); if (e.key === ' ') { e.preventDefault(); S.sel.has(k) ? S.sel.delete(k) : S.sel.add(k); return results() } if (e.key.toLowerCase() === 'w' && !e.ctrlKey && !e.metaKey && !e.altKey) return ACT.watch(k, t) }
  const col = t.closest?.<HTMLElement>('th[data-ck]'); if (col && e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && col.dataset.ck !== 'sym') { e.preventDefault(); const ks = [...col.parentElement!.querySelectorAll<HTMLElement>('th[data-ck]')].map(x => x.dataset.ck!).filter(k => k !== 'sym'), f = ks.indexOf(col.dataset.ck!), to = f + (e.key === 'ArrowLeft' ? -1 : 1); if (to < 0 || to >= ks.length) return; ks.splice(f, 1); ks.splice(to, 0, col.dataset.ck!); V.order = ks; store.set('scrn.order', ks); const a = t.dataset.a; results(); document.querySelector<HTMLElement>(`#tw [data-a="${a}"]`)?.focus(); return }   // the arrow keys move between the rows: shared/table-rove.ts
});
/* the line between the groups and the list of the Add window */
document.addEventListener('pointerdown', e => {
  const s = (e.target as HTMLElement).closest<HTMLElement>('[data-split]'); if (!s || e.button) return; e.preventDefault(); const win = s.closest<HTMLElement>('.qwin')!, x = e.clientX, w0 = s.previousElementSibling!.getBoundingClientRect().width;
  const mv = perFrame((m: PointerEvent) => { A.nav = Math.max(160, Math.min(340, w0 + m.clientX - x)); win.style.setProperty('--qnav', A.nav + 'px') }), up = () => { mv.flush(); wholeRows(); removeEventListener('pointermove', mv); removeEventListener('pointerup', up) }; addEventListener('pointermove', mv); addEventListener('pointerup', up);
});
/** the last call of a frame, once (PAGE_PERFORMANCE.md rule 3: a drag sends more moves than the screen draws) */
const perFrame = <T,>(f: (x: T) => void) => { let id = 0, last: T; const run = () => { id = 0; f(last) }; return Object.assign((x: T) => { last = x; id ||= requestAnimationFrame(run) }, { flush: () => { if (id) { cancelAnimationFrame(id); run() } } }) };
const sized = perFrame<number>(() => { fitRows(); if (popK) placePop(); if (A.on) wholeRows() }); addEventListener('resize', () => sized(0)); $('tw').addEventListener('scroll', () => { const w = $('tw'); w.classList.toggle('ox', w.scrollWidth - w.clientWidth - w.scrollLeft > 2) }, { passive: true });
/* a column head is dragged to another place; the first three stay */
document.addEventListener('pointerdown', ev => {
  const h = (ev.target as HTMLElement).closest<HTMLElement>('.rs .tbl th[data-ck]'); if (!h || ev.button || ev.pointerType === 'touch' || h.classList.contains('l') || (ev.target as HTMLElement).closest('.hv')) return;
  const x0 = ev.clientX, k = h.dataset.ck!, w = $('tw'), ths = [...w.querySelectorAll<HTMLElement>('th[data-ck]:not(.l)')], box = ths.map(x => x.getBoundingClientRect()), area = w.getBoundingClientRect(); let on = false, to = -1; const mk = document.createElement('i'); mk.className = 'cdrop';
  const mv = perFrame((e: PointerEvent) => { if (!on) { if (Math.abs(e.clientX - x0) < 6) return; on = true; h.classList.add('drg'); w.append(mk) } to = box.findIndex(q => e.clientX < q.left + q.width / 2); if (to < 0) to = box.length; mk.style.left = (to < box.length ? box[to].left : box[box.length - 1].right) - area.left + w.scrollLeft - 1 + 'px' });
  const up = () => { mv.flush(); removeEventListener('pointermove', mv); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); mk.remove(); h.classList.remove('drg'); if (!on) return; dragged = true; setTimeout(() => { dragged = false }); const ks = ths.map(x => x.dataset.ck!), f = ks.indexOf(k); ks.splice(f, 1); ks.splice(to > f ? to - 1 : to, 0, k); V.order = ks; store.set('scrn.order', ks); results() };
  addEventListener('pointermove', mv); addEventListener('pointerup', up); addEventListener('pointercancel', up);
});
/* the borders of the two side panels: drag, arrow keys, double-click for the default width; 480 px stay for the table */
{ type Side = 'lw' | 'rw'; const LIM = { lw: [264, 520], rw: [300, 640] }, g3 = $('g3'), host = { lw: $('bld'), rw: $('det') }, want = store.get<Record<Side, number | null>>('scrn.panes', { lw: null, rw: null }), G = {} as Record<Side, HTMLElement>; let pulling = false;
  const vis = (k: Side) => k === 'lw' ? !V.hide && innerWidth > 760 : V.detail && g3.clientWidth > 1172, w = (e: HTMLElement) => e.getBoundingClientRect().width;
  const clamp = (k: Side, v: number) => { const side = k === 'rw' ? w(host.lw) : vis('rw') ? w(host.rw) : -16; return Math.round(Math.max(LIM[k][0], Math.min(LIM[k][1], g3.clientWidth - 32 - side - 480, v))) };
  const place = () => { $('res').classList.toggle('nar', w($('res')) < 660); const a = g3.getBoundingClientRect(); for (const k of ['lw', 'rw'] as Side[]) { const g = G[k], r = host[k].getBoundingClientRect(); g.hidden = !vis(k); if (g.hidden) continue; g.style.left = (k === 'lw' ? r.right - a.left + 8 : r.left - a.left - 8) + 'px'; g.style.top = r.top - a.top + 'px'; g.style.height = r.height + 'px'; g.setAttribute('aria-valuenow', String(Math.round(r.width))) } };
  const apply = () => { for (const k of ['lw', 'rw'] as Side[]) want[k] == null || !vis(k) ? g3.style.removeProperty('--' + k) : g3.style.setProperty('--' + k, clamp(k, want[k]!) + 'px'); fitRows(); place() }, put = (k: Side, v: number | null) => { want[k] = v == null ? null : clamp(k, v); store.set('scrn.panes', want); apply() };
  for (const [k, l] of [['lw', 'Resize the screen builder'], ['rw', 'Resize the stock detail']] as [Side, string][]) { const g = G[k] = document.createElement('div'); g.className = 'gutter'; g.tabIndex = 0; g.title = l + ' · double-click to reset'; for (const [n, v] of [['role', 'separator'], ['aria-orientation', 'vertical'], ['aria-label', l], ['aria-valuemin', LIM[k][0]], ['aria-valuemax', LIM[k][1]]]) g.setAttribute(n as string, String(v));
    g.onpointerdown = e => { if (e.button) return; e.preventDefault(); g.setPointerCapture(e.pointerId); const x = e.clientX, w0 = w(host[k]); g.classList.add('drag'); document.body.classList.add('resizing'); pulling = true; const tw = $('tw'), tb = tw.querySelector('table'), hold = tb?.style.width ?? ''; tw.style.contain = 'strict'; if (tb) tb.style.width = tb.getBoundingClientRect().width + 'px';   // the table is laid out again once, at the end
      const other = k === 'rw' ? w(host.lw) : vis('rw') ? w(host.rw) : -16, max = Math.min(LIM[k][1], g3.clientWidth - 32 - other - 480), mv = perFrame((m: PointerEvent) => { want[k] = Math.round(Math.max(LIM[k][0], Math.min(max, k === 'lw' ? w0 + m.clientX - x : w0 - m.clientX + x))); g3.style.setProperty('--' + k, want[k] + 'px') }); g.onpointermove = mv; g.onpointerup = g.onpointercancel = () => { mv.flush(); pulling = false; tw.style.contain = ''; if (tb) tb.style.width = hold; apply(); g.onpointermove = g.onpointerup = g.onpointercancel = null; g.classList.remove('drag'); document.body.classList.remove('resizing'); store.set('scrn.panes', want) } };
    g.ondblclick = () => put(k, null); g.onkeydown = e => { const s = (e.shiftKey ? 64 : 16) * (k === 'lw' ? 1 : -1), d: any = { ArrowRight: s, ArrowLeft: -s }; if (d[e.key]) put(k, w(host[k]) + d[e.key]); else if (e.key === 'Home') put(k, null); else return; e.preventDefault() }; g3.append(g) }
  const after = perFrame<number>(() => { place(); const x = $('res').clientWidth; if (!pulling && x !== V.wide) { const was = V.wide; V.wide = x; if (was) { bar(); fitRows() } } }), ro = new ResizeObserver(() => after(0)); [g3, host.lw, host.rw, $('res')].forEach(x => ro.observe(x)); new MutationObserver(apply).observe(g3, { attributes: true, attributeFilter: ['class'] }); apply() }

(window as any).__p = { S, V, A, cat, api, make, sum, bad, go, now: () => ACT.now('', document.body), load, ask, cellT, get R() { return R }, fromPre, newer: (x: boolean) => newer(x) };
V.wide = $('res').clientWidth; ACT.preset('bavg', null as any); while (!R && !V.err) await new Promise(r => setTimeout(r, 20)); $('app').dataset.ready = '1';
function tally() { return api.counts(cat.presets.map(p => ({ logic: 'all', need: 1, conds: p.c.map(fromPre), uni: { ...freshUni(), ...p.u } }))).then(xs => { cat.presets.forEach((p, i) => { counts[p.id] = xs[i] }); bar() }, () => { /* the names stand without their counts */ }) } tally();
/** a table made while the page is open: its dates and lists are read when an answer comes from it or the person comes back, and the screen runs again */
async function newer(now = false) { if (looking || !now && Date.now() - lookedAt < 60_000) return; looking = true; lookedAt = Date.now(); try { const m = await api.meta(S.uni.liquid), moved = !!m.shape && !!cat.shape && m.shape !== cat.shape, was = askKey() === asked && !older(); if (moved && !V.moved || m.table !== M.table) { const fresh = m.table !== M.table; M = m; V.moved ||= moved;
  if (moved) { toast('The Screener has a new list of indicators.', () => location.reload(), 'Reload'); return all() } if (fresh) { toast(was ? `New data: prices up to ${day(M.price)}` : `Newer data is ready: prices up to ${day(M.price)}. Press Screen now.`); if (was && !blocked()) await run(); else all(); tally() } } } catch { /* the page keeps what it has */ } finally { looking = false } }
onSeen(on => { if (on) { void newer(); stars() } }); everySeen(300_000, () => void newer());   /* a tab of EDGE put away is not hidden to the browser (shared/seen.ts, ERRORS M1171) */
function stars() { edge?.watched().then(xs => { if (xs.length !== watch.size || xs.some(t => !watch.has(t))) { watch = new Set(xs); results() } }, () => { /* the stars stay as they were */ }) }
if (edge) { stars(); edge.logos().then(m => { logos = m; results(); detail() }, () => { /* the letters stay */ }); document.addEventListener('error', e => { const t = (e.target as HTMLElement).dataset?.logo; if (t) { delete logos[t]; (e.target as HTMLElement).replaceWith(t.slice(0, 2)) } }, true) }
}
