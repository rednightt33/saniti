/* The Screener page's own words (report FRONTEND INTEGRATION 9.1: words inside the app stay in the app, as the
   Backtest's api/texts.ts; the shell's words live in static/edge-labels.js). Plain text: the page escapes every string
   it puts into markup (format.ts esc). The API sends codes, never messages for the page to show verbatim where the
   page has its own wording (report 9.2: remarks are worded here from the API's codes). */
import type { ApiError, Cell, CellRemark, DataStatus, Definition, ErrorCode, LimitEntry, LimitName, NaReason, PatternSide, RowRemark } from './core/contract.ts';
import { FLOW_DATA_WORDS, type FlowData } from './core/contract.ts';
import type { ExtraCellState } from './extra-columns.ts';
import { ApiFailure } from './api/types.ts';
import { comparableAcrossStocks, fmtValue, nf, timeText, unitWords, type ValueFormat } from './format.ts';
import { OPLABEL, optionText } from './entries.ts';
import { cardName, type Card } from './forms.ts';
import { ctx as page, entryOf, S, stateOfDefinition } from './state.ts';
import { tap } from '../../shared/touch-words.ts';   // UD81: touch words on a touch screen
import { onTimeframe } from '../../shared/bar-words.ts';   // ERRORS M632: an intraday condition counts bars, not sessions

export const T = {
  signIn: 'Sign in to EDGE first, then open the Screener tab again.',
  forbidden: 'EDGE refused this request (the session or its token is no longer valid). Reload the page.',
  unreachable: 'The screener service cannot be reached; retry shortly.',
  // waiting states (report 6c.6); every ring is the shared one (terminal/src/ui/spin.ts)
  loadingIndicators: 'Loading indicators',
  loadingPresets: 'Loading presets',
  loadingResults: 'Loading results',
  loadingData: 'Loading data status',
  running: 'Running screen',
  /** EXEC-MULTI-TIMEFRAME F4 (the user 2026-12-09: "screener currently under preparation or along those line"): the
      worker answered 503 SCREENER_NOT_READY and the run is sent again by itself (run.ts, ctx.preparing) */
  preparing: 'The Screener is being prepared',
  preparingShort: 'Preparing',   // the footer's busy mark: the note above the rows says the rest
  preparingNote: 'It is starting or loading the data this screen reads. The screen runs by itself as soon as it is ready; nothing to do.',
  updating: 'Updating…',
  outOfDate: 'Out of date',
  retry: 'Retry',
  // QA M3: a preview or a column refused twice for a newer publication than the table's rows (run.ts dataChanged)
  dataBehind: 'New data is still reaching part of the screener service, so this cannot be shown at the date of the table yet. Try again in a minute.',
  // fixed reasons for what has no data (report 9.2 D rows; P11 a: shown disabled with the reason, not removed)
  // EXEC-SCREENER-STOCK-LISTS: shown only while the catalog carries no index and group lists (an older screener service);
  // when it carries them but they are not available, the catalog's own reason is shown
  noIndex: 'No data: index and group membership is not loaded on this screener service yet.',
  // the preview's membership line (EXEC-SCREENER-STOCK-LISTS, user 2026-11-09 "2. A")
  listsIndices: 'Indices:', listsGroups: 'Groups:', listsNone: 'none',
  // (plain words: no decision, plan, field or code name; tests/page/plain-words.test.ts walks every T entry)
  noBoard: 'No data: the listing board (Main, Development) is not in the market database; the board a trade is made on (Regular, Nego, Tunai) is a different thing.',
  noCap: 'No data: this publication does not carry market cap yet.',
  // EXEC-MCAP (user 2026-12-14: "free float tidak usah aktif dulu di screener"): stored daily, not offered here yet
  noFreeFloat: 'Not offered yet: free float is stored every day, but the Screener does not use it yet.',
  noNotation: 'No data: special notation / FCA flags are not in the market database, so this filter is off.',
  noFundamentalValue: 'The preview does not carry this value yet.',
  // EXEC-MCAP M5-4: a fundamental the stock list carries, with no value for this stock at this publication
  noFundamentalHere: 'No value for this stock at this publication.',
  operatorCardNote: 'To change this operator, open Add a condition, set it again and add it; then remove this card.',
  sendPhase: 'Send to Backtest comes with Phase 1b, once its rules are confirmed.',
  // the prototype's global bandar thresholds are each condition's own values since the flow indicators (P5)
  bandarOwn: 'The bandar thresholds are each condition\'s own values, set on its card: for example Top Brokers · % at 6% or more for accumulation and 10% or more for big accumulation, as the bandar presets use.',
  // P17 consequence (catalog default_offered false: I43 VWAP, whose registry default anchor Session is not offered)
  noDefault: 'The screener does not offer this indicator\'s standard default, so the card opens at the starting parameters shown; change them here.',
  noWatchlistPage: 'Saved in your EDGE watchlist.',
} as const;

/** EXEC-SCREENER-STOCK-LISTS (user 2026-11-09, option 1A): the index and group pickers of More filters (universe-ui.ts),
    beside Sector and Industry. A list is named by its code on the wire ("LQ45", "SALIM") and by its name on the page. */
export const LIST_TEXT = {
  INDEX: { title:'Index', many:'indices', one:'index', icon:'Idx', search:'Search indices', none:'No index matches.', exclude:'Excluding index' },
  KONGLO: { title:'Group (konglomerasi)', many:'groups', one:'group', icon:'Grp', search:'Search groups', none:'No group matches.', exclude:'Excluding group' },
  hint:`${tap('click', 'tap')} to include, again to exclude, again to clear`,
  rule:'Several in one list: a stock in any of them. Index and group together: a stock in both.',
  groups:'Groups are Stockbit\'s: a group is not proof of ownership, control or affiliation, and a stock can be in several.',
  asOf:(t: string) => `Current members as of ${t}; stocks outside the screener's universe are not counted.`,
  count:(n: number) => `${n} stock${n === 1 ? '' : 's'} in the screener's universe`,
  na:'Index and group membership',
} as const;

