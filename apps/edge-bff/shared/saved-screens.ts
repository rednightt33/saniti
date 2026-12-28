/* The screens a person saved (`scrn.saved`, shared/edge-session.ts; the server copies them to the account): one rule for the two pages that write them, the Screener ("Save
   screen") and the AI Screener ("Save screen" under an answer, UD969). What is kept is the conditions and the filters, never the stocks found.
   A screen is kept without what says nothing (no second number, no list chosen, the day's candles), so that fifty screens of a plan fit the 64 KB an account's value has
   (app/preferences.py VALUE_BYTES). The filter bar's numbers and every setting are kept as they are: a default that changes later changes no saved screen. One kept whole,
   as before 27 December 2026, reads the same. */
import PUBLIC from '../screener2/src/public.json' with { type: 'json' };
const COND: Record<string, unknown> = { v2: null, sh: 0, two: 0, pick: '', tf: 'daily', on: true };
// the filter bar's start, but its two numbers, which every screen keeps as they are
const { adv: _adv, price: _price, ...UNI } = PUBLIC.uni as Record<string, unknown>;
const without = <T extends object>(x: T, none: Record<string, unknown>): T => Object.fromEntries(Object.entries(x).filter(([k, v]) => !(k in none) || JSON.stringify(v) !== JSON.stringify(none[k]))) as T;
type Def = { cards: object[]; uni?: object };
export const slim = <T extends Def>(d: T): T => ({ ...d, cards: d.cards.map(c => without(c, COND)), uni: without(d.uni ?? {}, UNI) });
export const whole = <T extends Def>(d: T): T => structuredClone({ ...d, cards: d.cards.map(c => ({ ...COND, ...c })), uni: { ...UNI, ...d.uni } });

export interface Saved { id: string; name: string; /** the day, "27 Dec" */ when: string; d: any }
export const savedScreens = (): Saved[] => { try { const x = JSON.parse(localStorage.getItem('scrn.saved')!); return Array.isArray(x) ? x : [] } catch { return [] } };
/** whether the browser took it */
export const putSaved = (xs: Saved[]): boolean => { try { localStorage.setItem('scrn.saved', JSON.stringify(xs)); return true } catch { return false } };
/** what saving under this name does, or ''; `own`: the screen that is open, saved again under its name, needs no word */
export const nameSays = (name: string, own = ''): string => savedScreens().some(x => x.name === name.trim() && x.id !== own) ? 'A screen with this name exists. Saving replaces it.' : '';
/** a value is counted as the text of a JSON string: every quote escaped, a name in UTF-8. A longer one is not taken by the server, so the saved screens stay under it */
const MOST = 65_000, bytes = (v: unknown) => new TextEncoder().encode(JSON.stringify(JSON.stringify(v))).length;
/** saves a screen first in the list, over the one of its name; `most`: how many the plan keeps. The text is why it was not saved */
export function keepScreen(name: string, d: Def, most: number): Saved | string {
  const n = name.trim(); if (!n) return 'Give the screen a name.'; const now = savedScreens(), old = now.find(x => x.name === n), it: Saved = { id: old?.id ?? Math.random().toString(36).slice(2, 9), name: n, when: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), d: slim(d) }, next = [it, ...now.filter(x => x !== old)];
  if (!old && next.length > most) return `Your plan keeps ${most} saved ${most === 1 ? 'screen' : 'screens'}. Delete one you no longer use, or save over one by its name.`;
  if (bytes(next) > MOST) return 'Your saved screens are full. Delete one you no longer use, then save again.';
  return putSaved(next) ? it : 'This browser does not allow saving. Turn on its site data for EDGE, then save again.';
}
