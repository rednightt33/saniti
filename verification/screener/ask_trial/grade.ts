/* What the trial's answers find, on a table of this machine: node grade.ts <the service's folder> [log ...]. An answer is right when it is one of the right screens, or finds exactly the stocks one of
   them finds (not where that is none; chart patterns: the screen itself, no scan is read here). Without a log it checks that every right screen can be asked. Stocks are read, none is printed. */
import fs from 'node:fs';
import path from 'node:path';
import { read } from '../../../apps/screener-table/src/chat.ts';
import { Flows } from '../../../apps/screener-table/src/flows.ts';
import { withPatterns } from '../../../apps/screener-table/src/patterns.ts';
import { Screener, type Ask } from '../../../apps/screener-table/src/screen.ts';
import { Table, readCurrent } from '../../../apps/screener-table/src/table.ts';
import { saidOf } from './questions.mjs';

const { Q } = await import(`./${process.env.TRIAL_SET || 'questions'}.mjs`) as { Q: any[] };

const [dir, ...logs] = process.argv.slice(2), cat = withPatterns(JSON.parse(fs.readFileSync(path.join(import.meta.dirname, '../../../apps/screener-table/catalog.json'), 'utf8'))) as any;
const S = new Screener(new Table(path.join(dir, 'tables', readCurrent(dir)!.id)), cat); if (fs.existsSync(path.join(dir, 'flows/sums.json'))) S.flows = new Flows(path.join(dir, 'flows'));
const bare = (a: Ask) => JSON.stringify([a.conds.length > 1 ? a.logic : 'all', a.conds.map(c => JSON.stringify({ ...c, id: '' })).sort(), a.uni, a.rank ?? null, a.like ?? null]);
const found = (a: Ask) => S.screen(a).rows.filter(r => r.met >= (a.logic === 'all' ? a.conds.length : 1)).map(r => r.t).sort().join(), pat = (a: Ask) => a.conds.some(c => c.i.startsWith('cp_'));
const right1 = (id: string, w: any): Ask => { try { return read(saidOf(w) as any, cat, S).ask } catch (e: any) { throw new Error(`${id}: ${e.field} ${e.message}`) } };
const by = new Map(Q.map(x => { const [id, q, want] = x as any, all = Array.isArray(want) ? want : [want], own = all.filter((w: any) => w.stock || w.days || w.like), list = all.filter((w: any) => !own.includes(w)); return [id, { q, words: list.filter((w: any) => typeof w === 'string'), asks: list.filter((w: any) => typeof w !== 'string').map((w: any) => right1(id, w)), own }] }));
/** an answer about one stock, its days, or the nearest to it, against what is right (like.mjs) */
const other = (r: any, w: any): boolean => w.stock ? r.kind === 'stock' && r.result.stock === w.stock : w.days ? r.kind === 'days' && r.result.stock === w.days && bare(r.result.ask) === bare(right1('', { c: w.c })) : r.kind === 'screen' && r.result.ask.like?.t === w.like && r.result.ask.like.d === (w.d ?? 0) && w.of.every((i: string) => r.result.ask.like.of.some((c: any) => c.i === i));

if (!logs.length) { for (const [id, w] of by) if (w.asks.length) console.log(id.padEnd(4), String(w.asks.map((a: Ask) => S.screen(a).match)).padEnd(24), w.q); process.exit(0) }

