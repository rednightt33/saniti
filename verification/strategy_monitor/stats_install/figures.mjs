// the page's own figures of every row (report.ts) from the answers of the version that runs
import fs from 'node:fs'; import { joined, part, sums, fall, line } from '../../../apps/edge-bff/strategy_monitor/src/report.ts';
const L = fs.readFileSync(process.argv[2], 'utf8').split('\n').map(l => l.slice(l.indexOf('STATS ['))).filter(l => l.startsWith('STATS [')).map(l => JSON.parse(l.slice(6)));
console.log(JSON.stringify(L.map(([s, t, a]) => [s, t, ...['all', 'past', 'paper'].map(p => { const q = sums(part(joined(a), p)); return [q.n, q.won, q.win, q.loss, q.each, q.factor, q.made, q.fall, q.bad] })])));
