/* the page's state from the made-up files of tests/fixture/make.mjs (c1207.test.ts, refine23.test.ts) */
import { S, W0 } from '../src/state.ts';
import * as C from '../src/ctx.ts';
import { readBase, readDaily, readNonReg } from '../src/data.ts';
// @ts-ignore: a plain module of the tests
import { build } from './fixture/make.mjs';

export const B = build({ stocks: 80 });
export const calls: Record<string, number> = {};
const never = (k: string) => () => { calls[k] = (calls[k] ?? 0) + 1; return new Promise<never>(() => {}) };
export function boot() {
  for (const k of Object.keys(calls)) delete calls[k];
  S.src = { base: never('base'), daily: never('daily'), nonregRecent: never('nonregRecent'), nonreg: never('nonreg'), group: never('group'), custom: never('custom'), reset: () => {} } as never;
  S.base = { ok: readBase(B.files['overview-meta'], B.files['overview-series'], B.files['leaderboard-day']) };
  S.daily = { ok: readDaily(B.files['overview-stocks']) };
  S.nonreg = { ok: readNonReg(B.files['leaderboard-nonreg-recent']) };
  S.nonregFull = null; S.groups.clear(); S.customs.clear(); C.retryAll();
  S.daily = { ok: readDaily(B.files['overview-stocks']) }; S.nonreg = { ok: readNonReg(B.files['leaderboard-nonreg-recent']) };
  S.tab = 'flow'; S.gate = 5e8; S.uni = { sec: [], ind: [], idx: [] }; S.who = { inv: 'F', brk: 'all', sel: [], cls: 'all', bcl: '' };
  S.blk = { board: 'all', floor: 0, brk: 'all', sel: [], cls: 'all' }; S.w = { ...W0 }; S.cust = { from: '', to: '', fixed: false };
}
