/* EXEC-INV-AUTO (user 2026-12-07, "B, B"; EXEC-TERMINAL-INV-UI): Broker inventory's default brokers, "3 penggerak + 2 (was 4 + 3)
   penjual", for the Terminal's right panel, FL52 and FL23. The rule itself (the pool, the Corr. of Broker P&L, the movers,
   the sellers, the fill) is calc/invPick.ts, one implementation the Backtest's point-in-time FL23 shares; this module
   feeds it the panel's broker sessions and closes, and holds the list rules of the three places (`growList`: the
   user's saved list kept, the rule's brokers added; user 2026-12-07 B, "A, ketiganya"). */
import { entryString, parseEntry, typeOfInvestors } from '../../../shared/broker-entries';
import type { BrokerRow } from './types';
import { viewFollower, type FollowOptions } from '../app/viewFollow';
import { InvPick, closeReturn, type PickOptions, type PickResult } from '../calc/invPick';

export { POOL, MOVERS, SELLERS, PICK_MAX, LIST_MAX, corrDaily, type PoolRow, type PickResult } from '../calc/invPick';

/** the daily price sessions, oldest first (the closes the Corr. reads) */
export interface PriceDays { d: string[]; c: number[] }
/** one broker session of the period: its date and its rows [broker, investor, board, bv, sv, bl, sl] */
export interface PickDay { date: string; rows: BrokerRow[] }
/** the investor types and boards counted; null = every one */
export interface PickChoice { investors: readonly string[] | null; boards: readonly string[] | null }

/** the default brokers of the period `days` (calc/invPick.ts); `price` the daily closes (none: no Corr., so the largest
    net buyers fill the movers' places). A broker side's rows are summed over the chosen boards (Broker P&L reads the
    Regular board only). */
export function pickInventory(days: readonly PickDay[], price: PriceDays | null, o: PickChoice & PickOptions): PickResult {
  const inv = o.investors ? new Set(o.investors) : null, brd = o.boards ? new Set(o.boards) : null;
  const codes: string[] = [], at = new Map<string, number>(), invAt = new Map<string, number>();
  for (const day of days) for (const r of day.rows) if (!at.has(r[0])) { at.set(r[0], codes.length); codes.push(r[0]) }
  const P = new InvPick(codes, o), closeAt = new Map<string, number>();
  if (price) price.d.forEach((d, k) => closeAt.set(d, k));
  for (const day of days) {
    P.begin();
    for (const r of day.rows) {
      if (brd && !brd.has(r[2])) continue;
      P.traded(r[3]);
      if (inv && !inv.has(r[1])) continue;
      let v = invAt.get(r[1]); if (v === undefined) { v = invAt.size; invAt.set(r[1], v) }
      P.row(at.get(r[0])!, v, r[3], r[4], r[5], r[6]);
    }
    const k = price ? closeAt.get(day.date) : undefined;
    P.end(k === undefined || !price ? null : closeReturn(price.c[k], k > 0 ? price.c[k - 1] : null));
  }
  return P.pick();
}

/** the period's broker sessions: the broker dates from `from` to `to` (inclusive) with their rows */
export function pickDays(dates: readonly string[], rowsOf: (k: number) => BrokerRow[], from: string, to: string): PickDay[] {
  const out: PickDay[] = [];
  for (let k = 0; k < dates.length; k++) if (dates[k] >= from && dates[k] <= to) out.push({ date:dates[k], rows:rowsOf(k) });
  return out;
}

/** the settle timer of the lists that follow the chart (EXEC-INV-AUTO Q2 B: "dipilih ulang otomatis setiap rentang
    tampilan berhenti bergeser (jeda ~0,5 s)"): `moved` (the visible range changed) arms `apply` `quiet` ms later (500:
    nothing flickers while the chart moves; a glide after a throw is moves, so it counts from the glide's last frame),
    or `hold` ms (1000) after the last move while a pointer is still held: a drag that stopped with the button down is
    a view that stopped (app/viewFollow.ts, ERRORS M538 U1, the same timer as the indicators that follow the view;
    C1207-I02: never while a held pointer still moves the view, not never while one is held) */
