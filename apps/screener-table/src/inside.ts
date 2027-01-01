/* A row of the calculator's table opened in its place (EXEC UD1159): what it is made of. A stretch of days is laid out by the day, a longer one by the week or the month, each worked out as the row itself is; and the brokers behind the figure, over that stretch, or over the figure's own days where the row is one day. No model is asked, nothing is paid. */
import { Refused, type Ask, type Screener } from './screen.ts';
import { ALL, rowOf } from './sums.ts';
import { behindMeasure, type Behind } from './behind.ts';
import { columnOf, isDay, type MeasureAsk } from './measure.ts';
import { ready } from './history.ts';
import { measure, type Group, type Per } from '../../edge-bff/shared/measure.ts';

/** days shown one by one; the brokers told of a stretch, or of all there are where they are named */
export const DAYS_SHOWN = 10, BROKERS_SHOWN = 3;
export interface Inside { from: string; to: string; /** what each of `groups` is */ per: 'day' | 'week' | 'month'; groups: Group[]; by?: { from: string; to: string; rows: { c: string; /** in Rp B */ v: number; /** of what was traded, in % */ p: number | null }[]; /** how many more there are on the same side */ more: number; regular?: 1 } }
export async function insideRow(S: Screener, a: Ask, m: MeasureAsk, x: unknown): Promise<Inside> {
  const { from, to } = (x ?? {}) as { from?: unknown; to?: unknown }; if (!isDay(from) || !isDay(to) || from > to) throw new Refused('open', 'open is the days of the row: {"from":"2026-12-14","to":"2026-12-18"}.'); if (m.of.length !== 1 || m.against) throw new Refused('open', 'A row opens where the answer is of one stock.');
  const { x: C } = await ready(S, () => columnOf(S, m.of[0], a, m)), ks: number[] = []; for (let i = C.from; i <= C.to; i++) if (C.d[i] >= from && C.d[i] <= to && (!C.on || C.on[i])) ks.push(i);
  const day = (i: number): Group => { const was = C.c[i - 1], c = C.c[i], whole = !C.torn?.some(d => d > C.d[i - 1] && d <= C.d[i]) /* a split may lie on a day it did not trade */, chg = whole && was && c ? (c / was - 1) * 100 : null, v = m.tell === 'change' && 'own' in m.fig ? chg /* how far the price moved, whatever stands in figure */ : C.v?.[i] ?? null; return { k: C.d[i], from: C.d[i], to: C.d[i], n: 1, of: 1, v, avg: v, lo: v, hi: v, sd: null, chg, later: null } };
  const per: Inside['per'] = ks.length <= DAYS_SHOWN ? 'day' : (Date.parse(to) - Date.parse(from)) / 864e5 <= 70 ? 'week' : 'month', tell = ['when', 'length', 'later'].includes(m.tell) || m.per === 'period' && m.tell === 'times' ? 'average' as const : m.tell;
  const groups = from === to || per === 'day' && (tell === 'times' || tell === 'share') /* a day either was so or not: it has no figure of its own */ ? [] : per === 'day' ? ks.map(day) : measure(C, { per: per as Per, tell, which: null, from, to, ...(m.tell === 'change' && !('own' in m.fig) ? { moved: 1 as const } : {}) }).groups, b = behindMeasure(S, a.conds, m), W = S.flows; if (!b || !W) return { from, to, per, groups };
  const R = from < to ? W.range(from, to) : null, r = R ? { from: b.days > 1 ? W.back(R.from, b.days) : R.from, to: R.to } /* the days its figure is of: the first of them counts days before the row */ : from === to && to >= W.first && to <= W.last && b.days ? { from: W.back(to, b.days), to } : null, by = r && brokersOver(S, b, m.of[0], r); return { from, to, per, groups, ...(by ? { by } : {}) };
}
/** the brokers behind a figure of one stock over some broker days: on its own side alone, the largest first */
export function brokersOver(S: Screener, b: Behind, t: string, r: { from: string; to: string }): NonNullable<Inside['by']> | null {
  const W = S.flows!, cls = S.classes(), all = W.brokers(t, r, b.side).filter(y => (!b.cls || cls[y.c] === b.cls) && (!b.codes || b.codes.includes(y.c)) && (b.codes || Math.abs(y.v) >= 1e4)), sum = all.reduce((s, y) => s + y.v, 0), low = b.top ? !!b.low : !b.codes && sum < 0, side = b.codes ? b.codes.map(c => all.find(y => y.c === c) ?? { c, v: 0 }).sort((x, y) => y.v - x.v) : all.filter(y => low ? y.v < 0 : y.v > 0).sort((x, y) => low ? x.v - y.v : y.v - x.v), n = b.codes ? side.length : b.top ?? BROKERS_SHOWN, traded = W.sum([rowOf('Regular', ALL)], r)[W.stocks.indexOf(t)];
  return side.length ? { from: r.from, to: r.to, rows: side.slice(0, n).map(y => ({ c: y.c, v: Number((y.v / 1e9).toPrecision(6)), p: b.share && traded ? 100 * y.v / traded : null })), more: b.codes || b.top ? 0 : Math.max(0, side.length - n), ...(b.wide && Math.abs(W.sum(b.wide, r)[W.stocks.indexOf(t)] - sum) > .01 * Math.abs(sum) ? { regular: 1 as const } : {}) } : null;
}