/** a line of the job's log, bare or inside Railway's own quotes */
const lineOf = (l: string): any[] => { const k = l.indexOf('OUT {'); if (k < 0) return []; const t = l.slice(k + 4); try { return [JSON.parse(t)] } catch { try { return [JSON.parse(JSON.parse(`"${t.replace(/"\s*$/, '')}"`))] } catch { return [] } } };
const rows = logs.flatMap(f => fs.readFileSync(f, 'utf8').split('\n')).flatMap(lineOf).filter(x => x.id), runs = [...new Set(rows.map(r => r.run))];
const short = (a: Ask) => [...a.conds.map(c => `${c.i}.${c.f} ${c.op}${c.v ?? ''}${c.v2 != null ? '..' + c.v2 : ''}${c.op === 'in' || c.op[0] === 'x' ? ' n' + c.n : ''}${c.w ? ' w' + c.w : ''}${c.pick ? ' ' + c.pick : ''}${c.br ? '@' + c.br : ''}${c.tf === 'daily' ? '' : ' ' + c.tf}${c.avg ? ` avg ${c.avg.k} ${c.avg.n}` : ''}${c.ref ? ` of ${c.ref.t}:${c.ref.d}` : ''}${c.sh ? ` change ${c.sh}` : ''}${c.past ? ` past ${c.past} n${c.n}` : ''} ${Object.values(c.p).join('/')}${c.two ? '~' + c.two : ''}`),
  ...(a.conds.length > 1 && a.logic !== 'all' ? [a.logic + (a.logic === 'some' ? ' ' + a.need : '')] : []), ...(a.like ? [`like ${a.like.t}:${a.like.d} by ${a.like.of.map(c => c.i + '.' + c.f + ' ' + Object.values(c.p).join('/'))} first ${a.like.n}`] : []), ...['only', 'sec', 'ind', 'idx', 'grp'].flatMap(k => (a.uni as any)[k]), ...(a.uni.cap.some(x => x !== null) ? ['cap ' + a.uni.cap] : []), ...(a.uni.adv ? ['value ' + a.uni.adv] : []), ...(a.uni.price ? ['price ' + a.uni.price] : []), ...(a.rank ? [`rank ${a.rank.c.i}.${a.rank.c.f}${a.rank.c.br ? '@' + a.rank.c.br : ''} ${a.rank.c.past ? `past ${a.rank.c.past} ` : ''}${Object.values(a.rank.c.p)} ${a.rank.dir} ${a.rank.n}`] : [])].join(' & ');
const told = (r: any) => r.kind === 'explain' ? `${r.above ? 'about the screen above, and' : 'explain'} ${r.ids}` : r.kind === 'stock' ? `stock ${r.result.stock}` : r.kind === 'days' ? `days ${r.result.stock}: ${short(r.result.ask)}  «${r.result.note}»` : r.kind === 'screen' ? short(r.result.ask) + (r.result.note ? `  «${r.result.note}»` : '') : r.kind === 'ask' ? `ask «${r.result.question}» ${r.result.choices.map((c: any) => c.title).join(' / ')}` : r.kind === 'cannot' ? `cannot ${r.result.missing} «${r.result.note}»` : r.kind + ' ' + (r.error ?? JSON.stringify(r.refused)).slice(0, 300);
for (const run of runs) {
  const xs = [...new Map(rows.filter(r => r.run === run).map(r => [r.id, r])).values()] as any[], wrong: string[] = [], eye: string[] = []; let right = 0;
  for (const r of xs) { const w = by.get(r.id)! as any; if (w.words.includes('eye')) { eye.push(`  ${r.id.padEnd(4)} ${w.q}\n        -> ${told(r)}`); continue } const a = r.result?.ask as Ask | undefined, ok = r.kind === 'screen' ? w.asks.some((g: Ask) => bare(g) === bare(a!) || !pat(g) && !pat(a!) && !!found(g) && found(g) === found(a!)) : w.words.includes(r.kind), yes = ok || w.words.includes('above') && !!r.above || w.words.includes('meaning') && r.kind === 'explain' && !r.above || w.words.includes('screen') && r.kind === 'screen' || w.words.includes('noted') && r.kind === 'screen' && !!r.result.note ||  w.own.some((x: any) => other(r, x)); if (yes) right++; else wrong.push(`  ${r.id.padEnd(4)} ${w.q}\n        -> ${told(r)}`) }
  const ms = xs.map(r => r.ms).filter(Boolean).sort((a, b) => a - b), usd = xs.reduce((s, r) => s + (r.usd ?? 0), 0), tok = xs.flatMap(r => r.tokens ?? []), mean = (k: string) => Math.round(tok.reduce((s: number, t: any) => s + t[k], 0) / Math.max(1, tok.length));
  console.log(`\n${run}: ${right} of ${xs.length - eye.length} right; median ${(ms[ms.length >> 1] / 1000).toFixed(1)} s, 9 of 10 within ${(ms[Math.floor(ms.length * .9)] / 1000).toFixed(1)} s; $${usd.toFixed(4)} in all, $${(usd / xs.length * 1000).toFixed(2)} per 1,000; tokens in ${mean('in')} (cached ${mean('cached')}), out ${mean('out')}; second tries ${xs.filter(r => r.refused?.length).length}`);
  console.log(wrong.join('\n')); if (eye.length) console.log(`  to be read by eye, no one right answer:\n${eye.join('\n')}`);
}
