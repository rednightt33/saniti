/* User 2026-11-01 (US10Y screenshot: Flow indicators "Loading broker data", "Volume 0", "No volume for this ticker" on a
   bond chart): "kalau kita buka chart obligasi ... hanya chart aja. Tanpa indikator lain-lain. Kecuali memang indikator
   tersebut berkaitan dengan indikator technical".

   ERRORS M332: the saved indicator list is one list for every ticker, and it was drawn on any ticker whether or not the
   ticker has the data the indicator reads. The rule here is general: an indicator (and the base volume histogram) is
   drawn only on a ticker that has every input it reads. The inputs a ticker has are derived from its loaded data, not
   from a list of asset kinds, so a bond, an index without volume, or a later dataset (macro, cross-asset) is covered
   without a change here:
     O H L C  the candles' prices (every published price row has the four);
     V        a volume on at least one candle (a bond's files carry none: publisher fi_doc, v is always null);
     flow     the ticker's broker and events files (live: the page asks for them, M.later; a bond has none);
     single   the broker rows are one security's (EXEC-IHSG-FLOW, user go 2026-11-03: "Sembunyikan"): an index's rows are
              the market aggregate, where lots of different stocks do not add up and a Rupiah-per-share price is not
              its level, so the Flow indicators built on lots or average prices need it (app/flowIndicators.ts
              SINGLE_SECURITY).
     asset, perp, perpSpot   an instrument of the asset door; its perpetual contract's figures are published; its spot trades with them
              (EXEC-ASSET-DERIVATIVES; a registry row names them in `needs`).
   An indicator's needs come from its definition: the registry's `req` letters (indRegistry.json), Flow for the Flow
   indicators and the broker lines. An indicator the ticker cannot feed is kept in the saved list (parked), not
   deleted: it comes back on the next ticker that has its data. */
import type { MarketData } from './types';

export type Input = 'O' | 'H' | 'L' | 'C' | 'V' | 'flow' | 'single' | 'asset' | 'perp' | 'perpSpot';
/** every input a stock with broker files has */
export const ALL_INPUTS: ReadonlySet<Input> = new Set<Input>(['O', 'H', 'L', 'C', 'V', 'flow', 'single']);

/** the inputs the loaded ticker has */
export function inputsOf(M: Pick<MarketData, 'mode' | 'ohlc' | 'volume' | 'later' | 'index' | 'market' | 'perpetual'>): Set<Input> {
  const have = new Set<Input>();
  const ok = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
  if (M.ohlc.some(b => ok(b.open))) have.add('O');
  if (M.ohlc.some(b => ok(b.high))) have.add('H');
  if (M.ohlc.some(b => ok(b.low))) have.add('L');
  if (M.ohlc.some(b => ok(b.close))) have.add('C');
  if (M.volume.some(v => !v.none && ok(v.value))) have.add('V');
  if (M.mode !== 'live' || M.later) have.add('flow');     // the reference fixture carries its own broker data
  if (!M.index) have.add('single');
  if (M.market) have.add('asset');
  if (M.perpetual) have.add('perp');
  if (M.perpetual?.spot) have.add('perpSpot');
  return have;
}

/** what an indicator definition reads: `needs` when it says so, Flow for a Flow indicator, else its registry letters
    ("HLCV": high, low, close, volume); a definition that names nothing reads the close */
export function needsOf(def: { needs?: Input[]; flow?: boolean; single?: boolean; reg?: { req?: string; needs?: string[] } } | null | undefined): Input[] {
  if (!def) return [];
  if (def.needs) return def.needs;
  if (def.reg?.needs) return def.reg.needs as Input[];
  if (def.flow) return def.single ? ['flow', 'single'] : ['flow'];
  const req = String(def.reg?.req || 'C').toUpperCase();
  return [...new Set([...req].filter((c): c is Input => 'OHLCV'.includes(c)))];
}

/** the inputs an indicator reads that the ticker lacks (empty: it can be drawn) */
export const lacking = (needs: Input[], have: ReadonlySet<Input>) => needs.filter(n => !have.has(n));
export const fits = (needs: Input[], have: ReadonlySet<Input>) => lacking(needs, have).length === 0;

/** a saved list split into the entries drawn on this ticker and the ones kept for another (with their place, so a
    save writes the list back in its order) */
export function splitSaved<T>(saved: T[], fitsEntry: (o: T) => boolean) {
  const drawn: T[] = [], parked: { at: number; o: T }[] = [];
  saved.forEach((o, at) => fitsEntry(o) ? drawn.push(o) : parked.push({ at, o }));
  return { drawn, parked };
}
/** 3f round 2 CRIT-1 (FUTURE_PLAN.md "Before the first lab item or tab"; the user's go 2026-11-22, "termasuk butir 4 yang
    menyentuh kode tata letak Terminal"): a saved list's entries split into the drawn and the parked, where an entry whose
    definition this build lacks (a lab indicator, which the public build of the live site does not hold; the preferences
    are shared by owner, not by site) is parked as it is, never dropped, so saving the list keeps it for the build that
    has it. `migrate` runs first (an old id may become a known one), `prepare` only on known entries. Something that is
    not an object with a string `def` is no entry. */
export function restoreSaved<T extends { def: string }>(saved: unknown, migrate: (o: T) => T, known: (id: string) => boolean,
                                                       prepare: (o: T) => T, drawable: (o: T) => boolean) {
  const entries = (Array.isArray(saved) ? saved : [])
    .filter((o): o is T => !!o && typeof o === 'object' && typeof (o as { def?: unknown }).def === 'string')
    .map(migrate).map(o => known(o.def) ? prepare(o) : o);
  return splitSaved(entries, o => known(o.def) && drawable(o));
}
/** The Terminal's restore of a saved list (src/app/indicators.ts restore, whose only logic is this call): each entry is
    drawn when this build knows its definition and the ticker can feed it, else parked at its place; and an entry whose
    migration, preparation or drawing throws is parked as it was saved too (its test-out, wf_c72ae04c-a73 CRIT-1: one
    throwing build() ended the loop, and the save after the restore wrote the list without the entries after it). So the
    list saved after a restore holds every entry that was saved: the drawn ones and the parked ones (withParked).
    `draw` returns whether the entry is now held by the chart's list (it may throw after taking it: then it is held and
    the caller says so). Returns the parked entries. */
export function restoreList<T extends { def: string }>(saved: unknown, migrate: (o: T) => T, known: (id: string) => boolean,
                                                      prepare: (o: T) => T, drawable: (o: T) => boolean,
                                                      draw: (o: T) => boolean): { at: number; o: T }[] {
  const parked: { at: number; o: T }[] = [];
  const entries = (Array.isArray(saved) ? saved : [])
    .filter((o): o is T => !!o && typeof o === 'object' && typeof (o as { def?: unknown }).def === 'string');
  entries.forEach((raw, at) => {
    let o = raw, held = false;
    try {
      o = migrate(raw);
      if (known(o.def)) o = prepare(o);
      held = known(o.def) && drawable(o) && draw(o);
    } catch { held = false }
    if (!held) parked.push({ at, o });
  });
  return parked;
}
/** the list to save: the drawn entries with the parked ones back at their places */
export function withParked<T>(drawn: T[], parked: { at: number; o: T }[]): T[] {
  const out = [...drawn];
  for (const p of [...parked].sort((a, b) => a.at - b.at)) out.splice(Math.min(p.at, out.length), 0, p.o);
  return out;
}
