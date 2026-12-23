/* EXEC-TERMINAL-ALERTS (ERRORS M919): the words of an alert that both the Terminal's alert dialog and the Alerts page show,
   in one place every page build copies (apps/edge-bff/Dockerfile: every page stage copies shared/). The thirteen
   conditions of a line in the dialog's three groups (ALERTS_MOCKUP box 3, Above By and Below By added) and a drawing's name. Pure: no DOM, no import.
   The Terminal's alertModel.ts re-exports them; the Alerts page reads them here, never from the Terminal's source, whose
   files its build stage does not copy (M919: the beta's image build failed on that import). */

export type LineOp = 'crosses' | 'crosses_above' | 'crosses_below' | 'gt' | 'lt' | 'above_by' | 'below_by' | 'either_by' | 'enters' | 'exits'
  | 'inside' | 'outside' | 'moving_up' | 'moving_down' | 'moving_up_pct' | 'moving_down_pct';

/** The conditions of a line in the dialog's three groups (ALERTS_MOCKUP box 3; EXEC-ALERT-LINE-GAP, ALERT_LINE_GAP_MOCKUP
    box 1, the user 2026-12-18 "sudah cocok" and "aight G thats good": Above By and Below By close Cross & compare; UD516, the
    user 2026-12-23 "Go, bangun keduanya": Above or Below By, the distance on either side of the line in one alert). */
export const LINE_GROUPS: { label: string; ops: { op: LineOp; label: string }[] }[] = [
  { label: 'Cross & compare', ops: [{ op: 'crosses', label: 'Crossing' }, { op: 'crosses_above', label: 'Crossing Up' }, { op: 'crosses_below', label: 'Crossing Down' },
    { op: 'gt', label: 'Greater Than' }, { op: 'lt', label: 'Less Than' }, { op: 'above_by', label: 'Above By' }, { op: 'below_by', label: 'Below By' },
    { op: 'either_by', label: 'Above or Below By' }] },
  { label: 'Channel', ops: [{ op: 'enters', label: 'Entering Channel' }, { op: 'exits', label: 'Exiting Channel' }, { op: 'inside', label: 'Inside Channel' }, { op: 'outside', label: 'Outside Channel' }] },
  { label: 'Movement', ops: [{ op: 'moving_up', label: 'Moving Up' }, { op: 'moving_down', label: 'Moving Down' }, { op: 'moving_up_pct', label: 'Moving Up %' }, { op: 'moving_down_pct', label: 'Moving Down %' }] },
];
export const OP_LABEL: Record<string, string> = Object.fromEntries(LINE_GROUPS.flatMap(g => g.ops.map(o => [o.op, o.label])));
/** Above By / Below By / Above or Below By: a price at least an amount above, below or on either side of a line, in one of
    three units (ALERT_LINE_GAP_MOCKUP box 2; the shared grammar's transform `gap`, its `unit`). */
export const GAP_OPS: readonly LineOp[] = ['above_by', 'below_by', 'either_by'];
export type GapUnit = 'price' | 'pct' | 'sd';
export const GAP_UNITS: readonly { v: GapUnit; t: string; side: string }[] = [
  { v: 'price', t: 'Price', side: 'Rp' }, { v: 'pct', t: '%', side: 'of the line' }, { v: 'sd', t: 'Std dev', side: 'over N bars' }];
/** The bars of the Std dev unit: 20 unless chosen, 5 to 250 (EXEC-ALERT-LINE-GAP decision 2: "ya"). */
export const GAP_N = { default: 20, min: 5, max: 250 } as const;

/** The ways an alert reaches the person, the one list of the dialog, the Alerts page and edge-bff (app/alerts.py CHANNELS;
    tests/test_alerts.py compares them): a firing's `sent` says per way whether it went. The sound plays with a toast or a
    browser notice in the page, so it is a choice of the alert and no way of its own. */
