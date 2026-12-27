/* What a number field of an indicator's settings says when it does not take the number as typed (ERRORS M1412: B1-F4, B1-F5,
   B3-F5, B4-F13, B5-F6). Each case has its own words, the field its own rule:
   - nothing typed, or no number: the value it had stays ("Kept 50: the field was empty"), never the default;
   - at or below a bound the value must be above: the value it had stays, the bound named once ("Kept 100: enter a number above 0");
   - outside the range: the nearest allowed value ("Set to 5,000: the allowed range is 1–5,000"; without an upper bound "enter 1 or more");
   - inside the range but not whole in a field of whole numbers: rounded, and said so ("Rounded to 21: whole numbers only"). */
export interface FieldRule { min: number; max: number; minExclusive?: boolean; whole: boolean }
/** a bound this large is no bound (the registries' "none") */
export const NO_MAX = 1e12;
export interface FieldRead { value: number; note: string }

export function readField(typed: number | null, had: number, f: FieldRule, show: (v: number) => string, why = 'the field was empty'): FieldRead {
  if (typed === null || !Number.isFinite(typed)) return { value: had, note: `Kept ${show(had)}: ${why}` };
  if (f.minExclusive && typed <= f.min) return { value: had, note: `Kept ${show(had)}: enter a number above ${show(f.min)}` };
  const whole = f.whole ? Math.round(typed) : typed, value = Math.min(f.max, Math.max(f.min, whole));
  if (value === typed) return { value, note: '' };
  if (typed >= f.min && typed <= f.max) return { value, note: `Rounded to ${show(value)}: whole numbers only` };
  return { value, note: `Set to ${show(value)}: ${f.max >= NO_MAX ? `enter ${show(f.min)} or more` : f.min <= -NO_MAX ? `enter ${show(f.max)} or less` : `the allowed range is ${show(f.min)}–${show(f.max)}`}` };
}

/* Two bounds of one indicator must not cross (ERRORS M1412, B2-F18: EDGE ATR Score took an upper bound below its lower one and
   its colours and signals turned over). Derived from the parameter names, as "fast < slow" is: an "upper" beside its
   "lower", an overbought level ("ob_") beside its oversold one ("os_"). [the lower one's key, the upper one's] */
export function boundPairs(keys: readonly string[]): [string, string][] {
  const has = new Set(keys), out: [string, string][] = [];
  for (const k of keys) {
    const low = /(^|_)upper(_|$)/.test(k) ? k.replace(/(^|_)upper(_|$)/, '$1lower$2') : /(^|_)ob(_|$)/.test(k) ? k.replace(/(^|_)ob(_|$)/, '$1os$2') : null;
    if (low && has.has(low)) out.push([low, k]);
  }
  return out;
}

/* A multiplier the registry gives no upper bound (ERRORS M1412, B1-F13: Supertrend's factor took 999,999 and drew a level of
   −59,692,855): 100 at most, by its name. A scale (Volume Scale, a display multiplier, a divisor) is a unit, not a
   multiplier of a band, and keeps none. The registry's own bound always wins. */
export const MULTIPLIER_MAX = 100;
export const maxOf = (q: { k: string; type: string; max?: number }): number | undefined => q.max
  ?? (q.type === 'number' && /(^|_)(multiplier|mult|factor|threshold)(_|$)/.test(q.k) && !/(^|_)(display|scale|divisor)(_|$)/.test(q.k) ? MULTIPLIER_MAX : undefined);
