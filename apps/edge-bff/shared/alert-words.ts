/* EXEC-TERMINAL-ALERTS (ERRORS M919): the words of an alert that both the Terminal's alert dialog and the Alerts page show,
   in one place every page build copies (apps/edge-bff/Dockerfile: every page stage copies shared/). The thirteen
   conditions of a line in the dialog's three groups (ALERTS_MOCKUP box 3) and a drawing's name. Pure: no DOM, no import.
   The Terminal's alertModel.ts re-exports them; the Alerts page reads them here, never from the Terminal's source, whose
   files its build stage does not copy (M919: the beta's image build failed on that import). */

export type LineOp = 'crosses' | 'crosses_above' | 'crosses_below' | 'gt' | 'lt' | 'enters' | 'exits' | 'inside' | 'outside'
  | 'moving_up' | 'moving_down' | 'moving_up_pct' | 'moving_down_pct';

/** The thirteen in the dialog's three groups (ALERTS_MOCKUP box 3). */
export const LINE_GROUPS: { label: string; ops: { op: LineOp; label: string }[] }[] = [
  { label: 'Cross & compare', ops: [{ op: 'crosses', label: 'Crossing' }, { op: 'crosses_above', label: 'Crossing Up' }, { op: 'crosses_below', label: 'Crossing Down' },
    { op: 'gt', label: 'Greater Than' }, { op: 'lt', label: 'Less Than' }] },
  { label: 'Channel', ops: [{ op: 'enters', label: 'Entering Channel' }, { op: 'exits', label: 'Exiting Channel' }, { op: 'inside', label: 'Inside Channel' }, { op: 'outside', label: 'Outside Channel' }] },
  { label: 'Movement', ops: [{ op: 'moving_up', label: 'Moving Up' }, { op: 'moving_down', label: 'Moving Down' }, { op: 'moving_up_pct', label: 'Moving Up %' }, { op: 'moving_down_pct', label: 'Moving Down %' }] },
];
export const OP_LABEL: Record<string, string> = Object.fromEntries(LINE_GROUPS.flatMap(g => g.ops.map(o => [o.op, o.label])));

/** A drawing's name in a sentence ("Close Crossing trend line"). */
export const DRAWING_NAMES: Record<string, string> = {
  'trend-line': 'trend line', ray: 'ray', 'extended-line': 'extended line', 'horizontal-line': 'horizontal line',
  'horizontal-ray': 'horizontal ray', 'parallel-channel': 'parallel channel', rectangle: 'rectangle', 'price-range': 'price range',
  'fib-retracement': 'fib retracement', 'long-position': 'long position', 'short-position': 'short position',
};