export function listFollower(apply: () => void, { quiet = 500, hold = 1000, timers }: FollowOptions = {}) {
  return viewFollower(apply, { quiet, hold, timers });
}
/** two lists with the same codes in the same order */
export const sameList = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, k) => x === b[k]);

/* EXEC-TERMINAL-INV-UI (user 2026-12-07, B: "Tetap hormati daftar tersimpan + kalau bergeser dan ada broker yg belum ada
   di daftar tersimpan, maka will auto add"; "1. A" at most 10 lines on FL52, "2. B" the added brokers accumulate; then
   "A, ketiganya": the same rule for the right panel (7), FL23 (7) and FL52 (10)). One list of the three places is:
   - `saved`: the brokers the user put on it (a pick, the broker filter, Settings, a saved layout or preset; a broker
     whose "auto" mark was clicked, Keep); never removed by the rule;
   - `auto.add`: the brokers the rule added, in the order added, after the saved ones;
   - `auto.off`: the brokers the user removed (dismissed): the rule does not add them again to this list.
   The list drawn is saved then added, at most `cap`. Each time the view settles (In view) or a period is picked (Select
   on chart), `growList` runs the 3 + 2 rule's brokers of that period through it: a broker not on the list and not
   dismissed is added; the brokers added before stay while there is room. On a full list (user 2026-12-07, "Opsi B:
   broker 'auto' yang paling lama diganti oleh broker baru dari kriteria. Broker tersimpan tidak pernah tersentuh. Panel
   jadi benar-benar mengikuti chart.") the oldest added broker the rule did not choose this time makes room for the new
   one; a saved broker never does, and an added broker the rule chose again stays. `repick` (the Auto control) empties
   the added and dismissed brokers and adds the rule's of the period again. */
/* Auto-pick (the user 2026-12-07, "4 OK": the Auto control becomes a switch, as "Select on chart"): `on` false freezes the
   list (the view adds nothing, no added broker rotates out); switched on again it chooses again (repick). The user's own
   edits (×, Keep, a pick) do not switch it: the rule keeps adding around the saved brokers ("Tetap hormati daftar
   tersimpan + ... will auto add"). Absent = on. */
/** `kept` (UD170, the user 2026-12-09: "ketika di klik mungkin A jadi blur, di klik lagi jadi terang"): the saved brokers
    that were added by the rule and kept with a click on their A; a second click gives them back to the rule */
export interface AutoPart { add: string[]; off: string[]; on?: boolean; kept?: string[] }
export interface GrowList { saved: string[]; auto: AutoPart }
export const NO_AUTO: AutoPart = Object.freeze({ add:[], off:[] }) as AutoPart;
const uniq = (xs: Iterable<string>) => [...new Set(xs)];
/* EXEC-FL-UPDATE (UD270): a saved broker of FL23 or FL52 may carry its investor type ("AK:F", shared/broker-entries.ts); the
   rule's brokers are codes. A broker is one broker whatever its type: the rule does not add AK beside a saved "AK:F", and
   a dismissed "AK:F" keeps AK off. A group ("@inst:D") is its own entry. */
const codeOf = (x: string) => parseEntry(x)?.code ?? x;
const codes = (xs: readonly string[]) => new Set(xs.map(codeOf));
/** the list drawn: the saved brokers, then the added ones (a broker saved with its type is not drawn twice), at most `cap` */
/* ERRORS M765 (check round agents_20261215-flupdate-r1, A3-04): a list holding a group (EXEC-FL-UPDATE "@inst:D") takes no
   broker the rule picks, as box A never mixes brokers and groups; a saved or preset group list drew both */
const holdsGroup = (l: GrowList) => l.saved.some(x => x.startsWith('@'));
export const drawnList = (l: GrowList, cap: number): string[] => { if (holdsGroup(l)) return l.saved.slice(0, cap); const s = codes(l.saved); return uniq([...l.saved, ...l.auto.add.filter(b => !s.has(codeOf(b)))]).slice(0, cap) };
/** whether broker b is on the list because the rule added it */
export const isAuto = (l: GrowList, b: string) => !l.saved.includes(b) && l.auto.add.includes(b);
/** whether broker b is on the list because its A was clicked (kept from the rule; its A drawn faded) */
export const isKept = (l: GrowList, b: string) => l.saved.includes(b) && !!l.auto.kept?.includes(b);
const notKept = (a: AutoPart, b: string): AutoPart => (a.kept?.includes(b) ? { ...a, kept:a.kept.filter(x => x !== b) } : a);
/** the rule's brokers of a period (`picks`, in the rule's order) added to the list: not twice, not a dismissed one, while
    the list draws fewer than `cap` */
