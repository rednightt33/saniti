/* What the page may ask (CONTRACT.md), answered from the table in use. A condition reads one block of the table: which
   stocks pass, their figure, and how many trading days ago. Every refusal says which part of the request it is about and
   how to put it right. */
import { DAY, NOBODY, WITHIN, atTf, brokerKey, fits, seriesKey, unitOf, type Catalog, type Filter, type FrameInfo, type Ind } from './keys.ts';
import type { RadarDay } from './build.ts';
import { found, isPattern, type Pattern, type Scans } from './patterns.ts';
import type { Table } from './table.ts';

export const MAX_CONDITIONS = 20, MAX_SCREENS = 100, MAX_RANK = 100;
/** a group of stocks whose average a figure is compared with: every stock, an index, sector, industry or group by its name, or each stock's own sector or industry */
export interface Avg { k: 'all' | 'idx' | 'sec' | 'ind' | 'grp' | 'own_sec' | 'own_ind'; n: string }
const AVG: Record<Avg['k'], [field: string, name: string]> = { all: ['', 'every stock'], idx: ['indices', 'an index'], sec: ['sector', 'a sector'], ind: ['industry', 'an industry'], grp: ['groups', 'a group'], own_sec: ['sector', 'its own sector'], own_ind: ['industry', 'its own industry'] };
export interface Cond { id: string; i: string; f: string; op: string; v: number | null; v2: number | null; n: number; p: Record<string, number>; sh: 0 | 5 | 10; br: string; two: number; pick: string; tf: string; avg?: Avg }
/** the first `n` of the stocks that match, by a figure from its highest (or lowest) */
export interface Rank { c: Cond; dir: 'high' | 'low'; n: number }
/** a Radar list in a screen: its level; `near`: the near misses in place of the stocks found; `run`: found that many result days in a row or more, "new" the first day, "" any number */
export interface RadarPick { l: string; near: boolean; run: string }
/** what the page offers beside any number of days, and is given the counts of */
const RUNS = ['new', '2', '3', '5'];
export interface Uni { idx: string[]; sec: string[]; ind: string[]; grp: string[]; cap: [number | null, number | null]; adv: number | null; price: number | null; stale: boolean; brk: boolean; radar: Record<string, RadarPick>; /** in how many of these lists a stock must be; null: in every one */ radar_min: number | null; /** result days before the Radar's newest */ radar_day: number; liquid: boolean }
export interface Ask { logic: 'all' | 'any' | 'some'; need: number; conds: Cond[]; uni: Uni; rank?: Rank }
export interface Cell { ok: boolean; v: number | null; ago: number | null; na?: 1; /** the average the stock's own sector or industry has */ lim?: number | null; pat?: Pattern[] }
export interface Row { t: string; name: string; sector: string | null; industry: string | null; last: number | null; chg: number | null; adv: number | null; cap: number | null; /** the change over 5 days and over the days of `line`, in %; today's volume over that of the 20 days before; the newest closes (line.ts) */ d5: number | null; d30: number | null; vol: number | null; line: string; note: string; met: number; near: boolean; cells: Record<string, Cell>; radar: Record<string, boolean> }
/** One condition short of several. A stock that meets none of what is asked is not close to it: one condition, or Match Any (ERRORS M1259). */
const almost = (met: number, need: number) => need > 1 && met === need - 1;
/** a number with as few digits as can stand between a figure and the next one down (or up) the ranking; null where the two are equal */
const between = (last: number, next: number, dir: 'high' | 'low'): number | null => { if (!Number.isFinite(last)) return null; if (!Number.isFinite(next)) next = last - (dir === 'high' ? 1 : -1) * Math.max(1e-6, Math.abs(last) * .05); const lo = Math.min(last, next), hi = Math.max(last, next); if (lo === hi) return null; for (let d = 1; d < 16; d++) { const x = Number(((lo + hi) / 2).toPrecision(d)); if (x > lo && x < hi) return x } return (lo + hi) / 2 };
export interface Answer { rows: Row[]; match: number; near: number; eligible: number; total: number; pass: Record<string, number>; need: number; /** of a condition against a group's average: that average, and of how many stocks */ avg?: Record<string, { v: number | null; n: number }>; /** what the ranking cut: the figure of the last stock kept, and how many matched before it */ rank?: { v: number | null; of: number; /** a round number between the last stock kept and the next one: the same stocks as a condition */ bound: number | null } }
export class Refused extends Error { readonly field: string; constructor(field: string, message: string) { super(message); this.field = field } }

