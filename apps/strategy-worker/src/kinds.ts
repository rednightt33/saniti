/* The condition kinds (EXEC-STRATEGY-ENGINE A): each answers, at the close of any 5-minute candle and from closed candles only,
   whether it holds, how far it is, and in which words. A new setup of existing kinds is data; a new kind is one entry of KINDS
   and its tests. No setup, ticker or timeframe is named here. The formulas are the Terminal's own (terminal/src/calc).

   dist: 0 when the condition holds, else how far (any unit: it is only compared with the ticker's own past, nearness.ts), or
   null when nothing can be measured yet (a new swing high has to form first): farther than any distance.
   grid: the seconds between two readings (its timeframe), so an hourly reading counts once an hour. */
import { F, ema, rma } from '../../edge-bff/terminal/src/calc/indicators.ts';
import '../../edge-bff/terminal/src/calc/edgeIndicators.ts';
import registry from '../../edge-bff/terminal/src/data/indRegistry.json' with { type: 'json' };
import { higher, HOUR, STEP, TF_S } from './bars.ts';
import type { Bars, Higher } from './bars.ts';
import type { StepSpec } from './setups.ts';

export type Nn = number | null;
export interface Say { now: string; needs: string; val: string; short: string }
export interface Pane { kind: 'dots' | 'line'; name: string; tf_s: number; t: number[]; v: Nn[]; band?: Nn[]; hot?: (0 | 1)[]; ref?: number; decimals: 'price' | 0; now: string; below: boolean }
export interface Cond {
  spec: StepSpec; grid: number; title: string; rule: string;
  /** the indicator it reads: its name, three letters, a shorter name between them where the name is long; and what it waits for there */
  ind: readonly [string, string, string?]; ev: string;
  /** the indicator's key in the Terminal's list, where `ind` is not its whole name: the page's card says that name (`official`) */ reads?: string;
  met: (i: number) => boolean;
  dist: (i: number) => Nn;
  say: (i: number) => Say;
  /** the words of a met condition (the value it was met at) */
  metAs: (i: number) => { val: string; needs: string };
  /** the price that would meet it, to draw as a level */
  level?: (i: number) => { v: number; word: string } | null;
  /** the price it was met at and the candle that price comes from, to draw as a segment */
  from?: (i: number) => { v: number; at: number } | null;
  /** an event by the index of its own timeframe's candle: a kind that can be the first trigger of a sequence (engine.ts) */
  holds?: (j: number) => boolean;
  /** what its events are counted in, when not "times" */ unit?: string;
  pane?: (i: number) => Pane; line?: { name: string; v: (i: number) => Nn };
}

/** an indicator's name as the Terminal lists it */
const NAMES = new Map((registry as { key: string; name: string }[]).map(q => [q.key, q.name]));
export const official = (key: string): string => { const n = NAMES.get(key); if (!n) throw new Error(`${key} is not in the Terminal's list of indicators.`); return n };
const M = '−';
export const num = (v: number, d: number): string => { const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }); return (v < 0 && Number(s.replace(/,/g, '')) !== 0 ? M : '') + s };
/** what is left, in percent: 0.1% to 9.9%, then whole percents */
const away = (p: number) => { const a = Math.max(.1, Math.abs(p)); return `${num(a, a < 9.95 ? 1 : 0)}%` };
const ago = (s: number) => s >= HOUR ? `${Math.floor(s / HOUR)}h ago` : `${Math.max(1, Math.round(s / 60))}m ago`;
/** a reading and its limit in words: where both would be written alike ("Now −50, needs under −50") the one that was rounded takes as many more decimals as tell them apart */
function apart(v: number, limit: number, d: number): [string, string] {
  let k = d; while (k < d + 6 && v !== limit && num(v, k) === num(limit, k)) k++;
  const say = (q: number) => num(q, Math.abs(Number(q.toFixed(d)) - q) < 1e-12 ? d : k); return [say(v), say(limit)];
}
const flag = (s: ArrayLike<Nn>, i: number) => i >= 0 && s[i] === 1;

