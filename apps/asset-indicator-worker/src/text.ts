/* A sheet in words, for a reader that is a language model or a person: one line per output that says something, by family. Everything written here is in the JSON too. */
import { ITEMS, paramsFor } from './catalog.ts';
import type { Item, Out } from './catalog.ts';
import type { Just, Read } from './sheet.ts';
import type { Room } from './room.ts';
import { sideOfLine } from './sheet.ts';
import { place } from './relative.ts';

/** the catalog's order, one family after the other */
const BY_GROUP = [...new Set(ITEMS.map(x => x.group))].flatMap(g => ITEMS.filter(x => x.group === g));
type Sheet = NonNullable<ReturnType<Room['sheet']>>; type Frame = Sheet['frames'][number];
const LONG = ITEMS.filter(x => x.source === 'contract' && x.outs.length && x.window.len !== 100);
export const HOW = `How to read a line. "was": one candle before. "NN%" after a value: its percentile, higher than NN% of this coin's own readings of the window (30 days; 1D: 180 days). "up 3" / "down 3": candles in a row it has risen or fallen. "late 2": the newest reading is 2 candles old.
In [ ], for the figure of an indicator itself, not the lines beside it: beside its own last candles only. avg: the average of the last 20. sd: how many standard deviations above (+) or below (-) the mean of the last 100. p: the percentile among them, p0 the lowest, p100 the highest, values that are equal counted half. ${LONG.length ? `The last ${LONG[0].window.len} instead of 100 for ${LONG.map(x => x.name).join(', ')}. ` : ''}ABOVE or BELOW ITS LINE: outside the reference line its chart draws.
A price level says how far the close of this timeframe's candle stands above (+) or below (-) it, not the price of now (at the top); its percentile and [ ] are of that distance, "up" and "down" of the level itself. A running sum (OBV, CVD) is read by its change over 20 candles, for its level only depends on where the data begins.
Indicators of one family measure nearly the same thing: several of them agreeing are one piece of evidence. About one candle in 15 stands among the unusual ones of an indicator on an ordinary day. Only closed candles are read.`;

