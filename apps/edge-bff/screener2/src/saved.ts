/* A saved screen as it is kept: without what says nothing (no second number, no list chosen, the day's candles), so that fifty screens of a plan fit
   the 64 KB an account's value has (app/preferences.py VALUE_BYTES). The filter bar's numbers and every setting are kept as they are: a default that
   changes later changes no saved screen. One kept whole, as before 27 December 2026, reads the same. */
import type { Cond, Uni } from './api.ts';
import PUBLIC from './public.json';
const COND: Partial<Cond> = { v2: null, sh: 0, two: 0, pick: '', tf: 'daily', on: true };
// the filter bar's start, but its two numbers, which every screen keeps as they are
const { adv: _adv, price: _price, ...UNI } = PUBLIC.uni as unknown as Uni;
const without = <T extends object>(x: T, none: Partial<T>): T => Object.fromEntries(Object.entries(x).filter(([k, v]) => !(k in none) || JSON.stringify(v) !== JSON.stringify((none as any)[k]))) as T;
type Kept = { cards: Cond[]; uni?: Partial<Uni> };
export const slim = <T extends Kept>(d: T): T => ({ ...d, cards: d.cards.map(c => without(c, COND)), uni: without(d.uni ?? {}, UNI) });
export const whole = <T extends Kept>(d: T): T => structuredClone({ ...d, cards: d.cards.map(c => ({ ...COND, ...c })), uni: { ...UNI, ...d.uni } });