const OPS: Record<Filter['kind'], Record<string, string>> = { number: { gt: 'greater than', lt: 'less than', bt: 'between', no: 'not in', xu: 'crosses above', xd: 'crosses below' }, line: { ab: 'above', be: 'below', xu: 'crosses above', xd: 'crosses below' }, signal: { in: 'signal' } };
const list = (xs: readonly string[], n = 12) => xs.slice(0, n).join(', ') + (xs.length > n ? `, ... (${xs.length} in all)` : ''), show = (x: unknown) => JSON.stringify(x)?.slice(0, 60) ?? 'nothing';
interface Column { ok: Uint8Array; v: Float64Array; ago: Int8Array; lim?: Float64Array; avg?: { v: number | null; n: number }; pat?: Map<string, Pattern[]> }

export class Screener {
  private d5: Float64Array; private vol: Float64Array;
  /** indicators the table has under other settings than the catalog */
  private moved = new Set<string>();
  /** the Radar's result days, the newest first; a table made before 27 December 2026 has the stocks found on the newest one only */
  private radarDays: RadarDay[];
  /** Pattern Scan's newest scans (patterns.ts); the server puts a newer one in place */
  scans: Scans = {};
  readonly table: Table; private catalog: Catalog & { radar: { id: string; lv: [string, string][] }[] }; readonly n: number; private rows: any[]; private broken: Uint8Array; private inds: Map<string, Ind>; private brokers: Set<string>; private same: Record<string, string>; private place: Map<string, number>; private day: Record<string, string>; private frames: Record<string, FrameInfo>;
  constructor(table: Table, catalog: Catalog & { radar: { id: string; lv: [string, string][] }[] }) {
    this.table = table; this.catalog = catalog; const M = table.file.meta; this.rows = M.rows; this.n = this.rows.length; this.same = M.same; this.brokers = new Set(M.brokers.map((b: any) => b.code)); this.place = table.at; this.day = M.day ?? {}; this.frames = M.frames ?? {}; const r = M.radar;
    this.radarDays = !r ? [] : r.days ?? [{ date: r.date, at: Object.fromEntries(Object.entries(r.hits).map(([c, x]: any) => [c, Object.fromEntries(Object.entries(x).map(([l, y]: any) => [l, Object.fromEntries(Object.entries(y).map(([g, hit]) => [g, { hit, run: [], near: [] }]))]))])) }];
    this.inds = new Map(catalog.indicators.map(i => [i.id, i])); this.broken = Uint8Array.from(this.rows, r => +r.remarks.some((x: any) => x.code === 'PRICE_BREAK'));
    // the table was made with another list of settings (a deploy, its new table still being calculated): an indicator whose places mean something else there has no figure until then
    const was = M.settings as Record<string, Record<string, string[]>> | undefined; if (was) for (const i of catalog.indicators) if (!isPattern(i.id) && (!was[i.id] || i.p.some(p => p.o.some((o, k) => was[i.id][p.k]?.[k] !== JSON.stringify(o.s))))) this.moved.add(i.id); this.d5 = this.day0('I17', { period: '5' }); this.vol = this.day0('vol_ratio');
  }

