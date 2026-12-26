/* What the page may ask (CONTRACT.md), answered from the table in use. A condition reads one block of the table: which
   stocks pass, their figure, and how many trading days ago. Every refusal says which part of the request it is about and
   how to put it right. */
import { DAY, NOBODY, WITHIN, atTf, brokerKey, fits, seriesKey, unitOf, type Catalog, type Filter, type FrameInfo, type Ind } from './keys.ts';
import type { Table } from './table.ts';

export const MAX_CONDITIONS = 20, MAX_SCREENS = 100;
export interface Cond { id: string; i: string; f: string; op: string; v: number | null; v2: number | null; n: number; p: Record<string, number>; sh: 0 | 5 | 10; br: string; two: number; pick: string; tf: string }
export interface Uni { idx: string[]; sec: string[]; ind: string[]; grp: string[]; cap: [number | null, number | null]; adv: number | null; price: number | null; stale: boolean; brk: boolean; radar: Record<string, string>; liquid: boolean }
export interface Ask { logic: 'all' | 'any' | 'some'; need: number; conds: Cond[]; uni: Uni }
export interface Cell { ok: boolean; v: number | null; ago: number | null; na?: 1 }
export interface Row { t: string; name: string; sector: string | null; industry: string | null; last: number | null; chg: number | null; adv: number | null; cap: number | null; /** the change over 5 days and over the days of `line`, in %; today's volume over that of the 20 days before; the newest closes (line.ts) */ d5: number | null; d30: number | null; vol: number | null; line: string; note: string; met: number; near: boolean; cells: Record<string, Cell>; radar: Record<string, boolean> }
/** One condition short of several. A stock that meets none of what is asked is not close to it: one condition, or Match Any (ERRORS M1259). */
const almost = (met: number, need: number) => need > 1 && met === need - 1;
export interface Answer { rows: Row[]; match: number; near: number; eligible: number; total: number; pass: Record<string, number>; need: number }
export class Refused extends Error { readonly field: string; constructor(field: string, message: string) { super(message); this.field = field } }

const OPS: Record<Filter['kind'], Record<string, string>> = { number: { gt: 'greater than', lt: 'less than', bt: 'between', no: 'not in', xu: 'crosses above', xd: 'crosses below' }, line: { ab: 'above', be: 'below', xu: 'crosses above', xd: 'crosses below' }, signal: { in: 'signal' } };
const list = (xs: readonly string[], n = 12) => xs.slice(0, n).join(', ') + (xs.length > n ? `, ... (${xs.length} in all)` : ''), show = (x: unknown) => JSON.stringify(x)?.slice(0, 60) ?? 'nothing';
interface Column { ok: Uint8Array; v: Float64Array; ago: Int8Array }

export class Screener {
  private d5: Float64Array; private vol: Float64Array;
  /** indicators the table has under other settings than the catalog */
  private moved = new Set<string>();
  readonly table: Table; private catalog: Catalog & { radar: { id: string; lv: [string, string][] }[] }; readonly n: number; private rows: any[]; private broken: Uint8Array; private inds: Map<string, Ind>; private brokers: Set<string>; private same: Record<string, string>; private place: Map<string, number>; private day: Record<string, string>; private frames: Record<string, FrameInfo>;
  constructor(table: Table, catalog: Catalog & { radar: { id: string; lv: [string, string][] }[] }) {
    this.table = table; this.catalog = catalog; const M = table.file.meta; this.rows = M.rows; this.n = this.rows.length; this.same = M.same; this.brokers = new Set(M.brokers.map((b: any) => b.code)); this.place = table.at; this.day = M.day ?? {}; this.frames = M.frames ?? {};
    this.inds = new Map(catalog.indicators.map(i => [i.id, i])); this.broken = Uint8Array.from(this.rows, r => +r.remarks.some((x: any) => x.code === 'PRICE_BREAK'));
    // the table was made with another list of settings (a deploy, its new table still being calculated): an indicator whose places mean something else there has no figure until then
    const was = M.settings as Record<string, Record<string, string[]>> | undefined; if (was) for (const i of catalog.indicators) if (!was[i.id] || i.p.some(p => p.o.some((o, k) => was[i.id][p.k]?.[k] !== JSON.stringify(o.s)))) this.moved.add(i.id); this.d5 = this.day0('I17', { period: '5' }); this.vol = this.day0('vol_ratio');
  }

