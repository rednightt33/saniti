/* EXEC-MULTI-TIMEFRAME F4 (the user's go 2026-12-07, "A - jalankan"; UD172 B; UD179, UD180 A): the Screener page's
   timeframes. The screen's base timeframe (state.ts S.timeframe, the top bar) and each card's own (forms.ts Card.tf,
   on the card and on the Add a condition rows), offered from catalog.timeframes, which edge-bff lists only as far as
   the account's worker accepts them (F4a, app/catalog.py timeframes_kept: a lab timeframe for the admin on the beta).
   - A card reads the base or a higher timeframe (the worker's validate.ts conditionTimeframe); a card whose test reads
     a daily-only reference (core dailyonly.ts: Flow, a cross-section, a rank, a stock attribute) reads daily and offers
     no other.
   - The plan's cap (the session's access.limits screener.max_timeframes; UD180 A: Daily counts as one, a switched-off
     card too: the backtest core's tflimit.ts timeframeCount, the worker's own rule): a choice that would pass it is
     shown disabled with the reason. The worker refuses a definition above it all the same (LIMIT_EXCEEDED, on the
     card its field names).
   - With no intraday timeframe served and none in the screen (every plan today, and the live site), the page keeps its
     daily look: the toolbar's static "Daily", no choice on a card, and the Add a condition rows' Daily with the intraday
     choices greyed "no data yet" (the user 2026-11-06: shown, not clickable).
   Pure of the DOM but the markup strings and the change handler. */
import { DAILY, isIntradayTf, tfMinutes } from '../../backtest/src/core/timekey.ts';
import { timeframeCount } from '../../backtest/src/core/tflimit.ts';
import { DAILY_ONLY, dailyOnlyRef } from './core/dailyonly.ts';
import type { CatalogTimeframe } from './core/contract.ts';
import { esc } from './format.ts';
import { toWire, type Card } from './forms.ts';
import { activeCards, canonical, ctx, entryOf, S, ui } from './state.ts';
import { onTimeframe } from '../../shared/bar-words.ts';   // ERRORS M632
import { screenedDefinition } from './run.ts';

/** a timeframe's name on the page */
export const tfName = (tf: string) => tf === DAILY ? 'Daily' : tf;
const longer = (a: string, b: string) => tfMinutes(a) > tfMinutes(b);
const known = (tf: unknown): tf is string => tf === DAILY || isIntradayTf(tf);

/** the intraday timeframes catalog.timeframes lists for this account, shortest first */
export function servedIntraday(): CatalogTimeframe[] {
  return (ctx.catalog?.timeframes ?? []).filter(t => isIntradayTf(t?.timeframe)).slice().sort((a, b) => tfMinutes(a.timeframe) - tfMinutes(b.timeframe));
}
/** the timeframes the page offers: the served intraday ones, shortest first, then Daily */
export const offered = (): string[] => [...servedIntraday().map(t => t.timeframe), DAILY];
/** the timeframe controls are live: a timeframe is served, or the screen reads one (a loaded saved screen) */
export const tfLive = (): boolean => servedIntraday().length > 0 || S.timeframe !== DAILY || S.cards.some(c => !!c.tf && c.tf !== DAILY);
/** a lab or preview timeframe (shown to the admin only, F4a) carries its stage in its name */
const stageOf = (tf: string) => servedIntraday().find(t => t.timeframe === tf)?.release;
const optName = (tf: string) => { const st = stageOf(tf); return st ? `${tfName(tf)} (${st})` : tfName(tf) };

/** the daily-only reference a card's test reads (null when none, or when its test cannot be written) */
export function dailyOnlyOf(c: Card): { field: string; why: string } | null {
  const e = entryOf(c);
  try { return dailyOnlyRef(toWire(e, c).test, 'test') }
  // a card the page cannot write yet (a setup still being chosen) reads what its entry reads: a Flow indicator, daily
  catch { return e?.flow ? { field:'test', why:DAILY_ONLY.flow } : null }
}
/** the timeframe a wire test reads with its own timeframe `tf` (left out: daily for a daily-only test, else the base) */
export const testTf = (test: unknown, tf?: string, base = S.timeframe): string => tf ?? (dailyOnlyRef(test, 'test') ? DAILY : base);
/** the timeframe a card reads (the worker's conditionTimeframe on what the page sends) */
export function cardTf(c: Card, base = S.timeframe): string {
  if (c.tf) return c.tf;
  return dailyOnlyOf(c) ? DAILY : base;
}
/** the timeframe a card of the screened definition reads (run.ts screenedCards: the table's columns, the preview), on
    that definition's base, which the page's pending edits may have changed since */
