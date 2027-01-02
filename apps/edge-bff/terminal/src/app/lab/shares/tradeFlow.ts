/* EXEC-TRADE-FLOW-IND UD641 (the user 2027-01-02: "bangun jg untuk trade flow"): the figures of the Trade Flow indicators (flowRegistry.json `needs` trade_flow) as an alert reads them (lab/deriv/alertOutputs.ts), from a share's day as
   the page gives it: the Terminal's own functions, so an alert and the chart say the same (tests/lab/shares/trade_alerts.test.ts holds them equal on every setting). Net Ratio has the four views of data/flowViews.ts beside its ratio, as the
   chart draws them (app/tradeViews.ts): its reference line stands beside the Flow share in that view, and beside the net in the others. */
import { computeFlow, refOf, refRead } from '../../../calc/flow';
import { tradeSides, viewOf } from '../../../data/flowViews';
import { NET_RATIO } from '../deriv/alertOutputs';
import type { Days } from './exhaustion';

type Col = (number | null)[]; type P = Record<string, any>;
export const tradeFigures = (id: string) => (c: Days, p: P): Record<string, Col> => {
  const at = (q: P) => computeFlow(id, { ...c, dates:[], insider:[] } as never, q as never) as Record<string, Col>; if (id !== NET_RATIO || !c.trade) return at(p);
  const o = at({ ...p, ref:'off' }), s = tradeSides(c.trade as never, +p.window), net = s.buy.map((b, i) => b === null ? null : b - s.sell[i]!), share = net.map((x, i) => x === null ? null : 50 + 50 * x / (s.buy[i]! + s.sell[i]!));
  const line = refOf(p), r = line ? refRead(viewOf(p.show) === 'share' ? share : net, line) : null;
  return { ...o, imb:o.value, share, net, buy:s.buy, sell:s.sell, ...(r ? { value_above:r.above, value_below:r.below, ...(r.out ? { value_out:r.out } : {}) } : {}) };
};