/** one ticker's candles and what the conditions share: a series is computed once however many setups read it */
export class Series {
  readonly b: Bars; readonly dec: number;
  private kept = new Map<string, unknown>();
  constructor(b: Bars, dec: number) { this.b = b; this.dec = dec }
  once<T>(key: string, make: () => T): T { if (!this.kept.has(key)) this.kept.set(key, make()); return this.kept.get(key) as T }
  high(tf: string): Higher { return this.once(`tf|${tf}`, () => higher(this.b, TF_S[tf])) }
  /** the candles of a timeframe and, per 5m candle, the index of the newest one closed at its close */
  of(tf: string): { b: Bars; at: (i: number) => number } { if (TF_S[tf] === STEP) return { b: this.b, at: i => i }; const h = this.high(tf); return { b: h, at: i => i < 0 ? -1 : h.closed[i] } }
  /** the 5m candle at whose close the newest candle of a timeframe, known after candle `i`, ended */
  shut(tf: string, i: number): number {
    if (TF_S[tf] === STEP) return i; const { at } = this.of(tf), v = this.once(`shut|${tf}`, () => { const out = new Int32Array(this.b.t.length); for (let k = 0; k < out.length; k++) out[k] = k && at(k) === at(k - 1) ? out[k - 1] : k; return out }); return v[i];
  }
  f(name: string, tf: string, p: Record<string, unknown> = {}): Record<string, Nn[]> {
    return this.once(`f|${name}|${tf}|${JSON.stringify(p)}`, () => { const { b } = this.of(tf); return F[name]({ O: b.o, H: b.h, L: b.l, C: b.c, V: b.c.map(() => 1) } as any, p as any) as Record<string, Nn[]> });
  }
  ema(tf: string, n: number): Nn[] { return this.once(`ema|${tf}|${n}`, () => ema(this.of(tf).b.c, n) as Nn[]) }
  atr(tf: string, n: number): Nn[] {
    return this.once(`atr|${tf}|${n}`, () => { const { b } = this.of(tf); return rma(b.c.map((_, k) => k ? Math.max(b.h[k] - b.l[k], Math.abs(b.h[k] - b.c[k - 1]), Math.abs(b.l[k] - b.c[k - 1])) : b.h[k] - b.l[k]), n) as Nn[] });
  }
  price(v: number): string { return num(v, this.dec) }
  /** a price beside its limit, told apart */
  beside(v: number, limit: number): [string, string] { return apart(v, limit, this.dec) }
}

type Make = (x: Series, s: any) => Cond;
const words = (hi: boolean) => hi ? 'above' : 'below';
/** a close beyond a price that moves: what is left, in percent of the close (0 or less: beyond) */
const gapTo = (level: Nn, close: number, up: boolean): Nn => level === null ? null : (up ? level / close - 1 : 1 - level / close) * 100;

/** a price of its own timeframe against a level: shared by the kinds that ask "a close over/under X" */
function overLevel(x: Series, s: StepSpec, ind: string, ab: string, ev: string, title: string, rule: string, level: (j: number) => Nn, up: boolean, line?: Cond['line'], none?: { needs: string; val: string }): Cond {
  const { b, at } = x.of(s.tf), w = up ? 'over' : 'under', gap = (i: number) => { const j = at(i); return j < 0 ? null : gapTo(level(j), b.c[j], up) };
  const met = (i: number) => { const g = gap(i); return g !== null && g < 0 };
  return { spec: s, grid: TF_S[s.tf], title, rule, ind: [ind, ab], ev, met, dist: i => { const g = gap(i); return g === null ? null : Math.max(0, g) },
    say: i => { const j = at(i), g = gap(i), v = j < 0 ? null : level(j); if (g === null || v === null) return { now: j < 0 || !none ? '—' : x.price(b.c[j]), needs: none?.needs ?? 'more candles', val: none?.val ?? 'no data', short: '—' }; const [p, l] = x.beside(b.c[j], v); return { now: p, needs: `${w} ${l}`, val: met(i) ? 'holds' : `${away(g)} away`, short: away(g) } },
    metAs: i => { const j = at(i), [p, l] = x.beside(b.c[j], level(j) as number); return { val: p, needs: `${w} ${l}` } },
    level: i => { const j = at(i), v = j < 0 ? null : level(j); return v === null ? null : { v, word: `Close ${words(up)}` } }, line };
}

