/* EXEC-ASSET-DERIVATIVES (the user 2026-12-27; mockup v1, "Ok boleh"): the indicators of a coin's perpetual contract on a chart: where their figures come from (data/derivatives.ts) and
   what is said while they are not there. Their words, lines and colours are look.ts, the formulas formulas.ts. This module is the alias '@edge-lab-deriv' of the lab build only
   (vite.config.ts). */
import './deriv.css';
import { PUBLISHED_DAYS, trapDays } from './formulas';
import { heldOn, type HeldRow } from './held';
import { amount, axis, daysOf, lacking, LINES, lookOf, NEEDS, pct1, said } from './look';
import ROWS from './registry.json';
import { contractOf, DAY, rowSeconds, startOf, type Contract } from '../../../data/derivatives';
import { codeText } from '../../../../../shared/instrument-code';
import { derivHooks, type DerivApi } from '../../derivHooks';
import { entryDef } from './entryDef';
import { inventoryDef } from './inventoryDef';
export { lacking, said, unusual } from './look';

/* a list of their own beside data/indRegistry.json (the user's plan, 2026-12-27): the Screener, the Backtest and the alerts read that one,
   and none of them has a coin's contract; an id no list of theirs holds is lab (catalog/releases.json) */
derivHooks.rows = ROWS;
const heard = new Map<string, { c: Contract; end: () => void }>();     // the chart built last listens, by timeframe; the one before it no more
derivHooks.def = (r, base, api: DerivApi) => {
  if (!LINES[r.key]) return null;
  for (const { end } of heard.values()) end(); heard.clear();
  /* asked with the first value one of the indicators needs, never with the chart: a chart without them reads nothing */
  const contract = (tf: string) => {
    const c = contractOf(api.symbol, tf), was = heard.get(tf);
    if (was?.c !== c) { was?.end(); const end = c.listen(() => { if (!api.again()) { end(); if (heard.get(tf)?.c === c) heard.delete(tf) } }); heard.set(tf, { c, end }); api.hold(c.first) }
    return c;
  };
  const figures = () => contract(api.tf);
  if (r.key === 'dv_entry') return entryDef(r, base, api, contract, codeText(api.symbol), amount, pct1);
  if (/^dv_inventory/.test(r.key)) return inventoryDef(r, base, api, contract, codeText(api.symbol), amount, axis);
  const last = api.keys.length - 1;
  /* the trap over another number of days than the published 3 is counted here, from the hours on a chart of an hour or longer: nearer than from its own candles, whose positions
     would all stand at one price; the chart's own candles before the hours begin. On a shorter chart its own, and the hours before its file begins */
  const step = rowSeconds(api.tf), starts = api.keys.map(startOf), DAYS = { W:7, M:31 } as Record<string, number>, ends = starts.map((t, i) => starts[i + 1] && DAYS[api.tf] ? starts[i + 1] : t + (DAYS[api.tf] ? DAYS[api.tf] * DAY : step));
  const fine = () => step > 3600 ? contract('1h') : figures(), far = () => step < 3600 ? contract('1h') : figures(); let memo: { key: string; out: any } | null = null;
  const waits = () => far().state === 'loading' || fine().state === 'loading';
  const held = (days: number) => { const a = far(), b = fine(); if (waits()) return null;
    const key = [days, a.version, b.version].join(); if (memo?.key === key) return memo.out;
    const rows = (c: Contract, to: number): HeldRow[] => c.between(-Infinity, to).map(r => ({ ...r, end:r.t + rowSeconds(c.tf) })), from = a === b || b.state !== 'ready' ? Infinity : b.begins();
    memo = { key, out:heldOn([...rows(a, from), ...(from < Infinity ? rows(b, Infinity) : [])], days, starts, ends) }; return memo.out };
  const other = (p: any) => r.key === 'dv_trap' && trapDays(p) !== PUBLISHED_DAYS;
  return {
    ...lookOf(r, base, codeText(api.symbol), api.tf), job:undefined,
    compute:(p: any) => api.live ? api.run(r.key, p, other(p) ? { ...figures().on(api.keys), held } as any : figures().on(api.keys)) : api.run(r.key, p, undefined as any),
    note:(i: number, raw: any, p: any, shift = 0) => { if (!api.live) return 'Needs live data'; const c = contractOf(api.symbol, api.tf), k = i - shift, D = c.state === 'ready' ? c.on(api.keys) : null;
      /* a candle with a price and no buyers and sellers: a part of it came from another source; and the open interest of a 5-minute candle that has just closed */
      const wait = !D || r.key !== 'dv_trap' ? 0 : trapDays(p) - Math.floor((ends[k] - (other(p) ? far() : c).begins()) / DAY);
      return said(r.key, k, raw, p, last, other(p) && waits() ? 'loading' : c.state, c.late, !D || D.c[k] === null || D.c[k] === undefined ? '' : D.f[k] === null ? 'A part of this candle is not known yet: Binance’s file of the day comes the next day' : wait > 0 ? `Needs ${daysOf(p)} of futures data (${trapDays(p) - wait} so far)` : k + 1 < (NEEDS[r.key]?.(p) ?? 0) ? `Needs ${NEEDS[r.key](p)} candles of history (${k + 1} so far)` : D.step === 300 && k === last - 1 && D.oi[k] === null && !c.late ? 'Being read' : lacking(r.key, k, raw, p, k === last)) },
  };
};
