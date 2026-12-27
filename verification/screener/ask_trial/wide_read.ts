/* The answers to wide.mjs, to be read by a person: node wide_read.ts <the service's folder> <log> [run]. For each: the question, what is right, the screen, how many stocks, and `by hand`: the screen's
   stocks against the same screen put together here from one plain screen a condition (all, any, some; the first ones by a figure) and the stocks' own words for sector, index and size. No stock is printed. */
import fs from 'node:fs';
import path from 'node:path';
import { withPatterns } from '../../../apps/screener-table/src/patterns.ts';
import { Screener, type Ask, type Row } from '../../../apps/screener-table/src/screen.ts';
import { Table, readCurrent } from '../../../apps/screener-table/src/table.ts';
import { tellWords } from '../../../apps/screener-table/src/words.ts';
import { Q } from './wide.mjs';

const [dir, log, only] = process.argv.slice(2), here = import.meta.dirname;
const cat = withPatterns(JSON.parse(fs.readFileSync(path.join(here, '../../../apps/screener-table/catalog.json'), 'utf8'))) as any;
const S = new Screener(new Table(path.join(dir, 'tables', readCurrent(dir)!.id)), cat), scans = path.join(dir, 'patterns.json');
if (fs.existsSync(scans)) S.scans = JSON.parse(fs.readFileSync(scans, 'utf8'));
const inds = new Map(cat.indicators.map((i: any) => [i.id, i])), M = S.meta(false) as any, info = new Map<string, any>((S.table.file.meta.rows as any[]).map(r => [r.ticker, r]));

/** a line of the job's log, bare or inside Railway's own quotes */
function lineOf(l: string): any[] {
  const k = l.indexOf('OUT {'); if (k < 0) return []; const t = l.slice(k + 4);
  try { return [JSON.parse(t)] } catch { /* quoted */ }
  try { return [JSON.parse(JSON.parse('"' + t.trimEnd().replace(/"$/, '') + '"'))] } catch { return [] }
}
const rows = fs.readFileSync(log, 'utf8').split('\n').flatMap(lineOf).filter(x => x.id && (!only || x.run === only)), got = new Map(rows.map(r => [r.id, r]));
const EMPTY = { idx: [], sec: [], ind: [], grp: [], cap: [null, null], adv: null, price: null };
const set = (a: any) => new Set<string>(S.screen(S.ask(a)).rows.filter(r => r.met >= 1 || !a.conds.length).map(r => r.t));

/** the stocks of a screen, from plain screens of one condition */
function byHand(a: Ask): string[] {
  const each = a.conds.map(c => set({ conds: [c], uni: EMPTY })), need = a.logic === 'all' ? each.length : a.logic === 'any' ? 1 : a.need, u = a.uni, all = [...set({ conds: [], uni: EMPTY })];
  const radar = Object.entries(u.radar).map(([id, p]) => set({ conds: [], uni: { ...EMPTY, radar: { [id]: p } } })), has = (xs: string[], ys: string[] | null) => !xs.length || xs.some(x => (ys ?? []).includes(x));
  let xs = all.filter(t => {
    const r = info.get(t);
    return each.filter(s => s.has(t)).length >= need && has(u.sec, [r.sector]) && has(u.ind, [r.industry]) && has(u.idx, r.indices) && has(u.grp, r.groups)
      && (u.cap[0] === null || (r.cap != null && r.cap >= u.cap[0] * 1e12)) && (u.cap[1] === null || (r.cap != null && r.cap < u.cap[1] * 1e12)) && (u.adv === null || (r.adv20_idr != null && r.adv20_idr >= u.adv * 1e9)) && (u.price === null || (r.last != null && r.last >= u.price)) && radar.every(s => s.has(t));
  });
  if (a.rank) {
    const v = new Map(S.screen(S.ask({ conds: [{ ...a.rank.c, op: 'gt', v: -1e18, v2: null }], uni: EMPTY })).rows.map((r: Row) => [r.t, r.cells[a.rank!.c.id]?.v])), d = a.rank.dir === 'high' ? -1 : 1;
    xs = xs.filter(t => v.get(t) != null).sort((x, y) => d * (v.get(x)! - v.get(y)!) || (x < y ? -1 : 1)).slice(0, a.rank.n);
  }
  return xs.sort();
}

for (const [id, q, right, before] of Q as any[]) {
  const r = got.get(id); if (!r) continue;
  const a = r.result?.ask as Ask | undefined;
  let out = r.kind === 'ask' ? `ASK ${r.result.question} [${r.result.choices.map((c: any) => c.title).join(' / ')}]` : r.kind === 'cannot' ? `CANNOT ${r.result.missing.join(', ')} «${r.result.note}»` : `${r.kind} ${JSON.stringify(r.refused ?? r.error ?? '').slice(0, 400)}`;
  if (a) {
    const s = S.screen(a), w = tellWords(a, inds as any, M.lists, cat.radar, s.avg as any), found = s.rows.filter(x => x.met >= s.need || !a.conds.length).map(x => x.t).sort();
    const pat = a.conds.some(c => c.i.startsWith('cp_')) && !Object.keys(S.scans ?? {}).length, hand = pat || a.conds.some(c => c.avg) ? null : byHand(a);
    const how = a.conds.length > 1 && a.logic !== 'all' ? `${a.logic}${a.logic === 'some' ? ' ' + a.need : ''}: ` : '';
    out = `${how}${[...w.stocks, ...w.conds, ...(w.rank ? [w.rank] : [])].map(x => x.text).join(' · ')}\n     = ${s.match} stocks${!hand ? '' : hand.join() === found.join() ? ', by hand the same' : ` BY HAND ${hand.length}`}${r.result.note ? `  «${r.result.note}»` : ''}`;
  }
  console.log(`${id} ${before ? `[${before.map((b: any) => b[0]).join(' > ')}] ` : ''}${q}\n     ? ${right}\n     > ${out}${r.refused?.length ? `\n     (second try: ${r.refused[0].slice(0, 160)})` : ''}`);
}
const ms = rows.map(r => r.ms).filter(Boolean).sort((a, b) => a - b), usd = rows.reduce((s, r) => s + (r.usd ?? 0), 0);
if (ms.length) console.log(`${rows.length} answers; median ${(ms[ms.length >> 1] / 1000).toFixed(1)} s, 9 of 10 within ${(ms[Math.floor(ms.length * .9)] / 1000).toFixed(1)} s; $${usd.toFixed(4)}`);
