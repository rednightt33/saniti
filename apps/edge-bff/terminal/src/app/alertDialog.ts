/* EXEC-TERMINAL-ALERTS A6 (go user 2026-12-17: "Go 1A 2A"; ALERTS_MOCKUP.html boxes 2-8): the Create / Edit alert
   dialog, in the indicator settings dialog's look (.idlg). What it can choose comes from the chart (the price fields, each
   indicator on the chart with each of its outputs, a drawing) and from the outputs' kinds (alertModel.ts); what it sends
   is checked by edge-bff and the alert worker, whose refusal is shown under the form naming the field. Every <select> is
   the Terminal's own dropdown (ui/select.ts). Esc closes it and the focus goes back to what opened it. */
import { alertsApi } from '../data/alertsApi';
import type { Alert, AlertBody, AlertTimeframe, Condition, Notify, Schedule, Trigger } from '../data/alertsApi';
import { rp } from '../../../shared/fmt';
import { asFigure, LINE_GROUPS, OUTPUT_GROUPS, PLACEHOLDERS, PLACEHOLDER_WORDS, CHANNEL_OPS, MOVE_OPS, GAP_OPS, GAP_UNITS, GAP_N, bandsFit, bandsOff, channelPair, crossOff, crossesOneWay, defaultMessage, drawingCondition, drawingOps, gapBars, gapLineLabel, isPriceField, isPriceLevel, levelsOf, lineCondition, lineName, lineOps, messageOf, messageParts, messageWords, atTheClose, ofTheDay, openingOn, preferred, repeats, running, signalCondition, splitTitle, valueWords, withSrc } from './alertModel';
import type { BandSide, Bands, GapUnit, LineOp, MessagePart, OutputKind, Placeholder, Source, Target } from './alertModel';
import { say } from '../ui/dialogs';
import { floatDialog } from '../ui/floatDialog';
import { CALENDAR, OP_ICONS, TRIGGER_ICONS, closePicks, fitNames, pick, pickOpen } from './alertPick';
import type { PickOpt } from './alertPick';
import { logoHtml } from './context';
import { derivHooks } from './derivHooks';
import { codeText, isAssetCode } from '../../../shared/instrument-code';
import { CHANNEL_NAMES, channelsOf, levelWords, readNumber } from '../../../shared/alert-words';
import { PLANE, TELEGRAM_WORDS, linkScreen, phaseButton, telegramDefault, telegramOn, telegramWho } from '../../../shared/telegram-link';
import type { LinkScreen, TelegramState } from '../../../shared/telegram-link';
import { dateFormat, numberFormat, timeFormat } from '../data/intlCache';
import { longDay } from '../ui/calendar';

export interface AlertSourceOption {
  id: string; label: string; source: Source; unit: string | null; kind: OutputKind;
  categories?: { key: string; label: string }[]; flow?: boolean;
  /* ERRORS M844: the dialog chooses the indicator (group, 'price' for the price fields), then its output (outLabel);
     pid: the pane an indicator is drawn in (null on the price chart) */
  group?: string; groupLabel?: string; outLabel?: string; pid?: string | null;
  /** EXEC-ALERT-LAYOUTS L1: the chart's indicator the option is an output of (its iid), so the alert follows its settings */
  iid?: string | null;
  /** UD548: a Flow price line's Deviation bands on the chart (an alert reads them as lines, and follows them) */
  bands?: Bands | null;
  /** where it stands in its pane, [k, b]: at k x itself + b; null: not drawn there, so no line of that pane is compared with it (ERRORS M2073) */
  height?: readonly [number, number] | null;
  /** a test against the STD band the value is drawn with (the alert follows that band, not the Reference line) */
  ownBand?: boolean;
  /** UD541 A: the date the alert keeps for a line that starts at the first candle in view (already in `source`), and the
      settings that move with the view (ERRORS M1026), which no alert follows */
  starts?: string | null; moves?: readonly string[];
}
/** A drawing an alert reads (its set: chart, flow or pane_<pid>); subjects: the options its condition can read (ERRORS M845:
    a pane's lines for a drawing on that pane), every value option when not given */
export interface AlertDrawingTarget { setId: string; drawingId: string; kind: string; name: string; now?: number | null; level?: number; subjects?: string[];
  /** RF36 (UD500 A): the layout the drawing is in (absent: the drawings kept without a layout); the alert keeps it */
  layoutId?: string;
  /** UD348 C: a long or short position's right edge in words ("Fri 26 Dec"): its alert reads the levels up to there */
  ends?: string }
export interface AlertDialogOpen {
  /** a coin (EXEC-COIN-ALERTS): the currency of its price and how the chart writes one (0.00001234); absent: rupiah, whole */
  currency?: string; price?: (v: number) => string; label?: string;
  ticker: string; timeframe: AlertTimeframe; sources: AlertSourceOption[];
  source?: string;                       // the option the condition opens on (the legend menu's indicator)
  /** UD548: the indicator the alert is opened from (its options' group): the lists are the price's and its own only; absent (the
      toolbar, Alt+A, the Alerts panel): every indicator's on the chart */
  scope?: string;
  drawing?: AlertDrawingTarget;          // the drawing the alert reads (the drawing's menu)
  /** the ticker's alerts: one made twice is asked about (A5-4-F14) */
  existing?: readonly Alert[];
  edit?: Alert; notify?: Partial<Notify>; onSaved?: (a: Alert) => void;
  priceNow?: number | null;              // the newest close: a price condition's value opens on it
  schedule?: Schedule;                   // the account's notification schedule, a new alert's own unless changed (UD343)
  /** L1: the layout the chart's indicators are in (null: none open); a condition's source names its indicator there */
  layoutId?: string | null;
  /** EXEC-ALERT-TELEGRAM: the account's Telegram as last read (null: not read, or no bot on this site) and where a newer reading goes */
  telegram?: TelegramState | null; onTelegram?: (s: TelegramState) => void;
}

/** RF36: a drawing condition's reference names the layout its drawing is in (apps/edge-bff/app/alerts.py checked_condition) */
export function withLayout(cond: Condition, layoutId?: string): Condition {
  if (!layoutId || cond.kind !== 'drawing') return cond;
  return { ...cond, drawing: { ...cond.drawing, layout_id: layoutId } } as Condition;
}

export const TIMEFRAMES: { v: AlertTimeframe; t: string }[] = [
  { v: '5m', t: '5 minutes' }, { v: '15m', t: '15 minutes' }, { v: '30m', t: '30 minutes' }, { v: '1h', t: '1 hour' }, { v: '4h', t: '4 hours' },
  { v: '1D', t: 'Daily' }, { v: '1W', t: 'Weekly' }, { v: '1M', t: 'Monthly' }];
// UD343 (ALERTS_MOCKUP box 6): each trigger with the line that says what it does
export const TRIGGERS: { v: Trigger; t: string; hint: string }[] = [
  { v: 'once', t: 'Once only', hint: 'Fires the first time the condition is met, then stops' },
  { v: 'bar', t: 'Once per bar', hint: 'At most once in each bar, also while the bar is still open' },
  { v: 'bar_close', t: 'Once per bar close', hint: 'Only when a bar closes with the condition met' },
  { v: 'minute', t: 'Once per minute', hint: 'Every minute while the condition stays met' }];
const EXPIRIES = [['open', 'Open-ended'], ['day', 'End of day'], ['week', '1 week'], ['month', '1 month'], ['date', 'Custom date']] as const;
// UD343 (ALERTS_MOCKUP box 8): the schedule's three choices
const SCHEDULES: PickOpt[] = [{ v: '24/7', t: '24/7', side: 'all day' }, { v: 'market_hours', t: 'Market hours', side: 'IDX sessions' },
  { v: 'custom', t: 'Custom…', side: 'days and hours' }];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WIB_END = dateFormat('en-GB', { timeZone: 'Asia/Jakarta', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const PLAY = '<svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M7 5v10l8-5z"/></svg>';
const SOUNDS = [['', 'Off'], ['chime', 'Chime'], ['bell', 'Bell'], ['pop', 'Pop']] as const;
const MAX_CONDITIONS = 5;
/** box 4: what each kind of output means, under its heading, and its icon */
const KIND_MEANS: Record<string, string> = { event: 'fire on the bar', state: 'last over bars', category: 'a change of state', value: '13 conditions' };
const KIND_ICON: Record<string, string> = { event: OP_ICONS.signal, state: OP_ICONS.state, category: OP_ICONS.category, value: OP_ICONS.crosses };

const esc = (t: string) => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' } as Record<string, string>)[c]);
const XICON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg>';
const CHEV = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 5l5 5-5 5"/></svg>';
/** the days of a custom schedule in a few words: a run of days as "Mon–Fri", else each ("Mon, Wed, Fri") */
const daysWords = (days: readonly number[]) => {
  const d = [...new Set(days)].sort((a, b) => a - b);
  if (!d.length) return 'No days';
  if (d.length > 2 && d.every((x, i) => i === 0 || x === d[i - 1] + 1)) return `${DAYS[d[0] - 1]}–${DAYS[d.at(-1)! - 1]}`;
  return d.map(x => DAYS[x - 1]).join(', ');
};
const PLUS = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M8 3v10M3 8h10"/></svg>';
const INFO = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="6"/><path d="M8 7.2V11M8 5v.1"/></svg>';
const DOWN = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8l4 4 4-4"/></svg>';
const BACK = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5l-5 5 5 5"/></svg>';
const WIB_DATE = dateFormat('en-CA', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' });
const WIB_HM = timeFormat('en-GB', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });     // ERRORS I-09: "02:15", no date

/** One condition row of the form (a line, a signal output, or the drawing's). */
interface CondState {
  src: string; op: string;
  target: string; value: number | '';                         // 'value' or a source id
  upper: string; upperValue: number | ''; lower: string; lowerValue: number | '';
  amount: number | ''; bars: number | '';
  gapUnit: GapUnit; gapN: number | '';                       // Above By / Below By: the amount's unit, the Std dev's bars
  gapOwn?: boolean;                                          // UD548: the person's own amount, unit or bars, never filled again
  way: 'appears' | 'starts' | 'holds' | 'changes'; hold: number | ''; from: string; to: string;
  drawing?: AlertDrawingTarget;
}

/** The expiry as edge-bff takes it (ISO, null open-ended): End of day is 23:59 WIB of today. */
export function expiryOf(choice: string, date: string, now = new Date()): string | null {
  const wib = new Date(now.getTime() + 7 * 3600_000).toISOString().slice(0, 10);
  if (choice === 'day') return `${wib}T23:59:00+07:00`;
  if (choice === 'week') return new Date(now.getTime() + 7 * 86400_000).toISOString();
  /* the same day of the next month in WIB, its last day where it has none (31 January gives 28 February; setUTCMonth ran on into
     March: check round agents_20261226-all-r1 B10-F4) */
  if (choice === 'month') { const d = new Date(now.getTime() + 7 * 3600_000), day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + 1);
    d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); return new Date(d.getTime() - 7 * 3600_000).toISOString() }
  if (choice === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(date)) return `${date}T23:59:00+07:00`;
  return null;
}

