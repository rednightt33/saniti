/* EXEC UD1172 (the user 2027-01-02: "Kita akan tambahkan juga standard deviation band untuk mengukur apabila kombinasi balance dan besaran uang berada di batas normal atau tidak ... Ini nanti juga berlaku untuk saham"): what was bought
   aggressively minus what was sold (Rp) over the last days, and whether that is outside its own normal range. The Terminal shows it as the view Net of Trade Flow · Net Ratio (FL58, app/tradeViews.ts: one rule, tests/calc/flow_views.test.ts holds the two together);
   here it is a reading of its own for the Screener, the AI and the connector (shared/own-bar.ts), for FL58's own output is the ratio, which another engine reads too. */
import { refRead } from '../../../calc/flow';
import { MONEY, moneySize, tradeSides } from '../../../data/flowViews';
import type { Days } from './exhaustion';

type Col = (number | null)[];
export const NET_DEFAULTS = { window:1, ref_sd:2, usual_len:100 };
/** `far_up`, `far_dn`: 1 on a day the net is above, below its range; none before there is a range. `money`: how large the money of both was among the stock's own last 100 days (EXEC UD1184): 2 large, 1 usual, 0 small, the strength of the bar's colour in the view Imbalance */
export function shareNet(c: Days, given: Partial<typeof NET_DEFAULTS>): { net: Col; far_up: Col; far_dn: Col; money: Col } {
  const p = { ...NET_DEFAULTS, ...given }, none = (): Col => c.close.map(() => null); if (!c.trade) return { net:none(), far_up:none(), far_dn:none(), money:none() };
  const s = tradeSides(c.trade as never, p.window), net = s.buy.map((b, i) => b === null ? null : b - s.sell[i]!), r = refRead(net, { kind:'sd', n:p.usual_len, q:0, k:p.ref_sd }); return { net, far_up:r.above, far_dn:r.below, money:moneySize(s.buy.map((b, i) => b === null ? null : b + s.sell[i]!), MONEY.money_pct, MONEY.money_len) };
}