export const CHANNELS = ['toast', 'browser', 'email', 'telegram'] as const;
export type Channel = typeof CHANNELS[number];
export const CHANNEL_NAMES: Record<Channel | 'sound', string> = { toast: 'Toast', browser: 'Browser', email: 'Email', telegram: 'Telegram', sound: 'Sound' };
/** what an alert sends, in the dialog's order ("Toast, Browser, Telegram, Sound"); [] when nothing */
export const channelsOf = (n: Partial<Record<Channel, boolean>> & { sound?: string | null }): (Channel | 'sound')[] => [...CHANNELS.filter(k => n[k]), ...(n.sound ? ['sound' as const] : [])];

/** A drawing's name in a sentence ("Close Crossing trend line"). */
export const DRAWING_NAMES: Record<string, string> = {
  'trend-line': 'trend line', ray: 'ray', 'extended-line': 'extended line', 'horizontal-line': 'horizontal line',
  'horizontal-ray': 'horizontal ray', 'parallel-channel': 'parallel channel', rectangle: 'rectangle', 'price-range': 'price range',
  'fib-retracement': 'fib retracement', 'long-position': 'long position', 'short-position': 'short position',
};

/* ---- a Flow value against its own Reference line (UD516; the user 2026-12-23: "ketika value HI keluar dari, in this case
   percentile, maka alert akan trigger", "Go, bangun keduanya") ------------------------------------------------------------
   While an indicator's Reference line is on (Average, Percentile or a Standard deviation band), the alert engine reads
   where each of its values is against that line as outputs of the indicator, `<series>_above`, `<series>_below` and, for a
   band, `<series>_out` (terminal/src/calc/flow.ts withRefTests), 1 while it is there. They are states: an alert fires on
   the first bar past the line (Starts) or after some bars there (Holds for). Derived from the output's name and the
   series it names, never listed: a new indicator with a Reference line needs nothing here. */
export type RefTestName = 'above' | 'below' | 'out';
export function refTestOf(output: unknown): { of: string; test: RefTestName } | null {
  const m = /^(.+)_(above|below|out)$/.exec(String(output ?? ''));
  return m ? { of: m[1], test: m[2] as RefTestName } : null;
}
/** an output's alert kind: the table's own (shared/alert-output-kinds.json), else a state for a test of one of its values
    against the Reference line */
export function outputKind(table: Readonly<Record<string, string>> | undefined, output: unknown): string | undefined {
  const own = table?.[String(output)], r = own === undefined ? refTestOf(output) : null;
  return own ?? (r && table?.[r.of] === 'value' ? 'state' : undefined);
}
const refNum = (v: unknown) => String(Math.round(Number(v) * 100) / 100);
/** a Reference line's words, from an indicator's settings (`ref` and the numbers of its choice): the line, or a band's upper
    line, lower line and both ("Percentile 90 (40)"; "+1 SD (120)", "−1 SD (120)", "±1 SD (120)"); null while it is off. The
    legend's words (terminal/src/data/refLine.ts) are these. */
export function refLineWords(p: Readonly<Record<string, unknown>> | null | undefined): { line: string; lower?: string; both?: string } | null {
  if (p?.ref === 'avg') return { line: `Average ${refNum(p.ref_avg)}` };
  if (p?.ref === 'pctl') return { line: `Percentile ${refNum(p.ref_pct)} (${refNum(p.ref_window)})` };
  if (p?.ref !== 'sd') return null;
  const of = (sign: string) => `${sign}${refNum(p.ref_sd)} SD (${refNum(p.ref_sd_len)})`;
  return { line: of('+'), lower: of('\u2212'), both: of('\u00b1') };
}
/** a test against the Reference line in words: "Above Percentile 90 (40)", "Outside ±1 SD (120)", with the value named where the
    indicator has more than one ("Buy above Average 20") */
export function refTestWords(output: unknown, p: Readonly<Record<string, unknown>> | null | undefined, series = ''): string {
  const r = refTestOf(output), w = refLineWords(p);
  if (!r) return String(output ?? '');
  const how = { above: 'Above', below: 'Below', out: 'Outside' }[r.test];
  const line = !w ? 'the reference line' : r.test === 'below' ? w.lower ?? w.line : r.test === 'out' ? w.both ?? w.line : w.line;
  return `${series ? `${series} ${how.toLowerCase()}` : how} ${line}`;
}
