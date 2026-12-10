/* EXEC-MULTI-TIMEFRAME F4c (the user's go 2026-12-07, "A - jalankan"; UD172 B; UD179, UD180 A): the Backtest page's
   timeframes. The run's own timeframe (state.ts S.timeframe, step 1: the bars the strategy trades on) and each card's
   own (S.tfs, by card id: the cards are the core's types and carry none), offered from catalog.timeframes, which
   edge-bff lists only as far as the account's worker accepts them (F4a, app/catalog.py timeframes_kept: a lab
   timeframe for the admin on the beta).
   - A card reads the run's timeframe or a higher one (the core's conditionTimeframe); a card that reads a daily-only
     reference reads daily and offers no other: a flow card of the page's own builder (the broker data, published per
     session) or a test card whose test names one (the Screener's dailyonly.ts; of its kinds a backtest reads the Flow
     references only, the others are refused: grammar_refusals).
   - The plan's cap (the session's access.limits backtest.max_timeframes; UD180 A: Daily counts as one, a switched-off
     card too: tflimit.ts timeframeCount, the worker's own rule): a choice that would pass it is shown disabled with the
     reason. The worker refuses a request above it all the same (LIMIT_EXCEEDED, on the condition its field names).
   - With no intraday timeframe served and none in the strategy (every plan today, and the live site), the page keeps
     its daily look: no Timeframe field, no choice on a card, its labels in days.
   Pure of the DOM but the markup strings. */
import { DAILY, isIntradayTf, tfMinutes } from './core/timekey.ts';
import { timeframeCount } from './core/tflimit.ts';
import { LEGACY, type LegacyType } from './core/catalog.ts';
import { DAILY_ONLY, dailyOnlyRef } from '../../screener/src/core/dailyonly.ts';
import type { Card, TestCard } from './api/types.ts';
import { API, CAT } from './env.ts';
import { esc, fmtD } from './format.ts';
import { S } from './state.ts';
import { entryOf, testWire } from './grammar.ts';

/** a timeframe's name on the page */
export const tfName = (tf: string) => tf === DAILY ? 'Daily' : tf;
const longer = (a: string, b: string) => tfMinutes(a) > tfMinutes(b);
export const knownTf = (tf: unknown): tf is string => tf === DAILY || isIntradayTf(tf);

type Served = NonNullable<typeof CAT.timeframes>[number] & { release?: string };
/** the intraday timeframes catalog.timeframes lists for this account, shortest first */
export function servedIntraday(): Served[] {
  return ((CAT?.timeframes ?? []) as Served[]).filter(t => isIntradayTf(t?.timeframe)).slice().sort((a, b) => tfMinutes(a.timeframe) - tfMinutes(b.timeframe));
}
/** the timeframes the page offers: the served intraday ones, shortest first, then Daily */
export const offered = (): string[] => [...servedIntraday().map(t => t.timeframe), DAILY];
/** the strategy reads an intraday timeframe: its own, or a card's */
export const intradayStrategy = (): boolean => S.timeframe !== DAILY || Object.values(S.tfs).some(tf => tf !== DAILY);
/** the timeframe controls are live: a timeframe is served, or the strategy reads one */
export const tfLive = (): boolean => servedIntraday().length > 0 || intradayStrategy();
/** a lab or preview timeframe (shown to the admin only, F4a) carries its stage in its name */
const optName = (tf: string) => { const st = servedIntraday().find(t => t.timeframe === tf)?.release; return st ? `${tfName(tf)} (${st})` : tfName(tf) };

/** the daily-only reference a card reads, with why (null: none) */
export function dailyOnlyOf(c: Card): string | null {
  if (c.type === 'reg') return null;
  if (c.type === 'test') {
    const t = c as TestCard;
    try { return dailyOnlyRef((testWire(t) as { test?: unknown }).test, 'test')?.why ?? null }
    // a card the page cannot write yet reads what its entry reads: a Flow indicator, daily
    catch { return entryOf(t)?.flow ? DAILY_ONLY.flow : null }
  }
  return LEGACY[c.type as LegacyType]?.group === 'flow' ? DAILY_ONLY.flow : null;
}
/** a card's own timeframe as the request sends it: only above the run's, and never on a daily-only card (left out, the
    card reads the run's timeframe, or daily when it is daily-only: the core's conditionTimeframe) */
export function ownTf(c: Card, base = S.timeframe, tfs: Record<string, string> = S.tfs): string | undefined {
  const tf = tfs[c.id];
  return tf && knownTf(tf) && longer(tf, base) && !dailyOnlyOf(c) ? tf : undefined;
}
/** the timeframe a card reads */
export const cardTf = (c: Card, base = S.timeframe): string => ownTf(c, base) ?? (dailyOnlyOf(c) ? DAILY : base);
/** what the lengths of a card count, in the plural: sessions on daily, bars of its timeframe otherwise */
export const unitOf = (tf: string) => tf === DAILY ? 'days' : `${tf} bars`;
/** the run's bars in words (a holding limit, the entry window): days on daily, bars of the timeframe otherwise */
export const runUnit = () => unitOf(S.timeframe);

/* ---- the plan's cap (UD179 B, UD180 A) ------------------------------------------------------------------------- */

/** the plan's cap on the different timeframes one backtest combines; null: none (the admin, a plan without a value) */
export function maxTimeframes(): number | null {
  const v = API?.limit?.('backtest.max_timeframes');
  return typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : null;
}
const cards = () => [...S.conds, ...S.exitConds];
const countOf = (base: string, tfs: readonly string[]) => timeframeCount(base, tfs.map((timeframe, i) => ({ timeframe, place:String(i) })));
/** what a choice beyond the cap says */
export const capText = (n: number) => `Your plan combines at most ${n} timeframe${n > 1 ? 's' : ''} in one backtest (Daily counts as one). Put this condition on a timeframe the backtest already uses, or remove a condition on another one first.`;
/** whether a state with these timeframes passes the cap where the strategy does not get worse (one already above it
    may still move down) */
