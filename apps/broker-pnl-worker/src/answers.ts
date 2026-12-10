/* The worker's requests and answers, in terminal-api's shapes (verification/broker_pnl/CONTRACT.md sections 3, 5 and
   5.1; apps/terminal-api/app/broker_pnl.py and main.py broker_pnl_aggregate / broker_pnl_custom), so edge-bff changes
   only where it sends the request and the page reads the same JSON:

   aggregate  {period, investor, show, brokers [<= 20 codes or broker-sides], behaviour} ->
              {as_of, calculated_at, period, period_start, filters, columns: STOCK_COLUMNS, rows, cached}
   custom     {from, to} -> {as_of, calculated_at, from, to, period_start, sessions, columns: CUSTOM_COLUMNS, rows,
              stocks: {columns: CUSTOM_STOCK_COLUMNS, rows}, cached}

   The columns and decimals are terminal-api's (tests/shapes.test.ts reads them from its module), the aggregate's
   numbers rounded as Python rounds them (round.ts pyRound), the Custom's as PostgreSQL writes them (pgRound). A refusal
   is terminal-api's error shape {error: code, message, fields?, retry_after_s?} with the same codes and statuses, so
   edge-bff's relay maps it as before (terminal_access.refused_answer). Check C1207-C02 (AGENTS.md "Gates and evidence"
   (d)): a refusal the person can cause from the page also carries `say`, one sentence for the person that names the
   cause (the dates the range may take, the unknown broker code) and the way out, in plain words without an internal
   name (no route, field, file or service name; letters, digits and . , : ; ( ) % ' + - only): edge-bff passes it to the
   page as details.reason (its message is for the operator's log). A busy refusal names its `lane`: `account` (the
   caller's own requests fill its lane) or `all` (the queue of every caller is full). */
import { jsonNumber, pgRound, pyRound } from './round.ts';
import { FIRST_DATE, PERIODS, isIso } from './data.ts';
import type { AggregateAsk, CustomStock, StockFigures } from './figures.ts';
import type { Pos } from '../../edge-bff/broker_pnl/src/model.ts';

export const MAX_BROKERS = 240;                   // terminal-api MAX_BROKERS (UD162: a whole broker class)
// UD127 (the user 2026-12-05: "Untuk custom buat 3 bulan saja"): a Custom range holds at most the 3M preset's 63
// sessions (terminal-api MAX_CUSTOM_SESSIONS; the page's model.ts mainCustomMax)
export const MAX_CUSTOM_SESSIONS = 63;
export const MAX_CUSTOM_BYTES = 120_000_000;      // a Custom answer's JSON at most (terminal-api MAX_CUSTOM_BYTES)
const BROKER = /^[A-Z0-9]{2,6}(-[DF])?$/;         // terminal-api BROKER: a code (both of its sides) or a broker-side
const INVESTORS = ['all', 'D', 'F'], SHOWS = ['all', 'uw', 'pf'];
export const BEHAVIOURS = ['all', 'dipadd', 'dipsell', 'rallyadd', 'rallysell'];

// (name, decimals): terminal-api broker_pnl.py STOCK_COLUMNS and SIDE_COLUMNS (the publisher's files' columns)
export const STOCK_COLUMNS = [['ticker', null], ['investor_key', null], ['show_key', null], ['corr', 6], ['up_share', 6],
  ['net_value', 0], ['traded_value', 0], ['price_change', 6], ['last_close', 2], ['n_uw', 0], ['n_pf', 0], ['uw_loss', 0],
  ['uw_cost', 0], ['pf_gain', 0], ['pf_cost', 0], ['realized', 0], ['nearest_cost', 2], ['loss_d', 0], ['loss_f', 0],
  ['gain_d', 0], ['gain_f', 0], ['held_lots', 4], ['held_cost', 2], ['unrealized', 0], ['group_net_lots', 4],
  ['sides', 0]] as const;
export const SIDE_COLUMNS = [['period_start', null], ['ticker', null], ['broker', null], ['investor_type', null],
  ['inv_lots', 4], ['avg_cost', 6], ['buy_lots', 4], ['buy_value', 0], ['sell_lots', 4], ['sell_value', 0],
  ['realized_value', 0], ['dip_buy', 0], ['dip_sell', 0], ['rally_buy', 0], ['rally_sell', 0], ['net_value', 0],
  ['last_close', 2], ['status', null], ['behaviour', null], ['unrealized_value', 0]] as const;
export const CUSTOM_COLUMNS = [...SIDE_COLUMNS.map(c => c[0]), 'daily_net_value'];
export const CUSTOM_STOCK_COLUMNS = ['ticker', 'prev_close', 'last_close', 'close', 'traded_value'];

