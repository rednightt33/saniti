/* Why a strategy should work, when it goes in and when it gets out, in words without the name of an indicator (UD1177, mockup v16, the user 2027-01-02: "Thesis, kenapa masuk, kriteria kapan keluar (mis. drop di bawah SL, lewat X jam etc.)").
   Only a strategy of the user's own research has one ("thesis ini hanya untuk strategy private ya"). The reasons and the way in are written by hand (catalog/strategy_thesis.json); the ways out are made here from the rule itself, so they never say
   another stop, target or time than the one that trades. Pure: what it is given in, HTML out. */
import { num } from '../../shared/fmt.ts';
import { joined, part } from './report.ts';
import { esc } from './tables.ts';
import { sg, stamp, ud } from './model.ts';
import type { End, StatsAnswer, ThesisAnswer } from './types.ts';

/** the levels of a trade: of the one that is open, or where they would be now */
export interface Levels { open: boolean; entry: number; entry_t: number | null; stop: number; target: number | null; until: number | null; /** a person moved them: these are its rule's */ moved?: boolean }
const PER: Record<string, string> = { '5m': '5-minute', '15m': '15-minute', '1h': 'hourly', '4h': '4-hour', '1D': 'daily' };
const span = (h: number) => h >= 72 && h % 24 === 0 ? `${h / 24} days` : `${num(h, Number.isInteger(h) ? 0 : 1)} hours`;
/** what ends a trade, in words: the first that comes */
export function outs(o: ThesisAnswer['outs'], long: boolean): { key: End; name: string; when: string }[] {
  const far = (v: number, up: boolean) => `Price ${up ? 'rises' : 'falls'} ${num(v, Number.isInteger(v) ? 0 : 1)} times its usual ${PER[o.timeframe] ?? o.timeframe} move.`;
  return [{ key: 'target', name: 'Take profit', when: far(o.target_atr, long) }, { key: 'stop', name: 'Stop loss', when: far(o.stop_atr, !long) }, { key: 'time', name: 'Time limit', when: `${span(o.hours)} have passed, whatever the price is.` }];
}
/** `a`: its trades so far, null: they could not be read or none is counted; `price`: a price of its coin, written */
export function thesisHtml(t: ThesisAnswer, long: boolean, lv: Levels | null, a: StatsAnswer | null, price: (v: number) => string): string {
  const T = a ? part(joined(a), 'all') : [], none = '<span class="mut">—</span>', tick = '<svg class="ic" aria-hidden="true"><use href="#i-check"/></svg>', li = (w: string, k: string) => `<li><i>${k}</i><span>${esc(w)}</span></li>`, { steps, needs } = t;
  const level = (v: number | null, c: string) => v === null ? none : `<b>${price(v)}</b><small class="${c}">${sg(100 * (v / lv!.entry - 1), 1)}%</small>`, at = (k: End) => !lv ? none : k === 'time' ? lv.until ? `<b>${stamp(lv.until)}</b>` : none : level(k === 'target' ? lv.target : lv.stop, k === 'target' ? 'up' : 'dn');
  const often = (k: End) => { if (!T.length) return none; const x = T.filter(q => q.why === k), m = x.reduce((s, q) => s + q.pct, 0) / x.length; return `<b>${num(100 * x.length / T.length, 0)}%</b>${x.length ? `<small class="${ud(m)}">${sg(m, 1)}% on average</small>` : ''}` };
  return `<section><h3>Why it should work</h3><p class="th">${esc(t.why)}</p><p class="bad"><b>It fails when</b> ${esc(t.fails[0].toLowerCase() + t.fails.slice(1))}</p></section>
    <section><h3>Why it goes in</h3>${steps.length ? `<p class="sub">${steps.length > 1 ? 'One after the other' : 'What has to happen'}</p><ol class="ins">${steps.map((w, i) => li(w, steps.length > 1 ? String(i + 1) : tick)).join('')}</ol>` : ''}${needs.length ? `<p class="sub">${steps.length ? 'And at that moment' : 'All of it at one close'}</p><ul class="ins">${needs.map(w => li(w, tick)).join('')}</ul>` : ''}</section>
    <section><h3>When it gets out</h3><p class="sub">Whichever comes first${lv?.open ? `. ${long ? 'Bought' : 'Sold short'} at ${price(lv.entry)} on ${stamp(lv.entry_t!)} WIB` : ''}</p>
      <table class="outs"><thead><tr><th></th><th>When</th><th class="r">${lv?.open ? 'This trade' : 'If it went in now'}</th><th class="r">How often</th></tr></thead><tbody>${outs(t.outs, long).map(x => `<tr><td><b>${x.name}</b><span class="wn">${x.when}</span></td><td>${x.when}</td><td class="r">${at(x.key)}</td><td class="r">${often(x.key)}</td></tr>`).join('')}</tbody></table>
      <p class="nt">${lv?.moved ? 'You moved this trade: these are the prices of its rule. ' : ''}Nothing else closes it. Conditions that end, or a new signal, do not.${T.length ? ` How often: of the ${T.length} trades so far, past candles and Paper together.` : ''}</p></section>`;
}
