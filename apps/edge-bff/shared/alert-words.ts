/* EXEC-TERMINAL-ALERTS (ERRORS M919): the words of an alert that both the Terminal's alert dialog and the Alerts page show,
   in one place every page build copies (apps/edge-bff/Dockerfile: every page stage copies shared/). The thirteen
   conditions of a line in the dialog's three groups (ALERTS_MOCKUP box 3, Above By and Below By added) and a drawing's name. Pure: no DOM, no import.
   The Terminal's alertModel.ts re-exports them; the Alerts page reads them here, never from the Terminal's source, whose
   files its build stage does not copy (M919: the beta's image build failed on that import). */

export type LineOp = 'crosses' | 'crosses_above' | 'crosses_below' | 'gt' | 'lt' | 'above_by' | 'below_by' | 'enters' | 'exits'
  | 'inside' | 'outside' | 'moving_up' | 'moving_down' | 'moving_up_pct' | 'moving_down_pct';

/** The conditions of a line in the dialog's three groups (ALERTS_MOCKUP box 3; EXEC-ALERT-LINE-GAP, ALERT_LINE_GAP_MOCKUP
    box 1, the user 2026-12-18 "sudah cocok" and "aight G thats good": Above By and Below By close Cross & compare). */
export const LINE_GROUPS: { label: string; ops: { op: LineOp; label: string }[] }[] = [
  { label: 'Cross & compare', ops: [{ op: 'crosses', label: 'Crossing' }, { op: 'crosses_above', label: 'Crossing Up' }, { op: 'crosses_below', label: 'Crossing Down' },
    { op: 'gt', label: 'Greater Than' }, { op: 'lt', label: 'Less Than' }, { op: 'above_by', label: 'Above By' }, { op: 'below_by', label: 'Below By' }] },
  { label: 'Channel', ops: [{ op: 'enters', label: 'Entering Channel' }, { op: 'exits', label: 'Exiting Channel' }, { op: 'inside', label: 'Inside Channel' }, { op: 'outside', label: 'Outside Channel' }] },
  { label: 'Movement', ops: [{ op: 'moving_up', label: 'Moving Up' }, { op: 'moving_down', label: 'Moving Down' }, { op: 'moving_up_pct', label: 'Moving Up %' }, { op: 'moving_down_pct', label: 'Moving Down %' }] },
];
export const OP_LABEL: Record<string, string> = Object.fromEntries(LINE_GROUPS.flatMap(g => g.ops.map(o => [o.op, o.label])));
/** Above By / Below By: a price at least an amount above or below a line, in one of three units (ALERT_LINE_GAP_MOCKUP box 2;
    the shared grammar's transform `gap`, its `unit`). */
export const GAP_OPS: readonly LineOp[] = ['above_by', 'below_by'];
export type GapUnit = 'price' | 'pct' | 'sd';
export const GAP_UNITS: readonly { v: GapUnit; t: string; side: string }[] = [
  { v: 'price', t: 'Price', side: 'Rp' }, { v: 'pct', t: '%', side: 'of the line' }, { v: 'sd', t: 'Std dev', side: 'over N bars' }];
/** The bars of the Std dev unit: 20 unless chosen, 5 to 250 (EXEC-ALERT-LINE-GAP decision 2: "ya"). */
export const GAP_N = { default: 20, min: 5, max: 250 } as const;

/** A drawing's name in a sentence ("Close Crossing trend line"). */
export const DRAWING_NAMES: Record<string, string> = {
  'trend-line': 'trend line', ray: 'ray', 'extended-line': 'extended line', 'horizontal-line': 'horizontal line',
  'horizontal-ray': 'horizontal ray', 'parallel-channel': 'parallel channel', rectangle: 'rectangle', 'price-range': 'price range',
  'fib-retracement': 'fib retracement', 'long-position': 'long position', 'short-position': 'short position',
};