export function openAlertDialog(o: AlertDialogOpen): void {
  /* RF26: one at a time. With the page usable behind the floating dialog, a second one could be asked for while one holds
     changes (a click outside closes only an untouched one): the open one stays and takes the focus */
  const already = document.querySelector('.al-back .al-dlg') as HTMLElement | null;
  if (already) { (already.querySelector('select, input, button') as HTMLElement | null)?.focus(); return }
  const opener = document.activeElement as HTMLElement | null;
  const byId = new Map(o.sources.map(s => [s.id, s]));
  const price = o.sources.find(s => s.source.kind === 'price' && s.source.field === 'close') ?? o.sources[0];
  const groupOf = (s: AlertSourceOption) => s.group ?? s.id;
  /* UD548 (the user 2026-12-24, "Go, bangun sesuai gambar"): opened from an indicator, the dialog offers the price and that
     indicator; its Deviation bands, while they are drawn, are lines of it (ids "<line>#upper", "<line>#lower") */
  const offered = o.scope ? o.sources.filter(s => groupOf(s) === 'price' || groupOf(s) === o.scope) : o.sources;
  const bandById = new Map<string, { line: AlertSourceOption; side: BandSide; sd: number; bars: number }>(offered.flatMap(l => l.bands?.on && !l.pid ? (['upper', 'lower'] as BandSide[]).map(side => [`${l.id}#${side}`, { line: l, side, sd: l.bands!.sd, bars: l.bands!.bars }] as const) : []));
  const pairOf = (id: string, side: BandSide) => id.replace(/#(upper|lower)$/, `#${side}`);
  /** the output's word beside its indicator's name: none where it only repeats it ("SMA" of "SMA (20, close)") or is its only one */
  const outWord = (s: AlertSourceOption) => { const w = s.outLabel ?? s.label, g = s.groupLabel ?? '';
    return s.group !== 'price' && (repeats(w, g) || w === g || o.sources.filter(x => groupOf(x) === groupOf(s)).length === 1) ? '' : w };
  /** an option's name in an alert's: the indicator with its settings, its output only where that says more */
  const nameOf = (s: AlertSourceOption) => s.group && s.group !== 'price' && s.groupLabel && !outWord(s) ? s.groupLabel : s.label;
  /* a drawing's condition reads what its place offers (on a pane, that pane's lines: ERRORS M845) */
  const allowed = (c: { drawing?: AlertDrawingTarget }) => offered.filter(s => c.drawing ? s.kind === 'value' && (!c.drawing.subjects || c.drawing.subjects.includes(s.id)) : true);
  /* EXEC-ALERT-LINE-GAP (ALERT_LINE_GAP_MOCKUP box 1): the lines Above By and Below By measure from: a line drawn on the price
     scale of the price chart (an overlay, a Flow price line), the same rule as a drawing's subjects (alerts.ts subjectsOf) */
  const gapLines = offered.filter(s => s.kind === 'value' && s.source.kind !== 'price' && !s.pid && isPriceLevel(s.source, s.unit));
  const lead = o.source ? byId.get(o.source) : undefined, leadOn = o.scope && lead ? openingOn(lead) : null;
  /** UD548: the line of the indicator a price field (or the volume) is read against when the alert is opened from it */
  const scopedLine = (src: AlertSourceOption) => !o.scope || src.source.kind !== 'price' ? undefined
    : src.source.field === 'volume' ? offered.find(s => s.kind === 'value' && s.source.kind !== 'price' && !s.pid && s.unit === 'raw_volume')
    : leadOn?.field === 'close' ? lead : gapLines[0];
  const first = (leadOn && o.sources.find(s => s.source.kind === 'price' && s.source.field === leadOn.field)) || lead || (o.drawing?.subjects?.length ? byId.get(o.drawing.subjects[0]) : undefined) || price;
  const blank = (src: AlertSourceOption, drawing?: AlertDrawingTarget, line = drawing ? undefined : scopedLine(src)): CondState => ({
    src: src.id, op: drawing ? drawingOps(drawing.kind)[0]?.op ?? 'crosses' : src.kind === 'value' ? running(src.source) ? 'moving_up' : (line && openingOn(line)?.op) ?? 'crosses' : '',
    target: line?.id ?? 'value', value: src.source.kind === 'price' && src.source.field !== 'volume' && typeof o.priceNow === 'number' && Number.isFinite(o.priceNow) ? o.priceNow : '',
    upper: 'value', upperValue: '', lower: 'value', lowerValue: '', amount: '', bars: 5, gapUnit: 'pct', gapN: GAP_N.default, gapOwn: false,
    way: src.kind === 'state' ? 'starts' : src.kind === 'category' ? 'changes' : 'appears', hold: 3,
    from: '', to: src.categories?.[src.categories.length - 1]?.key ?? '', ...(drawing ? { drawing } : {}) });
  const conds: CondState[] = [blank(first, o.drawing)];
  /* a Flow alert reads the day's broker data (srcFlow: what it reads is a Flow series); a price against a Flow line reads the
     chart's bars on the live bar against the line as last published, and again when the day's broker data is in (lineFlow;
     EXEC-ALERT-LINE-GAP decisions 6 and 7). Both are daily and once or once per bar (the server's rule, app/alerts.py validate). */
  const srcFlow = () => conds.some(c => byId.get(c.src)?.flow);
  const lineFlow = () => conds.some(c => !c.drawing && !byId.get(c.src)?.flow && (() => {
    const op = c.op as LineOp, ids = CHANNEL_OPS.includes(op) ? [c.upper, c.lower] : MOVE_OPS.includes(op) ? [] : [c.target];
    return ids.some(id => (byId.get(id) ?? bandById.get(id)?.line)?.flow) })());
  const flowNow = () => srcFlow() || lineFlow();
  const called = o.label ?? codeText(o.ticker);              // a coin by the name of its chart (BTCUSDT), as its messages call it
  /** a drawn line's level as its pane's axis writes it: an amount of Rupiah short ("−Rp 73.3B"); the message keeps every digit */
  const drawnAt = (v: number, unit: string | null | undefined) => unit === 'Rp' ? rp(v) : words1(v, unit);
  const words1 = (v: number, unit: string | null | undefined) => unit === 'price' && o.price && Number.isFinite(v) ? o.price(v) : valueWords(v, unit);
  let tf: AlertTimeframe = o.edit?.timeframe ?? o.timeframe, trigger: Trigger = o.edit?.trigger ?? 'bar';
  // ERRORS I-04: an edited alert's expiry shows its own date (WIB) and is sent back as stored unless the date is changed
  const storedDate = o.edit?.expires_at ? WIB_DATE.format(new Date(o.edit.expires_at)) : '';
  let expiry = o.edit?.expires_at ? 'date' : 'open', expDate = storedDate;
  const expiresAt = () => o.edit?.expires_at && expiry === 'date' && expDate === storedDate ? o.edit.expires_at : expiryOf(expiry, expDate);
  let name = o.edit?.name ?? '', nameTouched = !!o.edit, message = o.edit?.message ?? '', messageTouched = !!o.edit;
  // the account's schedule is shown until the alert is given its own (only a change on the Notifications screen stores one)
  let tg: TelegramState | null = o.telegram ?? null;
  const notify: Notify = { toast: true, browser: true, email: false, sound: 'chime', ...o.notify, ...(o.edit?.notify ?? {}),
    telegram: o.edit ? o.edit.notify.telegram === true : telegramDefault(tg, o.notify?.telegram) };   // UD543: an alert made before keeps its own
  if (!o.edit?.notify?.schedule) delete notify.schedule;

  const back = document.createElement('div'); back.className = 'idlg-back al-back';
  back.innerHTML = `<div class="idlg al-dlg" role="dialog" aria-label="${o.edit ? 'Edit alert' : 'Create alert'}">
    <div class="idlg-head"><h2>${o.edit ? 'Edit alert on' : 'Create alert on'} <span class="al-symw al-onsym">${logoHtml(o.ticker, 'tk-sm')}<span class="al-sym">${esc(called)}</span></span></h2><button class="idlg-x" type="button" aria-label="Close">${XICON}</button></div>
    <div class="idlg-body al-body"></div>
    <div class="al-err" role="alert" hidden></div>
    <div class="idlg-foot"><span class="sp"></span><button class="idlg-btn" type="button" data-act="cancel">Cancel</button><button class="idlg-btn pri" type="button" data-act="ok">${o.edit ? 'Save' : 'Create'}</button></div></div>`;
  document.body.appendChild(back);
  /* EXEC-REFINE-17DEC RF26 (UD483 A): a floating window (ui/floatDialog.ts): moved by its title, the chart behind usable while
     it is open; a plain click outside closes it while nothing was changed (ERRORS I-11, as a click on its grey layer did) */
  const unfloat = floatDialog(back, { outside:() => { if (!dirty) close() } });
  const dlg = back.querySelector('.al-dlg') as HTMLElement;
  const body = back.querySelector('.al-body') as HTMLElement, err = back.querySelector('.al-err') as HTMLElement, ok = back.querySelector('[data-act="ok"]') as HTMLButtonElement;

  const optionOf = (s: Source) => o.sources.find(x => JSON.stringify(x.source) === JSON.stringify(s));
  const labelOf = (s: Source) => { const x = optionOf(s); return x ? nameOf(x) : fallback(s) };
  const fallback = (s: Source) => s.kind === 'price' ? s.field : s.kind === 'flow' ? s.metric : s.kind === 'contract' ? derivHooks.alerts?.name(s.indicator) ?? s.indicator : s.indicator;
  const targetOf = (id: string, v: number | ''): Target | undefined => { const b = bandById.get(id);
    return id === 'value' ? (v === '' ? undefined : { value: Number(v) }) : b ? { band: b.side, line: b.line.source, sd: b.sd, bars: b.bars } : byId.get(id)?.source };
  /** UD548: whether a row's Std dev amount and bars are its line's Deviation bands as drawn: the alert then follows them */
  const onBands = (c: CondState) => { const b = byId.get(c.target)?.bands;
    return GAP_OPS.includes(c.op as LineOp) && c.gapUnit === 'sd' && !!b?.on && bandsFit(b) && Number(c.amount) === b.sd && gapBars(c.gapN) === b.bars };
  /** UD548: the amount, its unit and its bars filled from the line's Deviation bands (2 Std dev over 20 bars unless changed there),
      until the person gives their own; a line without them (an SMA) opens empty, in percent */
  const fillGap = (c: CondState) => { if (c.gapOwn) return; const b = byId.get(c.target)?.bands;
    if (b) { c.amount = b.sd; c.gapUnit = 'sd'; c.gapN = gapBars(b.bars) } else { c.amount = ''; c.gapUnit = 'pct'; c.gapN = GAP_N.default } };
  /** UD548: a channel's bounds, while empty, are the upper and lower line of the indicator it is read against (Bollinger, Keltner,
      Donchian, a VWAP's bands), or a Flow line's Deviation bands while they are drawn */
  const fillChannel = (c: CondState) => {
    const src = byId.get(c.src);
    if (!src || c.upper !== 'value' || c.lower !== 'value' || c.upperValue !== '' || c.lowerValue !== '') return;
    const line = src.source.kind !== 'price' ? src : byId.get(c.target) ?? bandById.get(c.target)?.line;
    if (!line || line.source.kind === 'price') return;
    const p = channelPair(offered.filter(s => groupOf(s) === groupOf(line) && s.kind === 'value' && s.unit !== null && s.unit === src.unit));
    if (p && p.upper !== src && p.lower !== src) { c.upper = p.upper.id; c.lower = p.lower.id }
    else if (line.bands?.on && bandsFit(line.bands) && isPriceField(src.source)) { c.upper = `${line.id}#upper`; c.lower = `${line.id}#lower` }
  };
  /* check round r2 I-02 (ALERT_LINE_GAP_MOCKUP box 2: "Low Below By 3% SMA (20, close)"): a gap's line named as its list shows
     it, the indicator with its parameters, and its line only where the indicator has more than one on the price scale
     ("BB (20, 2) Upper"); not the option's "SMA (20, close) · SMA" */
  const gapLabel = (s: Source) => gapLineLabel(gapLines, s) ?? labelOf(s);
  /** the grammar condition of a row (null with what is missing) */
  function conditionOf(c: CondState, k: number): { cond?: Condition; name?: string; missing?: string } {
    const src = byId.get(c.src);
    if (!src) return { missing: `condition ${k + 1}: choose what it reads` };
    if (c.drawing) return { cond: withLayout(drawingCondition(src.source, c.op, c.drawing.setId, c.drawing.drawingId, c.drawing.level, src.height) as Condition, c.drawing.layoutId),
      name: `${src.label} ${drawingOps(c.drawing.kind).find(x => x.op === c.op)?.label ?? c.op} ${c.drawing.name}${c.drawing.level !== undefined ? ` ${c.drawing.level}` : ''}` };   // ERRORS I-12: the fib level read
    if (src.kind === 'event' || src.kind === 'state' || src.kind === 'category') {
      if (c.way === 'changes') {
        if (!c.to) return { missing: `condition ${k + 1}: choose the category it changes to` };
        const keys = (src.categories ?? []).map(x => x.key), to = src.categories?.find(x => x.key === c.to)?.label ?? c.to;
        return { cond: signalCondition({ source: src.source, way: 'changes', from: c.from || null, to: c.to, keys }) as Condition,
          name: `${src.label} changes ${c.from ? `from ${src.categories?.find(x => x.key === c.from)?.label ?? c.from} ` : ''}to ${to}` };
      }
      if (c.way === 'holds') return { cond: signalCondition({ source: src.source, way: 'holds', bars: Number(c.hold) || 1 }) as Condition, name: `${src.label} holds for ${c.hold} bars` };
      return { cond: signalCondition({ source: src.source, way: c.way }) as Condition, name: `${src.label} ${c.way === 'starts' ? 'starts' : 'appears'}` };
    }
    if ([c.value, c.upperValue, c.lowerValue, c.amount].some(v => Number.isNaN(v))) return { missing: `condition ${k + 1}: write the number as 97500 or 97,500.5` };
    const op = c.op as LineOp, choice = { source: src.source, op, target: targetOf(c.target, c.value), upper: targetOf(c.upper, c.upperValue),
      lower: targetOf(c.lower, c.lowerValue), amount: Number(c.amount), bars: Number(c.bars), gapUnit: c.gapUnit, gapN: gapBars(c.gapN) };
    // a price is never at 0 or below it: such an alert would never fire (A5-4-F13)
    if (!GAP_OPS.includes(op) && !MOVE_OPS.includes(op) && (src.source.kind === 'price' || isPriceLevel(src.source, src.unit)) && [choice.target, choice.upper, choice.lower].some(t => t && 'value' in t && !(t.value > 0)))
      return { missing: `condition ${k + 1}: ${src.source.kind === 'price' && src.source.field === 'volume' ? 'a volume' : 'a price'} is above 0` };
    if (GAP_OPS.includes(op)) {
      if (!gapLines.some(l => l.id === c.target)) return { missing: `condition ${k + 1}: choose the line it is measured from` };
      // UD545: 0 on either side is every bar, so Above or Below By takes an amount above 0
      if (c.amount === '' || !(op === 'either_by' ? Number(c.amount) > 0 : Number(c.amount) >= 0)) return { missing: `condition ${k + 1}: give how far above or below the line${op === 'either_by' && c.amount !== '' ? ', more than 0' : ''}` };
      return { cond: lineCondition(choice) as Condition, name: lineName(choice, gapLabel) };
    }
    if (CHANNEL_OPS.includes(op) && (!choice.upper || !choice.lower)) return { missing: `condition ${k + 1}: give the channel's upper and lower bound` };
    if (MOVE_OPS.includes(op) && (c.amount === '' || !(Number(c.bars) >= 1))) return { missing: `condition ${k + 1}: give the amount and the number of bars` };
    if (!CHANNEL_OPS.includes(op) && !MOVE_OPS.includes(op) && !choice.target) return { missing: `condition ${k + 1}: give the value or the line it is compared with` };
    return { cond: lineCondition(choice) as Condition, name: lineName(choice, labelOf) };
  }
  const autoName = () => conds.map((c, k) => conditionOf(c, k).name).filter(Boolean).join(' AND ');
  /** ERRORS I2-03: a name is at most 120 characters: a longer one ends at a word with "…" (not cut in a word on send) */
  const shorten = (t: string) => t.length <= 120 ? t : t.slice(0, 119).replace(/\s+\S*$/, '') + '…';

  const sel = (opts: { v: string; t: string; off?: string | null }[], value: string, label: string, onChange: (v: string) => void, cls = '') => {
    const s = document.createElement('select'); s.className = `idlg-in ${cls}`.trim(); s.setAttribute('aria-label', label);
    for (const x of opts) { const op = new Option(x.t, x.v, false, x.v === value); if (x.off) { op.disabled = true; op.title = x.off } s.add(op) }
    s.onchange = () => onChange(s.value); return s;
  };
  const notes = new WeakMap<HTMLElement, HTMLElement>();
  const num = (v: number | '', label: string, onChange: (v: number | '') => void, cls = 'sm', priced = false) => {
    /* ERRORS M1776: a field of its own reading (shared readNumber): the browser's number field turned 97.500 and 97,500 into other numbers
       without a word. What was read is said under it where it was not written the pages' way, or lies far from the price now */
    const i = document.createElement('input'), note = document.createElement('div'); i.type = 'text'; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.className = `idlg-in ${cls}`; i.setAttribute('aria-label', label); i.placeholder = 'value';
    i.value = v === '' || Number.isNaN(v) ? '' : numberFormat('en-US', { useGrouping: false, maximumSignificantDigits: 15 }).format(v);
    note.className = 'al-note al-read'; note.hidden = true; note.innerHTML = `${INFO}<span></span>`; notes.set(i, note);
    const near = priced && typeof o.priceNow === 'number' && o.priceNow > 0 ? o.priceNow : null;
    const show = (odd: boolean, x: number | null) => { const off = near && x ? (x / near - 1) * 100 : 0, far = !!near && x !== null && Math.abs(off) > 50;
      note.hidden = !(x !== null && (Number.isNaN(x) || odd || far)); if (note.hidden) return;
      (note.lastChild as HTMLElement).textContent = Number.isNaN(x) ? 'Not a number. Write it as 97500 or 97,500.5.' : `Read as ${levelWords(x!)}${far ? `: ${numberFormat('en-US', { maximumFractionDigits: Math.abs(off) < 1000 ? 1 : 0 }).format(Math.abs(off))}% ${off > 0 ? 'above' : 'below'} the price now` : ''}.` };
    i.oninput = () => { const r = readNumber(i.value, near); i.setAttribute('aria-invalid', String(Number.isNaN(r.v))); show(r.odd, r.v); onChange(r.v ?? ''); refreshName() }; return i;
  };
  /* ERRORS I-07: a number of bars is whole: the field takes whole numbers from 1, and the name says the number sent */
  const bars = (v: number | '', label: string, onChange: (v: number | '') => void) => {
    const i = num(v, label, onChange); notes.delete(i); i.type = 'number'; i.step = '1'; i.min = '1'; i.inputMode = 'numeric'; i.placeholder = 'bars';
    i.oninput = () => { onChange(i.value === '' ? '' : Math.max(1, Math.round(Number(i.value)))); refreshName() };
    i.onblur = () => { if (i.value !== '') i.value = String(Math.max(1, Math.round(Number(i.value)))) };
    return i;
  };
  const row = (label: string, ...ctl: HTMLElement[]) => { const l = document.createElement('div'); l.className = 'idlg-row al-row'; const s = document.createElement('span'); s.textContent = label; const c = document.createElement('span'); c.className = 'idlg-ctl'; c.append(...ctl); l.append(s, c); return l };
  /* ERRORS M911, I2-09 (the user's screenshot of 2026-12-18; ALERTS_MOCKUP boxes 2-5): the dialog is the mockup's grid, a
     label column of 88 px and each control the whole width of the other; every condition sits in the one "Condition" stack,
     an AND line between them; a field says what it reads and, in grey at its right, which output; a fixed box (grey, no
     border) is what the drawing or the chart decided. */
  const fixedBox = (t: string, side = '') => { const f = document.createElement('div'); f.className = 'al-sel al-fixedbox';
    f.innerHTML = '<span class="al-v"></span><span class="al-k"></span>'; (f.firstChild as HTMLElement).textContent = t; (f.lastChild as HTMLElement).textContent = side; return f };
  const pair = (cls: string, ...els: HTMLElement[]) => { const d = document.createElement('div'); d.className = `al-pair ${cls}`; d.append(...els); return d };
  const unitOf = (el: HTMLElement, unit: string) => { const d = document.createElement('div'); d.className = 'al-unitbox'; d.append(el, Object.assign(document.createElement('span'), { textContent: unit })); return d };
  /* UD548 (the user 2026-12-24: names cut in the box and its list, the output's word said twice): a line in the dialog's lists.
     Under its indicator's name (the heading) stand its outputs, and a Flow line's Deviation bands while they are drawn; in
     the box, the indicator's name with its settings (on a second line where they do not fit, alertPick.ts fitNames) and the
     output's word in grey where it says more than the name. */
  const plusMinus = (side: BandSide, b: { sd: number; bars: number }) => `${side === 'upper' ? '+' : '\u2212'}${numberFormat('en-US', { maximumFractionDigits: 6 }).format(b.sd)} std dev, ${b.bars} sessions`;
  const lineOpts = (lines: readonly AlertSourceOption[], bands: readonly BandSide[] = [], pre?: string): PickOpt[] => {
    const out: PickOpt[] = [];
    for (const g of new Set(lines.map(groupOf))) {
      const own = lines.filter(s => groupOf(s) === g), title = own[0].groupLabel ?? own[0].label;
      out.push({ v: `#${g}`, t: title, head: true, plain: true });
      for (const s of own) {
        const t = splitTitle(title), banded = bands.map(side => [`${s.id}#${side}`, side] as const).filter(([id]) => bandById.has(id));
        const box = g === 'price' ? { label: s.outLabel ?? s.label } : { label: t.name, settings: t.settings };
        out.push({ v: s.id, t: s.outLabel ?? s.label, ...(pre ? { pre } : {}), ...box, sub: g === 'price' ? '' : outWord(s), ...(banded.length ? { note: '(the line)' } : {}) });
        for (const [id, side] of banded) { const b = bandById.get(id)!, name = side === 'upper' ? 'Upper band' : 'Lower band';
          out.push({ v: id, t: name, ...(pre ? { pre } : {}), ...box, sub: name, side: plusMinus(side, b), off: bandsFit(b) ? null : bandsOff(b) }) }
      }
    }
    return out;
  };
  /** a bound: a number, or a line of the chart with the same scale (ERRORS I-10: not the condition's own line); opened from an
      indicator, a price is compared with that indicator's lines only (UD548) */
  const sideCtl = (id: string, v: number | '', label: string, setId: (x: string) => void, setV: (x: number | '') => void, src: AlertSourceOption, bands: readonly BandSide[], pre?: string) => {
    const lines = offered.filter(s => s.kind === 'value' && s.id !== src.id && s.unit !== null && s.unit === src.unit
      && !(o.scope && src.source.kind === 'price' && s.source.kind === 'price'));
    // a bound says Upper or Lower before its line: not again after it ("Upper Buy VWAP · Rolling band", "Upper BB (20, close, SMA, 2)")
    const once = (x: PickOpt) => !pre || !x.sub?.startsWith(pre) ? x : { ...x, sub: x.sub.slice(pre.length).trim() };
    const which = pick([{ v: 'value', t: 'Value', ...(pre ? { pre } : {}) }, ...lineOpts(lines, isPriceField(src.source) ? bands : [], pre).map(once)],
      id, label, x => { setId(x); paint() }, 'al-sel');
    return id === 'value' ? pair('al-pn', which, num(v, `${label} value`, setV, 'al-num', src.source.kind === 'price' ? src.source.field !== 'volume' : isPriceLevel(src.source, src.unit))) : which;
  };

  /** UD548: Crossing against a line a price crosses one way only (Donchian's Upper: up, Lower: down) turns that way; and from one
      such line to the other (`was`), Crossing Up turns to Crossing Down */
  const turn = (c: CondState, was?: Source) => { const src = byId.get(c.src), now = byId.get(c.target)?.source, k = crossesOneWay(now);
    if (k && c.op === crossesOneWay(was)) { c.op = k; return }
    const t = c.op === 'crosses' && src ? targetOf(c.target, c.value) : undefined;
    if (src && crossOff(src.source, t)) c.op = crossesOneWay(src.source.kind === 'price' ? t as Source : src.source) ?? c.op };
  /** UD541 A (the user 2026-12-24: "4A"; picture "Kunci tanggal awalnya"): the dates kept for the lines this condition reads
      that start at the first candle in view, whichever side they are on */
  const startsOf = (c: CondState) => {
    const op = c.op as LineOp, line = byId.get(c.src)?.kind === 'value' && !c.drawing;
    const ids = [c.src, ...(!line || MOVE_OPS.includes(op) ? [] : CHANNEL_OPS.includes(op) ? [c.upper, c.lower] : [c.target])];
    return [...new Set(ids.map(id => (byId.get(id) ?? bandById.get(id)?.line)?.starts).filter((d): d is string => !!d))].sort();
  };
  /* check round r2 I-01: a control's focus key names its condition, so the focus comes back to the control of the condition
     it was in (the labels Operator, Unit, Line repeat in every condition) */
  function condParts(c: CondState, k: number): HTMLElement[] {
    const parts = condPartsOf(c, k), starts = startsOf(c);
    if (starts.length) { const n = document.createElement('div'); n.className = 'al-note al-starts'; n.innerHTML = `${CALENDAR}<span>Line starts <b></b><br>fixed for this alert</span>`;
      (n.querySelector('b') as HTMLElement).textContent = starts.map(longDay).join(', '); parts.push(n) }
    for (const p of [...parts]) for (const i of [p, ...p.querySelectorAll<HTMLElement>('input')]) { const n = notes.get(i); if (n) parts.splice(parts.indexOf(p) + 1, 0, n) }
    for (const p of parts) for (const el of [p, ...p.querySelectorAll<HTMLElement>('[data-fk]')]) if (el.dataset.fk) el.dataset.fk = `c${k}:${el.dataset.fk}`;
    return parts;
  }
  function condPartsOf(c: CondState, k: number): HTMLElement[] {
    const out: HTMLElement[] = [], src = byId.get(c.src) ?? price;
    if (k > 0) {
      const and = document.createElement('div'); and.className = 'al-andline'; and.innerHTML = '<span>AND</span>';
      const x = document.createElement('button'); x.type = 'button'; x.className = 'al-andx'; x.setAttribute('aria-label', `Remove condition ${k + 1}`); x.innerHTML = XICON;
      x.onclick = () => { conds.splice(k, 1); paint() }; and.appendChild(x); out.push(and);
    }
    /* what it reads (ERRORS M844, boxes 2-4): one field "Price · Close" (the indicator, its line in grey) when the indicator
       has lines only; the indicator and its output in two fields when it has signals, states or categories (box 4) */
    const choices = allowed(c), groups = [...new Map(choices.map(s => [groupOf(s), s.groupLabel ?? s.label])).entries()];
    const outs = choices.filter(s => groupOf(s) === groupOf(src)), lineOnly = outs.every(s => s.kind === 'value');
    const what = `Condition ${k + 1}: what it reads`;
    if (c.drawing && c.drawing.setId !== 'chart') {
      // box 5: a line on a pane reads that pane, fixed; its series in a field
      out.push(fixedBox(src.groupLabel ?? src.label, 'this pane'));
      out.push(pick(outs.map(s => ({ v: s.id, t: s.outLabel ?? s.label, label: s.outLabel ?? s.label, pre: 'Series' })), c.src, `${what}: series`,
        v => { Object.assign(c, blank(byId.get(v)!, c.drawing)); paint() }, 'al-sel'));
    } else if (lineOnly) {
      const opts: PickOpt[] = [];
      for (const [g, gl] of groups) {
        const os = choices.filter(s => groupOf(s) === g);
        const t = splitTitle(gl);
        if (groups.length > 1) opts.push({ v: `#${g}`, t: gl, head: true, plain: true });
        for (const s of os) opts.push({ v: s.id, t: s.outLabel ?? s.label, label: t.name, settings: t.settings, sub: outWord(s) });
      }
      out.push(pick(opts, c.src, what, v => { Object.assign(c, blank(byId.get(v)!, c.drawing)); paint() }, 'al-sel al-src'));
    } else {
      const grp = pick(groups.map(([v, t]) => ({ v, t, label: splitTitle(t).name, settings: splitTitle(t).settings })), groupOf(src), what, v => {
        const top = preferred(choices.filter(s => groupOf(s) === v)); if (top) { Object.assign(c, blank(top, c.drawing)); paint() } }, 'al-sel');
      /* box 4 (ERRORS I2-12): the outputs under their kind's heading with what it means, each with its kind's icon */
      const kinds = OUTPUT_GROUPS.filter(([kd]) => outs.some(s => s.kind === kd)), outOpts: PickOpt[] = [];
      for (const [kd, label] of kinds) {
        if (kinds.length > 1) outOpts.push({ v: `#${label}`, t: `${label} · ${KIND_MEANS[kd]}`, head: true });
        for (const s of outs.filter(x => x.kind === kd)) outOpts.push({ v: s.id, t: s.outLabel ?? s.label, icon: KIND_ICON[kd] });
      }
      out.push(pair('al-pr', grp, pick(outOpts, c.src, `Condition ${k + 1}: which output`, v => { Object.assign(c, blank(byId.get(v)!, c.drawing)); paint() }, 'al-sel')));
    }
    if (c.drawing) {
      out.push(pick(drawingOps(c.drawing.kind).map(x => ({ v: x.op, t: x.label, icon: OP_ICONS[x.op] })), c.op, 'Operator', v => { c.op = v; paint() }, 'al-sel al-op'));
      // ERRORS M843: the drawing's level now in the unit of the place it is drawn on (a price on the chart, the pane's unit)
      const unit = c.drawing.setId === 'chart' ? 'price' : src.unit, name = c.drawing.name.charAt(0).toUpperCase() + c.drawing.name.slice(1);
      out.push(fixedBox(`${name}${c.drawing.level !== undefined ? ` ${c.drawing.level}` : ''}`, typeof c.drawing.now === 'number' && Number.isFinite(c.drawing.now) ? `${c.drawing.setId === 'chart' ? 'now ' : ''}${drawnAt(asFigure(c.drawing.now, src.height), unit)}` : ''));
      // UD348 C (the user 2026-12-18): a position's alert stops at the box's right edge, and the dialog says so
      if (c.drawing.ends) { const n = document.createElement('div'); n.className = 'al-note'; n.innerHTML = `${INFO}<span></span>`;
        (n.lastChild as HTMLElement).textContent = `Read up to the box's right edge, ${c.drawing.ends}; after it the alert stops. Move the edge to read longer.`; out.push(n) }
      return out;
    }
    if (src.kind === 'event') { out.push(fixedBox('Appears', '')); (out[out.length - 1] as HTMLElement).insertAdjacentHTML('afterbegin', OP_ICONS.signal); return out }
    if (src.kind === 'state') {
      // ERRORS I2-12: the ways of a state in the dialog's own list
      const ways = pick([{ v: 'starts', t: 'Starts', hint: 'The bar it turns on', icon: OP_ICONS.state }, { v: 'holds', t: 'Holds for', hint: 'On for this many bars in a row', icon: OP_ICONS.state }], c.way, 'State', v => { c.way = v as CondState['way']; paint() }, 'al-sel');
      out.push(c.way === 'holds' ? pair('al-pn', ways, unitOf(bars(c.hold, 'bars', v => { c.hold = v }), 'bars')) : ways);
      return out;
    }
    if (src.kind === 'category') {
      const cats = src.categories ?? [];
      // box 4: "From Any" and "To Bright green", the word in grey before the choice
      out.push(pair('al-eq', pick([{ v: '', t: 'Any', pre: 'From' }, ...cats.map(x => ({ v: x.key, t: x.label, pre: 'From' }))], c.from, 'From', v => { c.from = v; paint() }, 'al-sel'),
        pick(cats.map(x => ({ v: x.key, t: x.label, pre: 'To' })), c.to, 'To', v => { c.to = v; paint() }, 'al-sel')));
      return out;
    }
    // a line: the thirteen in three groups (UD343, box 3: each with its icon under its group's name), the percent moves off
    // where the unit can be below 0, with the reason beside them
    const ops = lineOps(src.source, src.unit, gapLines.length > 0 || (o.scope ? `${splitTitle(lead?.groupLabel ?? '').name || 'This indicator'} is not a line on the price chart to measure the price from.` : false)), opts: PickOpt[] = [];
    // UD548: Crossing either way is off against a line that holds the bar's own high or low (the worker refuses it), with why
    const oneWay = GAP_OPS.includes(c.op as LineOp) || CHANNEL_OPS.includes(c.op as LineOp) ? null : crossOff(src.source, targetOf(c.target, c.value));
    for (const g of LINE_GROUPS) { if (g !== LINE_GROUPS[0]) opts.push({ v: `#${g.label}`, t: g.label, head: true }); for (const x of g.ops) { const m = ops.find(y => y.op === x.op)!; opts.push({ v: x.op, t: x.label, icon: OP_ICONS[x.op], off: m.off ?? (x.op === 'crosses' ? oneWay : null) }) } }
    // ALERT_LINE_GAP_MOCKUP box 1: where Above By, Below By and Above or Below By are off, the line under them says why
    const gapOff = ops.find(y => GAP_OPS.includes(y.op))?.off;
    if (gapOff) opts.splice(opts.findIndex(x => x.v === GAP_OPS[GAP_OPS.length - 1]) + 1, 0, { v: '#gapwhy', t: gapOff, foot: true });
    out.push(pick(opts, c.op, 'Operator', v => {
      c.op = v;
      // Above By / Below By measure from a line: the one chosen when it is one, else the first on the price chart
      if (GAP_OPS.includes(v as LineOp)) { if (!gapLines.some(l => l.id === c.target)) c.target = bandById.get(c.target)?.line.id ?? gapLines[0]?.id ?? 'value'; fillGap(c) }
      if (CHANNEL_OPS.includes(v as LineOp)) fillChannel(c);
      turn(c);
      paint() }, 'al-sel al-op'));
    const op = c.op as LineOp;
    if (GAP_OPS.includes(op)) {
      /* ALERT_LINE_GAP_MOCKUP boxes 1-2: the line (its name, in grey its line), then the amount and its unit, then for Std dev the
         bars it is measured over (20 unless changed, 5 to 250); UD548: filled from the line's Deviation bands, with a note
         while they are the bands' */
      out.push(pick(lineOpts(gapLines), c.target, 'Line', x => { c.target = x; fillGap(c); paint() }, 'al-sel al-line'));
      const b = byId.get(c.target)?.bands, note = document.createElement('div'); note.className = 'al-note al-bandnote'; note.innerHTML = `${INFO}<span></span>`;
      const own = () => { c.gapOwn = true; note.hidden = !onBands(c) };
      if (b?.on) (note.lastChild as HTMLElement).textContent = bandsFit(b) ? "Taken from this indicator's Deviation bands. Change the bands there and the alert follows." : bandsOff(b);
      const amount = num(c.amount, 'Amount above or below the line', v => { c.amount = v; own() }, 'al-num');
      amount.placeholder = 'amount';
      out.push(pair('al-pn', amount, pick(GAP_UNITS.map(u => ({ v: u.v, t: u.t, side: u.v === 'price' && o.currency ? o.currency : u.side })), c.gapUnit, 'Unit',
        v => { c.gapUnit = v as GapUnit; c.gapOwn = true; paint() }, 'al-sel al-gapunit')));
      if (c.gapUnit === 'sd') {
        const n = bars(c.gapN, 'Bars the spread is measured over', v => { c.gapN = v; own() });
        n.min = String(GAP_N.min); n.max = String(GAP_N.max); n.placeholder = String(GAP_N.default); n.dataset.fk = 'gap-bars';
        n.onblur = () => { if (n.value !== '') { const b = gapBars(n.value); n.value = String(b); c.gapN = b; own(); refreshName() } };
        const over = document.createElement('div'); over.className = 'al-unitbox al-over';
        over.append(Object.assign(document.createElement('span'), { textContent: 'over' }), n, Object.assign(document.createElement('span'), { textContent: 'bars' }));
        out.push(pair('al-pn', over, document.createElement('div')));
      }
      if (b?.on) { note.hidden = bandsFit(b) ? !onBands(c) : !!c.gapOwn; out.push(note) }
      return out;
    }
    /* EXEC-REFINE-23DEC D14 (the user 2026-12-23: "tulisan terpotong"; KNOWN SLOP KS-01): the two bounds one under the other,
       each named (four fields on one row left "Value" 6 px: "V") */
    /* UD548: a band is a bound together with its line's other band (one test of the price's distance from the line, in its
       spreads), so one brings the other, and leaving one leaves both */
    const bound = (side: BandSide, x: string) => { const other = side === 'upper' ? 'lower' : 'upper'; c[side] = x;
      if (bandById.has(x)) c[other] = pairOf(x, other); else if (bandById.has(c[other])) { c[other] = 'value'; c[`${other}Value`] = '' } };
    if (CHANNEL_OPS.includes(op)) out.push(sideCtl(c.upper, c.upperValue, 'Upper bound', x => bound('upper', x), x => { c.upperValue = x }, src, ['upper'], 'Upper'),
      sideCtl(c.lower, c.lowerValue, 'Lower bound', x => bound('lower', x), x => { c.lowerValue = x }, src, ['lower'], 'Lower'));
    else if (MOVE_OPS.includes(op)) out.push(pair('al-pn', unitOf(num(c.amount, 'amount', v => { c.amount = v }, 'al-num'), op.endsWith('pct') ? '%' : 'points'),
      unitOf(bars(c.bars, 'bars', v => { c.bars = v }), 'bars')));
    else out.push(sideCtl(c.target, c.value, 'Compared with', x => { const was = byId.get(c.target)?.source; c.target = x; turn(c, was) }, x => { c.value = x }, src, ['upper', 'lower']));
    return out;
  }

  const nameIn = document.createElement('input'); nameIn.className = 'idlg-in al-wide'; nameIn.maxLength = 120; nameIn.setAttribute('aria-label', 'Alert name');
  nameIn.oninput = () => { name = nameIn.value; nameTouched = true };
  /* ERRORS M850 (the user 2026-12-17: "di alert box masih ada tulisan {{}}?"; ALERTS_MOCKUP boxes 2 and 7): the message is
     shown in words, each placeholder filled with an example of this alert (its ticker, interval, the close now, the line's
     value, the time); "Edit message" opens its editor, where each placeholder is a chip named by its placeholder ("ticker", box 7). What is stored and
     sent stays the template the server fills when the alert fires (app/alerts.py message_of). */
  let view: 'main' | 'message' | 'notify' | 'link' = 'main';
  const examples = (): Partial<Record<Placeholder, string>> => {
    const c = conds[0], src = c && byId.get(c.src), close = typeof o.priceNow === 'number' && Number.isFinite(o.priceNow) ? words1(o.priceNow, 'price') : undefined;
    const target = c?.drawing && typeof c.drawing.now === 'number' ? words1(asFigure(c.drawing.now, src?.height), c.drawing.setId === 'chart' ? 'price' : src?.unit)
      : c && c.target === 'value' && c.value !== '' ? words1(Number(c.value), src?.unit) : undefined;
    // a distance from a line or its bands is read in its own unit, not as the close: the word, no example (UD548)
    const gap = !!c && (GAP_OPS.includes(c.op as LineOp) || bandById.has(CHANNEL_OPS.includes(c.op as LineOp) ? c.upper : c.target));
    return { ticker: called, interval: tf, close, value: !gap && src?.source.kind === 'price' && src.source.field === 'close' ? close : undefined, target: gap ? undefined : target,
      time: WIB_HM.format(new Date()), name: name || autoName() || 'Alert' };
  };
  const wordsNow = () => message.trim() ? messageWords(message, examples()) : `${called}, ${tf} ${name || autoName()}`;
  const msgBtn = document.createElement('button'); msgBtn.type = 'button'; msgBtn.className = 'al-msgbtn al-setv'; msgBtn.dataset.fk = 'message';
  msgBtn.innerHTML = `<span class="al-msgtxt"></span>${CHEV}`; msgBtn.onclick = () => { nameBefore = [name, nameTouched]; view = 'message'; paint() };
  const showMessage = () => { const w = wordsNow(); (msgBtn.firstChild as HTMLElement).textContent = w; msgBtn.title = w; msgBtn.setAttribute('aria-label', `Edit message: ${w}`) };
  function refreshName() {
    if (!nameTouched) { name = shorten(autoName()); nameIn.value = name }
    if (!messageTouched) message = defaultMessage(name || 'alert');
    showMessage();
  }
  const head = back.querySelector('.idlg-head h2') as HTMLElement, headHTML = head.innerHTML, cancelBtn = back.querySelector('[data-act="cancel"]') as HTMLButtonElement;
  /** a placeholder in the editor: a chip named in words, kept whole (not editable letter by letter) */
  const chip = (p: Placeholder) => { const e = document.createElement('span'); e.className = 'al-ph'; e.contentEditable = 'false'; e.dataset.p = p; e.textContent = p; return e };   // box 7: the chip names the placeholder ("ticker", "close")
  const fill = (into: DocumentFragment | HTMLElement, parts: readonly MessagePart[]) => { for (const x of parts) into.append('p' in x ? chip(x.p) : document.createTextNode(x.text)) };
  /** the editor's parts: its text, its chips, a line break for each line the browser made */
  const partsOf = (n: Node, out: MessagePart[] = []): MessagePart[] => {
    for (const k of n.childNodes) {
      if (k.nodeType === 3) out.push({ text: (k.textContent ?? '').replace(/\u00a0/g, ' ') });
      else if (k instanceof HTMLElement && k.dataset.p) out.push({ p: k.dataset.p as Placeholder });
      else if (k.nodeName === 'BR') out.push({ text: '\n' });
      else { if (k.nodeName === 'DIV' && out.length) out.push({ text: '\n' }); partsOf(k, out) }
    }
    return out;
  };
  let editor: HTMLElement | null = null;
  let nameBefore: [string, boolean] | null = null;
  function closeMessage(apply: boolean) {
    if (!apply && nameBefore) { [name, nameTouched] = nameBefore }
    nameBefore = null;
    if (apply && editor) {
      const t = messageOf(partsOf(editor)).replace(/\n+$/, '');
      if (t.length > 1000) { err.textContent = `The message is at most 1,000 characters; this one has ${numberFormat('en-US').format(t.length)}.`; err.hidden = false; return }
      message = t; messageTouched = true;
    }
    err.hidden = true; view = 'main'; editor = null; paint(); msgBtn.focus();
  }
  function paintMessage() {
    subHead('Edit message', () => closeMessage(false), 'Back to the alert');
    ok.textContent = 'Apply'; body.innerHTML = '';
    const ed = editor = document.createElement('div'); ed.className = 'idlg-in al-msged'; ed.contentEditable = 'true';
    ed.setAttribute('role', 'textbox'); ed.setAttribute('aria-multiline', 'true'); ed.setAttribute('aria-label', 'Message');
    fill(ed, messageParts(message));
    let at: Range | null = null;
    const keep = () => { const sl = getSelection(); if (sl && sl.rangeCount && ed.contains(sl.anchorNode)) at = sl.getRangeAt(0).cloneRange() };
    ['keyup', 'mouseup', 'input', 'focus'].forEach(t => ed.addEventListener(t, keep));
    const put = (parts: readonly MessagePart[]) => {
      const f = document.createDocumentFragment(); fill(f, parts); const last = f.lastChild;
      const r = at && ed.contains(at.startContainer) ? at : (() => { const q = document.createRange(); q.selectNodeContents(ed); q.collapse(false); return q })();
      r.deleteContents(); r.insertNode(f);
      if (last) { const q = document.createRange(); q.setStartAfter(last); q.collapse(true); const sl = getSelection(); sl?.removeAllRanges(); sl?.addRange(q); at = q.cloneRange() }
    };
    // a pasted text keeps its words; a placeholder it carries becomes its chip
    ed.addEventListener('paste', e => { e.preventDefault(); keep(); put(messageParts(e.clipboardData?.getData('text/plain') ?? '')) });
    const nameLab = Object.assign(document.createElement('div'), { className: 'al-lab', textContent: 'Alert name' });
    const lab = Object.assign(document.createElement('div'), { className: 'al-lab', textContent: 'Message' });
    const add = Object.assign(document.createElement('button'), { type: 'button', className: 'idlg-btn al-add', textContent: 'Add placeholder' });
    add.setAttribute('aria-expanded', 'false');
    const list = document.createElement('div'); list.className = 'al-phlist'; list.hidden = true; list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Placeholders');
    const ex = examples();
    for (const p of PLACEHOLDERS) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'al-phopt'; b.setAttribute('role', 'option');
      b.innerHTML = '<span></span><span class="al-phx"></span>'; (b.firstChild as HTMLElement).textContent = PLACEHOLDER_WORDS[p]; (b.lastChild as HTMLElement).textContent = ex[p] ?? '';
      b.onmousedown = e => e.preventDefault();                                  // the editor keeps its caret
      b.onclick = () => { put([{ p }]); list.hidden = true; add.setAttribute('aria-expanded', 'false'); ed.focus() };
      list.appendChild(b);
    }
    add.onmousedown = e => e.preventDefault();
    add.onclick = () => { list.hidden = !list.hidden; add.setAttribute('aria-expanded', String(!list.hidden)) };
    const addw = document.createElement('div'); addw.className = 'al-addph'; addw.append(add, list);   // box 7: the list opens under its button
    lab.classList.add('al-lab2');
    nameIn.value = name; body.append(nameLab, nameIn, lab, ed, addw);
    setTimeout(() => { ed.focus(); const q = document.createRange(); q.selectNodeContents(ed); q.collapse(false); const sl = getSelection(); sl?.removeAllRanges(); sl?.addRange(q); keep() }, 0);
  }

  /* UD343 (ALERTS_MOCKUP box 8): the Notifications screen: each channel with what it does, the sound with a try of it, and
     the alert's own schedule (the account's is the default, app/alerts.py in_schedule); Apply keeps it, Cancel or Esc goes back */
  let draft: Notify | null = null;
  const words = (t: AlertTimeframe) => TIMEFRAMES.find(x => x.v === t)?.t ?? t;
  // an alert whose Telegram is on while no chat is linked sends nothing there: not named
  const notifyWords = (n: Notify) => channelsOf({ ...n, telegram: n.telegram && telegramOn(tg) }).map(k => CHANNEL_NAMES[k]).join(', ') || 'None';
  const notifyBtn = document.createElement('button'); notifyBtn.type = 'button'; notifyBtn.className = 'al-msgbtn al-setv'; notifyBtn.dataset.fk = 'notifications';
  notifyBtn.innerHTML = `<span class="al-msgtxt"></span>${CHEV}`; notifyBtn.onclick = () => { draft = { ...notify, ...(notify.schedule ? { schedule: { ...notify.schedule } } : {}) }; view = 'notify'; paint(); void readTelegram() };
  function closeNotify(apply: boolean) {
    if (apply && draft) {
      const sc = draft.schedule;
      if (sc?.mode === 'custom' && (!sc.days?.length || !sc.from || !sc.to || sc.from >= sc.to)) {
        err.textContent = 'Choose at least one day, and a start time before the end time.'; err.hidden = false; return }
      Object.assign(notify, draft); if (!draft.schedule) delete notify.schedule;
    }
    err.hidden = true; draft = null; view = 'main'; paint(); notifyBtn.focus();
  }
  /* EXEC-ALERT-TELEGRAM (ALERT_TELEGRAM_MOCKUP v1): "Send to Telegram", and the screen that links the account's chat. The
     alert being made waits behind it; a chat linked there turns Telegram on for this alert. */
  let linking: LinkScreen | null = null;
  const took = (s: TelegramState) => { tg = s; o.onTelegram?.(s) };
  async function readTelegram() {                            // as it is now (the bot may be blocked or stopped in Telegram meanwhile)
    try { const s = await alertsApi.telegram(), was = JSON.stringify(tg); took(s); if (view === 'notify' && JSON.stringify(s) !== was) { const d = dirty; paint(); dirty = d } } catch { /* the last reading stays */ }
  }
  function closeLink() { linking?.stop(); linking = null; ok.disabled = false; err.hidden = true; view = 'notify'; paint() }
  function openLink() {
    view = 'link';
    linking = linkScreen({ code: alertsApi.telegramLink, state: alertsApi.telegram,
      onPhase: p => { ok.textContent = phaseButton(p); ok.disabled = p === 'asking' },
      linked: s => { took(s); if (draft) draft.telegram = true; closeLink(); (back.querySelector('[data-fk="telegram"]') as HTMLElement | null)?.focus() },
      failed: e => { closeLink(); err.textContent = (e as Error)?.message || 'Telegram cannot be linked right now. Try again in a minute.'; err.hidden = false } });
    paint(); ok.focus();
  }
  function paintLink() {
    subHead('Link Telegram', closeLink, 'Back to the notifications');
    body.innerHTML = ''; body.appendChild(linking!.box);
  }
  /** the head of a screen inside the dialog: a back button and its name */
  function subHead(title: string, to: () => void, label: string) {
    head.innerHTML = `<button class="idlg-x al-backbtn" type="button" aria-label="${label}">${BACK}</button><span>${title}</span>`;
    head.classList.add('al-subhead'); (head.querySelector('.al-backbtn') as HTMLButtonElement).onclick = to;
  }
  /** a sound tried: the shell plays it (static/edge-app.js, the one player of the alerts' sounds, as for a firing); the
      Terminal asks the EDGE page it is in. Outside EDGE nothing plays, as no firing would sound there either. */
  const hear = (sound: Notify['sound']) => { if (sound && parent !== window) { try { parent.postMessage({ type: 'edge-alert-sound', sound }, location.origin) } catch { /* no page around it */ } } };
  function paintNotify() {
    const n = draft!;
    subHead('Notifications', () => closeNotify(false), 'Back to the alert');
    ok.textContent = 'Apply'; body.innerHTML = '';
    const item = (on: boolean, title: string, hint: string, set: (v: boolean) => void, extra?: HTMLElement, mode: { off?: boolean; warn?: boolean; fk?: string } = {}) => {
      const w = document.createElement('div'); w.className = 'al-ntf';
      const l = document.createElement('label'); l.className = 'al-ntf-l';
      const c = document.createElement('input'); c.type = 'checkbox'; c.className = 'idlg-cb'; c.checked = on; c.onchange = () => { set(c.checked); paint() };
      if (mode.fk) c.dataset.fk = mode.fk;
      if (mode.off) { c.disabled = true; l.classList.add('off') }
      const t = document.createElement('span'); t.innerHTML = '<b></b><span></span>'; (t.firstChild as HTMLElement).textContent = title; (t.lastChild as HTMLElement).textContent = hint;
      if (mode.warn) (t.lastChild as HTMLElement).className = 'tg-warn';
      l.append(c, t); w.append(l); if (extra) w.append(extra); body.appendChild(w);
    };
    item(n.toast, 'Show toast notification', 'A notice in the corner of any EDGE page you have open.', v => { n.toast = v });
    item(n.browser, 'Browser notification', 'Shows even when EDGE is in another tab or minimised. Your browser asks once for permission.', v => { n.browser = v });
    item(n.email, 'Send email', 'To the address of your EDGE account.', v => { n.email = v });
    if (tg?.available) {                                     // a site without a bot offers nothing about Telegram
      const on = telegramOn(tg), blocked = tg.link?.status === 'blocked';
      let x: HTMLElement | undefined;
      if (!on) {
        x = document.createElement('div'); x.className = 'al-ntf-x';
        const b = document.createElement('button'); b.type = 'button'; b.className = 'idlg-btn tg-btn'; b.dataset.fk = 'link-telegram';
        b.innerHTML = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PLANE}</svg>${blocked ? 'Link again' : 'Link Telegram'}`;
        b.onclick = openLink; x.append(b);
      }
      item(on && !!n.telegram, 'Send to Telegram', on ? `To ${telegramWho(tg.link!)}.` : blocked ? TELEGRAM_WORDS.blocked : TELEGRAM_WORDS.off, v => { n.telegram = v }, x, { off: !on, warn: blocked, fk: 'telegram' });
    }
    let soundRow: HTMLElement | undefined;
    if (n.sound) {
      soundRow = document.createElement('div'); soundRow.className = 'al-ntf-x';
      const tryIt = document.createElement('button'); tryIt.type = 'button'; tryIt.className = 'idlg-btn al-play'; tryIt.innerHTML = PLAY; tryIt.setAttribute('aria-label', 'Play the sound');
      tryIt.dataset.fk = 'play-sound'; tryIt.onclick = () => hear(n.sound);
      // the user 2026-12-18 ("ketika saya klik pop ... browser mengeluarkan suara"): a sound chosen in the list plays at once
      soundRow.append(pick(SOUNDS.filter(([v]) => v).map(([v, t]) => ({ v, t })), n.sound, 'Sound',
        v => { n.sound = v as Notify['sound']; hear(n.sound); paint() }, 'al-sel al-snd'), tryIt);
      tryIt.classList.add('al-btnsm');
    }
    item(!!n.sound, 'Play sound', 'Only while an EDGE page is open.', v => { n.sound = v ? 'chime' : null }, soundRow);
    const sc: Schedule = n.schedule ?? o.schedule ?? { mode: '24/7' };
    const schedOpts: PickOpt[] = SCHEDULES.map(x => ({ ...x, ...(o.currency && x.v === 'market_hours' ? { side: 'a coin never closes: all day' } : {}), label: x.v === 'custom' ? 'Custom' : x.t,
      sub: x.v === 'market_hours' ? 'Mon–Fri' : x.v === 'custom' ? daysWords(sc.days ?? []) : undefined }));
    const schedPick = pick(schedOpts, sc.mode, 'Schedule', v => {
      n.schedule = v === 'custom' ? { mode: 'custom', days: sc.days ?? [1, 2, 3, 4, 5], from: sc.from ?? '09:00', to: sc.to ?? '16:00' } : { mode: v as Schedule['mode'] };
      paint() }, 'al-sel al-sched');
    const schedRow = document.createElement('div'); schedRow.className = 'al-grid al-ntf-sched';
    schedRow.append(Object.assign(document.createElement('div'), { className: 'al-l mid', textContent: 'Schedule' }), schedPick); body.appendChild(schedRow);
    if (sc.mode === 'custom') {
      const days = document.createElement('div'); days.className = 'al-days'; days.setAttribute('role', 'group'); days.setAttribute('aria-label', 'Days');
      DAYS.forEach((d, i) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'al-day'; b.textContent = d;
        const on = !!sc.days?.includes(i + 1); b.setAttribute('aria-pressed', String(on)); if (on) b.classList.add('on');
        b.onclick = () => { const set = new Set(sc.days ?? []); if (set.has(i + 1)) set.delete(i + 1); else set.add(i + 1); n.schedule = { ...sc, days: [...set].sort((a, b) => a - b) }; paint() };
        days.appendChild(b) });
      const time = (k: 'from' | 'to') => { const t = document.createElement('input'); t.type = 'time'; t.className = 'idlg-in sm al-time'; t.value = sc[k] ?? ''; t.setAttribute('aria-label', k === 'from' ? 'From (WIB)' : 'To (WIB)');
        t.oninput = () => { n.schedule = { ...(n.schedule ?? sc), [k]: t.value } }; return t };
      body.append(days, row('Hours (WIB)', time('from'), Object.assign(document.createElement('span'), { className: 'al-unit', textContent: 'to' }), time('to')));
    }
    body.appendChild(Object.assign(document.createElement('p'), { className: 'al-foot-note', textContent: 'Outside the schedule nothing is sent; the alert still checks and keeps its record.' }));
  }

  const read = () => o.edit ? o.edit.conditions : conds.flatMap(c => [c.src, c.target, c.upper, c.lower].map(id => byId.get(id)?.source));
  const futuresNow = () => atTheClose(read());
  /** one of them is told by a share's prices alone (lab/shares): read at the close of a day, a week or a month, whatever the chart's candles are */
  const shareNow = () => atTheClose(read(), true), LONG: AlertTimeframe[] = ['1D', '1W', '1M'];
  let paints = 0, dirty = false, twice = false;
  back.addEventListener('input', () => { dirty = true }, true);     // ERRORS I2-04: a typed value or name counts too
  // ERRORS M1027: a refusal is about what the dialog held when it was sent; it goes with the next change, typed or chosen
  dlg.addEventListener('input', () => { err.hidden = true });
  function paint() {
    if (paints++ > 0) { dirty = true; err.hidden = true }     // ERRORS I-11: something was changed (a choice, a screen); M1027
    // ERRORS I2-06: the control that had the focus gets it back after the screen is drawn again (not the page's body)
    const fk = (document.activeElement as HTMLElement | null)?.closest?.('[data-fk]')?.getAttribute('data-fk') ?? null;
    paintScreen();
    if (fk && !back.contains(document.activeElement)) (back.querySelector(`[data-fk="${CSS.escape(fk)}"]`) as HTMLElement | null)?.focus({ preventScroll: true });
  }
  function paintScreen() {
    closePicks();
    dlg.classList.toggle('al-sm', view === 'message');        // box 7: the small dialog (Notifications and Link Telegram: 452 px, ALERT_TELEGRAM_MOCKUP v1)
    if (view === 'message') { paintMessage(); return }
    if (view === 'notify') { paintNotify(); return }
    if (view === 'link') { paintLink(); return }
    head.innerHTML = headHTML; head.classList.remove('al-subhead'); ok.textContent = o.edit ? 'Save' : 'Create'; cancelBtn.textContent = 'Cancel';
    // box 2: "BBCA, 15m"; box 5: "BBCA · Flow" (a Flow alert reads the day's broker data, not the chart's bars)
    // ALERT_LINE_GAP_MOCKUP box 1: a price against a Flow line reads the chart's bars ("BBCA, 1D"), only a Flow series "· Flow"
    (head.querySelector('.al-sym') as HTMLElement).textContent = (o.edit ? ofTheDay(o.edit.conditions) && !o.edit.line_alert : srcFlow()) ? `${o.ticker} · Flow` : `${called}, ${o.edit?.timeframe ?? tf}`;
    body.innerHTML = '';
    const grid = document.createElement('div'); grid.className = 'al-grid'; body.appendChild(grid);
    const cell = (label: string, el: HTMLElement, mid = true) => {
      const l = document.createElement('div'); l.className = `al-l${mid ? ' mid' : ''}`; l.textContent = label; grid.append(l, el) };
    if (o.edit) {
      // an alert's conditions and interval stay as it was made (7A: it keeps what it reads); its delivery is edited here
      cell('Condition', fixedBox(o.edit.name, TIMEFRAMES.find(x => x.v === o.edit!.timeframe)?.t ?? o.edit.timeframe), false);
      const levels = levelsOf(o.edit.conditions).map(levelWords).filter(t => !o.edit!.name.includes(t));      // a name the person wrote, or one from before with its level rounded (ERRORS M1772)
      if (levels.length) cell(levels.length > 1 ? 'Levels' : 'Level', fixedBox([...new Set(levels)].join(', ')));
    } else {
      const stack = document.createElement('div'); stack.className = 'al-stack';
      conds.forEach((c, k) => stack.append(...condParts(c, k)));
      if (conds.length < MAX_CONDITIONS && !flowNow()) {     // box 5: a Flow alert reads the day's broker data alone
        /* box 2: "+ Add condition", a link, with what AND means on its "?"; box 3: once a second condition stands under its
           AND line, the line says it and the "?" goes */
        const w = document.createElement('div'); w.className = 'al-addw';
        const add = document.createElement('button'); add.type = 'button'; add.className = 'al-addc'; add.dataset.fk = 'add-condition';
        add.innerHTML = `${PLUS}<span>Add condition</span>`; add.onclick = () => { conds.push(blank(price)); paint() };
        const hint = Object.assign(document.createElement('span'), { className: 'al-hint', textContent: '?', title: 'All conditions must hold on the same bar' });
        hint.setAttribute('aria-label', 'All conditions must hold on the same bar'); hint.setAttribute('role', 'img');
        w.append(add); if (conds.length === 1) w.append(hint); stack.appendChild(w);
      }
      cell('Condition', stack, false);
    }
    // a Flow condition reads daily broker data: the interval is daily and the trigger once or once per bar
    const flow = o.edit ? o.edit.timeframe === '1D' && ofTheDay(o.edit.conditions) : flowNow();
    if (flow) { tf = '1D'; if (trigger !== 'once' && trigger !== 'bar') trigger = 'bar' }
    /* UD343 (boxes 2, 3 and 5): the interval is the chart's ("Same as chart") unless changed; a drawing's is the chart's, fixed
       (its line is drawn on that chart); a Flow condition's is daily, fixed, before the drawing's (ERRORS I2-05: a line on a
       Flow pane of a weekly chart showed the chart's and sent 1W, which the server refuses) */
    const share = shareNow(), long = LONG.includes(o.timeframe); if (share && !o.edit && !LONG.includes(tf)) tf = '1D';
    if (!o.edit) {
      if (flow && srcFlow()) cell('Interval', fixedBox('Daily', 'broker data'));
      // a price against a Flow line: daily, in the interval's own list (ALERT_LINE_GAP_MOCKUP box 1, "Same as chart" on a daily chart)
      else if (flow) cell('Interval', pick([o.timeframe === '1D' ? { v: '1D', t: 'Same as chart', sub: words('1D'), side: words('1D') } : { v: '1D', t: 'Daily' },
        { v: '#daily', t: 'A Flow line is published once a day: the alert reads the daily bar.', foot: true }], '1D', 'Interval', () => {}, 'al-sel al-tf'));
      else if (conds[0].drawing) { tf = o.timeframe; cell('Interval', fixedBox('Same as chart', words(o.timeframe))) }
      else cell('Interval', pick([...(share && !long ? [] : [{ v: o.timeframe, t: 'Same as chart', sub: words(o.timeframe), side: words(o.timeframe) }]),
        ...TIMEFRAMES.filter(x => (x.v !== o.timeframe || share && !long) && (x.v !== '30m' || isAssetCode(o.ticker)) && (!share || LONG.includes(x.v as AlertTimeframe))).map(x => ({ v: x.v, t: x.t })),
        ...(share ? [{ v: '#long', t: 'A breakout of a share is counted on its days, also on an intraday chart.', foot: true }] : [])], tf, 'Interval', v => { tf = v as AlertTimeframe; paint() }, 'al-sel al-tf'));
    }
    if (flow) {
      const n = document.createElement('div'); n.className = 'al-note'; n.innerHTML = `${INFO}<span></span>`;
      // box 5: and where the line stays (its level does not follow the pane's settings)
      const d = !o.edit ? conds[0]?.drawing : undefined, lv = d && typeof d.now === 'number' && Number.isFinite(d.now) ? drawnAt(asFigure(d.now, byId.get(conds[0].src)?.height), byId.get(conds[0].src)?.unit) : '';
      // an edited one says what the created one said (the server's `line_alert`: the price on the live bar against the line; found 2026-12-24)
      (n.lastChild as HTMLElement).textContent = (o.edit ? !!o.edit.line_alert : !srcFlow())
        // EXEC-ALERT-LINE-GAP decisions 6 and 7: the price on the live bar against the line as last published, then the day's line
        ? 'Checked through the day against the Flow line as last published (the day before), and again when the day’s broker data is in.'
        : `Checked once a day, when the day’s broker data is in. The alert reads this pane as it is set: change the pane’s settings and the alert follows them${!lv ? '' : /^horizontal/.test(d!.kind) ? `; the line stays at ${lv}` : `; the drawing stays where you drew it`}.`;
      cell('', n);
    }
    /* EXEC-COIN-ALERTS: a futures figure is whole when its candle has closed and its last reading has come: said, for a price condition is read while the candle runs */
    if (futuresNow() && !flow) {
      const n = document.createElement('div'); n.className = 'al-note'; n.innerHTML = `${INFO}<span></span>`;
      (n.lastChild as HTMLElement).textContent = share ? 'Checked when the candle has closed (a day at 16:30): a breakout is a close beyond the level.'
        : 'Checked when a candle has closed, usually within 2 minutes: a futures figure is whole only then.'; if (JSON.stringify(read()).includes('"kind":"price"')) n.lastChild!.textContent += ' The price condition is read then too.'; cell('', n);
    }
    /* UD545: the indicator and its output side by side (ALERTS_MOCKUP box 4) while the output's words fit; an output whose
       words would be cut ("Above Percentile 90 (40)") takes a line of its own, the indicator above it */
    fitDialog();
    grid.appendChild(Object.assign(document.createElement('div'), { className: 'al-hr' }));
    /* a futures figure is whole when its candle has closed: "Once per bar" would be read at the close too, and "Once per minute" fire once per candle
       (ERRORS M1777). The server refuses the last */
    const futures = futuresNow() && !flow;
    // UD1071 (the user 2026-12-30: "Ok agree"): of the last price, one that only touched the level counts, but for a close (apps/alert-worker/src/touch.ts)
    const priced = !futures && !JSON.stringify(read()).includes('"kind":"contract"') && (o.edit ? JSON.stringify(o.edit.conditions).includes('"field":"close"') : conds.some(c => { const s = byId.get(c.src)?.source; return s?.kind === 'price' && s.field === 'close' }));
    if (futures && trigger !== 'once') trigger = 'bar_close';
    // UD343 (boxes 5 and 6): each trigger with its icon and what it does; on daily broker data, why two are not offered
    // box 5: on broker data only Once only and Once per bar are offered, and a line under them says why
    const trigOpts: PickOpt[] = TRIGGERS.filter(x => futures ? x.v === 'once' || x.v === 'bar_close' : !flow || x.v === 'once' || x.v === 'bar').map(x => ({ v: x.v, t: x.t, icon: TRIGGER_ICONS[x.v], hint: flow && x.v === 'bar' ? 'Here: at most once a day' : x.hint + (!priced ? '' : x.v === 'bar_close' ? '. A wick does not count' : '. A touch counts') }));
    if (flow) trigOpts.push({ v: '#why', t: 'Once per bar close and Once per minute are not offered: broker data comes once a day.', foot: true });
    if (futures) trigOpts.push({ v: '#why', t: share ? 'Once per bar and Once per minute are not offered: a breakout is known when its candle has closed.' : 'Once per bar and Once per minute are not offered: a futures figure is whole when its candle has closed.', foot: true });
    cell('Trigger', pick(trigOpts, trigger, 'Trigger', v => { trigger = v as Trigger; paint() }, 'al-setv al-trig'));
    // UD343 (box 6): each expiration with the moment it ends (WIB)
    const now = new Date(), endOf = (v: string) => { const t = expiryOf(v, expDate, now); return t ? WIB_END.format(new Date(t)) + (isAssetCode(o.ticker) ? ' WIB' : '') : '' };   // box 6: "Thu 17 Dec, 23:59"; a coin's chart is in UTC, so its clock is named (A5-4-F9)
    // box 6: Custom date under a line, its calendar at the right
    const exp = pick(EXPIRIES.map(([v, t]) => ({ v, t, side: v === 'open' ? 'No end date' : v === 'date' ? '' : endOf(v), ...(v === 'date' ? { sideIcon: CALENDAR, sep: true } : {}) })),
      expiry, 'Expiration', v => { expiry = v; paint() }, 'al-setv al-exp');
    if (expiry === 'date') {
      const d = document.createElement('input'); d.type = 'date'; d.className = 'idlg-in al-date'; d.value = expDate; d.setAttribute('aria-label', 'Expiry date'); d.dataset.fk = 'expiry-date';
      d.oninput = () => { expDate = d.value; dirty = true };
      const w = document.createElement('div'); w.className = 'al-expw'; w.append(exp, d); cell('Expiration', w);
    } else cell('Expiration', exp);
    cell('Message', msgBtn);
    // UD343 (boxes 2 and 8): the notifications in words, opening their screen
    const nw = notifyWords(notify); (notifyBtn.firstChild as HTMLElement).textContent = nw; notifyBtn.setAttribute('aria-label', `Notifications: ${nw}. Change them`);
    cell('Notifications', notifyBtn);
    // toast, browser and sound come from an open EDGE page only (A5-5-F8)
    if (!notify.email && !(notify.telegram && telegramOn(tg))) { const n = document.createElement('div'); n.className = 'al-note al-reach'; n.innerHTML = `${INFO}<span></span>`;
      (n.lastChild as HTMLElement).textContent = notify.toast || notify.browser ? `Reaches you only while EDGE is open in a browser. Turn on ${tg?.available ? 'Telegram or email' : 'email'} to be told at any time.` : 'No notice is sent: it is only written in the Log.'; cell('', n) }
    refreshName(); showMessage();
  }

  /** UD548 (ERRORS M1034): no name of the dialog is cut: an indicator and its output side by side while both fit, one above the
      other when not; then a name that still does not fit its box takes a second line (measured again when the window changes) */
  function fitDialog() {
    for (const p of body.querySelectorAll<HTMLElement>('.al-pr')) { p.classList.remove('al-stacked'); fitNames(p, false);
      if ([...p.querySelectorAll<HTMLElement>('.al-pick-t')].some(v => v.scrollWidth > v.clientWidth)) p.classList.add('al-stacked') }
    fitNames(body);
  }
  addEventListener('resize', fitDialog);
  const close = () => { removeEventListener('resize', fitDialog); linking?.stop(); closePicks(); document.removeEventListener('keydown', onKey, true); unfloat(); back.remove(); if (opener?.isConnected) opener.focus() };
  const onKey = (e: KeyboardEvent) => {
    if (document.querySelector('.cs-pop:not([hidden])') || pickOpen()) return;   // an open dropdown or list handles Esc itself
    // ERRORS I-05: Tab and Shift+Tab stay in the dialog (RF26: no longer modal for the pointer; the page's keys wait while it is open)
    if (e.key === 'Tab') {
      const f = [...back.querySelectorAll<HTMLElement>('.al-dlg button:not([disabled]), .al-dlg input:not([disabled]), .al-dlg select:not([disabled]), .al-dlg textarea, .al-dlg [contenteditable="true"], .al-dlg [tabindex="0"]')]
        .filter(x => x.offsetParent !== null);
      if (!f.length) return;
      const i = f.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus() }
      else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus() }
      return;
    }
    // Enter in a field takes the screen's button (Create or Save; Apply on the Notifications screen); not in the message editor
    const tg = e.target as HTMLElement;
    if (e.key === 'Enter' && !e.shiftKey && tg.matches?.('.al-dlg input:not([type="checkbox"])') && view !== 'message') {
      e.preventDefault(); if (view === 'notify') closeNotify(true); else if (view === 'main') void save();
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (view === 'message') closeMessage(false); else if (view === 'link') closeLink(); else if (view === 'notify') closeNotify(false); else close() }
  };
  /** ERRORS I2-08: a refusal in words that say what to do (a past expiry: choose a later one), else the server's own */
  const refusalWords = (e: any) => e?.field === 'expires_at' ? 'This expiry has passed. Choose a later date, or Open-ended.'
    : e?.message || 'The alert was not saved. Try again in a minute.';
  // ERRORS I-02: one save at a time (a second click while the browser asks for its notification permission made a second alert)
  let saving = false;
  async function save() {
    if (saving) return;
    saving = true;
    try { await saveOnce() } finally { saving = false }
  }
  async function saveOnce() {
    err.hidden = true;
    if (o.edit) {
      if (expiry === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(expDate)) { err.textContent = 'Choose the expiry date.'; err.hidden = false; return }
      ok.disabled = true;
      try {
        const a = await alertsApi.patch(o.edit.alert_id, { name: (name || o.edit.name).slice(0, 120), message, trigger, expires_at: expiresAt(), notify }, o.edit.revision);
        close(); say('Alert saved.'); o.onSaved?.(a);
      } catch (e: any) { err.textContent = refusalWords(e); err.hidden = false; ok.disabled = false }
      return;
    }
    const sameName = (name || autoName() || 'Alert').slice(0, 120);
    if (!twice && o.existing?.some(a => a.status === 'active' && a.name === sameName && a.timeframe === tf)) { twice = true; err.textContent = 'You already have this alert. Press Create again to make a second one.'; err.hidden = false; return }
    const built = conds.map(conditionOf), missing = built.find(b => b.missing);
    if (missing) { err.textContent = `${missing.missing[0].toUpperCase()}${missing.missing.slice(1)}.`; err.hidden = false; return }
    if (expiry === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(expDate)) { err.textContent = 'Choose the expiry date.'; err.hidden = false; return }
    /* EXEC-ALERT-LAYOUTS L1: each condition names the chart's indicator each of its sources is read from (the options it chose) */
    // UD548: with whether its Std dev is the indicator's Deviation bands (a band as a line, or the amount taken from them)
    const used = (c: CondState) => { const bands = onBands(c) || bandById.has(CHANNEL_OPS.includes(c.op as LineOp) ? c.upper : c.target);
      return [c.src, c.target, c.upper, c.lower].map(id => byId.get(id) ?? bandById.get(id)?.line).filter((x): x is AlertSourceOption => !!x).map(x => ({ source: x.source, iid: x.iid, bands: bands || !!x.ownBand, says: x.label, out: x.kind })) };
    const body: AlertBody = { name: (name || autoName() || 'Alert').slice(0, 120), message, ticker: o.ticker, timeframe: tf, conditions: built.map((b, k) => withSrc(b.cond!, used(conds[k]), o.layoutId)),
      trigger, expires_at: expiryOf(expiry, expDate), notify };
    ok.disabled = true;
    if (notify.browser && typeof Notification !== 'undefined' && Notification.permission === 'default') { try { await Notification.requestPermission() } catch { /* the browser refused to ask */ } }
    if (!back.isConnected) return;                       // ERRORS I2-07: closed (Cancel, Esc) while the browser asked
    try {
      const a = await alertsApi.create(body);
      close(); say('Alert created.'); o.onSaved?.(a);
    } catch (e: any) {
      err.textContent = refusalWords(e); err.hidden = false; ok.disabled = false;
    }
  }
  back.addEventListener('click', e => {
    const t = e.target as HTMLElement, act = t.closest('[data-act]') as HTMLElement | null;
    if (t.closest('.al-backbtn')) return;                                     // the editor's back (its own handler)
    // ERRORS I-11: a click outside a dialog that holds changes keeps it (Cancel, Esc or × close it); an untouched one closes
    // (floatDialog's `outside` above, RF26)
    if (t.closest('.idlg-x:not(.al-del)')) close();
    else if (act?.dataset.act === 'cancel') { if (view === 'message') closeMessage(false); else if (view === 'link') closeLink(); else if (view === 'notify') closeNotify(false); else close() }
    else if (act?.dataset.act === 'ok') { if (view === 'message') closeMessage(true); else if (view === 'link') linking?.main(); else if (view === 'notify') closeNotify(true); else save() }
  });
  document.addEventListener('keydown', onKey, true);
  if (o.edit) { name = o.edit.name; message = o.edit.message; nameTouched = messageTouched = true }
  paint();
  (back.querySelector('select, input') as HTMLElement | null)?.focus();
}