export const KINDS: Readonly<Record<string, Make>> = {
  /** the EDGE Volatile dot outside its band (side below: a red dot under the lower band) */
  outside_band: (x, s) => {
    const { b, at } = x.of(s.tf), v = x.f('alpha_volatile', s.tf, { ma_length: s.ma, lookback_length: s.lookback, z_multiplier: s.z }), below = s.side === 'below';
    const out = below ? v.outside_down : v.outside_up, band = below ? v.lower_z : v.upper_z, n = s.at_least ?? 1, dots = (k: number) => `${k} ${k === 1 ? 'dot' : 'dots'}`;
    const gap = (j: number): Nn => { const d = v.distance[j], q = band[j]; return j < 0 || d === null || q === null || d === undefined || q === undefined ? null : (below ? d - q : q - d) / b.c[j] * 100 };
    return { spec: s, grid: TF_S[s.tf], title: `${below ? 'Red' : 'Upper'} dots ${s.tf}`, rule: `At least ${n} ${below ? 'red ' : ''}${n > 1 ? 'dots' : 'dot'} ${below ? 'under' : 'over'} the EDGE Volatile band, ${s.tf}`, ind: ['Volatile', 'VOL'], reads: 'alpha_volatile', ev: `${below ? 'Red' : 'Upper'} dots`,
      met: i => flag(out, at(i)), dist: i => { const j = at(i); if (flag(out, j)) return 0; const g = gap(j); return g === null ? null : Math.max(0, g) },
      say: i => { const g = gap(at(i)); if (flag(out, at(i))) return { now: dots(1), needs: dots(n), val: dots(1), short: '1' }; return { now: 'none yet', needs: dots(n), val: g === null ? 'no data' : `${away(g)} away`, short: g === null ? '—' : away(g) } },
      metAs: () => ({ val: dots(n), needs: dots(n) }), holds: j => flag(out, j), unit: 'dot',
      pane: i => { const j = at(i), d = j < 0 ? null : v.distance[j], q = j < 0 ? null : band[j]; return { kind: 'dots', name: `EDGE Volatile · ${s.tf}`, tf_s: TF_S[s.tf], t: b.t, v: v.distance, band, hot: out.map(k => k === 1 ? 1 : 0), decimals: 'price', now: d === null || q === null ? '' : `${x.price(d)}, band ${x.price(q)}`, below } } };
  },
  /** a close through the last confirmed swing high (above) or low (below) */
  cross_swing: (x, s) => {
    const { b, at } = x.of(s.tf), up = s.side === 'above', v = x.f('alpha_price_structure', s.tf), lv = up ? v.swing_high : v.swing_low;
    const brk = up ? v.break_high : x.once(`brk_low|${s.tf}`, () => lv.map((q, j) => j > 0 && q !== null && lv[j - 1] !== null && b.c[j] < q && b.c[j - 1] >= (lv[j - 1] as number) ? 1 : 0) as Nn[]);
    const met = (i: number) => flag(brk, at(i)), gap = (i: number): Nn => { const j = at(i); if (j < 0) return null; const g = gapTo(lv[j], b.c[j], up); return g === null || g < 0 ? null : g };
    const word = up ? 'above' : 'below', side = up ? 'over' : 'under';
    return { spec: s, grid: TF_S[s.tf], title: `${up ? 'Breakout' : 'Breakdown'} ${s.tf}`, rule: `A close ${word} the last swing ${up ? 'high' : 'low'}, ${s.tf}`, ind: ['Price Structure', 'STR', 'Structure'], reads: 'alpha_price_structure', ev: up ? 'Breakout' : 'Breakdown', met, holds: j => flag(brk, j), dist: i => met(i) ? 0 : gap(i),
      say: i => { const j = at(i), g = gap(i); if (met(i)) { const [p, l] = x.beside(b.c[j], lv[j] as number); return { now: p, needs: `${side} ${l}`, val: `${word} now`, short: side } } return { now: j < 0 ? '—' : x.price(b.c[j]), needs: g === null ? `a new swing ${up ? 'high' : 'low'}` : `${side} ${x.price(lv[j] as number)}`, val: g === null ? `${word} now` : `${away(g)} away`, short: g === null ? side : away(g) } },
      metAs: i => { const p = x.price(lv[at(i)] as number); return { val: p, needs: `${side} ${p}` } },
      level: i => { const j = at(i), g = gap(i); return g === null ? null : { v: lv[j] as number, word: `Break ${word}` } },
      from: i => { const j = at(i), p = lv[j]; if (p === null || p === undefined) return null; const ext = up ? b.h : b.l; let k = j; while (k > 0 && j - k < 600 && ext[k] !== p) k--; return ext[k] === p ? { v: p, at: b.t[k] } : { v: p, at: b.t[j] } } };
  },
  /** the EDGE Stochastic line (WT1) beyond a level */
  oscillator_level: (x, s) => {
    const { b, at } = x.of(s.tf), w = x.f('alpha_stochastic', s.tf, { pullback_tuner: s.tuner }).wt1, below = s.side === 'below', side = below ? 'under' : 'over', L = s.level as number;
    const val = (i: number): Nn => { const j = at(i); return j < 0 ? null : w[j] }, past = (v: Nn) => v !== null && (below ? v < L : v > L), met = (i: number) => past(val(i));
    return { spec: s, grid: TF_S[s.tf], title: `${below ? 'Oversold' : 'Overbought'} ${s.tf}`, rule: `EDGE Stochastic ${side} ${num(L, 0)}, ${s.tf}`, ind: ['EDGE Stochastic', 'STO', 'EDGE Stoch'], reads: 'alpha_stochastic', ev: `${side} ${num(L, 0)}`, met, holds: j => past(w[j] ?? null), dist: i => { const v = val(i); return v === null ? null : met(i) ? 0 : Math.abs(v - L) },
      say: i => { const v = val(i), n = v === null ? '—' : apart(v, L, 0)[0]; return { now: n, needs: `${side} ${num(L, 0)}`, val: `${n} → ${num(L, 0)}`, short: n } }, metAs: i => ({ val: apart(val(i) ?? L, L, 0)[0], needs: `${side} ${num(L, 0)}` }),
      pane: i => ({ kind: 'line', name: `EDGE Stochastic · ${s.tf}`, tf_s: TF_S[s.tf], t: b.t, v: w, ref: L, decimals: 0, now: `${apart(val(i) ?? 0, L, 0)[0]}, needs ${num(L, 0)}`, below }) };
  },
  /** a candle that closes at or beyond the open of the opposite candle before it */
  candle_pattern: (x, s) => {
    const bull = s.pattern === 'bull_engulfing';
    if (!bull && s.pattern !== 'bear_engulfing') throw new Error(`candle_pattern: ${JSON.stringify(s.pattern)} is not bull_engulfing or bear_engulfing.`);
    const { b, at } = x.of(s.tf), q = bull ? 1 : -1, first = bull ? 'red' : 'green', then = bull ? 'green' : 'red', side = bull ? 'over' : 'under';
    const holds = (j: number) => j > 0 && q * (b.c[j - 1] - b.o[j - 1]) < 0 && q * (b.c[j] - b.o[j]) > 0 && q * (b.c[j] - b.o[j - 1]) >= 0, met = (i: number) => holds(at(i));
    // what the next candle needs: this one of the first colour, and a close back at its open
    const ready = (i: number) => { const j = at(i); return j >= 0 && q * (b.c[j] - b.o[j]) < 0 }, gap = (i: number) => { const j = at(i); return Math.abs(b.o[j] / b.c[j] - 1) * 100 };
    return { spec: s, grid: TF_S[s.tf], title: `Engulfing ${s.tf}`, rule: `A ${then} candle ${side} the ${first} one before it, ${s.tf}`, ind: ['Candles', 'CDL'], ev: 'Engulfing', met, holds, dist: i => met(i) ? 0 : ready(i) ? gap(i) : null,
      say: i => { const j = at(i), r = ready(i); if (met(i)) return { now: x.price(b.c[j]), needs: `${x.price(b.o[j - 1])} or ${side}`, val: 'holds', short: then }; return { now: j < 0 ? '—' : x.price(b.c[j]), needs: r ? `${x.price(b.o[j])} or ${side}` : `a ${first} candle first`, val: r ? `${away(gap(i))} away` : `${first} first`, short: r ? away(gap(i)) : first } },
      metAs: i => ({ val: x.price(b.c[at(i)]), needs: `a ${then} candle` }), level: i => ready(i) ? { v: b.o[at(i)], word: `Close ${words(bull)}` } : null };
  },
  /** an EDGE Divergence event: at this candle, or in the last `within_hours` */
  divergence: (x, s) => {
    const NAMES: Record<string, [string, string, string]> = { bull: ['bull_div', 'Bull div', 'a bull divergence'], bear: ['bear_div', 'Bear div', 'a bear divergence'], buy_a: ['buy_a', 'Buy A', 'Buy A'] }, e = NAMES[s.event as string];
    if (!e) throw new Error(`divergence: event ${JSON.stringify(s.event)} is not one of ${Object.keys(NAMES).join(', ')}.`);
    const { b, at } = x.of(s.tf), v = x.f('alpha_divergence', s.tf)[e[0]], h = s.within_hours as number | undefined;
    const since = x.once(`since|${s.tf}|${e[0]}`, () => { let k = -1; return v.map((q, j) => q === 1 ? (k = j) : k) });
    const old = (i: number): Nn => { const j = at(i), k = j < 0 ? -1 : since[j]; return k < 0 ? null : b.t[j] - b.t[k] }, met = (i: number) => { const a = old(i); return a !== null && (h ? a < h * HOUR : a === 0) };
    const span = h ? `one in ${h} hours` : e[2], cap = e[2][0].toUpperCase() + e[2].slice(1);
    return { spec: s, grid: TF_S[s.tf], title: `${e[1]} ${s.tf}`, rule: h ? `${cap} in the last ${h} hours, ${s.tf}` : `${cap}, ${s.tf}`, ind: ['Divergence', 'DIV'], reads: 'alpha_divergence', ev: e[1], met, holds: j => v[j] === 1, dist: i => met(i) ? 0 : null,
      say: i => { const a = old(i); return met(i) && a !== null ? { now: ago(a), needs: span, val: ago(a), short: ago(a) } : { now: 'none', needs: span, val: h ? `none in ${h}h` : 'none yet', short: 'none' } }, metAs: i => ({ val: h && old(i) ? `${ago(old(i) as number).replace(' ago', '')} before` : x.price(b.c[at(i)]), needs: span }) };
  },
  /** a close over or under an EMA of its own timeframe */
  ema_side: (x, s) => {
    const up = s.side === 'above', e = x.ema(s.tf, s.length as number), { at } = x.of(s.tf);
    return overLevel(x, s, `EMA ${s.length}`, `E${s.length}`, up ? 'Close over' : 'Close under', `EMA ${s.length} ${s.tf}`, `${s.tf} close ${up ? 'over' : 'under'} its EMA ${s.length}`, j => e[j], up, { name: `EMA ${s.length} · ${s.tf}`, v: i => { const j = at(i); return j < 0 ? null : e[j] } });
  },
  /** EDGE Price Action: a close beyond Candle A */
  candle_a: (x, s) => {
    const up = s.side === 'above', key = up ? 'price_action_buy' : 'price_action_sell', v = x.f(key, s.tf, { lookback_length: s.lookback ?? 30, break_source: 'Close' });
    const lv = v.level_a;
    return { ...overLevel(x, s, 'Price Action', 'PA', 'Candle A', `Candle A ${s.tf}`, `${s.tf} close ${up ? 'over' : 'under'} Candle A`, j => lv[j], up, undefined, { needs: 'a new Candle A', val: 'none yet' }), reads: key };
  },
};