/* ---- refusals ------------------------------------------------------------------------------------------------- */
export interface Refusal { status: number; body: Record<string, unknown>; headers?: Record<string, string> }
export class Refused extends Error {
  r: Refusal;
  constructor(r: Refusal) { super(String(r.body.error)); this.name = 'Refused'; this.r = r }
}
export const refusal = (status: number, error: string, message: string, extra: Record<string, unknown> = {}, headers?: Record<string, string>): Refused =>
  new Refused({ status, body: { error, message, ...extra }, ...(headers ? { headers } : {}) });
/** terminal-api's RequestValidationError answer: 400 invalid_request with the fields and what each takes. */
const invalid = (fields: { field: string; problem: string }[]) => refusal(400, 'invalid_request', 'Check the listed fields.', { fields });
/** terminal-api's wait_error: 429 with retry_after_s and Retry-After. */
export const busy = (route: string, wait: number, why: string, lane: 'account' | 'all'): Refused =>
  refusal(429, 'busy', `POST /v1/${route} is answering as many queries as it may at once (${why}). Fix: try again in ${wait} s; the same question is answered from the cache once asked.`,
    { retry_after_s: wait, lane }, { 'retry-after': String(wait) });

/* ---- requests (terminal-api's pydantic models: extra fields forbidden, the same defaults) ------------------------ */
function object(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid([{ field: '', problem: 'the body is a JSON object' }]);
  return raw as Record<string, unknown>;
}
export function aggregateAsk(raw: unknown): AggregateAsk & { key: string } {
  const d = object(raw), bad: { field: string; problem: string }[] = [];
  for (const k of Object.keys(d)) if (!['period', 'investor', 'show', 'brokers', 'behaviour'].includes(k)) bad.push({ field: k, problem: 'Extra inputs are not permitted' });
  const one = (k: string, ok: readonly string[], def?: string) => {
    const v = d[k] === undefined ? def : d[k];
    if (typeof v !== 'string' || !ok.includes(v)) { bad.push({ field: k, problem: `Input should be ${ok.map(x => `'${x}'`).join(', ')}` }); return '' }
    return v;
  };
  const period = one('period', PERIODS), investor = one('investor', INVESTORS, 'all'), show = one('show', SHOWS, 'all'), behaviour = one('behaviour', BEHAVIOURS, 'all');
  const brokers = d.brokers === undefined ? [] : d.brokers;
  if (!Array.isArray(brokers) || brokers.length > MAX_BROKERS) bad.push({ field: 'brokers', problem: `List should have at most ${MAX_BROKERS} items` });
  else brokers.forEach((b, k) => { if (typeof b !== 'string' || !BROKER.test(b)) bad.push({ field: `brokers.${k}`, problem: `String should match pattern '${BROKER.source}'` }) });
  if (bad.length) throw invalid(bad);
  const picked = [...new Set(brokers as string[])].sort();
  return { period, investor: investor as AggregateAsk['investor'], show: show as AggregateAsk['show'], brokers: picked, behaviour,
    key: JSON.stringify([period, investor, show, picked, behaviour]) };
}
export function customAsk(raw: unknown): { from: string; to: string } {
  const d = object(raw), bad: { field: string; problem: string }[] = [];
  for (const k of Object.keys(d)) if (!['from', 'to'].includes(k)) bad.push({ field: k, problem: 'Extra inputs are not permitted' });
  for (const k of ['from', 'to']) if (!isIso(d[k])) bad.push({ field: k, problem: 'Input should be a valid date in the format YYYY-MM-DD' });
  if (bad.length) throw invalid(bad);
  const from = d.from as string, to = d.to as string;
  if (from > to) throw invalid([{ field: '', problem: 'Value error, `from` must be on or before `to`' }]);
  if (from < FIRST_DATE) throw invalid([{ field: '', problem: `Value error, a Custom range starts on or after ${FIRST_DATE}` }]);
  return { from, to };
}

/** 400 custom_range_too_long (terminal-api's words): the earliest `from` that fits with the same `to`. */
export const tooLong = (from: string, to: string, sessions: number, first: string): Refused =>
  refusal(400, 'custom_range_too_long', `The Custom range ${from} to ${to} holds ${sessions} sessions; one answer covers at most ${MAX_CUSTOM_SESSIONS} (3 months, the 3M preset). Fix: pick a later \`from\` (the earliest with this \`to\` is ${first}) or an earlier \`to\`. Example: {"from": "${first}", "to": "${to}"}.`,
    { fields: [{ field: 'from', problem: `at most ${MAX_CUSTOM_SESSIONS} sessions before \`to\`` }],
      say: `This period holds ${sessions} sessions; one calculation covers at most ${MAX_CUSTOM_SESSIONS} (3 months). Pick a start on or after ${first}, or an earlier end.` });
