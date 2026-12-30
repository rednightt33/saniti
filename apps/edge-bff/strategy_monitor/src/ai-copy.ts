/* A strategy or an idea as text for another AI (the user 2026-12-28: "tombol copy. Jadi gampang kalau mau drop ke AI lain"): whole, with the tests a strategy stands on, and readable by one that knows nothing of EDGE. */
import { num } from '../../shared/fmt.ts';
import type { AiOne, AiStrategy, AiTest, AiTrade } from './ai-types.ts';
import { wholeOf } from './ai-stats.ts';
import { sg, stamp, usdSigned } from './model.ts';

const VERDICTS = { supported: 'it held up on some coin', unclear: 'unclear, neither proven nor disproven', rejected: 'rejected, it lost or did no better than chance' } as const;
const made = (e: Pick<AiTest, 'trades' | 'win_rate_pct' | 'average_net_pct'>): string => `${e.trades} trades${e.win_rate_pct === null ? '' : `, ${num(e.win_rate_pct, 0)}% won`}${e.average_net_pct === null ? '' : `, ${sg(e.average_net_pct)}% a trade after costs`}.`;
/** `own`: the rule of that test a strategy uses. The figures of the test itself are those of its first rule, which may be another */
const tested = (e: AiTest, own?: NonNullable<AiStrategy['own']>[number]): string => [`Idea: ${e.hypothesis}`, `Result: ${e.verdict ? VERDICTS[e.verdict] : 'the test has not ended yet'}${e.verdict && e.pairs ? ` (it passed on ${e.holds} of the ${e.pairs} pairs of a rule and a coin that were tried)` : ''}.${e.trades && !own && !e.grid?.length ? ` ${made(e)}` : ''}`, ...own ? [] : (e.grid ?? []).map(([rule, on]) => { const w = wholeOf(on), P = e.tickers.filter((_, i) => on[i] && (on[i] as readonly unknown[])[3]).map(t => t.split(':').pop()); return `Rule "${rule || 'the rule'}": ${w.trades ? made({ trades: w.trades, win_rate_pct: w.won, average_net_pct: w.net }).replace(/\.$/, '') : 'no trades'}${P.length ? `; it passed on ${P.join(', ')}` : ''}.` }), ...own ? [`The rule it uses, "${own.rule}"${own.coins ? ', on the coins it runs on' : ''}: ${made(own)}`] : [],
  `Tested on: ${e.tickers.map(t => t.split(':').pop()).join(', ')}, ${e.timeframe} candles.`, ...e.note ? [`What came out: ${e.note}`] : []].join('\n');
const by = (who: string) => `By ${who}, an AI that trades crypto on paper money.`;
export const strategyText = (who: string, name: string, s: AiStrategy, tests: AiOne['experiments']): string => { const T = tests.filter(e => s.experiments.includes(e.experiment_id));
  return [`Trading strategy: ${name}`, `${by(who)} Version ${s.version}, ${s.status !== 'active' ? 'retired' : s.launched ? 'launched' : 'a draft, not launched'}, written ${stamp(s.at)} WIB.`, '', 'RULES', s.rules, '', 'WHY THIS VERSION', s.reason, ...T.flatMap(e => ['', 'THE TEST IT STANDS ON', tested(e, s.own?.find(o => o.experiment_id === e.experiment_id))])].join('\n') };
export const ideaText = (who: string, e: AiTest): string => ['Trading idea, tested on past candles', by(who), '', tested(e)].join('\n');
/** a trade with why it was made and the strategy it went in by, as that stood then; `told`: the engine's words as the page writes them */
export const tradeText = (who: string, x: AiTrade, s: AiStrategy | null, told: (t: string) => string): string => [`${x.side === 'long' ? 'Long' : 'Short'} ${x.ticker.split(':').pop()}`, by(who),
  `${x.entry === null ? x.enter_at === null ? 'Goes in at the next candle' : `Waits for ${x.enter_at}` : `In at ${x.entry} on ${stamp(x.entry_at!)} WIB`}, stop ${x.stop}, target ${x.target ?? 'none'}.${x.status === 'closed' ? ` Out at ${x.exit} on ${stamp(x.ended_at!)} WIB: ${usdSigned(x.result_usd!)}, ${sg(x.result_r!)}R.` : ''}`,
  ...x.why ? ['', 'WHY IT WENT IN', told(x.why.opened), ...x.why.closed ? ['', 'WHY THE AI CLOSED IT', told(x.why.closed)] : []] : [], ...s ? ['', `THE STRATEGY IT WENT IN BY: ${s.name}, version ${s.version}`, s.rules, '', 'WHY THAT VERSION', s.reason] : []].join('\n');