/** the fields a step of each kind takes (the first trigger of a sequence takes at_least and gap beside them), for setups.ts: a field that is missing, unknown or out of its range stops the start (a typing error must not run as
    another setup). `opens`: it can be the first trigger of a sequence, which opens the standby. A name that ends in ? may be left out. */
export interface Field { ok: (v: unknown) => boolean; says: string }
export interface KindSpec { fields: Readonly<Record<string, Field>>; opens?: true; /** the candles of its own timeframe it needs before its reading no longer depends on where the history starts */ history?: (s: any) => number }
const oneOf = (...of: string[]): Field => ({ ok: v => of.includes(v as string), says: `one of ${of.join(', ')}` });
const whole = (a: number, z: number): Field => ({ ok: v => Number.isSafeInteger(v) && (v as number) >= a && (v as number) <= z, says: `a whole number from ${a} to ${z}` });
const number = (a: number, z: number): Field => ({ ok: v => typeof v === 'number' && v >= a && v <= z, says: `a number from ${a} to ${z}` });
const SIDE = oneOf('above', 'below'), LENGTH = whole(1, 1000);
export const KIND_SPECS: Readonly<Record<string, KindSpec>> = {
  outside_band: { opens: true, history: s => s.ma + s.lookback, fields: { side: SIDE, ma: LENGTH, lookback: LENGTH, z: number(.1, 10) } },
  cross_swing: { opens: true, history: () => 100, fields: { side: SIDE } },
  oscillator_level: { opens: true, history: s => 20 * s.tuner, fields: { side: SIDE, tuner: whole(1, 100), level: number(-1000, 1000) } },
  candle_pattern: { opens: true, fields: { pattern: oneOf('bull_engulfing', 'bear_engulfing') } },
  divergence: { opens: true, history: () => 100, fields: { event: oneOf('bull', 'bear', 'buy_a'), 'within_hours?': number(.1, 1000) } },
  ema_side: { history: s => 3 * s.length, fields: { side: SIDE, length: LENGTH } },
  candle_a: { history: s => s.lookback ?? 30, fields: { side: SIDE, 'lookback?': LENGTH } },
};
