/* CRITERIA.md A3: what the Terminal's own code gives of Absorption on the daily rows of a few shares (px_<code>.json, tfd_<code>.json in a folder; market data, never in Git), for shares.py, which counts the same apart.
     node --experimental-strip-types --import <apps/backtest-worker/loader/register.mjs> shares.ts <folder> <code,code> */
import { readdirSync, readFileSync } from 'node:fs';
import { shareAbsorption } from '../../../apps/edge-bff/terminal/src/app/lab/shares/absorption.ts';
const [dir, codes] = process.argv.slice(2), read = (n: string) => { const d = JSON.parse(readFileSync(`${dir}/${n}`, 'utf8')); return (d.rows ?? d) as any[][] }, out: Record<string, unknown> = {};
for (const t of codes ? codes.split(',') : readdirSync(dir).flatMap(f => /^tfd_(\w+)\.json$/.exec(f)?.[1] ?? [])) { const px = read(`px_${t}.json`), at = new Map(read(`tfd_${t}.json`).map(r => [r[0], r])), N = px.length, has = px.map(r => at.has(r[0]) ? 1 : 0), zero = px.map(() => 0);
  const o: any = shareAbsorption({ rows:{ N, n:0, t:[], b:[], i:[], m:[], bv:[], sv:[], brokers:[], has:zero }, close:px.map(r => r[4]), trade:{ has, bv:px.map(r => at.get(r[0])?.[1] ?? 0), sv:px.map(r => at.get(r[0])?.[2] ?? 0) } } as any, { roll:1, moved:50, big_pct:90, usual_len:120, scope:'topn', show:'Flow and %' }); out[t] = { day:px.map(r => r[0]), flow:o.flow, part:o.part, effort:o.effort, held:o.took } }
console.log(JSON.stringify(out));