/** A pattern's side (the catalog's `side`, P6; QA of unit C item 2: shown nowhere before), as its row, its card and the
    column's tooltip say it: the word, the short line under a row's name, and what it means. */
export const SIDE_TEXT: Record<PatternSide, { word: string; line: string; title: string }> = {
  bullish: { word:'Bullish', line:'Bullish pattern', title:'Bullish pattern: read as a sign that the price may rise.' },
  bearish: { word:'Bearish', line:'Bearish pattern', title:'Bearish pattern: read as a sign that the price may fall.' },
};
/** an entry's side in words, or null for an entry without one (every entry but a candlestick pattern today) */
export const sideOf = (e: { side?: PatternSide } | undefined | null) => e?.side && SIDE_TEXT[e.side] ? { side:e.side, ...SIDE_TEXT[e.side] } : null;

/** Why a cell is n/a (contract NaReason), as its tooltip says it. */
export const NA_TEXT: Record<NaReason, string> = {
  INSUFFICIENT_HISTORY: 'n/a: not enough history for this indicator up to the evaluation date',
  NULL_AT_EVALUATION: 'n/a: no value on the evaluation date (flat window, zero band width or zero volume)',
  FLOW_UNAVAILABLE: 'n/a: this stock has none of the data this condition reads (broker data or trade flow data) in the sessions the Screener holds',   // a cell names which (noFlowData)
  FLOW_LAGGED: 'n/a: flow data is older than the price data',
  NOT_APPLICABLE: 'n/a: this metric does not apply to this stock',
  DATA_INTEGRITY: 'n/a: the data failed its integrity check in this publication',
  // P11 (i): any price-affecting action in the TTM window (adjusted or not), not only an unadjusted one
  MIXED_ADJUSTMENT_BASIS: 'n/a: the window contains a corporate action that changes the price, such as a split',
};
/** the same for a cell whose entry is known: the data it reads, by name (ERRORS M1403) */
const noFlowData = (d: FlowData) => `n/a: this stock has no ${FLOW_DATA_WORDS[d]} in the sessions the Screener holds`;
export const naText = (r: string | null | undefined) => r ? (NA_TEXT as Record<string, string>)[r] || `n/a (${r.toLowerCase().replace(/_/g, ' ')})` : 'n/a';

// the action types as the data names them (idx_event_annotation, pricecheck.ts PRICE_ACTIONS: RIGHT_ISSUE, BONUS_SHARE)
// and the older plural spellings (re-check round 2, S2-5: "right issue" and "bonus share" fell back to the key)
const ACTION: Record<string, string> = { STOCK_SPLIT:'stock split', REVERSE_SPLIT:'reverse split', RIGHT_ISSUE:'rights issue', RIGHTS_ISSUE:'rights issue',
  BONUS_SHARE:'bonus shares', BONUS_SHARES:'bonus shares', STOCK_DIVIDEND:'stock dividend', WARRANT:'warrant' };
export const actionText = (a: string) => ACTION[a] || a.toLowerCase().replace(/_/g, ' ');

/** A row remark (P4; EXEC-PRICE-DISTORTION kinds, contract.ts PriceBreakRemark), as the ticker's badge and the preview
    say it (report 9.2 wording). A remark without a kind (written before the kinds) reads as unadjusted. */
export function remarkText(r: RowRemark): string {
  if (r.code === 'STALE') return `Stale: last trade ${r.last_bar_date}`;
  const ratio = r.ratio_old != null && r.ratio_new != null ? ` (${nf(r.ratio_old, 0)}:${nf(r.ratio_new, 0)})` : '';
  if (r.kind === 'anomaly') return `Price anomaly: ${r.close_ratio != null ? `${r.close_ratio >= 1 ? '+' : '−'}${nf(Math.abs(r.close_ratio - 1) * 100, 1)}% ` : ''}on ${r.ex_date}, no corporate action recorded`;
  if (r.kind === 'uncertain') return `Possible price break: ${actionText(r.action)}${ratio} ex ${r.ex_date}${r.effect != null ? `, about ${nf(Math.abs(r.effect) * 100, 1)}%` : ''}, not confirmed`;
  return `Price break: ${actionText(r.action)}${ratio} ex ${r.ex_date}, history not adjusted`;
}
/** The short badge of a remark and its full reason (title). */
export const remarkBadge = (r: RowRemark) => r.code === 'STALE' ? 'Stale' : r.kind === 'anomaly' ? 'Price anomaly' : r.kind === 'uncertain' ? 'Possible break' : 'Price break';
export function remarkTitle(r: RowRemark): string {
  if (r.code === 'STALE') return `${remarkText(r)}. The stock is evaluated at its own last bar; its values are shown.`;
  const cr = r.close_ratio != null ? ` Close of that session ÷ the close before: ${nf(r.close_ratio, 3)}.` : '';
  // re-check round 2, S2-3: with no action recorded the move is either a wrong price or an action not recorded yet (RDTX's
  // split of 2026-11-24, ERRORS D31); the badge names both
  const why = r.kind === 'anomaly' ? ' A move beyond the exchange’s widest daily limit (35%) with no corporate action recorded: either the source’s price for that session is wrong, or an action such as a split is not recorded yet.'
    : r.kind === 'uncertain' ? ' The action’s effect is too small to tell from a day’s move, or a price around it is missing: the history may not be adjusted.'
    : ' The prices before it are on the old scale.';
  return `${remarkText(r)}.${why} Values whose look-back crosses it are shown as computed and marked.${cr}`;
}
/** The CSV's remark cell (report 9.6): the code and its date. */
export const remarkCsv = (rs: RowRemark[]) => rs.map(r => r.code === 'STALE' ? `STALE ${r.last_bar_date}` : `PRICE_BREAK ${r.kind ?? 'unadjusted'} ${r.action} ${r.ex_date}`).join('; ');

