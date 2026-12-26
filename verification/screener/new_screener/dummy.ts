/* The mockup's server: the Screener's own formulas (the screener core, through the page's modules) on its synthetic market
   of 94 invented stocks (../old_refined_mockup/interactive/dummy.ts). A choice the current engine does not hold gets an
   invented figure instead. No market data. */
import * as St from '../../../apps/edge-bff/screener/src/state.ts';
import * as En from '../../../apps/edge-bff/screener/src/entries.ts';
import * as Fo from '../../../apps/edge-bff/screener/src/forms.ts';
import { CLASSIFICATION } from '../../../apps/edge-bff/screener/tests/fixture/broker.ts';
import { engine } from '../old_refined_mockup/interactive/dummy.ts';
import { STEPS } from './menus.ts';
import { GROUPS, INDICES, INDUSTRIES } from './names.ts';
import type { Answer, Api, Ask, Cell, Cond, Filter, Ind, Meta, Row, Stock, Uni } from './api.ts';

export const invented = new Set<string>();   // what had no formula here (checks.cjs prints it)
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); h ^= h >>> 15; h = Math.imul(h, 2246822507); return ((h ^ h >>> 13) >>> 0) / 4294967296 };
const SHARE: Record<string, number> = { Loose: .34, Standard: .2, Strict: .09 };
const radarHit = (id: string, level: string, r: any, liquid: boolean) => hash(r.ticker + (id === 'S6D' ? 'S6' : id)) < SHARE[level] * (id === 'S8' ? .5 : id === 'S6D' ? .7 : 1) && (!liquid || (r.adv20_idr ?? 0) >= 1e10);

export function server(boot: any, inds: Map<string, Ind>, radar: any[]): Api {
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
    const own = i.p.map(q => q.o[c.p[q.k]].u).find(Boolean) ?? f.u ?? '', scale = own === 'Rp T' ? 1e12 : own === 'Rp B' ? 1e9 : own === 'Rp M' ? 1e6 : 1, none = (): Cell => ({ ok: false, v: null, ago: null });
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
    && (u.adv == null || (r.adv20_idr ?? 0) >= u.adv * 1e9) && (u.price == null || r.last >= u.price) && !(u.stale && r.stale) && !(u.brk && broken(r)) && Object.entries(u.radar).every(([k, l]) => radarHit(k, l, r, u.liquid));
  const row = (r: any, cs: [Cond, Map<string, Cell>][], u: Uni, need: number): Row => { const cells = Object.fromEntries(cs.map(([c, m]) => [c.id, m.get(r.ticker)!])), met = Object.values(cells).filter(x => x.ok).length; return { ...stock(r), met, near: cs.length > 0 && met === need - 1, cells, radar: Object.fromEntries(Object.entries(u.radar).map(([k, l]) => [k, radarHit(k, l, r, u.liquid)])) } };
  const needOf = (a: Ask) => a.logic === 'all' ? a.conds.length : a.logic === 'any' ? Math.min(1, a.conds.length) : Math.min(a.need, a.conds.length);
  const tally = (k: string) => { const m = new Map<string, number>(); for (const r of U) for (const v of [r[k]].flat()) if (v) m.set(v, (m.get(v) ?? 0) + 1); return [...m].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])) };
  return {
    async meta(liquid): Promise<Meta> { const d = boot.catalog.data; return { price: d.price_through, broker: d.flow_through, trade: d.price_through, published: '24 Dec, 07:42 WIB', total: U.length, idx: tally('indices'), grp: tally('groups'), sec: tally('sector'), ind: tally('industry'), brokers: d.brokers.map((b: any) => ({ code: b.code, name: b.name, cls: CLASSIFICATION[b.code] ?? null })), stale: U.filter(r => r.stale).length, brk: U.filter(broken).length, radar: Object.fromEntries(radar.map(f => [f.id, Object.fromEntries(f.lv.map(([l]: string[]) => [l, U.filter(r => radarHit(f.id, l, r, liquid)).length]))])), caps: [[200, 1e9], [50, 200], [10, 50], [1, 10], [0, 1]].map(([a, b]) => U.filter(r => (r.cap ?? 0) >= a * 1e12 && (r.cap ?? 0) < b * 1e12).length), advs: STEPS.adv.map(v => U.filter(r => v === null || (r.adv20_idr ?? 0) >= v * 1e9).length), prices: STEPS.price.map(v => U.filter(r => v === null || r.last >= v).length) } },
    async screen(a): Promise<Answer> {
      const cs = a.conds.map(c => [c, column(c)] as [Cond, Map<string, Cell>]), need = needOf(a), xs = U.filter(r => inUni(r, a.uni)).map(r => row(r, cs, a.uni, need)), hit = xs.filter(r => r.met >= need), near = need > 1 || a.logic === 'all' && cs.length ? xs.filter(r => r.near) : [];
      return { rows: [...hit, ...near], match: hit.length, near: near.length, eligible: xs.length, total: U.length, need, pass: Object.fromEntries(cs.map(([c]) => [c.id, xs.filter(r => r.cells[c.id].ok).length])) };
    },
    async counts(xs) { return xs.map(a => { const cs = a.conds.map(c => [c, column(c)] as [Cond, Map<string, Cell>]), need = needOf(a); return U.filter(r => inUni(r, a.uni) && row(r, cs, a.uni, need).met >= need).length }) },
    async why(t, a) { const r = by.get(t); return r ? row(r, a.conds.map(c => [c, column(c)]), a.uni, needOf(a)) : null },
    async find(q) { const s = q.trim().toLowerCase(); return s ? U.filter(r => r.ticker.toLowerCase().startsWith(s) || r.name.toLowerCase().includes(s)).slice(0, 8).map(r => [r.ticker, r.name]) : [] },
  };
}