  /* ---- the request ---- */
  ask(body: any, at = ''): Ask {
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Refused(at || 'body', 'Send an object {logic, need, conds, uni}, for example {"logic": "all", "need": 1, "conds": [], "uni": {}}.');
    const no = (f: string, m: string): never => { throw new Refused(at + f, m) };
    const logic = body.logic ?? 'all'; if (!['all', 'any', 'some'].includes(logic)) no('logic', `logic is ${show(logic)}. Use "all", "any" or "some" (with need).`);
    if (!Array.isArray(body.conds)) no('conds', 'conds must be a list of conditions; send [] for none.'); if (body.conds.length > MAX_CONDITIONS) no('conds', `${body.conds.length} conditions; a screen takes at most ${MAX_CONDITIONS}. Take some out.`);
    const ids = new Set<string>(), conds = body.conds.map((c: any, k: number) => { const x = this.cond(c, `${at}conds[${k}].`); if (ids.has(x.id)) no(`conds[${k}].id`, `The id ${show(x.id)} is used twice. Give each condition its own id.`); ids.add(x.id); return x }) as Cond[];
    const need = logic === 'some' ? body.need : 1; if (logic === 'some' && !(Number.isInteger(need) && need >= 1 && need <= Math.max(1, conds.length))) no('need', `need is ${show(need)}. With logic "some" send a whole number from 1 to the number of conditions (${conds.length}).`);
    let rank: Rank | undefined; if (body.rank != null) { const r = body.rank, n = r.n ?? 10; if (r.dir !== 'high' && r.dir !== 'low') no('rank.dir', `rank.dir is ${show(r.dir)}. Send "high" for the highest figures first, or "low".`); if (!Number.isInteger(n) || n < 1 || n > MAX_RANK) no('rank.n', `rank.n is ${show(n)}. Send how many stocks to keep, 1 to ${MAX_RANK}.`);
      const F = this.inds.get(r.c?.i)?.f.find(f => f.k === r.c.f); if (F && F.kind !== 'number') no('rank.c.f', `${F.l} is not a figure, and a ranking needs one: choose a filter of the kind number.`); rank = { c: this.cond({ ...r.c, id: 'rank', op: 'gt', v: 0, avg: undefined }, `${at}rank.c.`), dir: r.dir, n } }
    return { logic, need, conds, uni: this.uni(body.uni ?? {}, `${at}uni.`), ...(rank ? { rank } : {}) };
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
    const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x); let v = c.v ?? null, v2 = c.v2 ?? null, avg: Avg | undefined;
    if (c.avg != null) { const a = c.avg; if (F.kind !== 'number') no('avg', `${I.n}, ${F.l} is not a number, so it has no average to compare with. Leave avg out.`); if (op !== 'gt' && op !== 'lt') no('op', `op is ${show(op)}. A figure is above ("gt") or below ("lt") an average.`); if (typeof a !== 'object' || !Object.hasOwn(AVG, a.k)) no('avg.k', `avg.k is ${show(a?.k)}. Send ${Object.entries(AVG).map(([k, x]) => `"${k}" (${x[1]})`).join(', ')}.`);
      const own = a.k === 'all' || a.k.startsWith('own'), names = own ? [] : this.names(AVG[a.k as Avg['k']][0]); if (!own && !names.includes(a.n)) no('avg.n', `There is no ${show(a.n)} among the names of ${AVG[a.k as Avg['k']][1]}. Use one of ${list(names, 70)}.`); avg = { k: a.k, n: own ? '' : a.n }; v = v2 = null }
    if (F.kind === 'number' && !avg) { if (!num(v)) no('v', `v is ${show(c.v)}. Send the number to compare ${F.l} with${F.u ? ` (${F.u})` : ''}.`); if (op === 'bt' || op === 'no') { if (!num(v2)) no('v2', `v2 is ${show(c.v2)}. "${ops[op]}" takes two numbers: v and v2.`); if ((v2 as number) < (v as number)) no('v2', `v2 (${v2}) is below v (${v}). Send the smaller number as v.`) } }
    const sh = c.sh ?? 0; if (![0, 5, 10].includes(sh)) no('sh', `sh is ${show(sh)}. Send 0 (the value), 5 or 10 (its change over that many days).`); if (sh && (F.kind !== 'number' || !F.ch)) no('sh', `${I.n}, ${F.l} is read as a value only. Send sh 0.`); if (sh && op[0] === 'x') no('sh', 'A change is compared with a number, not crossed. Send sh 0, or op "gt", "lt", "bt" or "no".');
    const dated = op[0] === 'x' || op === 'in', n = c.n ?? 1; if (dated && !(Number.isInteger(n) && n >= 1 && n <= WITHIN)) no('n', `n is ${show(n)}. Send how many ${tf === DAY ? 'trading days' : `candles of ${tf}`} back to look, a whole number from 1 (${tf === DAY ? 'today' : 'the last one'}) to ${WITHIN}.`);
    const br = c.br ?? ''; if (broker && !this.brokers.has(br)) no('br', `br is ${show(br)}. This setting reads one broker: send its code, for example "${this.brokers.values().next().value ?? 'YP'}".`);
    const two = F.two ? c.two : 0; if (F.two) { const o = I.p[0].o; if (!(Number.isInteger(two) && two >= 0 && two < o.length) || two === p[I.p[0].k]) no('two', `two is ${show(c.two)}. Send the place of the second ${I.p[0].l.toLowerCase()}, another than the first: ${o.map((x, k) => `${k} = ${x.t}`).join(', ')}.`) }
    const pick = F.pick ? c.pick : ''; if (F.pick && !F.pick.some(x => x.v === pick)) no('pick', `pick is ${show(c.pick)}. Send one of ${list(F.pick.map(x => `"${x.v}"`), 20)}.`);
    return { id: c.id, i: I.id, f: F.k, op, v, v2, n: dated ? n : 1, p, sh, br: broker ? br : '', two, pick, tf, ...(avg ? { avg } : {}) };
  }
  private lists = new Map<string, string[]>();
  /** the names of a field of the stocks (sector, industry, indices, groups), those of the most stocks first */
  names(field: string): string[] { let x = this.lists.get(field); if (!x) { const m = new Map<string, number>(); for (const r of this.rows) for (const y of [r[field]].flat()) if (y) m.set(y, (m.get(y) ?? 0) + 1); this.lists.set(field, x = [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(y => y[0])) } return x }
  private uni(u: any, at: string): Uni {
    const no = (f: string, m: string): never => { throw new Refused(at + f, m) }; if (!u || typeof u !== 'object' || Array.isArray(u)) no('', 'uni must be an object; send {} for every stock.');
    const yes = (k: string): boolean => { const x = u[k] ?? false; return typeof x === 'boolean' ? x : no(k, `${k} is ${show(x)}. Send true or false.`) as never }, texts = (k: string) => { const x = u[k] ?? []; if (!Array.isArray(x) || x.length > 200 || !x.every(y => typeof y === 'string')) no(k, `${k} must be a list of names; send [] for all.`); return x as string[] }, n = (k: string, x: unknown) => x === null || x === undefined ? null : typeof x === 'number' && Number.isFinite(x) ? x : no(k, `${k} is ${show(x)}. Send a number, or null for none.`) as never;
    const cap = u.cap ?? [null, null]; if (!Array.isArray(cap) || cap.length !== 2) no('cap', 'cap must be [from, to] in trillions of rupiah, each a number or null.'); const radar = u.radar ?? {}; if (typeof radar !== 'object' || Array.isArray(radar)) no('radar', 'radar must be an object {list: level}, for example {"S1": "Standard"} or {"S1": {"l": "Standard", "run": "2"}}.');
    const picks = Object.fromEntries(Object.entries(radar).map(([k, x]: [string, any]): [string, RadarPick] => { const f = `radar.${k}`, r = this.catalog.radar.find(x => x.id === k) ?? no(f, `There is no Radar list ${show(k)}. Use ${list(this.catalog.radar.map(x => x.id))}.`) as never, q = typeof x === 'string' ? { l: x } : x ?? {}, l = q.l, near = q.near ?? false, run = q.run ?? '';
      if (!r.lv.some(x => x[0] === l)) no(f, `The level is ${show(l)}. ${k} has ${r.lv.map(x => x[0]).join(', ')}.`); if (typeof near !== 'boolean') no(f, `near is ${show(near)}. Send true for the near misses, or false.`);
      if (run !== '' && !(typeof run === 'string' && /^(new|[2-9]|[1-9]\d)$/.test(run))) no(f, `run is ${show(run)}. Send "new" for the first day, "2" to "99" for that many result days in a row or more, or "".`); if (near && run) no(f, 'A near miss has no result days in a row: send run "" with near true.'); return [k, { l, near, run }] }));
    const lists = Object.keys(picks).length, least = u.radar_min ?? null; if (least !== null && !(Number.isInteger(least) && least >= 1 && least <= Math.max(1, lists))) no('radar_min', `radar_min is ${show(least)}. Send in how many of the Radar lists chosen a stock must be, 1 to ${Math.max(1, lists)}, or null for every one.`);
    const back = u.radar_day ?? 0, most = Math.max(1, this.radarDays.length) - 1; if (!Number.isInteger(back) || back < 0 || back > most) no('radar_day', `radar_day is ${show(back)}. Send how many result days before the newest one: 0 to ${most}.`);
    return { idx: texts('idx'), sec: texts('sec'), ind: texts('ind'), grp: texts('grp'), cap: [n('cap[0]', cap[0]), n('cap[1]', cap[1])], adv: n('adv', u.adv), price: n('price', u.price), stale: yes('stale'), brk: yes('brk'), radar: picks, radar_min: least === null || least >= lists ? null : least /* one form for one meaning */, radar_day: back, liquid: yes('liquid') };
  }

  /* ---- the answer ---- */
  /** today's figure of every stock of an indicator's first filter, its settings by their words: two of the page's own columns are figures of the table */
  private day0(id: string, words: Record<string, string> = {}): Float64Array {
    const out = new Float64Array(this.n).fill(NaN), i = this.inds.get(id); if (!i) return out; const k = seriesKey(i, { f: i.f[0].k, p: Object.fromEntries(i.p.map(q => [q.k, words[q.k] ? q.o.findIndex(o => o.t === words[q.k]) : q.d])) }), b = this.table.read(this.same[k] ?? k, 1); if (b) for (let j = 0; j < b.n; j++) out[b.t[j]] = b.v[j]; return out;
  }
  private key(c: Cond, i: Ind, f: Filter): string { const k = seriesKey(i, { f: f.k, p: c.p, ...(f.two ? { two: c.two } : {}), ...(f.pick ? { pick: c.pick } : {}) }), own = this.same[k] ?? k; return atTf(own, c.tf) }
  /** where the figures of a filter lie now, from its lowest twentieth to its highest, in the catalog's unit, the settings the default ones; null where fewer than 20 stocks have one: it tells a reader the sign and the size of a number */
  range(id: string, filter: string): [number, number] | null {
    const i = this.inds.get(id), f = i?.f.find(x => x.k === filter); if (!i || f?.kind !== 'number') return null; const p = Object.fromEntries(i.p.map(q => [q.k, q.o[q.d].b ? 0 : q.d]));
    const v = Array.from(this.column({ id: '', i: id, f: filter, op: 'gt', v: 0, v2: null, n: 1, p, sh: 0, br: '', two: 0, pick: '', tf: DAY }).v).filter(Number.isFinite).sort((a, b) => a - b); if (v.length < 20) return null; const at = (q: number) => Number(v[Math.floor(q * (v.length - 1))].toPrecision(2)); return [at(.05), at(.95)];
  }
  /** One condition on every stock. The figures are kept in single precision, so a number typed is compared in it too: 0.7
      then equals a stored 0.7, and is not a hair above it. */
  column(c: Cond): Column {
    const N = this.n, ok = new Uint8Array(N), v = new Float64Array(N).fill(NaN), ago = new Int8Array(N).fill(-1), i = this.inds.get(c.i)!, f = i.f.find(x => x.k === c.f)!, unit = unitOf(i, f, c.p), scale = unit === 'Rp T' ? 1e12 : unit === 'Rp B' ? 1e9 : unit === 'Rp M' ? 1e6 : 1;
    const cross = c.op[0] === 'x', key = this.key(c, i, f), days = f.kind !== 'number' ? 4 : cross ? c.n + 1 : c.sh ? c.sh + 1 : 1;
    if (isPattern(c.i)) { const pat = found(this.scans[c.tf], c.i, c.pick); for (const t of pat.keys()) { const k = this.place.get(t); if (k !== undefined) { ok[k] = 1; v[k] = 0; ago[k] = 0 } } if (this.scans[c.tf]) for (let k = 0; k < N; k++) v[k] = 0; return { ok, v, ago, pat } }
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
    return c.avg ? this.against(c, v, ago) : { ok, v, ago };
  }
  /** a figure against the average of a group's own figures: the stocks of the group that have one, however few */
  private against(c: Cond, v: Float64Array, ago: Int8Array): Column {
    const N = this.n, ok = new Uint8Array(N), lim = new Float64Array(N).fill(NaN), a = c.avg!, field = AVG[a.k][0], sum = new Map<string, [number, number]>(), of = (k: number): string[] => !field ? [''] : [this.rows[k][field]].flat().filter(Boolean);
    for (let k = 0; k < N; k++) if (Number.isFinite(v[k])) for (const g of of(k)) { const s = sum.get(g) ?? [0, 0]; s[0] += v[k]; s[1]++; sum.set(g, s) }
    const mean = (g: string) => { const s = sum.get(g); return s?.[1] ? s[0] / s[1] : NaN }, own = a.k.startsWith('own'), all = mean(a.n);
    for (let k = 0; k < N; k++) { const m = lim[k] = own ? mean(of(k)[0] ?? '\0') : all; ok[k] = +(c.op === 'gt' ? v[k] > m : v[k] < m) }
    return { ok, v, ago, lim, ...(own ? {} : { avg: { v: Number.isFinite(all) ? Number(all.toPrecision(6)) : null, n: sum.get(a.n)?.[1] ?? 0 } }) };
  }
  private radar(id: string, p: RadarPick, liquid: boolean, back: number): number[] { const x = this.radarDays[back]?.at[id]?.[p.l.toLowerCase()]?.[liquid ? 'liquid' : 'broad']; if (!x) return []; return p.near ? x.near : !p.run ? x.hit : x.hit.filter((_, i) => p.run === 'new' ? x.run[i] === 1 : x.run[i] >= +p.run) }
  /** which stocks the page's filter bar leaves */
  private inside(u: Uni): Uint8Array {
    const has = (xs: string[], x: any) => !xs.length || (Array.isArray(x) ? x.some(y => xs.includes(y)) : xs.includes(x)), out = Uint8Array.from(this.rows, (r, k) => +(has(u.idx, r.indices ?? []) && has(u.sec, r.sector) && has(u.ind, r.industry) && has(u.grp, r.groups ?? [])
      && (u.cap[0] === null && u.cap[1] === null || r.cap != null && r.cap >= (u.cap[0] ?? 0) * 1e12 && r.cap < (u.cap[1] ?? Infinity) * 1e12) && (u.adv === null || (r.adv20_idr ?? 0) >= u.adv * 1e9) && (u.price === null || (r.last ?? 0) >= u.price) && !(u.stale && r.stale) && !(u.brk && this.broken[k])));
    const lists = Object.entries(u.radar); if (lists.length) { const n = new Uint8Array(this.n), need = u.radar_min ?? lists.length; for (const [id, p] of lists) for (const k of new Set(this.radar(id, p, u.liquid, u.radar_day))) n[k]++; for (let k = 0; k < out.length; k++) if (n[k] < need) out[k] = 0 }
    return out;
  }
  private run(a: Ask) { const cols = a.conds.map(c => this.column(c)), need = a.logic === 'all' ? cols.length : Math.min(a.logic === 'any' ? 1 : a.need, cols.length), met = new Uint8Array(this.n); for (const c of cols) for (let k = 0; k < this.n; k++) met[k] += c.ok[k]; return { cols, need, met, inside: this.inside(a.uni) } }
  private row(k: number, a: Ask, r: ReturnType<Screener['run']>): Row {
    const x = this.rows[k], cells: Record<string, Cell> = {}, num = (v: number) => Number.isFinite(v) ? Number(v.toPrecision(7)) : null; a.conds.forEach((c, j) => { const q = r.cols[j], v = q.v[k], none = Number.isNaN(v), line = this.inds.get(c.i)!.f.find(f => f.k === c.f)!.kind; cells[c.id] = { ok: !!q.ok[k], v: line === 'signal' ? null : num(v), ago: q.ago[k] < 0 ? null : q.ago[k], ...(none && !q.ok[k] ? { na: 1 as const } : {}), ...(c.avg?.k.startsWith('own') ? { lim: num(q.lim![k]) } : {}), ...(q.pat?.has(x.ticker) ? { pat: q.pat.get(x.ticker)! } : {}) } });
    const basis = this.table.file.meta.basis?.[x.ticker], note = x.stale ? `Last traded ${x.last_bar}` : this.broken[k] ? 'Price break: a corporate action the prices do not carry yet' : basis ? `Broker lots before ${basis[basis.length - 1]} are on another basis (split, bonus or rights)` : '';
    // its own data may end before the day the page names: told only when a condition reads that data
    const day0 = [...new Set(a.conds.map(c => c.tf !== DAY ? c.tf : this.inds.get(c.i)!.g === 'Flow' ? 'broker' : ''))].flatMap(k => x.late?.[k] ? [`${k === 'broker' ? 'Its broker data' : `Its ${k} candles`} end${k === 'broker' ? 's' : ''} ${x.late[k]}`] : []).join('. ');
    return { t: x.ticker, name: x.name, sector: x.sector, industry: x.industry, last: x.last, chg: x.chg_1d_pct, adv: x.adv20_idr, cap: x.cap ?? null, d5: num(this.d5[k]), d30: x.d30 ?? null, vol: num(this.vol[k]), line: x.line ?? '', note: [note, day0].filter(Boolean).join('. '), met: r.met[k], near: almost(r.met[k], r.need), ...(x.late ? { late: x.late } : {}), cells, radar: Object.fromEntries(Object.entries(a.uni.radar).map(([id, l]) => [id, this.radar(id, l, a.uni.liquid, a.uni.radar_day).includes(k)])) };
  }
  /** The stocks that match, then those one condition short. */
  screen(a: Ask): Answer {
    const r = this.run(a), hit: Row[] = [], near: Row[] = [], pass = a.conds.map(() => 0); let eligible = 0;
    for (let k = 0; k < this.n; k++) { if (!r.inside[k]) continue; eligible++; r.cols.forEach((c, j) => { pass[j] += c.ok[k] }); if (r.met[k] >= r.need) hit.push(this.row(k, a, r)); else if (almost(r.met[k], r.need)) near.push(this.row(k, a, r)) }
    const pass1 = Object.fromEntries(a.conds.map((c, j) => [c.id, pass[j]])), avg = Object.fromEntries(a.conds.flatMap((c, j) => r.cols[j].avg ? [[c.id, r.cols[j].avg!]] : [])), more = Object.keys(avg).length ? { avg } : {};
    if (a.rank) { const { c, dir, n } = a.rank, { v } = this.column(c), of = (x: Row) => v[this.place.get(x.t)!], all = hit.filter(x => Number.isFinite(of(x))).sort((x, y) => (of(y) - of(x)) * (dir === 'high' ? 1 : -1) || (x.t < y.t ? -1 : 1)), xs = all.slice(0, n), next = all.length > n ? of(all[n]) : NaN; for (const x of xs) x.cells.rank = { ok: true, v: Number(of(x).toPrecision(7)), ago: null };
      return { rows: xs, match: xs.length, near: 0, eligible, total: this.n, need: r.need, pass: pass1, ...more, rank: { v: xs.length ? xs[xs.length - 1].cells.rank.v : null, of: hit.length, bound: between(xs.length ? of(xs[xs.length - 1]) : NaN, next, dir) } } }
    return { rows: [...hit, ...near], match: hit.length, near: near.length, eligible, total: this.n, need: r.need, pass: pass1, ...more };
  }
  count(a: Ask): number { if (a.rank) return this.screen(a).match; const r = this.run(a); let n = 0; for (let k = 0; k < this.n; k++) n += +(r.inside[k] && r.met[k] >= r.need); return n }
  why(ticker: string, a: Ask): Row | null { const k = this.place.get(ticker); return k === undefined ? null : this.row(k, a, this.run(a)) }
  find(q: string): [string, string][] { const s = q.trim().toLowerCase(); if (!s) return []; const starts = this.rows.filter(r => r.ticker.toLowerCase().startsWith(s)), named = this.rows.filter(r => !r.ticker.toLowerCase().startsWith(s) && (r.name ?? '').toLowerCase().includes(s)); return [...starts, ...named].slice(0, 8).map(r => [r.ticker, r.name]) }
  /** the result days back a page asks the counts of, within those there are */
  backOf(x: string | null): number { const n = Number(x ?? 0); return Number.isInteger(n) ? Math.max(0, Math.min(n, this.radarDays.length - 1)) : 0 }
  /** `back`: the Radar's counts of that many result days before its newest */
  meta(liquid: boolean, back = 0): Record<string, unknown> {
    const M = this.table.file.meta, tally = (k: string): [string, number][] => { const m = new Map<string, number>(); for (const r of this.rows) for (const x of [r[k]].flat()) if (x) m.set(x, (m.get(x) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) };
    return { timeframes: this.catalog.timeframes.filter(x => x === DAY || x in this.frames), frames: this.frames, day_only: this.day, price: M.price, broker: M.broker, broker_from: M.broker_first, trade: M.trade, radar_date: M.radar?.date ?? null, published: M.published_at, table: this.table.file.id, total: this.n, idx: tally('indices'), grp: tally('groups'), sec: tally('sector'), ind: tally('industry'), brokers: M.brokers, patterns: Object.fromEntries(Object.entries(this.scans).map(([tf, x]) => [tf, { version: x.version, as_of: x.as_of, finished_at: x.finished_at, n: x.rows.length }])), stale: this.rows.filter(r => r.stale).length, brk: this.broken.reduce((a, b) => a + b, 0),
      radar_days: this.radarDays.map(d => d.date), radar_day: back, radar: Object.fromEntries(this.catalog.radar.map(r => [r.id, Object.fromEntries(r.lv.map(([l]) => [l, this.radar(r.id, { l, near: false, run: '' }, liquid, back).length]))])),
      // the same list as near misses, and by the result days in a row; not of a table made before these were kept
      ...(M.radar?.days ? { radar_more: Object.fromEntries(this.catalog.radar.map(r => [r.id, Object.fromEntries(r.lv.map(([l]) => [l, { near: this.radar(r.id, { l, near: true, run: '' }, liquid, back).length, ...Object.fromEntries(RUNS.map(run => [run, this.radar(r.id, { l, near: false, run }, liquid, back).length])) }]))])) } : {}), lists: M.lists,
      // the series no stock has a figure of in this publication (their data is not published, or reaches less far back than they read)
      waiting: [...Object.keys(M.waiting), ...M.empty, ...this.moved] };
  }
}
