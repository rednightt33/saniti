/* Runs in Node when the page is built, never in the browser: the Screener's own formulas on its synthetic market of 94
   invented stocks (../old_refined_mockup/interactive/dummy.ts), read once for how the figures of each filter spread. The
   page carries only that spread (dummy.ts); it used to carry this engine, 1.9 MB of it (ERRORS M1243). No market data. */
import * as St from '../../../apps/edge-bff/screener/src/state.ts';
import * as En from '../../../apps/edge-bff/screener/src/entries.ts';
import * as Fo from '../../../apps/edge-bff/screener/src/forms.ts';
import { CLASSIFICATION } from '../../../apps/edge-bff/screener/tests/fixture/broker.ts';
import { engine } from '../old_refined_mockup/interactive/dummy.ts';
import { unitOf } from '../../../apps/edge-bff/screener2/src/keys.ts';
import { GROUPS, INDICES, INDUSTRIES } from './names.ts';
import type { Answer, Api, Ask, Cell, Cond, Filter, Ind, Meta, Row, Stock, Uni } from '../../../apps/edge-bff/screener2/src/api.ts';

export const invented = new Set<string>();   // what had no formula here (checks.cjs prints it)
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296 };
const SHARE: Record<string, number> = { Loose: .34, Standard: .2, Strict: .09 };
const radarHit = (id: string, level: string, r: any, liquid: boolean) => hash(r.ticker + (id === 'S6D' ? 'S6' : id)) < SHARE[level] * (id === 'S8' ? .5 : id === 'S6D' ? .7 : 1) && (!liquid || (r.adv20_idr ?? 0) >= 1e10);