/** A cell remark (P4.1 A; EXEC-PRICE-DISTORTION D-5, contract.ts CELL_REMARKS): the mark's tooltip, naming the dates
    the value's look-back crossed (the cell's remark_dates), or, on a cell of an older worker without them, the
    ex-date(s) of the row's price breaks. */
export function cellRemarkText(c: CellRemark, rowRemarks: readonly RowRemark[], dates?: readonly string[] | null): string {
  const ex = dates?.length ? [...dates] : rowRemarks.filter(r => r.code === 'PRICE_BREAK').map(r => (r as Extract<RowRemark, { code: 'PRICE_BREAK' }>).ex_date);
  const of = ex.length ? ' of ' + ex.join(', ') : '';
  if (c === 'PRICE_BREAK_IN_LOOKBACK') return `Distorted: this value's look-back contains the price break${of}. Shown as computed.`;
  if (c === 'FLOW_BASIS_IN_LOOKBACK') return `Distorted: this value's broker window crosses the corporate action${of}; broker lots before it are on the old share count. Shown as computed.`;
  return (c as string).toLowerCase().replace(/_/g, ' ');
}

/** The universe chips (P4): label while on, and what the drawer's checkbox says. */
export const chipTraded = (e: string | null) => `Traded on ${e || 'the evaluation date'}`;
// the chip hides every PRICE_BREAK remark: a break, a possible one and a price anomaly (re-check round 2, S2-5)
export const chipNoBreak = 'No price break or anomaly';

/* ---- refusals (report API CONTRACT 8.8, 8.9; AGENTS.md "Gates and evidence") ---------------------------------------
   A refusal's code, field, details and Retry-After travel; its words are put together here, so that every message names
   where the problem is (the field as a place on the page: the card by its number and name, a parameter by its catalog
   label) and how to fix it. A refusal that points at a limit (details.limit, or the limit its code stands for) is worded
   from that limit's catalog entry (limits[]: the rule, the unit, the fix its refused example names), the entry Method &
   sources lists before the user meets it, so no limit and no number is kept here. The server's message is used only
   where the page has no structured reason (INVALID_INPUT of a field the user edits, an INVALID_CONDITION whose allowed
   values are not ones a card shows, a limit the catalog does not list), with its field paths put into the same words. */

/** What a refusal is worded from. `limits`, `cards` and `filters` default to the page's catalog and cards (the
    definition the page sent); a caller wording another definition's refusal passes that one's. */
export interface ErrorContext {
  field?: string | null; details?: Record<string, unknown> | null; retryAfter?: number | null; server?: string;
  limits?: readonly LimitEntry[] | null; cards?: readonly Card[]; filters?: readonly Card[];
}

/** The limit a code stands for when its body names none (report 8.9: the worker deadline answers 504 TIMEOUT, its
    queue 409 BUSY, the request body 413 REQUEST_TOO_LARGE); a body's details.limit always wins. */
const LIMIT_OF_CODE: Partial<Record<ErrorCode, LimitName>> = { TIMEOUT:'deadline_ms', BUSY:'queue', REQUEST_TOO_LARGE:'request_bytes' };

const cap = (s: string) => s ? s[0].toUpperCase() + s.slice(1) : s;
/** a clause as a sentence: capitalised, one closing full stop */
const sentence = (s: string) => { const t = s.trim(); return t ? cap(t) + (/[.!?]$/.test(t) ? '' : '.') : '' };
const num = (x: unknown): number | null => typeof x === 'number' && Number.isFinite(x) ? x : null;
const plain = (x: number) => Number.isInteger(x) ? nf(x) : String(x);

/* the place a field names */
/** structural names of the contract's paths that say nothing to the user (the test, its sides, a reference) */
const SILENT = new Set(['definition', 'test', 'metric', 'signal', 'lhs', 'rhs', 'of', 'pattern', 'args']);
/** field names whose name alone does not say it; every other name is worded by fieldWords' rule */
const FIELD_WORDS: Record<string, string> = {
  within:'within (sessions)', value2:'upper value', op:'operator', logic:'match logic', at_least:'match logic (at least)',
  enabled:'on/off switch', body:'request', view:'table view', revision:'saved version', item_id:'saved item',
  client_order:'page order', data_version:'data shown', traded_on_eval_date:chipTraded(null), exclude_price_breaks:chipNoBreak,
  // EXEC-SCREENER-STOCK-LISTS: the metric a list filter's METRIC_UNAVAILABLE names (validate.ts listCodes)
  stock_lists:'index and group membership',
};
const AFFIX: Record<string, string> = { in:'included', out:'excluded', min:'minimum', max:'maximum' };
/** A field name in words: underscores to spaces, in/out/min/max first as adjectives, the unit suffix idr dropped, a
    name with digits in capitals (price_min: minimum price; sectors_in: included sectors; adv20_min_idr: minimum ADV20). */
