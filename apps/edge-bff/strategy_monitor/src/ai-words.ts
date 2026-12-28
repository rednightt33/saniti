/* A condition of an alarm as the owner reads it: the engine's words are written for the AI, with the indicator's whole name, its output and how it is measured
   ("Funding Rate, running funding rate: below 4"); here "Funding below 4% a year", and what it reads now in the same unit, never in more than four figures. */
const SHORT: [RegExp, string][] = [[/^Exponential Moving Average/, 'EMA 20'], [/^Simple Moving Average/, 'SMA'], [/^Funding Rate, running funding rate/, 'Funding'], [/^Long\/Short Z-Score, .*mean/, 'Long/Short Z-Score'], [/^EDGE SMA Band, distance from SMA/, 'Distance from SMA 50'],
  [/^Open Interest, open interest, change over 12 candles/, 'Open interest over 12 candles'], [/^Open Interest, open interest/, 'Open interest'], [/^Relative Strength Index/, 'RSI'], [/^(?:Liquidations|Long\/Short Trap|Absorption), (\w)/, '$1']];
const up = (s: string) => s[0].toUpperCase() + s.slice(1), num = (v: string) => { const n = Number(v); return !Number.isFinite(n) ? v : Math.abs(n) >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 0 }) : String(Number(n.toPrecision(Math.abs(n) < .01 ? 2 : 3))) };
export interface Plain { what: string; now: string }
export function plain(words: string, now: string | null): Plain {
  const [, left, side] = /^(.*): (.*)$/.exec(words) ?? ['', words, ''], place = [...left.matchAll(/ (?:of (\w+) ?)?(?:on (\d+\w))?(?=,|$)/g)].map(m => m[0].trim()).filter(q => /^(of [A-Z0-9]+( on \d+\w)?|on \d+\w)$/.test(q)).join(' ');
  let name = left.replace(place ? ' ' + place : '\0', ''); const line = name.endsWith(", the price's distance from it"); name = name.replace(", the price's distance from it", '');
  const shorts = /average entry of the (longs|shorts) of (\d+) days/.exec(name); for (const [a, b] of SHORT) if (a.test(name)) { name = name.replace(a, b); break } name = shorts ? `the ${shorts[1]}' average entry (${shorts[2]} days)` : name;
  const at = place ? `, ${place.replace(/^of (\w+)/, '$1').replace(/on (\d+\w)/, '$1')}` : '', [, op, lv] = /^(crosses above|crosses below|above|below) (.*)$/.exec(side) ?? ['', side, ''];
  if (/unusual|outside/.test(left) && lv === '0.5') return { what: up(name) + at, now: now === null ? 'Not read yet' : now === '1' ? 'Yes' : 'No' };
  const unit = /^Funding|^Open interest over|^Distance/.test(name) ? '%' : '', say = (v: string) => (/%$/.test(v) || unit ? `${+(+v.replace('%', '')).toFixed(2)}%` : num(v)).replace('-', '−');
  const seen = now === null ? 'Not read yet' : /^p\d/.test(now) ? now : say(now), pct = /^percentile (\d+)$/.exec(lv);
  if (line) return { what: (lv === '0%' ? `Price ${op} ${name}` : `Price ${op} ${say(lv)} from ${name}`) + at, now: now === null ? seen : `${/^\+/.test(now) ? '+' : ''}${seen}` };
  if (pct) return { what: `${up(name)} ${/^(Longs|longs|Buying|buying)/.test(name) && +pct[1] < 50 ? `among its largest ${pct[1]}%` : `${op} its percentile ${pct[1]}`}${at}`, now: seen };
  return { what: `${name === 'Price' ? 'Price' : up(name)} ${op} ${say(lv)}${/^Funding/.test(name) ? ' a year' : ''}${at}`, now: seen };
}
/** an AI's own name for a thing: "btc_eth_rebut_ema_1h" is "BTC ETH rebut EMA 1h"; `coins`: the tickers there are */
export const called = (name: string, coins: readonly string[]): string => up(name.split('_').map(w => coins.includes(w.toUpperCase()) || /^(ema|sma|rsi|oi|cvd|atr)$/.test(w) ? w.toUpperCase() : w).join(' ').replace(/\bsma50\b/, 'SMA 50'));
