/* EXEC UD1172 (the user 2027-01-02, of mock-ups on real candles: "ok" to "Boleh saya bangun semuanya seperti mockup ini, untuk saham dan kripto?"): four ways of showing the same two amounts, what was bought
   aggressively (HAKA) and what was sold (HAKI). One rule for a coin (Taker Buy/Sell, app/lab/deriv/formulas.ts) and a share (Trade Flow · Net Ratio, app/flowIndicators.ts):
     Imbalance   100 x (B - S) / (B + S): how lopsided. The colour's strength is the money, B + S, against the last candles; a dot marks a candle whose net is outside its normal range
     Flow share  100 x B / (B + S): the same on the scale of 0 to 100
     Value       B above zero, S below it, and the net B - S as a line
     Net         B - S, which is the imbalance times the money, against its own normal range (the Reference line) */
type Col = (number | null)[];
export type FlowView = 'imb' | 'share' | 'value' | 'net';
/** the view a setting names, in the words of either market; the coins' "Buyers %" is the Flow share's name before */
export const viewOf = (show: unknown): FlowView => { const s = String(show ?? '').toLowerCase(); return s.startsWith('imb') ? 'imb' : s.startsWith('net') ? 'net' : s.startsWith('value') ? 'value' : 'share' };

/** the candles the money is told against, and how many of them there must be at least */
export const MONEY = { money_pct:80, money_len:100 }, FEWEST_MONEY = 10;
/** how large the money of each candle is among the last `len` ones, itself counted in: 2 large (above `pct` % of them), 1 about usual (above half of them), 0 small. Null without a figure or with too few of them */
export function moneySize(total: Col, pct: number, len: number): Col {
  const n = Math.max(FEWEST_MONEY, Math.floor(len) || MONEY.money_len), q = Math.min(100, Math.max(50, +pct || MONEY.money_pct)), win: number[] = [];
  return total.map(x => { if (x === null) return null; win.push(x); if (win.length > n) win.shift(); if (win.length < FEWEST_MONEY) return null;
    let under = 0; for (const y of win) under += y < x ? 1 : y === x ? .5 : 0; const at = 100 * under / win.length; return at >= q ? 2 : at >= 50 ? 1 : 0 });      // as many as it counts half: money that never changes is usual, not large
}
/** a bar of Imbalance by its palette: 0 to 2 buyers ahead with small, usual, large money; 3 to 5 sellers. Money that cannot be told yet reads as usual */
export const moneyTone = (imb: Col, size: Col): Col => imb.map((x, i) => x === null ? null : (x >= 0 ? 0 : 3) + (size[i] ?? 1));
/** a bar of Net by its palette: 0 up and normal, 1 up and outside the normal range, 2 and 3 the same down. Without a range every bar is full */
export const netTone = (net: Col, out: Col, off: boolean): Col => net.map((x, i) => x === null ? null : (x >= 0 ? 0 : 2) + (off || out[i] === 1 ? 1 : 0));
/** the colours of both: pale, middle and full */
export const MONEY_INKS = ['#c2e5df', '#73c6b9', '#089981', '#fccdd2', '#f9909b', '#f23645'], NET_INKS = ['#a5d8cf', '#089981', '#f8b4ba', '#f23645'], NET_LINE = '#171717';
/** the money in words */
export const SIZE_WORDS = ['small', 'usual', 'large'] as const;

/** the trade flow of a share on its candles (calc/flow.ts TradeFlow): what was bought and sold aggressively in Rupiah over the last W candles, where FL58 has a value: on a candle with trade flow whose window lies inside the data.
    A candle of the window without trade flow adds nothing */
export function tradeSides(T: { has: Uint8Array; bv: Float64Array; sv: Float64Array }, W: number): { buy: Col; sell: Col } {
  const n = T.has.length, buy: Col = new Array(n).fill(null), sell: Col = new Array(n).fill(null), w = Math.max(1, Math.floor(W) || 1), first = T.has.indexOf(1);
  for (let t = first < 0 ? n : first + w - 1, k = t; t < n; t++, k = t) { if (!T.has[t]) continue; let B = 0, S = 0; for (k = t - w + 1; k <= t; k++) if (T.has[k]) { B += T.bv[k]; S += T.sv[k] } if (B + S > 0) { buy[t] = B; sell[t] = S } }
  return { buy, sell };
}