export const tooLarge = (from: string, to: string, sides: number, sessions: number): Refused => {
  // terminal-api's example: max(FIRST_DATE, the first day of `to`'s month)
  const mb = Math.floor(MAX_CUSTOM_BYTES / 1_000_000), month = `${to.slice(0, 8)}01`, first = month < FIRST_DATE ? FIRST_DATE : month;
  return refusal(400, 'custom_range_too_large', `The Custom range ${from} to ${to} holds more broker-sides and sessions than one answer may carry (${mb} MB; stopped after ${sides} broker-sides of ${sessions} sessions). Fix: pick a later \`from\` or an earlier \`to\`. Example: {"from": "${first}", "to": "${to}"}.`,
    { fields: [{ field: 'from', problem: `the range is too long for one answer (${mb} MB)` }],
      say: `This period holds more data than one calculation can carry. Pick a start on or after ${first}, or an earlier end.` });
};

/* ---- the aggregate answer --------------------------------------------------------------------------------------- */
const FIGURE: Record<string, (f: StockFigures) => number> = {
  corr: f => f.corr, up_share: f => f.upShare, net_value: f => f.netV, traded_value: f => f.tv, price_change: f => f.chg,
  last_close: f => f.last, n_uw: f => f.nUW, n_pf: f => f.nPF, uw_loss: f => f.uwLoss, uw_cost: f => f.uwCost,
  pf_gain: f => f.pfGain, pf_cost: f => f.pfCost, realized: f => f.realized, nearest_cost: f => f.nearest,
  loss_d: f => f.lossD, loss_f: f => f.lossF, gain_d: f => f.gainD, gain_f: f => f.gainF, held_lots: f => f.hInv,
  held_cost: f => f.hCost, unrealized: f => f.unr, group_net_lots: f => f.netL, sides: f => f.sides,
};
/** The aggregate answer without `cached` (the cache keeps it; the route adds the flag). */
export function aggregateAnswer(head: { as_of: string; calculated_at: string | null; period_start: string }, ask: AggregateAsk, figures: StockFigures[]): Record<string, unknown> {
  const rows = figures.map(f => STOCK_COLUMNS.map(([name, digits]) =>
    name === 'ticker' ? f.ticker : name === 'investor_key' ? ask.investor : name === 'show_key' ? ask.show : pyRound(FIGURE[name](f), digits as number)));
  return { as_of: head.as_of, calculated_at: head.calculated_at, period: ask.period, period_start: figures.length ? head.period_start : null,
    filters: { investor: ask.investor, show: ask.show, brokers: ask.brokers, behaviour: ask.behaviour },
    columns: STOCK_COLUMNS.map(c => c[0]), rows };
}

/* ---- the Custom answer, written as text (one 3-month answer is about 27 MB of JSON) ------------------------------ */
const q = (s: string) => JSON.stringify(s);
const pg = (v: number, d: number) => jsonNumber(pgRound(v, d));
/** One side's row of a Custom answer: the sides file's columns, then daily_net_value (one value per session, PostgreSQL's
    round(v::numeric): 0 on a session the side did not trade on net). */
export function customSideRow(periodStart: string, ticker: string, last: number, p: Pos): string {
  const g = p.gnet as Float64Array;
  let daily = '';
  for (let i = 0; i < g.length; i++) daily += (i ? ',' : '') + pg(g[i], 0);
  return `[${q(periodStart)},${q(ticker)},${q(p.code)},${q(p.side)},${pg(p.inv, 4)},${pg(p.avg, 6)},${pg(p.buyL, 4)},${pg(p.buyV, 0)},`
    + `${pg(p.sellL, 4)},${pg(p.sellV, 0)},${pg(p.real, 0)},${pg(p.bv.dipadd, 0)},${pg(p.bv.dipsell, 0)},${pg(p.bv.rallyadd, 0)},`
    + `${pg(p.bv.rallysell, 0)},${pg(p.net, 0)},${pg(last, 2)},${q(p.st)},${q(p.beh)},${pg(p.unreal, 0)},[${daily}]]`;
}
/** One stock's row of the Custom answer's `stocks`: ticker, the close before the range, the last close, per session its
    close (null before the stock's first) and traded value. */
export function customStockRow(s: CustomStock): string {
  let close = '', tv = '';
  for (let i = 0; i < s.close.length; i++) { close += (i ? ',' : '') + pg(s.close[i], 2); tv += (i ? ',' : '') + pg(s.tv[i], 0) }
  return `[${q(s.ticker)},${pg(s.prev, 2)},${pg(s.last, 2)},[${close}],[${tv}]]`;
}
/** The head of a Custom answer, up to its rows. */
export const customHead = (h: { as_of: string; calculated_at: string | null; from: string; to: string; sessions: string[] }): string =>
  JSON.stringify({ as_of: h.as_of, calculated_at: h.calculated_at, from: h.from, to: h.to, period_start: h.sessions[0] ?? null, sessions: h.sessions, columns: CUSTOM_COLUMNS }).slice(0, -1) + ',"rows":[';
export const customMiddle = `],"stocks":{"columns":${JSON.stringify(CUSTOM_STOCK_COLUMNS)},"rows":[`;
export const customTail = (cached: boolean) => `]},"cached":${cached ? 'true' : 'false'}}`;