export function fieldWords(k: string): string {
  if (FIELD_WORDS[k]) return FIELD_WORDS[k];
  const w = k.split('_').filter(x => x && x !== 'idr');
  return [...w.filter(x => AFFIX[x]).map(x => AFFIX[x]), ...w.filter(x => !AFFIX[x]).map(x => /\d/.test(x) ? x.toUpperCase() : x)].join(' ');
}
/** A field path walked: its words, the card it names (conditions[i], universe.metric_filters[j]; definitionOf keeps
    card order, switched-off cards included) and the parameter key under that card's params. */
function spot(field: string, o: ErrorContext): { words: string[]; card: Card | null; param: string | null } {
  const cards = o.cards ?? S.cards, filters = o.filters ?? S.universe.filters;
  const words: string[] = [];
  let card: Card | null = null, param: string | null = null, inParams = false;
  for (const seg of field.split('.')) {
    const m = /^(.*?)(?:\[(\d+)\])?$/.exec(seg)!, name = m[1], i = m[2] != null ? Number(m[2]) : null;
    if (inParams) {
      inParams = false; param = name;
      const p = card ? entryOf(card)?.params.find(x => x.key === name) : undefined;
      words.push(p?.label || fieldWords(name)); continue;
    }
    if (name === 'params') { inParams = true; continue }
    if (name === 'conditions' || name === 'metric_filters') {
      const filter = name === 'metric_filters';
      if (filter && words[words.length - 1] === 'the universe') words.pop();
      if (i == null) { words.push(filter ? 'the universe filters' : 'the conditions'); continue }
      card = (filter ? filters : cards)[i] ?? null;
      // the card's name as its header shows it; none while the catalog's entries are not loaded (cardName's 'Condition')
      const named = card ? cardName(entryOf(card), card) : '';
      words.push(`${filter ? 'universe filter' : 'condition'} ${i + 1}${named && named !== 'Condition' ? ` (${named})` : ''}`); continue;
    }
    if (name === 'universe') { words.push('the universe'); continue }
    // a counts request's definitions[k]: k is the screen's place in that request (the page asks for a subset), never
    // its place in the user's list; the caller words it on that screen's own cards (savedErrorText)
    if (name === 'definitions' && i != null) continue;
    if (SILENT.has(name)) continue;
    words.push(fieldWords(name) + (i != null ? ` ${i + 1}` : ''));
  }
  return { words, card, param };
}
/** A refusal's field (the contract's path: definition.conditions[1].test.metric.params.length) as the place the page
    shows it: "condition 2 (Relative Strength Index), Length"; '' without a field. */
export const placeText = (field: string | null | undefined, o: ErrorContext = {}): string =>
  field ? spot(field, o).words.join(', ') || 'the screen' : '';
/** the catalog parameter a field names (a card's params.<key>), for a range the refusal does not carry */
function paramOf(field: string | null | undefined, o: ErrorContext) {
  if (!field) return null;
  const s = spot(field, o);
  return s.card && s.param ? entryOf(s.card)?.params.find(p => p.key === s.param) ?? null : null;
}
/** the contract paths in a server message (definition.…, universe.…, conditions[i]…, a counts entry's
    definitions[k].…) in the page's words */
const PATH = /\b(?:(?:definition|universe)\.(?=[A-Za-z_])|(?:conditions|definitions)\[\d+\])[\w.[\]]*/g;
const worded = (s: string, o: ErrorContext) => s.replace(PATH, p => { const t = p.replace(/\.+$/, ''); return placeText(t, o) + p.slice(t.length) });
/** the server's reason in the page's words, led by the place when it does not name it */
function reasonOf(o: ErrorContext, place: string): string {
  const s = o.server ? worded(o.server, o).trim() : '';
  return s ? sentence(place && !s.toLowerCase().includes(place.toLowerCase()) ? `${place}: ${s}` : s) : '';
}

/** An INVALID_CONDITION's allowed values (details.allowed) in the words the card shows them: operators by their labels,
    the options of the catalog parameter the field names as its list shows them; null when they are other wire values
    (kinds, keys, ids), whose refusals the page does not build (the server's reason is used then). */
function allowedText(d: Record<string, unknown>, o: ErrorContext): string | null {
  const a = Array.isArray(d.allowed) ? d.allowed.map(String) : [];
  if (!a.length || a.length > 12) return null;
  if (a.every(x => OPLABEL[x])) return a.map(x => OPLABEL[x]).join(', ');
  const p = paramOf(o.field, o);
  // as the select shows them (entries.ts optionText: a line of another indicator by its name, 'HL_RANGE' as HL range)
  return p?.type === 'enum' && a.every(x => (p.options || []).map(String).includes(x)) ? a.map(x => optionText(p, x)).join(', ') : null;
}

type Range = { min?: number | null; max?: number | null; exclusive_min?: boolean; integer?: boolean; type?: string };
function rangeWords(r: Range): string {
  const lo = num(r.min), hi = num(r.max), what = r.integer || r.type === 'integer' ? 'a whole number' : 'a number';
  if (lo == null && hi == null) return '';
  if (lo != null && hi != null) return r.exclusive_min ? `${what} above ${plain(lo)} and at most ${plain(hi)}` : `${what} from ${plain(lo)} to ${plain(hi)}`;
  return lo != null ? `${what} ${r.exclusive_min ? 'above' : 'of at least'} ${plain(lo)}` : `${what} of at most ${plain(hi!)}`;
}

/* limits */
/** The fix a catalog limit names: the closing parenthesis of its refused example ("… (switch one off or remove it)");
    one that opens with the code it is answered with ("(BUSY: retry in a few seconds)") gives what follows the code,
    which the page words itself; an example without one gives the right example. A part of the parenthesis that states
    the refused example's own count ("65 in all; use a shorter window or N": a number that is neither the limit nor in
    its right example) describes that example, not this refusal, which states its own (details.needed): it is left out,
    so the message never names two counts (QA5 unit B D2: "this one needs 90 sessions. 65 in all; ..."). */