export function growList(l: GrowList, picks: readonly string[], cap: number): GrowList {
  if (l.auto.on === false || holdsGroup(l)) return l;      // Auto-pick off, or a group list (M765): the list stays as it is
  const sv = codes(l.saved), off = codes(l.auto.off), add = l.auto.add.filter(b => !sv.has(codeOf(b))), on = new Set([...sv, ...add.map(codeOf)]), now = new Set(picks);
  for (const b of picks) {
    if (on.has(b) || off.has(b)) continue;
    if (on.size >= cap) {                                  // full: the oldest added broker not chosen this time leaves
      const k = add.findIndex(x => !now.has(x));
      if (k < 0) break;                                    // only saved brokers, or added ones chosen again: none leaves
      on.delete(codeOf(add[k])); add.splice(k, 1);
    }
    add.push(b); on.add(b);
  }
  return { saved:[...l.saved], auto:{ ...l.auto, add, off:[...l.auto.off] } };
}
/** whether Auto-pick is on (absent: on) */
export const autoOn = (l: GrowList) => l.auto.on !== false;
/** Auto-pick switched off: the list as it is, frozen */
export const autoOff = (l: GrowList): GrowList => ({ saved:[...l.saved], auto:{ ...l.auto, add:[...l.auto.add], off:[...l.auto.off], on:false } });
/** Keep: an added broker becomes one of the user's */
export function keepBroker(l: GrowList, b: string): GrowList {
  if (!isAuto(l, b)) return l;
  return { saved:[...l.saved, b], auto:{ ...l.auto, add:l.auto.add.filter(x => x !== b), kept:[...(l.auto.kept ?? []), b] } };
}
/** UD170: a kept broker's A clicked again: it leaves the saved list and is the rule's again (added, last) */
export function unkeepBroker(l: GrowList, b: string): GrowList {
  if (!isKept(l, b)) return l;
  const a = notKept(l.auto, b);
  return { saved:l.saved.filter(x => x !== b), auto:{ ...a, add:[...a.add.filter(x => x !== b), b] } };
}
/** the user removed b (×, the filter, Settings): off the list, and not added again by the rule */
export function dropBroker(l: GrowList, b: string): GrowList {
  const a = notKept(l.auto, b);
  return { saved:l.saved.filter(x => x !== b), auto:{ ...a, add:a.add.filter(x => x !== b), off:uniq([...a.off, b]) } };
}
/** EXEC-REFINE-23DEC D9: the user took one line off a split broker (`side`, its Foreign or its Domestic clients): the broker stays with
    its other clients, as the user's entry with its type ("KZ" less D: "KZ:F") in the place it had; a broker of that type alone
    leaves the list as with × on its one line (dropBroker) */
export function dropSide(l: GrowList, b: string, side: 'F' | 'D', investors?: unknown): GrowList {
  const e = parseEntry(b), t = e ? e.type ?? typeOfInvestors(investors) : null; if (!e || t !== 'FD') return dropBroker(l, b);
  const rest = entryString({ ...e, type:side === 'F' ? 'D' : 'F' }), a = notKept(l.auto, b);
  return { saved:l.saved.includes(b) ? l.saved.map(x => (x === b ? rest : x)) : [...l.saved, rest], auto:{ ...a, add:a.add.filter(x => x !== b) } };
}
/** the user added b: one of the user's (no longer dismissed); on a full list the oldest added broker makes room, else
    the oldest saved one (the user's own choice of a new broker) */
