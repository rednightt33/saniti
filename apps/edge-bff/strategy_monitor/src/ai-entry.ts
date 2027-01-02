/* What the very way a position went in made on past candles, on its coin and on every coin EDGE reads, and how its AI weighed it (/ai/entry; apps/ai-gateway app/engine/replay.py `entered`). The agreed mock-up is
   verification/ai_trader/entry/entry.png (the user 2026-12-31: "Oke, tampilannya cocok"). No figure of it holds a trade back: what is enough is its AI's to say, and stands under the table. */
import { num } from '../../shared/fmt.ts';
import type { AiApi, AiEntry, AiEntryMade, AiEntryTold, AiTrade } from './ai-types.ts';
import { day, sg, ud } from './model.ts';
import { esc } from './tables.ts';

const AGAIN_MS = 5 * 60_000, SOON_MS = 30_000, no = '<span class="n0">—</span>', P = (x: string) => `<p class="say">${x}</p>`, cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** `r`: EDGE's answer, undefined while it is asked for, null where it could not be read; `coin`: the name of the coin of the position */
export function onEntry(got: AiEntry | null | undefined, coin: string): string {
  if (got === undefined) return `<div class="pst">${P('EDGE\'s count is being read.')}</div>`; if (got === null) return `<div class="pst">${P('EDGE\'s count could not be read right now.')}</div>`;
  if (!got.how) return `<div class="pst">${P('This entry was not counted. It is from before 31 Dec 2026, when EDGE began to count the way of going in of every trade.')}</div>`;
  const r = got as AiEntryTold, way = `<ul>${[...r.words, `In ${r.goes_in}`, `Stop ${r.stop}, target ${r.target}${r.hours ? `, ${r.hours} hours at most` : ''}`].map(w => `<li>${esc(cap(w))}</li>`).join('')}</ul>`;
  if (!r.all) return `<div class="pst">${way}${P(r.wrong ? 'EDGE could not count this one. Trades go on as the AI decides.' : 'EDGE has not counted this one yet.')}</div>`;
  const one = r.one, all = r.all, both = !!one && (r.coins ?? 0) > 1, C: [string, AiEntryMade | null][] = both || !one ? [[coin, one ?? null], [`All ${r.coins} coins`, all]] : [[coin, one]];
  const pc = (x: number | null) => x === null ? no : `<span class="${ud(x)}">${sg(x)}%</span>`, share = (x: number | null) => x === null ? no : num(x, 0) + '%';
  const line = (h: string, get: (m: AiEntryMade) => string) => `<tr><th scope="row">${h}</th>${C.map(([, m]) => `<td>${m && m.made[0] ? get(m) : no}</td>`).join('')}</tr>`;
  const rows = [`<tr><th scope="row">Cases</th>${C.map(([, m]) => `<td>${m ? m.made[0] : no}</td>`).join('')}</tr>`, all.signals == null ? '' : `<tr><th scope="row">Times it came true</th>${C.map(([, m]) => `<td>${m?.signals ?? no}</td>`).join('')}</tr>`,
    line('Win rate', m => share(m.made[1])), line('Win rate needed to break even', m => m.made[2] && m.made[3] ? share(100 * -m.made[3] / (m.made[2] - m.made[3])) : no), line('Average win', m => pc(m.made[2])), line('Average loss', m => pc(m.made[3])),
    line('Average win ÷ average loss', m => m.made[2] && m.made[3] ? num(m.made[2] / -m.made[3], 1) + 'x' : no), line('Profit factor', m => m.made[7] === null ? no : num(m.made[7], 2)), line('Expectancy', m => `<b>${pc(m.made[4])}</b>`),
    line('Expectancy in R, 90% range', m => m.r[1] === null ? no : `${sg(m.r[1])} to ${sg(m.r[2]!)}`), `<tr><th scope="row">Since it was picked</th>${C.map(([, m]) => `<td>${!m ? no : !m.after[0] ? 'No case yet' : `${m.after[0]} case${m.after[0] === 1 ? '' : 's'}, ${pc(m.after[4])}`}</td>`).join('')}</tr>`];
  const w = r.weighed, since = Math.min(...C.flatMap(([, m]) => m?.since ? [m.since] : []));
  return `<div class="pst"><p class="by">Counted by EDGE, ${esc(r.timeframe)}, after costs${Number.isFinite(since) ? `, since ${day(since)} ${new Date(since * 1000).getUTCFullYear()}` : ''}. The same moment, every time it came:</p>${way}
    <table class="ent"><thead><tr><th scope="col">Statistic</th>${C.map(([h]) => `<th scope="col">${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table>${r.wrong ? P(`EDGE could not count every coin. Trades go on as the AI decides.`) : ''}
    ${w ? `<div class="wgh"><b>${w.by === 'statistician' ? 'What the Statistician says' : 'How its AI weighed it'}</b><dl><dt>Cases it asks for</dt><dd>${w.cases_needed}. ${esc(w.why)}</dd><dt>Entries tried</dt><dd>${w.tried}</dd><dt>Decision</dt><dd>${esc(w.verdict)}</dd></dl></div>` : ''}</div>`;
}

/** EDGE's answers as they were read: one is asked for when it is first shown, after some minutes, and once its AI has written of the trade */
export function entries(api: AiApi) {
  const held = new Map<string, { at: number; of: number; got: AiEntry | null | undefined; was: string }>();
  return (trader: string, x: AiTrade, again: () => void): AiEntry | null | undefined => {
    const k = `${trader}|${x.trade_id}`, of = x.learned?.at ?? 0, now = Date.now(), h = held.get(k); if (h && h.of === of && now - h.at < (h.got && (!h.got.how || (h.got as AiEntryTold).all) ? AGAIN_MS : SOON_MS)) return h.got;
    const next = { at: now, of, got: h?.got, was: h?.was ?? '' }; held.set(k, next);
    api.aiEntry(trader, x.trade_id).catch(() => null).then(got => { const was = JSON.stringify(got); if (got === null && next.got) return; next.got = got; if (was !== next.was) { next.was = was; again() } });
    return next.got;
  };
}
