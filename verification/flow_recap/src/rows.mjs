/* rows.mjs <folder> <ticker ...>: the made-up stocks as the offline Terminal reads them (verification/terminal_api/terminal_look/serve.mjs) */
import { writeFileSync, mkdirSync } from 'node:fs'; import { join } from 'node:path'; import './gen.js';
const { FR } = globalThis, [out, ...want] = process.argv.slice(2), TYPE = { I:'Institutional-heavy', R:'Retail-heavy', M:'Mixed' }; mkdirSync(out, { recursive:true });
for (const s of FR.STOCKS.filter(x => want.includes(x.t))) { const x = FR.make(s);
  writeFileSync(join(out, `px_${s.t}.json`), JSON.stringify({ rows:FR.days.map((d, i) => [d, x.o[i], x.h[i], x.l[i], x.c[i], x.v[i]]) }));
  writeFileSync(join(out, `bk_${s.t}.json`), JSON.stringify({ rows:FR.days.flatMap((d, i) => FR.BROKERS.flatMap((b, j) => { const y = x.B[j], n = Math.max(1, Math.round(y.bl[i] / 40)); return [[d, b[0], 'Domestic', 'Regular', y.bv[i] - y.fb[i], y.sv[i] - y.fs[i], y.bl[i] - y.fbl[i], y.sl[i] - y.fsl[i], 0, n, n], [d, b[0], 'Foreign', 'Regular', y.fb[i], y.fs[i], y.fbl[i], y.fsl[i], 0, n, n]] })) })) }
writeFileSync(join(out, 'brokers.json'), JSON.stringify(FR.BROKERS.map(b => [b[0], `${b[1]} Sekuritas`, TYPE[b[2]]])));