/** figures as a person writes them: thousands apart, five significant figures below that */
export function num(v: number): string {
  const a = Math.abs(v), sign = v < 0 ? '-' : ''; if (a && a < 1e-9) return String(+v.toPrecision(4)); if (a >= 1e15) return String(+v.toPrecision(4)); if (a >= 1e9) return `${sign}${+(a / 1e9).toPrecision(4)}B`; if (a >= 1e6) return `${sign}${+(a / 1e6).toPrecision(4)}M`; if (a >= 1000) return sign + a.toLocaleString('en-US', { maximumFractionDigits: a >= 10000 ? 0 : 2 });
  return a && a < 1e-3 ? sign + a.toFixed(Math.min(12, 4 - Math.floor(Math.log10(a)))).replace(/0+$/, '') : sign + +a.toPrecision(5);
}
const signed = (v: number) => (v > 0 ? '+' : '') + num(v), when = (s: number) => new Date(s * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC', span = (s: number) => s < 120 ? `${s} s` : s < 7200 ? `${Math.round(s / 60)} min` : `${+(s / 3600).toFixed(1)} h`;
const candles = (n: number) => `${n} candle${n === 1 ? '' : 's'}`;

/** the number beside its own last candles: '[avg 1.2M, +2.3 sd, p99, ABOVE ITS LINE]' */
export function beside(x: Item, q: Read): string {
  const p = q.beside; if (!p || p.sd === null || x.outs.find(o => o.k === q.k)!.aside) return ''; const line = sideOfLine(x, q);
  return ` [${q.kind === 'figure' && p.avg !== null ? `avg ${num(+p.avg.toPrecision(4))}, ` : ''}${p.sd < 0 ? '-' : '+'}${Math.abs(p.sd).toFixed(1)} sd, p${Math.round(place(p)!)}${line ? `, ${line > 0 ? 'ABOVE' : 'BELOW'} ITS LINE` : ''}]`;
}
/** one output in words; null: a flag that is off and has been for a while */
export function say(o: Out, x: Read, recent = 10, side = ''): string | null {
  const r = x.r as any, tail = (r.late ? `, late ${r.late}` : ''), rank = r.pct === null || r.pct === undefined ? '' : `, ${r.pct}%`, run = Math.abs(r.run ?? 0) > 1 ? `, ${r.run > 0 ? 'up' : 'down'} ${Math.abs(r.run)}` : '';
  if (x.kind === 'flag' && r.general) return null;                                                       // "Any band", where the band is named
  if (x.kind === 'flag') return r.on ? `${o.label}: yes, for ${candles(r.ago)}${tail}` : r.ago !== null && r.ago <= recent ? `${o.label}: ${candles(r.ago)} ago${tail}` : null;
  if (x.kind === 'state') return `${o.label}: ${num(r.v)} for ${candles(r.for)}${tail}${o.note ? ` (${o.note})` : ''}`;
  if (x.kind === 'line') return `${o.label}: ${num(r.v)}, close ${signed(+r.away.toPrecision(3))}%${rank}${run}${tail}${side}`;
  if (x.kind === 'running' || x.kind === 'compound') return `${o.label}: change over 20 candles ${signed(r.change)}${x.kind === 'compound' ? '%' : ''}${rank}${run}${tail}${side}`;
  return `${o.label}: ${num(r.v)}${r.prev === null ? '' : `, was ${num(r.prev)}`}${rank}${run}${tail}${side}${x.cross ? `, crossed ${x.cross.up ? 'above' : 'below'} ${num(x.cross.level)} ${x.cross.ago ? `${candles(x.cross.ago)} ago` : 'now'}` : ''}`;
}
/** an anchored one names the period it begins anew with on this timeframe */
const settings = (x: Item, tf: string) => { const p = x.follows.length ? Object.entries(paramsFor(x, tf, 0)).find(([k, v]) => x.follows.includes(k) && typeof v === 'string') : undefined; if (p) return ` (from the start of the ${String(p[1]).toLowerCase()})`; const n = Object.entries(x.params).filter(([k, v]) => /length|factor|multiplier/.test(k) && typeof v === 'number' && !/^(ref|ma|bb)_/.test(k)).map(([, v]) => v); return n.length && n.length < 5 ? ` (${n.join(', ')})` : '' };
/** an output named so that nobody has to guess which one of its indicator is meant: 'MACD (Signal)'; `short`: a contract's output says it alone ('Longs liquidated') */
function nameOf(key: string, k: string, short = false, more = ''): string {
  const x = ITEMS.find(i => i.key === key)!, o = x.outs.find(q => q.k === k)!, label = o.label.split(' (')[0], alone = x.outs.length < 2 || label === x.name;
  return alone || short && x.source === 'contract' ? (alone ? x.name : label) + (more && ` (${more})`) : `${x.name} (${label}${more && `, ${more}`})`;
}
/** what is to be said of a candle that is the newest and should not be: nobody traded, or nothing came */
const old = (f: Frame) => f.quiet ? `. NO SPOT TRADE SINCE: nobody has traded this pair after it, so there is no newer candle; its price still stands, and its futures go on` : f.fresh ? '' : ' - LATE: a newer candle is due and has not come';
/** its percentile; of an amount that is written below zero the size is ranked, or its largest would read as its smallest */
const ranked = (q: Frame['odd'][number], short = false) => { const o = ITEMS.find(i => i.key === q.key)!.outs.find(w => w.k === q.k)!; return `${nameOf(q.key, q.k, short)} ${/below zero/.test(o.label) ? `p${+(100 - q.pct).toFixed(1)} in size` : `p${q.pct}`}` };
const happened = (q: Just, short = false) => nameOf(q.key, q.k, short, q.ended ? 'ended' : '');
/** where it stands against its line, with the figure: a rate "below" may still be above zero */
const outside = (q: Frame['beyond'][number], short = false) => `${nameOf(q.key, q.k, short)} ${num(q.v)} ${q.up ? 'above' : 'below'}`;
export function frameText(f: Frame): string {
  const out = [`## ${f.tf}`, `Candle closed ${when(f.closed_at)}, ${span(f.age_s)} ago${old(f)}: open ${num(f.candle.open)}, high ${num(f.candle.high)}, low ${num(f.candle.low)}, close ${num(f.candle.close)}${f.candle.change === null ? '' : ` (${signed(f.candle.change)}%)`}, volume ${num(f.candle.volume)}. Window: ${f.window} candles.`];
  out.push(f.contract_at === null ? 'Contract: no readings.' : `Contract readings to ${when(f.contract_at)}${f.contract_fresh ? '' : ' - LATE'}.`);
  if (f.odd.length) out.push(`Unusual now: ${f.odd.map(q => ranked(q)).join('; ')}.`);
  if (f.beyond.length) out.push(`Outside their reference line now: ${f.beyond.map(q => `${outside(q)} (${q.sd > 0 ? '+' : ''}${q.sd} sd, p${q.place})`).join('; ')}.`);
  if (f.just.length) out.push(`Happened in the last 2 candles: ${f.just.map(q => happened(q)).join('; ')}.`);
  if (f.failed.length) out.push(`Could not be computed: ${f.failed.map(q => q.key).join(', ')}.`);
  let group = '';
  for (const x of BY_GROUP) {
    const list = f.readings.get(x.key); if (!list) continue;
    const said = list.map(q => say(x.outs.find(o => o.k === q.k)!, q, 10, beside(x, q))).filter((s): s is string => !!s); if (!said.length) continue;
    if (x.group !== group) { group = x.group; out.push(`### ${group.replace(/([a-z])([A-Z])/, '$1 and $2')}`) }
    out.push(`${x.name}${settings(x, f.tf)}: ${said.join(' | ')}`);
  }
  return out.join('\n');
}
export function sheetText(s: Sheet, now = Date.now()): string {
  const l = s.loaders.map(x => { const p = (v: number | null) => v === null ? 'not known' : `${num(v)} (price ${signed(+(100 * (s.price / v - 1)).toPrecision(3))}%)`; return `Average entry of what came in over ${x.days} days and is still open: longs ${p(x.longs)}, shorts ${p(x.shorts)}; spot buyers ${p(x.spot)}.` });
  return [`# ${s.symbol} (${s.ticker}), ${s.pair} on ${s.venue}${s.contract ? `, contract ${s.contract}` : ''}`, `Price ${num(s.price)}, as of ${when(Math.floor(now / 1000))}`, ...l, HOW, ...s.frames.map(frameText)].join('\n\n');
}
/** every coin in a few lines */
export function mapText(all: ReturnType<Room['map']>, most = 6, now = Date.now()): string {
  const out: string[] = [`# All coins, their prices as of ${when(Math.floor(now / 1000))}`, 'Per timeframe: whose figure stands in the outer 2% of the coin\'s own 30 days (1D: 180 days), with its percentile (p0 the lowest, p100 the highest); which futures or spot figure stands outside the reference line of its chart, with the figure; and what began in the last 2 candles, or ended.'];
  for (const s of all as any[]) {
    if (!s.frames) { out.push(`## ${s.ticker}: not available (${s.error})`); continue }
    out.push(`## ${s.symbol}: ${num(s.price)}, 1h ${s.change['1h'] === null ? '?' : signed(s.change['1h'])}%, 4h ${s.change['4h'] === null ? '?' : signed(s.change['4h'])}%, 24h ${s.change['24h'] === null ? '?' : signed(s.change['24h'])}%`);
    for (const f of s.frames as Frame[]) {
      const some = (list: string[]) => list.slice(0, most).join(', ') + (list.length > most ? ` and ${list.length - most} more` : '');
      out.push(`${f.tf}${f.quiet ? ` (no spot trade since ${when(f.closed_at).slice(11)})` : f.fresh ? '' : ' (LATE)'}: ${f.odd.length ? some(f.odd.map(q => ranked(q, true))) : 'nothing unusual'}${f.beyond.length ? `; outside its line: ${f.beyond.map(q => outside(q, true)).join(', ')}` : ''}${f.just.length ? `; just now: ${some(f.just.map(q => happened(q, true)))}` : ''}`);
    }
  }
  return out.join('\n');
}
