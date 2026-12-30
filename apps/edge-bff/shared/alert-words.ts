/* EXEC-TERMINAL-ALERTS (ERRORS M919): the words of an alert that both the Terminal's alert dialog and the Alerts page show,
   in one place every page build copies (apps/edge-bff/Dockerfile: every page stage copies shared/). The thirteen
   conditions of a line in the dialog's three groups (ALERTS_MOCKUP box 3, Above By and Below By added) and a drawing's name. Pure: no DOM, no import.
   The Terminal's alertModel.ts re-exports them; the Alerts page reads them here, never from the Terminal's source, whose
   files its build stage does not copy (M919: the beta's image build failed on that import). */

export type LineOp = 'crosses' | 'crosses_above' | 'crosses_below' | 'gt' | 'lt' | 'above_by' | 'below_by' | 'either_by' | 'enters' | 'exits'
  | 'inside' | 'outside' | 'moving_up' | 'moving_down' | 'moving_up_pct' | 'moving_down_pct';

/** The conditions of a line in the dialog's three groups (ALERTS_MOCKUP box 3; EXEC-ALERT-LINE-GAP, ALERT_LINE_GAP_MOCKUP
    box 1, the user 2026-12-18 "sudah cocok" and "aight G thats good": Above By and Below By close Cross & compare; UD545, the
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

/* ---- a Flow line's Deviation bands as lines of an alert (UD548; the user 2026-12-24: "Go, bangun sesuai gambar") --------
   A band drawn k Std dev from its line is the level where the price's distance from the line is k of its spreads (the
   shared grammar's `gap` in Std dev; terminal/src/calc/deviation.ts, one rule for both), so "Close Crossing the Upper band"
   is that distance crossing +k, and a channel between the bands is the distance against +k and -k. Its words here, for the
   Terminal's names and the Alerts page alike. */
export type BandSide = 'upper' | 'lower';
const stdNum = new Intl.NumberFormat('en-US', { maximumFractionDigits: 6 }), small = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 8 });
/** the number a person gave an alert, with every digit that counts: two levels of a coin at 0.0000068 and 0.0000071 read the same (ERRORS M1752) */
export const levelWords = (v: number) => (v && Math.abs(v) < 1 ? small : stdNum).format(v);
/** What a person typed as a number: null for nothing, NaN for what is none. The pages write 97,500.5; a trader here also writes 97.500,5 and
    0,5, and a number field of the browser turned those into another number without a word (ERRORS M1756). "97.500" and "97,500" can
    be either: the reading nearer to `near` (the price now) is taken, without it the pages' own way; `odd` is true where it was not
    written the pages' way, so the window says how it was read. */
export function readNumber(text: string, near?: number | null): { v: number | null; odd: boolean } {
  const s = text.replace(/[\s\u00a0'_]/g, '').replace(/^[\u2212\u2013]/, '-'), m = /^([+-]?)(.*)$/.exec(s)!, b = m[2], sign = m[1] === '-' ? -1 : 1;
  if (!b) return { v: m[1] ? NaN : null, odd: false };
  const n = (t: string) => sign * Number(t), either = /^([1-9]\d{0,2})([.,])(\d{3})$/.exec(b);
  if (either) {
    const whole = n(either[1] + either[3]), part = n(`${either[1]}.${either[3]}`), own = either[2] === ',' ? whole : part;
    const far = (x: number) => Math.abs(Math.log(Math.abs(x) / Math.abs(near!)));
    return { v: near ? (far(whole) < far(part) ? whole : part) : own, odd: true };
  }
  if (/^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(b)) return { v: n(b), odd: false };
  if (/^\d{1,3}(,\d{3})+(\.\d*)?$/.test(b)) return { v: n(b.replace(/,/g, '')), odd: false };
  if (/^\d{1,3}(\.\d{3})+(,\d*)?$/.test(b) || /^\d*,\d+$/.test(b)) return { v: n(b.replace(/\./g, '').replace(',', '.')), odd: true };
  return { v: NaN, odd: true };
}
/** The settings that say what a number of an indicator counts (lots or rupiah, a percentile or a z-score, a year or a payment). An alert that
    holds a number keeps them as they were when the number was given: "above 8" a year is not "above 8" a payment (ERRORS M1750) */
export const MEANING = /^(num_|den_)?(unit|measure|stat|form|even|view|show|per)$/;
/** an amount of the Std dev unit: "2 std dev", its bars only when not the default 20 ("2 std dev over 60 bars") */
export const sdWords = (sd: number, bars: unknown) => `${stdNum.format(Math.abs(Number(sd)))} std dev${Number(bars ?? GAP_N.default) !== GAP_N.default ? ` over ${Number(bars)} bars` : ''}`;
/** a band after its line's name: "Upper band (2 std dev)", both of a channel "bands (2 std dev)" */
export const bandWords = (side: BandSide | 'both', sd: number, bars: unknown) => `${side === 'both' ? 'bands' : side === 'upper' ? 'Upper band' : 'Lower band'} (${sdWords(sd, bars)})`;
/** a test that reads a price against a line's bands: the price field, the condition, the line and the band; null for any other */
export function bandTestOf(t: any): { base: string; op: string; line: any; side: BandSide | 'both'; sd: number; bars: number } | null {
  const g = t?.kind === 'event' ? t.signal : t, m = t?.kind === 'channel' ? t.of : g?.lhs;
  if (m?.kind !== 'transform' || m.fn !== 'gap' || m.args?.unit !== 'sd') return null;
  const at = { base: String(m.args.base ?? 'close'), op: String(g.op), line: m.of, bars: Number(m.args.length ?? GAP_N.default) };
  if (t.kind === 'channel') return typeof t.upper?.value === 'number' && t.upper.value > 0 && t.lower?.value === -t.upper.value ? { ...at, side: 'both', sd: t.upper.value } : null;
  const v = g?.rhs?.value;
  return (t.kind === 'event' || t.kind === 'state') && typeof v === 'number' && v !== 0 ? { ...at, side: v > 0 ? 'upper' : 'lower', sd: Math.abs(v) } : null;
}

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

/* ---- a Flow value against its own Reference line (UD545; the user 2026-12-23: "ketika value HI keluar dari, in this case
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

/** why an active alert is not being checked now (the server's `not_checked`; apps/alert-worker market.ts Blind, and `engine`), in words (ERRORS M1747) */
export interface NotChecked { why: string; since: string; message?: string }
const NOT_CHECKED: Record<string, string> = { live_down: 'its live price cannot be read', live_stopped: 'its live price has stopped', live_gap: 'its live price has a gap', no_data: 'there is no price data for it',
  no_contract: 'there is no futures data for this coin', contract_stopped: 'its futures data has stopped', files_down: 'its price history cannot be read', no_figure: 'its indicator has no value on this candle',
  failed: 'it could not be read', engine: 'alerts are not running' };
const SINCE = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export const notCheckedWords = (n: NotChecked) => `Not checked since ${SINCE.format(new Date(n.since)).replace(',', '')} WIB: ${n.why === 'unreadable' && n.message ? n.message.replace(/\.$/, '') : NOT_CHECKED[n.why] ?? 'its condition cannot be read'}. It cannot fire until this passes.`;
