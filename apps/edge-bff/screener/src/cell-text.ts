/* A condition's cell as text, the one copy the result table and the preview's "Why it passed" both write (QA5
   2026-11-07 D1: the preview had its own copy, which did not know the universal operators and read an operator card
   by the card's default condition: "Yes"/"No" for a rank, "-2.1" for a z-score the table writes "-2.07σ"). Display
   only: the value comes from the worker's cell, its format from the catalog (an operator card's from operators.ts). */
import type { Cell } from './core/contract.ts';
import type { Entry } from './entries.ts';
import { fmtValue } from './format.ts';
import { formatOfCard, optOf, type Card } from './forms.ts';
import { opCellNote, opValueText } from './operators.ts';
import { eventText } from './texts.ts';
import { onTimeframe } from '../../shared/bar-words.ts';   // ERRORS M632: an intraday condition counts bars, not sessions

/** Whether a card's condition reads a flow indicator (EXEC-SCREENER-FLOW-CANDLES P5c): a card on one, or a kept card
    whose test names one; its cells are then of the stock's broker data date (P10 a). */
export function readsFlow(c: Card, e: Entry | undefined): boolean {
  if (e?.flow) return true;
  const walk = (x: unknown): boolean => !!x && typeof x === 'object' && ((x as { kind?: unknown }).kind === 'flow' || Object.values(x as object).some(walk));
  return !!c.raw && walk(c.raw);
}
/** Whether a card compares a bar field (the close) with a flow indicator's price level: its "Close above / below"
    condition, or an operator comparing the output with a bar field (a measure with a second series). Both sides are
    then read at the stock's broker data date (P10 a), which the card says (texts.ts levelAsOfText; the 20-question
    test, item C). */
export function levelAtFlowDate(c: Card, e: Entry | undefined): boolean {
  if (!e?.flow) return false;
  if (c.op) return !!e.ops?.measures.find(m => m.fn === c.op!.measure)?.second && c.op.by.startsWith('price:');
  const f = optOf(e, c)?.form;
  return f === 'state_level' || f === 'gap';           // EXEC-ALERT-LINE-GAP: the close against the line, both of that date
}
/** The test kind a card's cells are: an operator card's test (a cross is an event, ever / K of N / in a row a window),
    else its condition's kind, else a kept card's wire kind. */
export const kindOfCard = (c: Card, e: Entry | undefined): string | undefined => {
  if (c.op) return c.op.test === 'cross' ? 'event' : c.op.test === 'ever' || c.op.test === 'at_least' || c.op.test === 'streak' ? 'window' : 'value';
  const o = e && optOf(e, c); return o?.kind || (c.raw as { kind?: string } | undefined)?.kind;
};
/** The cell's text: n/a, the event's age ("No" when none within reach), Yes / No for a state, an operator's value in its
    unit ("Yes · 3/5" for a window), else the value in the condition's format. `tf`: the timeframe the condition reads
    (timeframes.ts screenedTf), whose bars an event's age counts (ERRORS M632). */
export function cellText(e: Entry | undefined, c: Card, x: Cell | undefined, tf?: string): string {
  if (!x) return '—';
  if (x.status === 'na') return 'n/a';
  if (x.status === 'not_evaluated') return '·';
  const kind = kindOfCard(c, e);
  if (kind === 'event') return x.status !== 'pass' && x.bars_ago == null ? 'No' : eventText(x, tf);
  // EXEC-FL-SD-REF: a Reference line condition ("Above the Average line") reads as a state does
  if (kind === 'state' || (!c.op && e && optOf(e, c)?.pin)) return x.status === 'pass' ? 'Yes' : 'No';
  if (c.op && e?.ops) return opValueText(e.ops, e, c.op, x.value, x.status === 'pass', c.params);
  return fmtValue(x.value, formatOfCard(e, c));      // a gap card's in its unit (EXEC-ALERT-LINE-GAP)
}
/** The cell's count in words, the tooltip line the table and the preview both add beside "Yes · 3/10" (QA of unit C
    item 1): a window operator's passing (a pattern's detected) sessions, bars of `tf` on an intraday timeframe (ERRORS
    M632); '' for any other cell. */
export function cellNote(e: Entry | undefined, c: Card, x: Cell | undefined, tf?: string): string {
  return c.op && x && x.status !== 'na' && x.status !== 'not_evaluated' ? onTimeframe(opCellNote(e, c.op, x.value), tf) : '';
}