function fixOf(l: LimitEntry): string {
  const m = /\(([^()]*)\)\W*$/.exec(l.example_refused || '');
  const fix = m ? m[1].replace(/^[A-Z][A-Z0-9_]+:\s*/, '').trim() : '';
  const known = new Set([l.value, ...numbersIn(l.example_ok)]);
  const own = fix.split(';').map(x => x.trim()).filter(x => x && numbersIn(x).every(n => known.has(n))).join('; ');
  return sentence(own || `allowed: ${l.example_ok}`);
}
/** the numbers a text states ("65,536 bytes": 65536) */
const numbersIn = (s: string): number[] => (s.match(/\d[\d,]*(?:\.\d+)?/g) || []).map(x => Number(x.replace(/,/g, '')));
/** A refusal that points at a limit, worded from the limit's catalog entry: the lead, the place in the screen (a
    field of the definition; an envelope field such as the ticker or the name is no place, the rule says where), the
    rule, what this request needed (in the entry's unit, its number written as the rule writes the value) and the fix;
    null when the catalog does not list the limit (the caller words it without). */
function limitText(lead: string, name: string | undefined, d: Record<string, unknown>, o: ErrorContext): string | null {
  const l = name ? (o.limits ?? page.catalog?.limits ?? []).find(x => x.name === name) : undefined;
  if (!l) return null;
  const needed = num(d.needed), grouped = l.rule.includes(nf(l.value));
  const need = needed == null ? '' : `; this one needs ${grouped ? nf(needed) : String(needed)} ${l.unit}`;
  return `${lead}${inScreen(o)}: ${l.rule.replace(/[.\s]+$/, '')}${need}. ${fixOf(l)}`;
}
/** " in <place>" for a field of the definition (a path the contract roots at definition, universe or conditions) */
const inScreen = (o: ErrorContext) => {
  const f = o.field || '', p = f.replace(PATH, '') === '' ? placeText(f, o) : '';
  return p ? ` in ${p}` : '';
};
/** Whether the user can correct the field: one of the screen they build (the definition, a path in it) or the name they
    type when saving (PutItemRequest.name, the save dialogs' Name); in a counts request, the definition of its entry k
    (definitions[k].definition…). Every other field, and none, is one the page fills itself (schema_version,
    client_order, data_version, the ticker it previews, an item id, the body): its refusal means the page is out of
    date or wrong, and its reason names wire fields. */
const userField = (field: string | null | undefined) => {
  const f = (field || '').replace(/^definitions\[\d+\]\./, '');
  return f === 'name' || f === 'definition' || (/^(?:definition|universe|conditions)\b/.test(f) && f.replace(PATH, '') === '');
};
/** what any refusal adds from its details: the costliest condition (as its place) and the wait it names (its
    details.retry_after_seconds, else a Retry-After) */
function extras(d: Record<string, unknown>, o: ErrorContext): string {
  let s = '';
  if (typeof d.costliest === 'string') {
    const i = (o.cards ?? S.cards).findIndex(c => c.id === d.costliest);
    if (i >= 0) s += ` The costliest is ${placeText(`conditions[${i}]`, o)}.`;
  }
  const w = num(d.retry_after_seconds) ?? num(o.retryAfter);
  if (w != null) s += ` Try again in ${plain(Math.max(1, Math.ceil(w)))} s.`;
  return s;
}

/** The page's wording of a refusal or failure from its code (report 8.8, last column; the codes of contract.ts
    ErrorCode, plus edge-bff's own ORIGIN_REJECTED and SERVICE_UNAVAILABLE, main.py, and the worker's INTERNAL_ERROR
    of a counts entry): where the problem is and how to fix it, in plain words. */
