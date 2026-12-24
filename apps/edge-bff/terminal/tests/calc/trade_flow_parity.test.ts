// EXEC-TRADE-FLOW-IND: FL58-FL62 on real stocks against the values the study computed with pandas
// (verification/stockbit_intraday_flow/indicator_study: s3, s5, s7). The files are market data and stay outside Git: the
// test runs only where TRADE_FLOW_PARITY_DIR names a folder of <ticker>.json (d, c, has, buy_value, sell_value, buy_lot,
// sell_lot, buy_frequency, sell_frequency, study{net1, net5, net20, up20, dn20, gap20, unx, size20}), and is skipped
// elsewhere (CI). The study counts a session without a flow row as 0 from 2023-08-25; the indicators start at the first
// session with trade flow, so the comparison starts 80 sessions after it.
import { describe, expect, it } from 'vitest';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { existsSync, readdirSync, readFileSync } from 'node:fs';
// @ts-expect-error: the Terminal's tsconfig has no Node types; vitest runs in Node
import { join } from 'node:path';
import '../../src/lab/index';
import { computeFlow, flowRows, tradeFlow, type FlowContext } from '../../src/calc/flow';

const DIR: string = (globalThis as any).process?.env?.TRADE_FLOW_PARITY_DIR || '';
const files: string[] = DIR && existsSync(DIR) ? readdirSync(DIR).filter((f: string) => f.endsWith('.json')) : [];

describe.skipIf(!files.length)('Trade Flow indicators equal the study on real stocks', () => {
  for (const f of files) it(f.replace('.json', ''), () => {
    const x = JSON.parse(readFileSync(join(DIR, f), 'utf8')), N = x.d.length, at = new Map<string, number>(x.d.map((d: string, k: number) => [d, k]));
    const rows = x.d.flatMap((d: string, k: number) => x.has[k] ? [{ d, bv:x.buy_value[k], sv:x.sell_value[k], bl:x.buy_lot[k], sl:x.sell_lot[k], bf:x.buy_frequency[k], sf:x.sell_frequency[k] }] : []);
    const c: FlowContext = { rows:flowRows([], N, () => -1), dates:x.d, close:x.c, volume:x.c.map(() => 1), insider:[], classification:{}, trade:tradeFlow(rows, N, d => at.get(d) ?? -1) };
    const first = x.has.indexOf(true) + 80, S = x.study;
    const same = (name: string, got: (number | null)[], want: (number | null)[], tol: number) => {
      let n = 0, worst = 0;
      for (let t = first; t < N; t++) {
        if (got[t] === null || want[t] === null || want[t] === undefined) continue;
        n++; worst = Math.max(worst, Math.abs((got[t] as number) - (want[t] as number)) / Math.max(1, Math.abs(want[t] as number)));
      }
      expect(n, `${name}: sessions compared`).toBeGreaterThan(300);
      expect(worst, `${name}: largest relative difference`).toBeLessThan(tol);
    };
    same('net1', computeFlow('FL58', c, { window:1, slow_window:20 }).value, S.net1, 1e-9);
    const n5 = computeFlow('FL58', c, { window:5, slow_window:20 });
    same('net5', n5.value, S.net5, 1e-9); same('net20', n5.slow, S.net20, 1e-9);
    const ud = computeFlow('FL59', c, { window:20 });
    same('up20', ud.value, S.up20, 1e-9); same('dn20', ud.down, S.dn20, 1e-9);
    same('gap20', computeFlow('FL60', c, { window:20 }).value, S.gap20, 1e-9);
    same('unx', computeFlow('FL61', c, { window:5, baseline:60, level:1.5 }).value, S.unx, 1e-6);
    same('size20', computeFlow('FL62', c, { window:20 }).value, S.size20, 1e-9);
  });
});