export function addBroker(l: GrowList, b: string, cap: number): GrowList {
  if (l.saved.includes(b)) return l;
  /* D9: a broker on the list with one type of its clients, added again: the same place, every type of it (never two entries of one) */
  if (l.saved.some(x => codeOf(x) === b)) return { ...l, saved:uniq(l.saved.map(x => (codeOf(x) === b ? b : x))) };
  let saved = [...l.saved, b], add = l.auto.add.filter(x => x !== b);
  const off = l.auto.off.filter(x => x !== b);
  while (saved.length + add.length > cap) { if (add.length) add = add.slice(1); else saved = saved.slice(1) }
  return { saved, auto:{ ...notKept(l.auto, b), add, off } };
}
/* EXEC-ADD-BROKER (UD650): the Add broker list of an indicator's row and box (ui/brokerAdd.ts) */
/** whether the list draws this broker (a broker listed with one type of its clients counts) */
export const holdsBroker = (l: GrowList, code: string, cap: number) => drawnList(l, cap).some(x => codeOf(x) === code);
/** a tick of that list: on, the broker is one of the user's (addBroker: never taken off by the rule); off, every entry of the
    broker leaves as by its × (dropBroker: not added again by the rule) */
export const tickBroker = (l: GrowList, code: string, on: boolean, cap: number): GrowList =>
  on ? addBroker(l, code, cap) : drawnList(l, cap).filter(x => codeOf(x) === code).reduce((m, x) => dropBroker(m, x), l);
/** the list after the user set it to `codes` (the filter, Settings, a window's list): the ones that left are dismissed,
    the new ones are the user's; the others keep their kind */
export function setBrokers(l: GrowList, codes: readonly string[], cap: number): GrowList {
  const now = drawnList(l, cap);
  let out = l;
  for (const b of now) if (!codes.includes(b)) out = dropBroker(out, b);
  for (const b of codes) if (!now.includes(b)) out = addBroker(out, b, cap);
  return out;
}
/** Auto: the added and dismissed brokers emptied, the rule's of the period added again */
export const repick = (l: GrowList, picks: readonly string[], cap: number): GrowList => growList({ saved:l.saved, auto:{ add:[], off:[], ...(l.auto.kept?.length ? { kept:[...l.auto.kept] } : {}) } }, picks, cap);
/** an indicator's list (FL23, FL52) in its parameters: `brokers` the saved list (its token, `auto_c` or `panel`, while
    the user has saved none), `brokers_auto` the added and dismissed brokers with the ticker they belong to (a list is
    the ticker's, EXEC-INV-PER-TICKER: on another ticker the auto part starts empty) */
export function growOf(p: any, symbol: string): GrowList {
  const a = p?.brokers_auto;
  return { saved:Array.isArray(p?.brokers) ? p.brokers.filter((x: unknown) => typeof x === 'string') : [],
    auto:a && a.t === symbol ? { add:Array.isArray(a.add) ? a.add : [], off:Array.isArray(a.off) ? a.off : [], ...(a.on === false ? { on:false } : {}),
      ...(Array.isArray(a.kept) && a.kept.length ? { kept:a.kept.filter((x: unknown) => typeof x === 'string') } : {}) } : NO_AUTO };
}
/** user 2026-12-07 ("Opsi B: saat dibuka, ubah sekali menjadi otomatis, karena broker itu dulu bukan pilihan Anda"): an FL23
    saved before EXEC-TERMINAL-INV-UI holds the brokers the old rule froze into it when it was added (2 net buyers + 1
    net seller, EXEC-BROKER-INV-PANEL "3B"), not a list the user chose. Such a list is the only one without
    `brokers_auto` (every list saved since carries it: growParams writes it with any saved broker), so on opening it
    becomes the rule's list once: the token, and `brokers_auto` empty, which marks it converted (a later Keep or pick
    is the user's and stays). FL52's lists were the user's (its automatic list was a token) and are not touched. */
export function convertFrozen(p: Record<string, any>, token: string, symbol: string): Record<string, any> {
  if (token !== 'auto_c' || !Array.isArray(p?.brokers) || p.brokers_auto) return p;
  const { brokers_ticker: _, ...rest } = p;
  return { ...rest, brokers:token, brokers_auto:{ t:symbol, add:[], off:[] } };
}
/** the parameters that hold list `l` (growOf's inverse) */
export const growParams = (l: GrowList, token: string, symbol: string) =>
  ({ brokers:l.saved.length ? [...l.saved] : token, brokers_auto:{ t:symbol, add:[...l.auto.add], off:[...l.auto.off], ...(l.auto.on === false ? { on:false } : {}),
    ...(l.auto.kept?.length ? { kept:[...l.auto.kept] } : {}) } });