export const screenedTf = (c: Card): string => cardTf(c, screenedDefinition()?.timeframe ?? DAILY);
/** a card's own timeframe as the page keeps it: only above the base (left out it reads the base) */
export const ownTf = (tf: string | undefined, base = S.timeframe): string | undefined => tf && known(tf) && longer(tf, base) ? tf : undefined;
/** a condition's signature: its test on its timeframe (the same test on another timeframe is another condition; the Add a
    condition window's "Added" mark and Remove) */
export const condSig = (test: unknown, tf: string) => `${canonical(test)}@${tf}`;
/** a text about the whole screen (a preset's description) in its timeframe's words (ERRORS M632): its counts are of the
    bars of the one timeframe every switched-on condition reads; a screen whose conditions read several (a Flow one stays
    daily) keeps the text's own words */
export function screenWords(t: string): string {
  const tfs = new Set(activeCards().map(c => cardTf(c)));
  return tfs.size === 1 ? onTimeframe(t, [...tfs][0]) : t;
}
/** the "within" unit of a condition on `tf`: sessions on daily, bars of the timeframe otherwise */
export const withinUnit = (tf: string) => tf === DAILY ? 'sessions' : `${tf} bars`;

/* ---- the plan's cap (UD179 B, UD180 A) -------------------------------------------------------------------------- */

/** the plan's cap on the different timeframes one screen combines; null: none (the admin, a plan without a value) */
export function maxTimeframes(): number | null {
  const v = ctx.limits['screener.max_timeframes'];
  return typeof v === 'number' && Number.isFinite(v) && v >= 1 ? Math.floor(v) : null;
}
const countOf = (base: string, tfs: readonly string[]) => timeframeCount(base, tfs.map((timeframe, i) => ({ timeframe, place:String(i) })));
/** what a choice beyond the cap says */
export const capText = (n: number) => `Your plan combines at most ${n} timeframe${n > 1 ? 's' : ''} in one screen (Daily counts as one). Put this condition on a timeframe the screen already uses, or remove a condition on another one first.`;
/** the screen's timeframes now */
const nowTfs = () => S.cards.map(c => cardTf(c));
/** whether a state with these timeframes passes the cap where the screen now does not get worse (a screen already above
    it, a loaded one, may still move down) */
function capOk(base: string, tfs: readonly string[]): boolean {
  const cap = maxTimeframes(); if (cap == null) return true;
  const n = countOf(base, tfs);
  return n <= cap || n <= countOf(S.timeframe, nowTfs());
}
/** the cards' timeframes once the base is `base` (setBase keeps a card's own only above it) */
const tfsAtBase = (base: string) => S.cards.map(c => cardTf({ ...c, tf:ownTf(c.tf, base) }, base));
/** adding a condition that reads `tf` keeps the screen within the cap (add-condition.ts addItem) */
export const capAllowsAdd = (tf: string): boolean => capOk(S.timeframe, [...nowTfs(), tf]);

/* ---- markup ------------------------------------------------------------------------------------------------------ */

/** an option of a timeframe select: disabled with its reason in its name when it would pass the cap */
function option(tf: string, selected: boolean, ok: boolean, gone = false): string {
  const cap = maxTimeframes();
  const why = gone ? ' · not available now' : ok ? '' : ` · over your plan's ${cap} timeframe${cap === 1 ? '' : 's'}`;
  return `<option value="${esc(tf)}"${selected ? ' selected' : ''}${ok && !gone ? '' : ' disabled'}>${esc(optName(tf) + why)}</option>`;
}
/** the choices of a select: `list`, plus the current value when the list lacks it (a loaded screen: shown, not offered) */
function options(list: readonly string[], cur: string, ok: (tf: string) => boolean): string {
  const all = list.includes(cur) ? list : [...list, cur].sort((a, b) => known(a) && known(b) ? tfMinutes(a) - tfMinutes(b) : 0);
  return all.map(tf => option(tf, tf === cur, tf === cur || ok(tf), !list.includes(tf))).join('');
}

