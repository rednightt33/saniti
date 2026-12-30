/* A condition of an alarm as the owner reads it. The engine's `words` are written for the AI, with the indicator's whole name and how it is measured ("Funding Rate, running funding rate: below 4"); here "Funding below 4% a year",
   beside it what it reads now in the same unit, in no more figures than one needs. Names, kinds and units come from the indicators' catalog (engine/state.py measured), so an indicator that joins reads as well as these. */
import { num } from '../../shared/fmt.ts';
import type { AiAlarm, AiMeasure } from './ai-types.ts';

/** two names of the catalog that say more than an alarm's line has room for */
const NICE: Readonly<Record<string, string>> = { 'Running funding rate': 'Funding', 'Long/short ratio, distance from its 30-day mean': 'Long/Short Z-Score' };
const up = (s: string) => s && s[0].toUpperCase() + s.slice(1);
const figure = (v: number, unit: string, price = false): string => {
  const a = Math.abs(v), pct = unit[0] === '%', [n, z] = pct || a < 1e6 ? [v, ''] : a < 1e9 ? [v / 1e6, 'M'] : [v / 1e9, 'B'], b = Math.abs(n);
  return num(n, pct || z ? 2 : b >= 1000 || !b ? 0 : b >= 1 ? price ? 3 : 2 : Math.min(10, 2 - Math.floor(Math.log10(b)))).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') + z + (pct ? unit : unit && ` ${unit}`);
};
export interface Plain { what: string; now: string }
export function plain(c: Pick<AiAlarm['conditions'][number], 'words' | 'now' | 'coin'> & { is?: AiMeasure | null }): Plain {
  const q = c.is, none = 'Not read yet'; if (!q) return { what: c.words, now: c.now ?? none };
  const { kind, level, value: v, compare } = q, name = NICE[q.name] ?? q.name, inside = /^[A-Z][a-z]/.test(name) && kind === 'line' ? name[0].toLowerCase() + name.slice(1) : name, unit = q.unit === 'standard deviations' ? 'SD' : q.unit, op = q.op.replace('_', ' '), place = [c.coin?.split(':').pop(), q.timeframe].filter(Boolean).join(' '), put = (s: string) => up(s) + (place ? `, ${place}` : ''), plus = (n: number, u: string) => (n > 0 ? '+' : '') + figure(n, u);
  if (kind === 'flag') return { what: put(name + (op.endsWith('below') ? ': no' : '')), now: v === null ? none : v ? 'Yes' : 'No' };
  const said = kind === 'line' ? `Price's distance from ${inside}` : kind === 'running' || kind === 'compound' ? `${name} over 20 candles` : name, short = unit.replace(' a year', '');
  if (compare === 'percentile') return { what: put(q.below_zero && op.endsWith('below') ? `${said} among its largest ${figure(level!, '%')}` : `${said} ${op} its percentile ${level}`), now: v === null ? none : `p${Math.round(v)}` };
  if (compare === 'sd') return { what: put(`${said} ${op} ${plus(level!, 'SD')} from its average`), now: v === null ? none : plus(Number(v.toFixed(1)), 'SD') };
  if (compare === 'average') return { what: put(`${said} ${op} its average`), now: v === null ? none : `${plus(v, short)} from it` };
  if (kind === 'line') return { what: put(level ? `Price ${op} ${plus(level, '%')} from ${inside}` : `Price ${op} ${inside}`), now: v === null ? none : plus(v, '%') };
  return { what: put(`${said} ${op} ${figure(level!, unit, kind === 'price')}`), now: v === null ? none : figure(v, short, kind === 'price') };
}
/** an AI's own name for a thing: "btc_eth_rebut_ema_1h" is "BTC ETH rebut EMA 1h"; `coins`: the tickers there are */
export const called = (name: string, coins: readonly string[]): string => up(name.split('_').map(w => coins.includes(w.toUpperCase()) ? w.toUpperCase() : w.replace(/^(ema|sma|rsi|oi|cvd|atr)(\d*)$/, (_, a, n) => a.toUpperCase() + (n && ' ' + n))).join(' '));
/** what EDGE wrote when it went in by a rule (engine/desk.py signals): when that was, every condition by itself, each step that came before as one, and where its lines stood; null: the words are an AI's */
export function byRule(s: string): { timeframe: string; at: string; held: string[] } | null {
  const m = /^EDGE went in by itself: every condition of \S+ v\d+ was true at the (\S+) close of (?:.+? UTC = )?(.+? (?:UTC|WIB))\. ([^]+)$/.exec(s); if (!m) return null;
  const [rule, ...lines] = m[3].split(/\.? (?=The (?:stop|target) stands at )/), k = rule.search(/(?:^|; )first, on /), own = k < 0 ? rule : rule.slice(0, k), steps = k < 0 ? [] : rule.slice(k).replace(/^; /, '').split(/; and (?=before that )/);
  return { timeframe: m[1], at: m[2], held: [...own.split('; '), ...steps, ...lines].map(x => up(x.trim().replace(/\.$/, ''))).filter(Boolean) };
}