export function errorText(code: string, o: ErrorContext = {}): string {
  const d = o.details || {}, place = placeText(o.field, o);
  const limit = (lead: string) => limitText(lead, typeof d.limit === 'string' ? d.limit : LIMIT_OF_CODE[code as ErrorCode], d, o);
  const why = reasonOf(o, place);
  let text: string;
  switch (code) {
    case 'INVALID_INPUT': text = userField(o.field)
      ? `${why || sentence(`${place || 'the request'} is not in a form the screener accepts`)} Correct it and try again, or reload the page.`
      : 'This page sent a request the screener does not accept (the page is probably out of date after an update). Reload the page and try again.'; break;
    case 'INVALID_CONDITION': {
      // the structured reason (the field and the values it takes, in the card's words) before the server's message,
      // which names wire values (op codes, registry ids); the server's reason only where the values are not the card's
      const allowed = allowedText(d, o);
      text = `${allowed ? sentence(`${place || 'a condition'} is not valid: use one of ${allowed}`) : why || sentence(`${place || 'a condition'} is not valid`)} Change it and run again.`; break;
    }
    case 'UNKNOWN_INDICATOR':
      text = `${sentence(`${place ? `${place}: ` : ''}this indicator is not in the screener's catalog (it was renamed or removed)`)} Remove the condition, or add it again from the indicator list.`; break;
    case 'PARAM_OUT_OF_RANGE': {
      const r: Range | null = num(d.min) != null || num(d.max) != null ? d as Range : paramOf(o.field, o);
      const range = r ? rangeWords(r) : '';
      text = `${sentence(`${place || 'a parameter'} is out of range${range ? `: use ${range}` : ''}`)} Change it and run again.`; break;
    }
    case 'METRIC_UNAVAILABLE': {
      const id = typeof d.metric === 'string' ? d.metric : '', label = (id && page.byKey.get(id)?.label) || (id ? fieldWords(id) : '');
      const because = typeof d.reason === 'string' ? d.reason.trim().replace(/[.\s]+$/, '') : '';
      const subject = place && label && place.includes(label) ? place : [place, label].filter(Boolean).join(': ') || 'this metric';
      text = `${label || because ? sentence(`${subject} is not available yet${because ? `: ${because}` : ''}`) : why || sentence(`${subject} is not available yet`)} Switch it off or remove it to run the screen.`; break;
    }
    case 'LIMIT_EXCEEDED': {
      const allowed = num(d.allowed), needed = num(d.needed);
      text = limit('Limit reached') ?? (why ? `Limit reached: ${why}`
        : `Limit reached${inScreen(o)}${allowed != null ? `: at most ${plain(allowed)}` : ''}${needed != null ? `, this one needs ${plain(needed)}` : ''}. Reduce it and try again.`); break;
    }
    case 'DATA_UNAVAILABLE': text = 'No published data is loaded yet; it loads after the next publication or within minutes of a restart; try again later.'; break;
    case 'DATA_INTEGRITY': text = 'The latest publication failed its checks and no earlier one is loaded; it retries at the next publication. Try again later.'; break;
    case 'BUSY': text = limit('The screener is busy') ?? 'The screener is busy; retry in a few seconds.'; break;
    case 'SCREEN_REPLACED': case 'PREVIEW_REPLACED': text = 'A newer request of this page replaced this one; its answer follows, nothing to do.'; break;
    case 'DATA_VERSION_CHANGED': text = 'New data was published since the page loaded; the screen runs again on it.'; break;
    case 'REVISION_CONFLICT': text = 'This saved item was changed elsewhere (another tab or device) since it was loaded. Reload it, or save yours as a copy.'; break;
    case 'NAME_TAKEN': text = 'Another saved item of this kind already has this name. Pick another name, or open that item and save over it.'; break;
    case 'NOT_FOUND': text = 'This saved item no longer exists (it was deleted elsewhere); reload the list.'; break;
    case 'REQUEST_TOO_LARGE': text = limit('The request is too large') ?? 'The definition is too large: remove conditions or filters.'; break;
    case 'SCREENER_DISABLED': text = 'The screener is switched off on this EDGE environment; an administrator switches it on. The other EDGE tabs work meanwhile.'; break;
    case 'SCREENER_NOT_READY': return `The Screener is being prepared (it is starting or loading data); try again in ${plain(o.retryAfter ?? num(d.retry_after_seconds) ?? 5)} s.`;
    case 'SCREENER_UNAVAILABLE': text = T.unreachable; break;
    case 'TIMEOUT': text = limit('The screen took too long') ?? 'The screen took longer than the limit: use fewer custom conditions or shorter lengths.'; break;
    case 'ORIGIN_REJECTED': text = 'EDGE refused this change because it did not come from the EDGE page itself. Open EDGE at its own address and try again.'; break;
    // edge-bff's answer to an unexpected server error on any route (main.py `unexpected`: no body, no message); the
    // worker's (errors.ts toApiError), which edge-bff turns into SCREENER_UNAVAILABLE as an answer but relays inside a
    // counts answer's entry (thread.ts counts_list: one saved screen's unexpected error, "the error is in its log")
    case 'SERVICE_UNAVAILABLE': case 'INTERNAL_ERROR': text = 'EDGE could not complete this request because of a server error; retry shortly.'; break;
    default: text = `${why || 'The screener could not answer this request.'} Retry; if it fails again, reload the page.`;
  }
  return text + extras(d, o);
}

/** The refusal of a request that carried a saved screen's definition rather than the page's (a counts answer's entry,
    CountsEntry error; a saved screen duplicated, ApiFailure.wire), worded on that screen's own cards and universe
    filters (its field, message and costliest are of that definition, under a counts request's definitions[k]), never
    on the cards the page shows (without the definition: the card's number only). */
export function savedErrorText(e: ApiError['error'], def: Definition | null | undefined, retryAfter: number | null = null): string {
  const st = def ? stateOfDefinition(def) : null;
  return errorText(String(e.code || ''), { field:e.field, details:e.details ?? null, server:e.message, retryAfter,
    cards:st?.cards ?? [], filters:st?.universe.filters ?? [] });
}
/** The message of a failed request that carried `def` rather than the page's definition (a saved screen duplicated):
    a refusal (its contract body, ApiFailure.wire) worded on `def`; any other failure keeps its message. */
export const failureOn = (e: unknown, def: Definition | null | undefined): string =>
  e instanceof ApiFailure ? e.wire ? savedErrorText(e.wire, def, e.retryAfter) : e.message : String(e);

/** A YYYY-MM-DD date as "24 November 2026" (DD MMMM YYYY; the user 2026-11-25, EXEC-SCREENER-QUICK-UI); any other text
    as it is. */
const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const longDate = (d: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d), mo = m ? Number(m[2]) : 0;
  return m && mo >= 1 && mo <= 12 ? `${m[3]} ${LONG_MONTHS[mo - 1]} ${m[1]}` : d;
};
/** The page head's data line (report 9.2): listings, evaluation date (DD MMMM YYYY) and publication. */
export const dataLine = (listed: number, evalDate: string, published: string) =>
  `IDX equities (${nf(listed)} listings) · close ${longDate(evalDate)} · published ${timeText(published)}`;
/** The row badge beside the ticker (EXEC-SCREENER-QUICK-UI: the Remark column removed, the user 2026-11-25): one mark
    whose title names every remark of the row, its kind, date and why. */
