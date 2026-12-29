/* A strategy or an idea as text for another AI (the user 2026-12-28: "tombol copy. Jadi gampang kalau mau drop ke AI lain"): whole, with the tests a strategy stands on, and readable by one that knows nothing of EDGE. */
import { num } from '../../shared/fmt.ts';
import type { AiOne, AiStrategy, AiTest } from './ai-types.ts';
import { sg, stamp } from './model.ts';

const VERDICTS = { supported: 'it held up on some coin', unclear: 'unclear, neither proven nor disproven', rejected: 'rejected, it lost or did no better than chance' } as const;
const made = (e: Pick<AiTest, 'trades' | 'win_rate_pct' | 'average_net_pct'>): string => `${e.trades} trades${e.win_rate_pct === null ? '' : `, ${num(e.win_rate_pct, 0)}% won`}${e.average_net_pct === null ? '' : `, ${sg(e.average_net_pct)}% a trade after costs`}.`;
/** `own`: the rule of that test a strategy uses. The figures of the test itself are those of its first rule, which may be another */
const tested = (e: AiTest, own?: NonNullable<AiStrategy['own']>[number]): string => [`Idea: ${e.hypothesis}`, `Result: ${e.verdict ? VERDICTS[e.verdict] : 'the test has not ended yet'}${e.verdict && e.pairs ? ` (it passed on ${e.holds} of the ${e.pairs} pairs of a rule and a coin that were tried)` : ''}.${e.trades && !own ? ` ${made(e)}` : ''}`, ...own ? [`The rule it uses, "${own.rule}": ${made(own)}`] : [],
  `Tested on: ${e.tickers.map(t => t.split(':').pop()).join(', ')}, ${e.timeframe} candles.`, ...e.note ? [`What came out: ${e.note}`] : []].join('\n');
const by = (who: string) => `By ${who}, an AI that trades crypto on paper money.`;
export const strategyText = (who: string, name: string, s: AiStrategy, tests: AiOne['experiments']): string => { const T = tests.filter(e => s.experiments.includes(e.experiment_id));
  return [`Trading strategy: ${name}`, `${by(who)} Version ${s.version}, ${s.status !== 'active' ? 'retired' : s.launched ? 'launched' : 'a draft, not launched'}, written ${stamp(s.at)} WIB.`, '', 'RULES', s.rules, '', 'WHY THIS VERSION', s.reason, ...T.flatMap(e => ['', 'THE TEST IT STANDS ON', tested(e, s.own?.find(o => o.experiment_id === e.experiment_id))])].join('\n') };
export const ideaText = (who: string, e: AiTest): string => ['Trading idea, tested on past candles', by(who), '', tested(e)].join('\n');
