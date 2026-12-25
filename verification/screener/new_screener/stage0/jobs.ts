/* Stage 0 (EXEC.md EXEC-SCREENER-SIMPLE): every figure the new Screener prepares, as the current Screener's own tests.
   One job per indicator, filter and setting (catalog.json); a setting "One broker" is a job of its own, computed per
   broker. Written to jobs.json by build.mjs; calc.ts computes them. No market data here. */
import fs from 'node:fs';
import * as St from '../../../../apps/edge-bff/screener/src/state.ts';
import * as En from '../../../../apps/edge-bff/screener/src/entries.ts';
import * as Fo from '../../../../apps/edge-bff/screener/src/forms.ts';
import { fixtureApi } from '../../../../apps/edge-bff/screener/tests/fixture/api.ts';
import catalog from '../../../../apps/screener-table/catalog.json';
import reg from '../../../../apps/edge-bff/screener/src/core/screener-registry.json';
export const BROKER = 'YP';   // stands for "this broker" in a job; calc.ts puts each broker in its place
const api: any = fixtureApi({ mcap: true } as any), cat: any = (await api.catalog()).body, { ctx } = St as any;
ctx.catalog = cat; ctx.universe = (await api.universe()).body; ctx.entries = En.entriesOf(cat); ctx.byKey = new Map(ctx.entries.map((e: any) => [e.key, e]));
const flows = (reg as any).flows, legal = (id: string, k: string) => { const e = (Array.isArray(flows) ? flows : Object.values(flows)).find((x: any) => x.id === id); return !!e?.params.some((p: any) => p.key === k && ['int', 'num', 'select', 'bool'].includes(p.kind) && !p.terminal_only) };
const jobs: any[] = [], out = (x: any) => jobs.push(x), refused: string[] = [];
for (const i of (catalog as any).indicators) {
  const e = ctx.byKey.get(i.id), combos: any[] = [{}]; if (!e) { refused.push(i.id + ' no entry'); continue }
  const all = i.p.reduce((xs: any[], q: any) => xs.flatMap(x => q.o.map((o: any) => ({ ...x, [q.k]: o }))), combos);
  for (const f of i.f) for (const c of all) {
    const p: any = {}; let len = 0, broker = false; for (const o of Object.values(c) as any[]) { for (const [k, v] of Object.entries(o.s)) k === '~length' ? len = v as number : p[k] = v; if (o.b) { p[i.id === 'FL46' ? 'num_brokers' : 'brokers'] = BROKER; broker = true } }
    const mk = (opt: string | undefined, over: any = {}) => { if (!opt) return null; const card = Fo.newCard(e, [], { opt: p.side ? opt.replace('|buy|', `|${p.side}|`) : opt } as any) as any; card.params = { ...card.params, ...p }; Object.assign(card, over);
      let t: any; try { t = St.definitionOf({ ...St.S, cards: [{ ...card, on: true }], logic: 'all' } as any).conditions[0].test } catch { return null } if (i.g === 'Flow') whole(t, card.params); return len ? JSON.parse(JSON.stringify(t).replace(/"length":252/g, `"length":${len}`)) : t };
    // every setting written out: one equal to its default is left out of a definition, and a default follows how many days are loaded
    const whole = (o: any, all: any) => { if (!o || typeof o !== 'object') return; if (o.kind === 'flow' && o.metric === i.id) o.params = { ...Object.fromEntries(Object.entries(all).filter(([k, v]) => v !== undefined && v !== null && !/^ref/.test(k) && legal(o.metric, k))), ...o.params }; Object.values(o).forEach(x => whole(x, all)) };
    const base = { id: i.id, f: f.k, set: Object.values(c).map((o: any) => o.t).join(' · '), ...(broker ? { broker: 1 } : {}), flow: i.g === 'Flow' ? 1 : 0 };
    if (f.kind === 'number') { const t = mk(f.o.val, { value: 0 }); t?.metric ? out({ ...base, k: 'num', ch: f.ch ? 1 : 0, ref: t.metric }) : refused.push(`${i.id} ${f.k} ${base.set}`) }
    else if (f.kind === 'line') for (const two of f.two ? i.p[0].o.map((_: any, n: number) => n) : [-1]) { const over = f.two ? { second: { length: i.p[0].o[two].s.length } } : {}, t = mk(f.o.ab ?? f.o.up ?? f.o.be, { within: 20, ...over }), s = t?.signal ?? t; if (f.two && i.p[0].o[two].s.length <= p.length) continue; s?.lhs ? out({ ...base, set: base.set + (f.two ? ' / ' + i.p[0].o[two].t : ''), k: 'line', lhs: s.lhs, rhs: s.rhs }) : refused.push(`${i.id} ${f.k} ${base.set}`) }
    else for (const pick of f.pick ? f.pick.map((x: any) => x.v) : [null]) { const over = pick ? { pick } : {}, now = mk(f.o.now ?? f.o.flag, { value: f.o.flag ? .5 : 0, ...over }), ev = mk(f.o.ev, { within: 20, ...over }); now || ev ? out({ ...base, set: base.set + (pick ? ' ' + pick : ''), k: 'sig', now, ev }) : refused.push(`${i.id} ${f.k} ${base.set}`) }
  }
}
const seen = new Set<string>(), uniq = jobs.filter(j => { const k = JSON.stringify([j.k, j.ref, j.lhs, j.rhs, j.now, j.ev]); return seen.has(k) ? false : (seen.add(k), true) });
fs.writeFileSync(process.argv[2], JSON.stringify({ jobs: uniq, refused })); const n = (k: string, b: boolean) => uniq.filter(j => j.k === k && !!j.broker === b).length;
console.log(`jobs ${uniq.length} (of ${jobs.length}): numbers ${n('num', false)}, lines ${n('line', false)}, signals ${n('sig', false)}; per broker: ${n('num', true)}, ${n('line', true)}, ${n('sig', true)}; refused ${refused.length}: ${refused.slice(0, 12).join(' | ')}`);