  /* ---- the request ---- */
  ask(body: any, at = ''): Ask {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Refused(at || 'body', 'Send an object {logic, need, conds, uni}, for example {"logic": "all", "need": 1, "conds": [], "uni": {}}.');
    const no = (f: string, m: string): never => { throw new Refused(at + f, m) };
    const logic = body.logic ?? 'all'; if (!['all', 'any', 'some'].includes(logic)) no('logic', `logic is ${show(logic)}. Use "all", "any" or "some" (with need).`);
    if (!Array.isArray(body.conds)) no('conds', 'conds must be a list of conditions; send [] for none.'); if (body.conds.length > MAX_CONDITIONS) no('conds', `${body.conds.length} conditions; a screen takes at most ${MAX_CONDITIONS}. Take some out.`);
    const ids = new Set<string>(), conds = body.conds.map((c: any, k: number) => { const x = this.cond(c, `${at}conds[${k}].`); if (ids.has(x.id)) no(`conds[${k}].id`, `The id ${show(x.id)} is used twice. Give each condition its own id.`); ids.add(x.id); return x }) as Cond[];
    const need = logic === 'some' ? body.need : 1; if (logic === 'some' && !(Number.isInteger(need) && need >= 1 && need <= Math.max(1, conds.length))) no('need', `need is ${show(need)}. With logic "some" send a whole number from 1 to the number of conditions (${conds.length}).`);
    return { logic, need, conds, uni: this.uni(body.uni ?? {}, `${at}uni.`) };
  }
  private cond(c: any, at: string): Cond {
    const no = (f: string, m: string): never => { throw new Refused(at + f, m) }; if (!c || typeof c !== 'object') no('', 'A condition is an object {id, i, f, op, v, n, p}.');
    if (typeof c.id !== 'string' || !c.id || c.id.length > 40) no('id', 'Give the condition an id of 1 to 40 characters, for example "a".');
    const i = this.inds.get(c.i) ?? no('i', `There is no indicator ${show(c.i)}. Use an id of the catalog, for example "I13" (RSI).`) as never, f = (i as Ind).f.find(x => x.k === c.f) ?? no('f', `${(i as Ind).n} has no filter ${show(c.f)}. It has: ${(i as Ind).f.map(x => `${x.k} (${x.l})`).join(', ')}.`) as never;
    const I = i as Ind, F = f as Filter, ops = OPS[F.kind], op = c.op; if (typeof op !== 'string' || !Object.hasOwn(ops, op) || ((op === 'xu' || op === 'xd') && F.kind === 'number' && !F.x)) no('op', `op is ${show(op)}. For ${I.n}, ${F.l} use ${Object.entries(ops).filter(([k]) => F.kind !== 'number' || F.x || (k !== 'xu' && k !== 'xd')).map(([k, t]) => `"${k}" (${t})`).join(', ')}.`);
    const tf = c.tf ?? DAY, given = [DAY, ...this.catalog.timeframes.filter(x => x in this.frames)]; if (!this.catalog.timeframes.includes(tf)) no('tf', `tf is ${show(c.tf)}. Send one of ${this.catalog.timeframes.map(x => `"${x}"`).join(', ')}, or leave it out for the day's candles.`);
    if (tf !== DAY && I.id in this.day) no('tf', `${I.n} is ${this.day[I.id]}: it is read on the day's candles only. Send tf "${DAY}" or leave it out.`); if (!given.includes(tf)) no('tf', `This publication holds no ${tf} candles. Send ${given.map(x => `"${x}"`).join(' or ')}.`);
    const p: Record<string, number> = {}; let broker = false;
    for (const q of I.p) { const n = c.p?.[q.k] ?? q.d; if (!(Number.isInteger(n) && n >= 0 && n < q.o.length)) no(`p.${q.k}`, `${q.l} is ${show(n)}. Send the place of a choice, from 0: ${q.o.map((o, k) => `${k} = ${o.t}`).join(', ')}.`); p[q.k] = n; broker ||= !!q.o[n].b; if (!fits(q.o[n].s, this.frames[tf])) no(`p.${q.k}`, `${q.o[n].t} is longer than the ${this.frames[tf].window} candles of ${tf} that are kept. Send another choice of ${q.l}, or a longer tf.`) }
    for (const k of Object.keys(c.p ?? {})) if (!(k in p)) no(`p.${k}`, `${I.n} has no setting ${show(k)}. ${I.p.length ? `It has: ${I.p.map(q => q.k).join(', ')}.` : 'It has none: leave p out.'}`);
    const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x), v = c.v ?? null, v2 = c.v2 ?? null;
    if (F.kind === 'number') { if (!num(v)) no('v', `v is ${show(c.v)}. Send the number to compare ${F.l} with${F.u ? ` (${F.u})` : ''}.`); if (op === 'bt' || op === 'no') { if (!num(v2)) no('v2', `v2 is ${show(c.v2)}. "${ops[op]}" takes two numbers: v and v2.`); if ((v2 as number) < (v as number)) no('v2', `v2 (${v2}) is below v (${v}). Send the smaller number as v.`) } }
    const sh = c.sh ?? 0; if (![0, 5, 10].includes(sh)) no('sh', `sh is ${show(sh)}. Send 0 (the value), 5 or 10 (its change over that many days).`); if (sh && (F.kind !== 'number' || !F.ch)) no('sh', `${I.n}, ${F.l} is read as a value only. Send sh 0.`); if (sh && op[0] === 'x') no('sh', 'A change is compared with a number, not crossed. Send sh 0, or op "gt", "lt", "bt" or "no".');
    const dated = op[0] === 'x' || op === 'in', n = c.n ?? 1; if (dated && !(Number.isInteger(n) && n >= 1 && n <= WITHIN)) no('n', `n is ${show(n)}. Send how many ${tf === DAY ? 'trading days' : `candles of ${tf}`} back to look, a whole number from 1 (${tf === DAY ? 'today' : 'the last one'}) to ${WITHIN}.`);
    const br = c.br ?? ''; if (broker && !this.brokers.has(br)) no('br', `br is ${show(br)}. This setting reads one broker: send its code, for example "${this.brokers.values().next().value ?? 'YP'}".`);
    const two = F.two ? c.two : 0; if (F.two) { const o = I.p[0].o; if (!(Number.isInteger(two) && two >= 0 && two < o.length) || two === p[I.p[0].k]) no('two', `two is ${show(c.two)}. Send the place of the second ${I.p[0].l.toLowerCase()}, another than the first: ${o.map((x, k) => `${k} = ${x.t}`).join(', ')}.`) }
    const pick = F.pick ? c.pick : ''; if (F.pick && !F.pick.some(x => x.v === pick)) no('pick', `pick is ${show(c.pick)}. Send one of ${list(F.pick.map(x => `"${x.v}"`), 20)}.`);
    return { id: c.id, i: I.id, f: F.k, op, v, v2, n: dated ? n : 1, p, sh, br: broker ? br : '', two, pick, tf };
  }
  private uni(u: any, at: string): Uni {
    const no = (f: string, m: string): never => { throw new Refused(at + f, m) }; if (!u || typeof u !== 'object' || Array.isArray(u)) no('', 'uni must be an object; send {} for every stock.');
    const yes = (k: string): boolean => { const x = u[k] ?? false; return typeof x === 'boolean' ? x : no(k, `${k} is ${show(x)}. Send true or false.`) as never }, texts = (k: string) => { const x = u[k] ?? []; if (!Array.isArray(x) || x.length > 200 || !x.every(y => typeof y === 'string')) no(k, `${k} must be a list of names; send [] for all.`); return x as string[] }, n = (k: string, x: unknown) => x === null || x === undefined ? null : typeof x === 'number' && Number.isFinite(x) ? x : no(k, `${k} is ${show(x)}. Send a number, or null for none.`) as never;
    const cap = u.cap ?? [null, null]; if (!Array.isArray(cap) || cap.length !== 2) no('cap', 'cap must be [from, to] in trillions of rupiah, each a number or null.'); const radar = u.radar ?? {}; if (typeof radar !== 'object' || Array.isArray(radar)) no('radar', 'radar must be an object {list: level}, for example {"S1": "Standard"}.');
    for (const [k, l] of Object.entries(radar)) { const r = this.catalog.radar.find(x => x.id === k); if (!r) no(`radar.${k}`, `There is no Radar list ${show(k)}. Use ${list(this.catalog.radar.map(x => x.id))}.`); else if (!r.lv.some(x => x[0] === l)) no(`radar.${k}`, `The level is ${show(l)}. ${k} has ${r.lv.map(x => x[0]).join(', ')}.`) }
    return { idx: texts('idx'), sec: texts('sec'), ind: texts('ind'), grp: texts('grp'), cap: [n('cap[0]', cap[0]), n('cap[1]', cap[1])], adv: n('adv', u.adv), price: n('price', u.price), stale: yes('stale'), brk: yes('brk'), radar: { ...radar }, liquid: yes('liquid') };
  }

  /* ---- the answer ---- */
  /** today's figure of every stock of an indicator's first filter, its settings by their words: two of the page's own columns are figures of the table */
  private day0(id: string, words: Record<string, string> = {}): Float64Array {
    const out = new Float64Array(this.n).fill(NaN), i = this.inds.get(id); if (!i) return out; const k = seriesKey(i, { f: i.f[0].k, p: Object.fromEntries(i.p.map(q => [q.k, words[q.k] ? q.o.findIndex(o => o.t === words[q.k]) : q.d])) }), b = this.table.read(this.same[k] ?? k, 1); if (b) for (let j = 0; j < b.n; j++) out[b.t[j]] = b.v[j]; return out;
  }
  private key(c: Cond, i: Ind, f: Filter): string { const k = seriesKey(i, { f: f.k, p: c.p, ...(f.two ? { two: c.two } : {}), ...(f.pick ? { pick: c.pick } : {}) }), own = this.same[k] ?? k; return atTf(own, c.tf) }
  /** One condition on every stock. The figures are kept in single precision, so a number typed is compared in it too: 0.7
      then equals a stored 0.7, and is not a hair above it. */
  column(c: Cond): Column {
    const N = this.n, ok = new Uint8Array(N), v = new Float64Array(N).fill(NaN), ago = new Int8Array(N).fill(-1), i = this.inds.get(c.i)!, f = i.f.find(x => x.k === c.f)!, unit = unitOf(i, f, c.p), scale = unit === 'Rp T' ? 1e12 : unit === 'Rp B' ? 1e9 : unit === 'Rp M' ? 1e6 : 1;
    const cross = c.op[0] === 'x', key = this.key(c, i, f), days = f.kind !== 'number' ? 4 : cross ? c.n + 1 : c.sh ? c.sh + 1 : 1;
    if (this.moved.has(c.i)) return { ok, v, ago };
    // one broker: every stock first as if the broker had not traded it, then those it did
    for (const b of c.br ? [this.table.read(brokerKey(key, NOBODY), days), this.table.read(brokerKey(key, c.br), days)] : [this.table.read(key, days)]) { if (!b) continue; const { n, v: X } = b; for (let k = 0; k < n; k++) { ok[b.t[k]] = 0; v[b.t[k]] = NaN; ago[b.t[k]] = -1 }
    if (f.kind === 'number') {
      const a = Math.fround((c.v ?? 0) * scale), z = Math.fround((c.v2 ?? 0) * scale);
      // a percent of a billionth is what arithmetic leaves of a price that stands on its average: it is on it, not above
      if (unit === '%') for (let k = 0; k < X.length; k++) if (Math.abs(X[k]) < 1e-9) X[k] = 0;
      for (let k = 0; k < n; k++) {
        const s = b.t[k], now = X[k]; if (cross) { v[s] = now / scale; for (let d = 0; d < c.n; d++) { const x = X[d * n + k], y = X[(d + 1) * n + k]; if (c.op === 'xu' ? y <= a && x > a : y >= a && x < a) { ok[s] = 1; ago[s] = d; break } } continue }
        // a change of two stored figures is as exact as the larger of them
        const old = c.sh ? X[c.sh * n + k] : 0, x = c.sh ? now - old : now, e = c.sh ? 1.2e-7 * Math.max(Math.abs(now), Math.abs(old)) : 0; v[s] = x / scale;
        ok[s] = +(c.op === 'gt' ? x > a + e : c.op === 'lt' ? x < a - e : c.op === 'bt' ? x >= a - e && x <= z + e : x < a - e || x > z + e);
      }
    } else if (f.kind === 'line') for (let k = 0; k < n; k++) { const s = b.t[k]; v[s] = X[k]; if (!cross) ok[s] = +((X[n + k] & (c.op === 'ab' ? 1 : 2)) !== 0); else { const d = X[(c.op === 'xu' ? 2 : 3) * n + k]; if (d >= 0 && d < c.n) { ok[s] = 1; ago[s] = d } } }
    // a signal is seen while its state is on, or on the day it happened, whichever is nearer
    else for (let k = 0; k < n; k++) { const s = b.t[k], x = X[k], y = X[n + k], d = x >= 0 && y >= 0 ? Math.min(x, y) : x >= 0 ? x : y >= 0 ? y : -1; v[s] = 0; if (d >= 0 && d < c.n) { ok[s] = 1; ago[s] = d } }
    }
    return { ok, v, ago };
  }
  private radar(id: string, level: string, liquid: boolean): number[] { return this.table.file.meta.radar?.hits[id]?.[level.toLowerCase()]?.[liquid ? 'liquid' : 'broad'] ?? [] }
  /** which stocks the page's filter bar leaves */
  private inside(u: Uni): Uint8Array {
    const has = (xs: string[], x: any) => !xs.length || (Array.isArray(x) ? x.some(y => xs.includes(y)) : xs.includes(x)), out = Uint8Array.from(this.rows, (r, k) => +(has(u.idx, r.indices ?? []) && has(u.sec, r.sector) && has(u.ind, r.industry) && has(u.grp, r.groups ?? [])
      && (u.cap[0] === null && u.cap[1] === null || r.cap != null && r.cap >= (u.cap[0] ?? 0) * 1e12 && r.cap < (u.cap[1] ?? Infinity) * 1e12) && (u.adv === null || (r.adv20_idr ?? 0) >= u.adv * 1e9) && (u.price === null || (r.last ?? 0) >= u.price) && !(u.stale && r.stale) && !(u.brk && this.broken[k])));
    for (const [id, l] of Object.entries(u.radar)) { const hit = new Set(this.radar(id, l, u.liquid)); for (let k = 0; k < out.length; k++) if (out[k] && !hit.has(k)) out[k] = 0 }
    return out;
  }
  private run(a: Ask) { const cols = a.conds.map(c => this.column(c)), need = a.logic === 'all' ? cols.length : Math.min(a.logic === 'any' ? 1 : a.need, cols.length), met = new Uint8Array(this.n); for (const c of cols) for (let k = 0; k < this.n; k++) met[k] += c.ok[k]; return { cols, need, met, inside: this.inside(a.uni) } }
  private row(k: number, a: Ask, r: ReturnType<Screener['run']>): Row {
    const x = this.rows[k], cells: Record<string, Cell> = {}, num = (v: number) => Number.isFinite(v) ? Number(v.toPrecision(7)) : null; a.conds.forEach((c, j) => { const q = r.cols[j], v = q.v[k], none = Number.isNaN(v), line = this.inds.get(c.i)!.f.find(f => f.k === c.f)!.kind; cells[c.id] = { ok: !!q.ok[k], v: line === 'signal' ? null : num(v), ago: q.ago[k] < 0 ? null : q.ago[k], ...(none && !q.ok[k] ? { na: 1 as const } : {}) } });
    const basis = this.table.file.meta.basis?.[x.ticker], note = x.stale ? `Last traded ${x.last_bar}` : this.broken[k] ? 'Price break: a corporate action the prices do not carry yet' : basis ? `Broker lots before ${basis[basis.length - 1]} are on another basis (split, bonus or rights)` : '';
    // its own data may end before the day the page names: told only when a condition reads that data
    const day0 = [...new Set(a.conds.map(c => c.tf !== DAY ? c.tf : this.inds.get(c.i)!.g === 'Flow' ? 'broker' : ''))].flatMap(k => x.late?.[k] ? [`${k === 'broker' ? 'Its broker data' : `Its ${k} candles`} end${k === 'broker' ? 's' : ''} ${x.late[k]}`] : []).join('. ');
    return { t: x.ticker, name: x.name, sector: x.sector, industry: x.industry, last: x.last, chg: x.chg_1d_pct, adv: x.adv20_idr, cap: x.cap ?? null, d5: num(this.d5[k]), d30: x.d30 ?? null, vol: num(this.vol[k]), line: x.line ?? '', note: [note, day0].filter(Boolean).join('. '), met: r.met[k], near: almost(r.met[k], r.need), ...(x.late ? { late: x.late } : {}), cells, radar: Object.fromEntries(Object.entries(a.uni.radar).map(([id, l]) => [id, this.radar(id, l, a.uni.liquid).includes(k)])) };
  }
  /** The stocks that match, then those one condition short. */
  screen(a: Ask): Answer {
    const r = this.run(a), hit: Row[] = [], near: Row[] = [], pass = a.conds.map(() => 0); let eligible = 0;
    for (let k = 0; k < this.n; k++) { if (!r.inside[k]) continue; eligible++; r.cols.forEach((c, j) => { pass[j] += c.ok[k] }); if (r.met[k] >= r.need) hit.push(this.row(k, a, r)); else if (almost(r.met[k], r.need)) near.push(this.row(k, a, r)) }
    return { rows: [...hit, ...near], match: hit.length, near: near.length, eligible, total: this.n, need: r.need, pass: Object.fromEntries(a.conds.map((c, j) => [c.id, pass[j]])) };
  }
  count(a: Ask): number { const r = this.run(a); let n = 0; for (let k = 0; k < this.n; k++) n += +(r.inside[k] && r.met[k] >= r.need); return n }
  why(ticker: string, a: Ask): Row | null { const k = this.place.get(ticker); return k === undefined ? null : this.row(k, a, this.run(a)) }
  find(q: string): [string, string][] { const s = q.trim().toLowerCase(); if (!s) return []; const starts = this.rows.filter(r => r.ticker.toLowerCase().startsWith(s)), named = this.rows.filter(r => !r.ticker.toLowerCase().startsWith(s) && (r.name ?? '').toLowerCase().includes(s)); return [...starts, ...named].slice(0, 8).map(r => [r.ticker, r.name]) }
  meta(liquid: boolean): Record<string, unknown> {
    const M = this.table.file.meta, tally = (k: string): [string, number][] => { const m = new Map<string, number>(); for (const r of this.rows) for (const x of [r[k]].flat()) if (x) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) };
    return { timeframes: this.catalog.timeframes.filter(x => x === DAY || x in this.frames), frames: this.frames, day_only: this.day, price: M.price, broker: M.broker, broker_from: M.broker_first, trade: M.trade, radar_date: M.radar?.date ?? null, published: M.published_at, table: this.table.file.id, total: this.n, idx: tally('indices'), grp: tally('groups'), sec: tally('sector'), ind: tally('industry'), brokers: M.brokers, stale: this.rows.filter(r => r.stale).length, brk: this.broken.reduce((a, b) => a + b, 0),
      radar: Object.fromEntries(this.catalog.radar.map(r => [r.id, Object.fromEntries(r.lv.map(([l]) => [l, this.radar(r.id, l, liquid).length]))])), lists: M.lists,
      // the series no stock has a figure of in this publication (their data is not published, or reaches less far back than they read)
      waiting: [...Object.keys(M.waiting), ...M.empty, ...this.moved] };
  }
}