function capOk(base: string, tfs: readonly string[]): boolean {
  const cap = maxTimeframes(); if (cap == null) return true;
  const n = countOf(base, tfs);
  return n <= cap || n <= countOf(S.timeframe, cards().map(c => cardTf(c)));
}
/** the cards' timeframes once the run's is `base` (setBase keeps a card's own only above it) */
const tfsAtBase = (base: string) => cards().map(c => cardTf(c, base));
/** a change of one card list (`before` becomes `after`: a card added, a template, a card switched on) as the plan's cap
    sees it: the message when the backtest would combine more timeframes than the plan allows (and more than now), else
    null (reg.ts withinLimit) */
export function timeframesOver(before: readonly Card[], after: readonly Card[]): string | null {
  const cap = maxTimeframes(); if (cap == null) return null;
  const all = [...cards().filter(c => !before.includes(c)), ...after];
  return capOk(S.timeframe, all.map(c => cardTf(c))) ? null : capText(cap);
}

/* ---- markup ---------------------------------------------------------------------------------------------------- */

/** an option of a timeframe select: disabled with its reason in its name when it would pass the cap */
function option(tf: string, selected: boolean, ok: boolean, gone: boolean): string {
  const cap = maxTimeframes();
  const why = gone ? ' · not available now' : ok ? '' : ` · over your plan's ${cap} timeframe${cap === 1 ? '' : 's'}`;
  return `<option value="${esc(tf)}"${selected ? ' selected' : ''}${ok && !gone ? '' : ' disabled'}>${esc(optName(tf) + why)}</option>`;
}
/** the choices of a select: `list`, plus the current value when the list lacks it (shown, not offered) */
function options(list: readonly string[], cur: string, ok: (tf: string) => boolean): string {
  const all = list.includes(cur) ? list : [...list, cur].sort((a, b) => knownTf(a) && knownTf(b) ? tfMinutes(a) - tfMinutes(b) : 0);
  return all.map(tf => option(tf, tf === cur, tf === cur || ok(tf), !list.includes(tf))).join('');
}

/** Step 1's Timeframe (the run's bars); '' while not live (the run is daily, as always). */
export function baseTfHtml(): string {
  if (!tfLive()) return '';
  const cap = maxTimeframes();
  const title = `The bars the strategy trades on: signals, the holding limit and the statistics count them; each condition reads this timeframe or a higher one.${cap != null ? ` ${capText(cap)}` : ''}`;
  // the sessions the run's timeframe is published for (catalog.timeframes: IHSG's first and last bar, UTC times on the
  // sessions' own dates): a period that starts earlier runs from the first published bar
  const t = servedIntraday().find(x => x.timeframe === S.timeframe), span = t?.first && t.last
    ? `<div class="hint full">${esc(tfName(S.timeframe))} bars are published from ${esc(fmtD(t.first.slice(0, 10)))} to ${esc(fmtD(t.last.slice(0, 10)))}; a period that starts earlier runs from the first bar.</div>` : '';
  return `<div class="row"><label class="fld" title="${esc(title)}"><span>Timeframe</span><select class="sel" data-tfbase aria-label="Backtest timeframe">${options(offered(), S.timeframe, tf => capOk(tf, tfsAtBase(tf)))}</select></label>${span}</div>`;
}

/** A card's timeframe in its head; '' while not live (the card then reads daily, as always). */
export function cardTfHtml(c: Card): string {
  if (!tfLive()) return '';
  const d = dailyOnlyOf(c);
  if (d) return `<span class="pill ctf ctf-fixed" title="${esc(`This condition reads ${d}, so it reads the daily bars.`)}">Daily</span>`;
  const cur = cardTf(c), base = S.timeframe;
  const list = offered().filter(tf => !longer(base, tf));
  return `<select class="sel ctf" data-btf="${esc(c.id)}" aria-label="Condition timeframe" title="${esc(`The bars this condition reads: the backtest's timeframe (${tfName(base)}) or a higher one.`)}">${options(list, cur, tf => capOk(base, cards().map(x => x === c ? tf : cardTf(x))))}</select>`;
}

/* ---- changes --------------------------------------------------------------------------------------------------- */

/** a new run timeframe: a card's own stays only above it (the worker refuses one shorter than the run's); false when
    nothing changed */
export function setBase(tf: string): boolean {
  if (!knownTf(tf) || tf === S.timeframe) return false;
  S.timeframe = tf;
  for (const [id, own] of Object.entries(S.tfs)) if (!longer(own, tf)) delete S.tfs[id];
  return true;
}
/** a card's timeframe: the run's clears its own; false when nothing changed */
export function setCardTf(c: Card, tf: string): boolean {
  if (!knownTf(tf)) return false;
  const own = longer(tf, S.timeframe) && !dailyOnlyOf(c) ? tf : undefined;
  if (own === S.tfs[c.id]) return false;
  if (own) S.tfs[c.id] = own; else delete S.tfs[c.id];
  return true;
}
/** the own timeframes of cards no longer in the strategy are dropped (a removed card, a replaced template) */
export function pruneTfs() {
  const ids = new Set(cards().map(c => c.id));
  for (const id of Object.keys(S.tfs)) if (!ids.has(id)) delete S.tfs[id];
}