export const rowRemarkTitle = (rs: RowRemark[]): string =>
  rs.map(x => `${remarkBadge(x)} · ${x.code === 'STALE' ? x.last_bar_date : x.ex_date}\n${remarkTitle(x)}`).join('\n\n');
/** The badge's spoken name: each kind of the row's remarks once (re-check round 3, G3-1: WGSH's two anomalies read
    "Price anomaly, Price anomaly"); the title names every remark with its date. */
export const rowRemarkLabel = (rs: RowRemark[]): string => [...new Set(rs.map(x => remarkBadge(x)))].join(', ');

/** "How conditions work", rewritten to the real semantics (report 9.2 Method & sources). */
export const methodText = (evalDate: string) =>
  `VALUE tests read each stock's value on the evaluation date (${evalDate}). STATE tests compare two values on that date. ` +
  `EVENT tests (crosses, breakouts, divergences, flips) pass when the event happened within the chosen number of sessions, ` +
  `counted on the stock's own bars. A stock without a trade on ${evalDate} is stale: it is hidden by default, and when shown ` +
  `it is evaluated at its own last bar with a remark. Flow conditions read each stock at its last session with the data they ` +
  `need, broker data or trade flow data; the value shows that date when it is older than the prices. Near misses are one condition short of the match.`;

/* ---- EXEC-SCREENER-V21 (data audit, report v21/reports/s2_data.md): the words of a cell and of an extra column ------
   One rule for every number of the table, the preview and the extra columns: an NA cell says n/a with its reason, a
   cell evaluated before the screen's date says so, a price-break cell is marked, a missing answer is never shown as a
   number or as 0. */

/** The tooltip lines of a cell (contract Cell): the date it was evaluated on (and that it is the stock's last trade
    when that is before the screen's evaluation date; for a flow condition, `flow` (the data it reads), the date of that data and that
    it is older than the stock's prices, `evalDate` being then the stock's price date), the event date and bars ago,
    the last event, the NA reason, not evaluated, and the distortion remark naming the dates it crossed (cellRemarkText).
    `tf`: the timeframe the condition reads, whose bars its counts are (ERRORS M632; sessions on daily). */
export function cellTitle(c: Cell, rowRemarks: readonly RowRemark[], evalDate: string | null, flow: FlowData | null = null, tf?: string): string {
  return onTimeframe([
    // a flow condition is read at the stock's last session with the data it reads (P10 a; ERRORS M1403): its date is that data's
    flow && c.eval_date ? flowDateTitle(c.eval_date, evalDate, flow)
      : c.eval_date ? `Evaluated ${c.eval_date}${evalDate && c.eval_date !== evalDate ? ` (the stock's last trade; the screen's date is ${evalDate})` : ''}` : '',
    c.event_date ? `Event ${c.event_date}${c.bars_ago != null ? ` (${c.bars_ago} session${c.bars_ago === 1 ? '' : 's'} ago)` : ''}` : '',
    c.last_event_date && c.last_event_date !== c.event_date ? `Last event ${c.last_event_date}` : '',
    c.status === 'na' ? (flow && c.reason === 'FLOW_UNAVAILABLE' ? noFlowData(flow) : naText(c.reason)) : '',
    c.status === 'not_evaluated' ? 'Not evaluated: the row could no longer match' : '',
    c.remark ? cellRemarkText(c.remark, rowRemarks, c.remark_dates) : '',
  ].filter(Boolean).join('\n'), tf);
}

/* ---- EXEC-SCREENER-FLOW-CANDLES P5c: the broker data date of a flow value (P10 a, OPERATORS.md section 6) ---------
   A flow condition is read at the stock's last session with the data it reads, on or before the screen's date; its cell
   carries that date. The tooltip always names it; the cell shows it beside the value when it is older than the stock's
   prices; the preview names it under the condition. */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2026-10-22' as '22 Oct' (the cell's few characters; the tooltip has the full date) */
