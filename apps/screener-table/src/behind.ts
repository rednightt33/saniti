/* Which brokers stand behind a figure of net buying (EXEC UD1159, the user 2027-01-01: "4 kalau bisa langsung di keluarin aja dengan cara klik"): read from the settings the catalog gives the figure, so a new one of the same kind needs no line here. A sum of net buying is of the brokers it adds up; "the top 3" are the three that bought the most over its days. A figure of anything else (a price, the size of a trade) has none. */
import type { Cond, Screener } from './screen.ts';
import { CLIENTS, codesOf, lengthOf, settingsIn, type Side } from './sums.ts';
import { isOwnFig, type MeasureAsk } from './measure.ts';

export interface Behind { /** the clients it is of; both where it is '' */ side: Side | ''; /** the class of brokers, or the brokers by name, it is of; every broker where neither is there */ cls?: string; codes?: string[]; /** so many that bought (or sold) the most over its days */ top?: number; low?: 1; /** its days, 0 where it has no length */ days: number; /** a percent of what was traded */ share: boolean; /** it counts other markets as well, and what brokers did is kept of the regular one: its own rows, to tell whether that left anything out */ wide?: string[] }
const CLASS: Record<string, string> = { inst: 'Institutional-heavy', retail: 'Retail-heavy' };
export function behindOf(S: Screener, c: Cond): Behind | null {
  const i = S.ind(c.i) as any, s = settingsIn(i, c), top = s.scope === 'topn' || s.holders === 'top' ? Number(s.top) || 0 : 0; if (!S.flows || c.with || c.as || c.tf !== 'daily' || !top && !S.summed(c)) return null;
  const only = s[CLIENTS] ?? (s.investors === 'Foreign' || c.i === 'fnet' ? 'F' : s.investors === 'Domestic' ? 'D' : ''), cls = typeof s.class === 'string' ? s.class : CLASS[String(s.group ?? '')], codes = !top && !cls && c.br ? codesOf(c.br) : undefined;
  return { side: only as Side | '', ...(cls ? { cls } : {}), ...(codes ? { codes } : {}), ...(top ? { top, ...(s.rank === 'net_sell' ? { low: 1 as const } : {}) } : {}), days: lengthOf(s), share: !top && !!S.sumOf(c)?.of || top > 0 && s.holders === 'top', ...(!top && (s.boards ?? (c.i === 'FL56' ? 'all' : 'Regular')) !== 'Regular' ? { wide: S.sumOf(c)!.rows(c.br) } : {}) };
}
/** of a request to the calculator: of its figure, and where that is none of brokers, of the brokers its conditions name (each for the same clients) */
export function behindMeasure(S: Screener, conds: readonly Cond[], m: Pick<MeasureAsk, 'of' | 'against' | 'fig'>): Behind | null {
  if (m.of.length !== 1 || m.against || S.at(m.of[0]) < 0) return null; const b = isOwnFig(m.fig) ? null : behindOf(S, m.fig); if (b) return b.codes?.length === 1 ? null /* the broker itself is what the row says */ : b;
  const xs = conds.map(c => behindOf(S, c)).filter((x): x is Behind => !!x?.codes); return xs.length && xs.length === conds.length && new Set(xs.map(x => x.side)).size === 1 ? { ...xs[0], codes: [...new Set(xs.flatMap(x => x.codes!))], share: false } : null;
}
/** the first day a row can open to them: their data begins then, and a figure of so many days needs as many before it */
export const behindFrom = (S: Screener, b: Behind): string | null => { const W = S.flows!, n = Math.max(1, b.days); return W.sessions >= n ? W.day(W.sessions - n) : null };