function server(boot: any, inds: Map<string, Ind>, radar: any[]): Api {
  const { ctx } = St; ctx.catalog = boot.catalog; ctx.universe = boot.universe; ctx.entries = En.entriesOf(boot.catalog); ctx.byKey = new Map(ctx.entries.map(e => [e.key, e]));
  const U = boot.universe.rows as any[];
  // the lists as long as the real ones (33 indices, 33 groups, 58 industries), with made-up members
  U.forEach((r, k) => { const own = INDUSTRIES[r.sector]; if (own) r.industry = own[Math.floor(hash(r.ticker + 'industry') ** 1.6 * own.length)]; r.indices = [...new Set([...(r.indices ?? []), ...INDICES.filter((n, i) => hash(r.ticker + n) < .55 / (1 + i * .12))])]; r.groups = hash(r.ticker + 'has') < .62 ? [GROUPS[Math.floor(hash(r.ticker + 'group') ** 1.5 * GROUPS.length)]] : [] });
  const by = new Map(U.map(r => [r.ticker, r])), eng = engine(boot.catalog.versions, boot.catalog.data), open: any = { security_types: ['stock'] };
  const stock = (r: any): Stock => ({ t: r.ticker, name: r.name, sector: r.sector, industry: r.industry, last: r.last, chg: r.chg_1d_pct, adv: r.adv20_idr, cap: r.cap ?? null, note: r.stale ? `Last traded ${r.last_bar}` : r.remarks.some((x: any) => x.code === 'PRICE_BREAK') ? 'Price break: a corporate action the prices do not carry yet' : '' });
  /** the rows that pass one test of the current engine, or null where it does not take it */
  const run = (test: any): Map<string, any> | null => { try { const r = eng.run({ universe: open, conditions: [{ id: 'a', enabled: true, test }], logic: 'all' }); return new Map(r.rows.filter((x: any) => x.status === 'match').map((x: any) => [x.ticker, x.cells[0]])) } catch { return null } };
  /** a condition of the current engine, with these settings */
  function test(c: Cond, i: Ind, f: Filter, opt: string, over: any = {}): any {
    const e = ctx.byKey.get(i.id); if (!e || !opt) return null;
    const p: any = {}; let len = 0; for (const q of i.p) { const s = q.o[c.p[q.k]]; for (const [k, v] of Object.entries(s.s)) k === '~length' ? len = v as number : p[k] = v; if (s.b) p[i.id === 'FL46' ? 'num_brokers' : 'brokers'] = c.br }
    const card = Fo.newCard(e, [], { opt: p.side ? opt.replace('|buy|', `|${p.side}|`) : opt } as any) as any;
    card.params = { ...card.params, ...p }; if (f.two) card.second = { ...card.second, length: i.p[0].o[c.two].s.length }; if (f.pick) card.pick = c.pick; Object.assign(card, over);
    let t: any; try { t = St.definitionOf({ ...St.S, cards: [{ ...card, on: true }], logic: 'all' } as any).conditions[0].test } catch { return null }
    if (len) t = JSON.parse(JSON.stringify(t).replace(/"length":252/g, `"length":${len}`)); return t;
  }
  const flip = (t: any) => t && JSON.parse(JSON.stringify(t).replace(/"crosses_above"|"crosses_below"/, m => m === '"crosses_above"' ? '"crosses_below"' : '"crosses_above"'));
  const memo = new Map<string, Map<string, Cell>>();
  /** one condition on every stock */
  function column(c: Cond): Map<string, Cell> {
    const i = inds.get(c.i)!, f = i.f.find(x => x.k === c.f)!, key = JSON.stringify([c.i, c.f, c.op, c.v, c.v2, c.n, c.p, c.sh, c.br, c.two, c.pick]); let m = memo.get(key); if (m) return m; m = new Map();
    const own = unitOf(i, f, c.p), scale = own === 'Rp T' ? 1e12 : own === 'Rp B' ? 1e9 : own === 'Rp M' ? 1e6 : 1, none = (): Cell => ({ ok: false, v: null, ago: null });
    const inv = (lo: number, hi: number, d = '') => { invented.add(`${i.id} ${f.k} ${c.op}`); return (t: string) => lo + (hi - lo) * hash(t + i.id + f.k + JSON.stringify(c.p) + d) };
    if (f.kind === 'number') {
      const base = test(c, i, f, f.o.val, { value: -1e12 }), ref = base?.metric, vt = ref && { kind: 'value', op: 'gt', value: -1e24, metric: c.sh ? { kind: 'transform', fn: 'change', of: ref, args: { bars: c.sh } } : ref }, got = vt && run(vt), fake = got ? null : inv(...(own === '×' ? [.4, 2.2] : own === 'SD' ? [-2.8, 2.8] : i.id === 'FL60' ? [-.4, 1.4] : i.sub === 'Trade flow' ? [-32, 32] : [-20, 60]) as [number, number], 'v' + c.sh);
      const cross = c.op[0] === 'x' ? (() => { const s = { lhs: ref, op: c.op === 'xu' ? 'crosses_above' : 'crosses_below', rhs: { value: (c.v ?? 0) * scale } }; return ref ? run({ kind: 'event', signal: s, within: c.n }) : null })() : null;
      const day = c.op[0] === 'x' && !cross ? inv(0, 60, c.op + c.v) : null;
      for (const r of U) { const v = got ? got.get(r.ticker)?.value ?? null : fake!(r.ticker), x = v == null ? null : got ? v / scale : v, a = c.v ?? 0, b = c.v2 ?? 0; let ok = false, ago: number | null = null;
        if (c.op[0] === 'x') { if (cross) { const h = cross.get(r.ticker); ok = !!h; ago = h?.bars_ago ?? null } else { ago = Math.floor(day!(r.ticker)); ok = ago < c.n; if (!ok) ago = null } }
        else if (x != null) ok = c.op === 'gt' ? x > a : c.op === 'lt' ? x < a : c.op === 'bt' ? x >= a && x <= b : x < a || x > b;
        m.set(r.ticker, { ok, v: x, ago, ...(x == null ? { na: 1 as const } : {}) }) }
    } else if (f.kind === 'line') {
      const up = test(c, i, f, f.o.ab ?? f.o.up ?? f.o.be, { within: c.n }), pair = up?.signal ?? up, st = (op: string) => pair && run({ kind: 'state', lhs: pair.lhs, op, rhs: pair.rhs }), A = st('gt'), B = st('lt');
      const xt = c.op[0] === 'x' ? test(c, i, f, f.o[c.op === 'xu' ? 'up' : 'dn'] ?? f.o.up ?? f.o.dn, { within: c.n }) : null, ev = c.op[0] === 'x' ? (xt && run(f.o[c.op === 'xu' ? 'up' : 'dn'] ? xt : flip(xt))) || (pair && run({ kind: 'event', signal: { lhs: pair.lhs, op: c.op === 'xu' ? 'crosses_above' : 'crosses_below', rhs: pair.rhs }, within: c.n })) : null;
      const day = c.op[0] === 'x' && !ev ? inv(0, 60, c.op) : null, side = A || B ? null : inv(-9, 9, 'side');
      for (const r of U) { const h = A?.get(r.ticker) ?? B?.get(r.ticker), above = side ? side(r.ticker) > 0 : A ? A.has(r.ticker) : !B!.has(r.ticker); let v: number | null = side ? side(r.ticker) : h?.lhs != null && h?.rhs ? (h.lhs / h.rhs - 1) * 100 : null, ok = false, ago: number | null = null;
        if (v == null && (A || B)) v = above ? 1e-9 : -1e-9; if (!side && A && B && !h) { m.set(r.ticker, { ...none(), na: 1 }); continue }
        if (c.op === 'ab') ok = above; else if (c.op === 'be') ok = !above; else if (ev) { const e = ev.get(r.ticker); ok = !!e; ago = e?.bars_ago ?? null } else { ago = Math.floor(day!(r.ticker)); ok = ago < c.n; if (!ok) ago = null }
        m.set(r.ticker, { ok, v, ago }) }
    } else {
      const now = f.o.now ?? f.o.flag, t0 = now && test(c, i, f, now, { value: f.o.flag ? 0.5 : 0 }), e0 = f.o.ev && test(c, i, f, f.o.ev, { within: c.n });
      const got = c.n > 1 || !t0 ? (e0 && run(e0)) || (t0 && run({ kind: 'window', mode: 'ever', length: c.n, test: t0 })) : run(t0), today = c.n > 1 && t0 ? run(t0) : null, day = got ? null : inv(0, f.st ? 45 : 70, c.pick);
      for (const r of U) { if (got) { const h = got.get(r.ticker); m.set(r.ticker, { ok: !!h, v: null, ago: !h ? null : h.bars_ago ?? (c.n === 1 || today?.has(r.ticker) ? 0 : Math.min(c.n - 1, 1 + Math.floor(hash(r.ticker + i.id) * (c.n - 1)))) }) } else { const a = Math.floor(day!(r.ticker)), ok = a < c.n; m.set(r.ticker, { ok, v: null, ago: ok ? a : null }) } }
    }
    memo.set(key, m); return m;
  }
  const has = (xs: string[], v: any) => !xs.length || (Array.isArray(v) ? v.some(x => xs.includes(x)) : xs.includes(v)), broken = (r: any) => r.remarks.some((x: any) => x.code === 'PRICE_BREAK');
  const inUni = (r: any, u: Uni) => has(u.idx, r.indices) && has(u.sec, r.sector) && has(u.ind, r.industry) && has(u.grp, r.groups) && (u.cap[0] == null || (r.cap ?? 0) >= u.cap[0] * 1e12) && (u.cap[1] == null || (r.cap ?? 0) < u.cap[1] * 1e12)
    && (u.adv == null || (r.adv20_idr ?? 0) >= u.adv * 1e9) && (u.price == null || r.last >= u.price) && !(u.stale && r.stale) && !(u.brk && broken(r)) && Object.entries(u.radar).every(([k, p]) => radarHit(k, p.l, r, u.liquid));
  const row = (r: any, cs: [Cond, Map<string, Cell>][], u: Uni, need: number): Row => { const cells = Object.fromEntries(cs.map(([c, m]) => [c.id, m.get(r.ticker)!])), met = Object.values(cells).filter(x => x.ok).length; return { ...stock(r), met, near: cs.length > 0 && met === need - 1, cells, radar: Object.fromEntries(Object.entries(u.radar).map(([k, p]) => [k, radarHit(k, p.l, r, u.liquid)])) } };
  const needOf = (a: Ask) => a.logic === 'all' ? a.conds.length : a.logic === 'any' ? Math.min(1, a.conds.length) : Math.min(a.need, a.conds.length);
  const tally = (k: string) => { const m = new Map<string, number>(); for (const r of U) for (const v of [r[k]].flat()) if (v) m.set(v, (m.get(v) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
  return {
    async meta(liquid): Promise<Meta> { const d = boot.catalog.data; return { price: d.price_through, broker: d.flow_through, trade: d.price_through, published: '24 Dec, 07:42 WIB', total: U.length, idx: tally('indices'), grp: tally('groups'), sec: tally('sector'), ind: tally('industry'), brokers: d.brokers.map((b: any) => ({ code: b.code, name: b.name, cls: CLASSIFICATION[b.code] ?? null })), stale: U.filter(r => r.stale).length, brk: U.filter(broken).length, radar: Object.fromEntries(radar.map(f => [f.id, Object.fromEntries(f.lv.map(([l]: string[]) => [l, U.filter(r => radarHit(f.id, l, r, liquid)).length]))])) } },
    async screen(a): Promise<Answer> {
      const cs = a.conds.map(c => [c, column(c)] as [Cond, Map<string, Cell>]), need = needOf(a), xs = U.filter(r => inUni(r, a.uni)).map(r => row(r, cs, a.uni, need)), hit = xs.filter(r => r.met >= need), near = need > 1 || a.logic === 'all' && cs.length ? xs.filter(r => r.near) : [];
      return { rows: [...hit, ...near], match: hit.length, near: near.length, eligible: xs.length, total: U.length, need, pass: Object.fromEntries(cs.map(([c]) => [c.id, xs.filter(r => r.cells[c.id].ok).length])) };
    },
    async counts(xs) { return xs.map(a => { const cs = a.conds.map(c => [c, column(c)] as [Cond, Map<string, Cell>]), need = needOf(a); return U.filter(r => inUni(r, a.uni) && row(r, cs, a.uni, need).met >= need).length }) },
    async why(t, a) { const r = by.get(t); return r ? row(r, a.conds.map(c => [c, column(c)]), a.uni, needOf(a)) : null },
    async find(q) { const s = q.trim().toLowerCase(); return s ? U.filter(r => r.ticker.toLowerCase().startsWith(s) || r.name.toLowerCase().includes(s)).slice(0, 8).map(r => [r.ticker, r.name]) : [] },
  };
}

/** a condition of a ready-made screen, as page.ts reads it */
const fromPre = (cat: any, q: any, k: number): Cond => { const i = cat.indicators.find((x: any) => x.id === q.i) as Ind, at = (key: string, t: string) => i.p.find(p => p.k === key)!.o.findIndex(o => o.t === t); return { id: 'c' + k, i: i.id, f: q.f, op: q.op, v: q.v ?? null, v2: q.v2 ?? null, n: q.n ?? 5, sh: q.sh ?? 0, p: { ...Object.fromEntries(i.p.map(p => [p.k, p.d])), ...Object.fromEntries(Object.entries(q.p ?? {}).map(([p, t]) => [p, at(p, t as string)])) }, br: q.br ?? 'YP', two: q.two ? at('period', q.two) : 0, pick: i.f.find(x => x.k === q.f)!.pick?.[0].v ?? '', on: true } };
const FULL: Uni = { only: [], idx: [], sec: [], ind: [], grp: [], cap: [null, null], adv: null, price: null, stale: false, brk: false, radar: {}, radar_min: null, radar_day: 0, liquid: false }, PARTS = 8;
/** What the page's server needs: the stocks, the brokers, and of each filter its spread. A number or a line: nine figures from
    the lowest to the highest, for each unit its settings can give; a signal: the share of the stocks it was seen in within 1, 5 and 20 days. */
export async function sample(boot: any, cat: any) {
  const api = server(boot, new Map(cat.indicators.map((i: any) => [i.id, i])), cat.radar), spread: Record<string, number[]> = {}, d = boot.catalog.data, n4 = (x: number) => Number(x.toPrecision(3));
  const ask = async (c: Cond) => (await api.screen({ logic: 'any', need: 1, conds: [c], uni: FULL })).rows, all = async (c: Cond) => { const out: number[] = []; for (const t of tickers) { const v = (await api.why(t, { logic: 'any', need: 1, conds: [c], uni: FULL }))!.cells.a.v; if (v !== null) out.push(v) } return out.sort((a, b) => a - b) }, tickers = boot.universe.rows.map((r: any) => r.ticker);
  for (const i of cat.indicators as Ind[]) for (const f of i.f) {
    const base: Cond = { id: 'a', i: i.id, f: f.k, op: f.kind === 'number' ? 'gt' : f.kind === 'line' ? 'ab' : 'in', v: 0, v2: null, n: 1, p: Object.fromEntries(i.p.map(q => [q.k, q.d])), sh: 0, br: 'YP', two: f.two ? +(i.p[0].d === 0) : 0, pick: f.pick?.[0].v ?? '', on: true };
    if (f.kind === 'signal') { const s: number[] = []; for (const n of [1, 5, 20]) s.push(n4((await ask({ ...base, n })).length / tickers.length)); spread[`${i.id}.${f.k}`] = s; continue }
    const units = new Map<string, Cond>([[i.p.map(q => q.o[q.d].u).find(Boolean) ?? '', base]]); for (const q of i.p) q.o.forEach((o, k) => { if (o.u && !units.has(o.u)) units.set(o.u, { ...base, p: { ...base.p, [q.k]: k } }) });
    for (const [u, c] of units) { const v = await all(c); if (v.length) spread[`${i.id}.${f.k}${u ? '|' + u : ''}`] = Array.from({ length: PARTS + 1 }, (_, k) => n4(v[Math.round(k / PARTS * (v.length - 1))])) }
  }
  const rows = boot.universe.rows.map((r: any) => ({ ticker: r.ticker, name: r.name, sector: r.sector, industry: r.industry, indices: r.indices, groups: r.groups, last: r.last, chg_1d_pct: r.chg_1d_pct, adv20_idr: r.adv20_idr && Math.round(r.adv20_idr), cap: r.cap ?? null, ...(r.stale ? { stale: true, last_bar: r.last_bar } : {}), remarks: r.remarks.filter((x: any) => x.code === 'PRICE_BREAK').map((x: any) => ({ code: x.code })) }));
  const uni = { ...FULL, adv: 1, price: 50 }, presets = Object.fromEntries(await Promise.all(cat.presets.map(async (p: any) => [p.id, (await api.counts([{ logic: 'all', need: 1, uni: { ...uni, ...p.u }, conds: p.c.map((x: any, k: number) => fromPre(cat, x, k)) }]))[0]])));
  return { data: { price: d.price_through, broker: d.flow_through, trade: d.price_through, brokers: d.brokers.map((b: any) => ({ code: b.code, name: b.name, cls: CLASSIFICATION[b.code] ?? null })), rows, spread }, presets, invented: [...invented] };
}