export const shortDate = (iso: string) => { const m = /^\d{4}-(\d{2})-(\d{2})$/.exec(iso); return m ? `${Number(m[2])} ${MONTHS[Number(m[1]) - 1] ?? m[1]}` : iso };
/** a flow cell's date line: its data's date, and that it is older than the prices when it is */
export const flowDateTitle = (date: string, priceDate: string | null | undefined, data: FlowData = 'broker') => {
  const w = FLOW_DATA_WORDS[data];
  return `${w[0].toUpperCase()}${w.slice(1)} of ${date}${priceDate && date < priceDate ? ` (the stock's latest ${w}; prices are of ${priceDate})` : ''}`;
};
/** the date a flow cell shows beside its value: only when the broker data is older than the stock's prices */
export const flowDateShown = (c: Cell, priceDate: string | null | undefined): string | null =>
  c.eval_date && c.status !== 'na' && c.status !== 'not_evaluated' && priceDate && c.eval_date < priceDate ? shortDate(c.eval_date) : null;
/** The words under a card that compares a bar field with a flow price level (cell-text.ts levelAtFlowDate): both sides
    are of the stock's broker data date, the publication's latest broker session, and that it is older than the prices
    when it is (the 20-question test, item C). */
export function levelAsOfText(d: Partial<DataStatus> | null | undefined, data: FlowData = 'broker'): string {
  const w = FLOW_DATA_WORDS[data], last = data === 'trade_flow' ? d?.trade_flow_through ?? null : d?.broker_window?.last ?? d?.flow_through ?? null, prices = d?.price_through ?? d?.evaluation_date ?? null;
  if (!last) return `Both sides as of each stock's ${w} date, not its price date.`;
  return `Both sides as of the ${w} date, ${shortDate(last)}${prices && last < prices ? ` (each stock's latest ${w}; prices are of ${shortDate(prices)})` : ''}.`;
}
/** The broker data the publication holds, for Method & sources: its last session and how many are loaded. */
export function brokerDataText(d: Partial<DataStatus> | null | undefined): string {
  const w = d?.broker_window, last = w?.last ?? d?.flow_through ?? null;
  if (!last || (w && !w.sessions)) return 'none loaded yet';
  if (!w) return last;
  return `${last} (${w.sessions} session${w.sessions === 1 ? '' : 's'}${w.complete ? '' : ', still loading'})`;
}

/** What an extra-column cell shows (extra-columns.ts ExtraCellState), with the column's format (format.ts
    formatOfOutput / formatOfMetric): text, tone ('up' / 'down' for a signed percent only), muted, whether to draw the
    price-break mark, and its tooltip. A cell is NA with its reason, not computed, loading, failed, or missing from the
    answer; none of these is written as a number. */
export interface ExtraCellView { text: string; tone: '' | 'up' | 'down'; muted: boolean; mark: boolean; title: string }
export function extraCellView(s: ExtraCellState, f: ValueFormat, rowRemarks: readonly RowRemark[], evalDate: string | null): ExtraCellView {
  const v = (text: string, title: string, muted = true): ExtraCellView => ({ text, tone:'', muted, mark:false, title });
  switch (s.kind) {
    case 'loading': return v('…', 'Loading this column');
    case 'error': return v('—', `This column could not be loaded: ${s.message}`);
    case 'none': return v('—', 'No value for this stock in the answer that the table shows');
  }
  const c = s.cell, title = cellTitle(c, rowRemarks, evalDate);
  if (c.status === 'na') return v('n/a', title);
  if (c.status === 'not_evaluated') return v('·', title);
  if (c.value == null || !Number.isFinite(c.value)) return v('—', [title, 'No value was returned for this cell'].filter(Boolean).join('\n'));
  const x = c.value;
  return { text:fmtValue(x, f), tone:f === 'pct_signed' ? (x > 0 ? 'up' : x < 0 ? 'down' : '') : '', muted:false, mark:!!c.remark, title };
}

/** An extra column's header tooltip: its name, the unit, the parameters it is computed with, that sessions are the
    stock's own trading sessions, and a warning when its values depend on the stock's price or share count. */
export function extraColumnTitle(label: string, f: ValueFormat, paramText: string): string {
  const u = unitWords(f);
  return [
    label + (u ? ` (${u})` : ''),
    paramText ? `Computed with: ${paramText}` : '',
    'Sessions are the stock\'s own trading sessions up to its evaluation date.',
    comparableAcrossStocks(f) ? '' : 'In the stock\'s own price or share units: not comparable between stocks.',
  ].filter(Boolean).join('\n');
}

/** The 1-day change of a row whose last session reads across a price break (the move is distorted; the contract gives
    universe values no cell remark): the remark to show beside it, worded by its kind, else null. The break is the
    row's: one marked last_session (its first session on or after its date is the last bar), or, from an older worker,
    one dated on the last bar. */
export function chg1dBreakText(rowRemarks: readonly RowRemark[], lastBarDate: string | null | undefined): string | null {
  const r = rowRemarks.find(x => x.code === 'PRICE_BREAK' && (x.last_session === true || x.ex_date === lastBarDate)) as Extract<RowRemark, { code: 'PRICE_BREAK' }> | undefined;
  if (!r) return null;
  if (r.kind === 'anomaly') return `Distorted: the last session ${r.ex_date} moved ${r.close_ratio != null ? `${r.close_ratio >= 1 ? '+' : '−'}${nf(Math.abs(r.close_ratio - 1) * 100, 1)}% ` : ''}with no corporate action recorded (a price anomaly).`;
  if (r.kind === 'uncertain') return `Possibly distorted: the last session reads across the ${actionText(r.action)} of ${r.ex_date}, too small to confirm from the prices whether the history is adjusted.`;
  return `Distorted: the last session reads across the ${actionText(r.action)} of ${r.ex_date}, not adjusted in the price history.`;
}

/** A stale row's Last or 1D (QA M4): the stock did not trade on the screen's date, so its close and its change are of
    its last session. null when the stock traded on the screen's date. */
export function staleValueText(what: 'close' | 'change', lastBarDate: string | null | undefined, evalDate: string | null | undefined): string | null {
  if (!lastBarDate || !evalDate || lastBarDate >= evalDate) return null;
  return `${what === 'close' ? 'Close' : 'Change'} of ${lastBarDate}, the stock's last session: it did not trade on ${evalDate}, the date of the screen.`;
}

/** "today" for a move on the screen's evaluation date, else the date of the stock's last session (a stale stock's
    change is not today's) */
export const dayWord = (lastBarDate: string | null | undefined, evalDate: string | null | undefined) =>
  !lastBarDate || lastBarDate === evalDate ? 'today' : `on ${lastBarDate}`;

/** An EVENT cell's text (table and preview): the sessions are the stock's own trading sessions, never calendar days
    (data audit: "Nd ago" read as days). On an intraday timeframe `tf` the age counts its bars, the newest being "last
    bar", not "today" (ERRORS M632). */
export const eventText = (x: Cell, tf?: string) => x.bars_ago == null ? (x.status === 'pass' ? 'yes' : '—')
  : x.bars_ago === 0 ? (onTimeframe('session', tf) === 'session' ? 'today' : 'last bar')
  : onTimeframe(`${x.bars_ago} session${x.bars_ago === 1 ? '' : 's'} ago`, tf);