/** The universe toolbar's Timeframe (the screen's base). Not live: the static "Daily" it always showed. */
export function baseTfHtml(): string {
  if (!tfLive()) return `<span class="qf qf-static" title="Screener data is daily: every condition is calculated on daily bars."><span>Timeframe</span><b>Daily</b></span>`;
  const cap = maxTimeframes();
  const title = `The bars the screen reads; each condition reads this timeframe or a higher one.${cap != null ? ` ${capText(cap)}` : ''}`;
  return `<label class="qf qf-tf" title="${esc(title)}"><span>Timeframe</span><select class="tf-base" data-tfbase aria-label="Screen timeframe" ${ctx.catalog ? '' : 'disabled'}>${options(offered(), S.timeframe, tf => capOk(tf, tfsAtBase(tf)))}</select></label>`;
}

/** A card's timeframe on the builder card; '' while not live (the card then reads daily, as always). */
export function cardTfHtml(c: Card): string {
  if (!tfLive()) return '';
  const d = dailyOnlyOf(c);
  if (d && (!c.tf || c.tf === DAILY)) return `<span class="pill ctf ctf-fixed" title="${esc(`This condition reads ${d.why}, so it reads the daily bars.`)}">Daily</span>`;
  const cur = cardTf(c), base = S.timeframe;
  const list = offered().filter(tf => !longer(base, tf));
  return `<select class="sel ctf" data-ctf="${esc(c.id)}" aria-label="Condition timeframe" title="${esc(`The bars this condition reads: the screen's timeframe (${tfName(base)}) or a higher one.`)}">${options(list, cur, tf => capOk(base, S.cards.map(x => x === c ? tf : cardTf(x))))}</select>`;
}

/** The Add a condition row's timeframe: `own` is the row's chosen timeframe (Rule.tf), `test` the wire test it adds,
    `attrs` the row's data attributes (null: a row that keeps its saved rule, shown and not changed). Null while not
    live: the window draws its static Daily. */
export function rowTfHtml(test: unknown, own: string | undefined, attrs: string | null): string | null {
  if (!tfLive()) return null;
  const d = dailyOnlyRef(test, 'test'), cur = testTf(test, d ? undefined : ownTf(own)), base = S.timeframe;
  if (d || attrs == null) return `<span class="tf-add"><select class="sel tf-sel" tabindex="-1" disabled aria-label="Timeframe" title="${esc(d ? `This condition reads ${d.why}, so it reads the daily bars.` : 'Added on the screen\'s timeframe.')}"><option selected>${esc(optName(cur))}</option></select></span>`;
  const list = offered().filter(tf => !longer(base, tf));
  return `<span class="tf-add"><select class="sel tf-sel" tabindex="-1" ${attrs} aria-label="Timeframe" title="${esc(`The bars this condition reads: the screen's timeframe (${tfName(base)}) or a higher one.`)}">${options(list, cur, tf => capAllowsAdd(tf))}</select></span>`;
}

/* ---- changes ----------------------------------------------------------------------------------------------------- */

/** a new base: a card's own timeframe stays only above it (the worker refuses one shorter than the base) */
export function setBase(tf: string) {
  if (!known(tf) || tf === S.timeframe) return;
  S.timeframe = tf;
  for (const c of S.cards) { const own = ownTf(c.tf, tf); if (own) c.tf = own; else delete c.tf }
  ui.markDirty(); ui.refresh('all');
}
/** a card's timeframe: the base clears its own */
export function setCardTf(c: Card, tf: string) {
  if (!known(tf)) return;
  const own = ownTf(tf);
  if (own === c.tf) return;
  if (own) c.tf = own; else delete c.tf;
  delete S.errors[c.id]?.tf;
  ui.markDirty(); ui.refresh('conds');
}
/** the page's change handler for its timeframe selects (app.ts, before the universe's and the builder's) */
export function onTimeframeField(el: HTMLElement): boolean {
  const v = (el as HTMLSelectElement).value;
  if (el.dataset.tfbase != null) { setBase(v); return true }
  const id = el.dataset.ctf;
  if (id != null) { const c = S.cards.find(x => x.id === id); if (c) setCardTf(c, v); return true }
  return false;
}
