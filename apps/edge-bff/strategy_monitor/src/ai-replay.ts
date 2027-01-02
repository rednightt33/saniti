/* What the rule of a strategy made on past candles: as its AI counted it, which is the main count, and as EDGE counts it by itself (/ai/replay; apps/ai-gateway app/replayed.py), by statistic or by coin. The agreed
   mock-up is verification/ai_trader/replay/. Nothing here holds a trade back: where EDGE could not count, the page says so. */
import { num } from '../../shared/fmt.ts';
import type { AiApi, AiCount, AiOne, AiReplay, AiStrategy } from './ai-types.ts';
import { logo } from './logo.ts';
import { day, sg, stamp, ud } from './model.ts';
import { esc } from './tables.ts';

const AGAIN_MS = 5 * 60_000, SOON_MS = 30_000, name = (t: string) => t.split(':').at(-1)!;
/** the view is one for every strategy: by statistic or by coin, and of which coin ('*': all of them) */
export interface View { by: 's' | 'c'; coin: string }
type Own = [number, number | null, number | null];
/** `r`: EDGE's answer, undefined while it is asked for, null where it could not be read */
export function onPast(t: AiOne, s: AiStrategy, r: AiReplay | null | undefined, v: View): string {
  const o = s.own?.[0], f = r?.figures ?? null; if (!o && !s.side) return '';
  // what its AI reported: with EDGE's figures beside them, else from its test
  const e = o && t.experiments.find(x => x.experiment_id === o.experiment_id), row = e?.grid?.find(([k]) => k === o!.rule)?.[1], cellOf = (c: string): Own | null => { const g = row?.[e!.tickers.indexOf(c)]; return g ? [g[0], g[1], g[2]] : null };
  const C = (f ? Object.keys(f.coins) : s.coins ?? e?.tickers ?? []).sort((a, b) => name(a).localeCompare(name(b))), one = C.length === 1, at = one ? C[0] : C.includes(v.coin) ? v.coin : '*', all = `All ${C.length} coins`, by = one ? 's' : v.by;
  const of = (c: string) => { const x = f?.coins[c]; return { own: x?.own ?? cellOf(c), same: x?.same ?? null, all: x?.all ?? null, from: x?.from, since: x?.since ?? null, match: x?.match ?? null } }, whole = { own: f?.own ?? (o ? [o.trades, o.win_rate_pct, o.average_net_pct] as Own : null), same: f?.same ?? null, all: f?.all ?? null, from: f?.from, since: f?.since ?? null, match: f?.match ?? null }, X = at === '*' ? whole : of(at);
  const no = '<span class="n0">—</span>', pc = (x: number | null | undefined) => x == null ? no : `<span class="${ud(x)}">${sg(x)}%</span>`, when = (x: number | null | undefined) => x ? `${day(x)} ${new Date(x * 1000).getUTCFullYear()}` : no, share = (x: number | null | undefined) => x == null ? no : num(x, 0) + '%';
  /** the two stretches of time are only told apart where they hold another number of trades */
  const apart = !!f?.same && f.same[0] !== f.all[0], heads = `<th scope="col">AI, main</th>${apart ? '<th scope="col">EDGE, same dates</th>' : ''}<th scope="col">EDGE${apart ? ', all dates' : ''}</th>`;
  const line = (h: string, own: string, get: (c: AiCount) => string) => `<tr><th scope="row">${h}</th><td>${own}</td>${apart ? `<td>${X.same ? get(X.same) : no}</td>` : ''}<td>${X.all ? get(X.all) : no}</td></tr>`;
  const cell = (n: number | undefined, won: number | null | undefined, net: number | null | undefined) => n === undefined ? no : `${pc(net)}<small>${n} trade${n === 1 ? '' : 's'}${won == null ? '' : `<span>, ${share(won)} won</span>`}</small>`, count = (c: AiCount | null) => c ? cell(c[0], c[1], c[4]) : no;
  const body = by === 's' ? `<table><thead><tr><th scope="col">Statistic</th>${heads}</tr></thead><tbody>${[line('Trades', X.own ? String(X.own[0]) : no, c => String(c[0])), line('Win rate', share(X.own?.[1]), c => share(c[1])), line('Expectancy', `<b>${pc(X.own?.[2])}</b>`, c => `<b>${pc(c[4])}</b>`), line('Expectancy, 95% CI', no, c => c[5] === null ? no : `${sg(c[5])} to ${sg(c[6]!)}%`), line('Profit factor', no, c => c[7] === null ? no : num(c[7], 2)), line('Average win', no, c => pc(c[2])), line('Average loss', no, c => pc(c[3])),
    `<tr><th scope="row">Since</th><td>${when(X.own && X.from)}</td>${apart ? `<td>${when(X.from)}</td>` : ''}<td>${when(X.since)}</td></tr>`].join('')}</tbody></table>`
    : `<table class="pcn"><thead><tr><th scope="col">Coin</th>${heads}</tr></thead><tbody>${[{ h: all, k: ' class="sum"', x: whole }, ...C.map(c => ({ h: logo(c, 16) + esc(name(c)), k: '', x: of(c) }))].map(({ h, k, x }) => `<tr${k}><th scope="row">${h}</th><td>${x.own ? cell(...x.own) : no}</td>${apart ? `<td>${count(x.same)}</td>` : ''}<td>${count(x.all)}</td></tr>`).join('')}</tbody></table>`;
  const m = by === 'c' ? whole.match : X.match, lost = f ? C.filter(c => f.coins[c].error) : [], P = (c: string, x: string) => `<p class="say${c}">${x}</p>`, stays = 'Trades go on as the AI decides.';
  const said = r === undefined ? P('', 'EDGE\'s own count is being read.') : r === null ? P('', 'EDGE\'s own count could not be read right now.') : !f ? P('', r.wrong ? `EDGE could not count this one. ${stays}` : r.timeframe ? 'EDGE has not counted this one yet.' : 'It has no entry rule that EDGE can count.')
    : m ? P(m.differ || m.other ? ' odd' : '', `<b>${m.differ ? 'They differ.' : m.other ? 'As often, with another result.' : 'They agree.'}</b> On the same dates EDGE goes in ${m.edge} time${m.edge === 1 ? '' : 's'}, the AI counted ${m.own}.`) : (by === 'c' ? whole : X).own ? P('', 'Not compared: the dates of the AI\'s test are not known.') : '';
  const seg = one ? `<b>${esc(name(C[0]))}</b>` : `<span class="seg sm" role="group" aria-label="Group by">${([['s', 'By statistic'], ['c', 'By coin']] as const).map(([k, w]) => `<button type="button" data-by="${k}" class="${by === k ? 'on' : ''}" aria-pressed="${by === k}">${w}</button>`).join('')}</span>`;
  const pick = one || by === 'c' ? `<span>${esc(r?.timeframe ?? s.timeframe ?? '')}, after costs</span>` : `<select class="inp sm" data-other aria-label="Which coin">${['*', ...C].map(c => `<option value="${esc(c)}"${c === at ? ' selected' : ''}>${c === '*' ? all : esc(name(c))}</option>`).join('')}</select>`;
  return `<div class="pst"><div class="pq">${seg}${pick}</div>${body}${said}${lost.length ? P('', `EDGE could not count ${lost.map(c => esc(name(c))).join(', ')}. ${stays}`) : ''}${(s.own ?? []).map(q => `<p class="sm_"><button type="button" class="lnk" data-idea="${esc(`${t.trader}|e|${q.experiment_id}`)}">Open its test ${q.experiment_id}, rule ${esc(q.rule)}</button></p>`).join('')}</div>`;
}

const WAYS = { stop: 'Stop', gap: 'Stop', target: 'Target', time: 'Time limit' } as const, SHOWN = 20;
/** the signals of a launched strategy on the coins it is not launched on (`not`: their names), which are followed and not traded (the user 2026-12-31: "tampilkan juga sinyal koin yang tidak lolos di tab Strategies"); of one that is not launched
 *  (`whole`) those it would have been traded by (the user 2027-01-02) */
export function aside(r: AiReplay | null | undefined, not: string, whole = false): string {
  const A = r?.aside; if (!A) return ''; const over = A.filter(x => x.r !== null), sum = over.reduce((a, x) => a + x.r!, 0), won = over.filter(x => x.r! > 0).length, R = (v: number) => `<span class="${ud(v)}">${sg(v)}R</span>`;
  const head = `<h4>${whole ? 'If it had been launched' : 'Signals on coins it is not launched on'}</h4>`; if (!A.length) return `${head}<p class="tell">No signal on ${esc(not)} yet.</p>`;
  return `${head}<p class="tell">EDGE opened no position on these. It follows each one to its stop, target or time limit${whole ? ', as if it had been taken whatever else stood open' : ''}.</p><div class="pst"><table class="sgn"><thead><tr><th scope="col">Coin</th><th scope="col">Signal, WIB</th><th scope="col">Ended</th><th scope="col">Result</th></tr></thead><tbody><tr class="sum"><th scope="row">${A.length} signal${A.length === 1 ? '' : 's'}</th><td></td><td>${over.length ? `${won} of ${over.length} won` : 'None yet'}</td><td>${over.length ? `${R(sum / over.length)} avg` : ''}</td></tr>${A.slice(0, SHOWN).map(x => `<tr><th scope="row">${logo(x.ticker, 16)}${esc(name(x.ticker))}</th><td><span>${stamp(x.at)}</span></td><td>${x.ended_by ? `${WAYS[x.ended_by]}, <span>${stamp(x.over!)}</span>` : '<span class="n0">Still going</span>'}</td><td>${x.r === null ? '<span class="n0">—</span>' : R(x.r)}</td></tr>`).join('')}</tbody></table>${A.length > SHOWN ? `<p class="say">The newest ${SHOWN} of ${A.length}.</p>` : ''}</div>`;
}

/** EDGE's counts as they were read: one is asked for when it is first shown, and again after some minutes */
export function replays(api: AiApi) {
  const held = new Map<string, { at: number; got: AiReplay | null | undefined; was: string }>();
  return (t: AiOne, s: AiStrategy, again: () => void): AiReplay | null | undefined => {
    const k = `${t.trader}|${s.name}|${s.version}`, now = Date.now(), h = held.get(k); if (h && now - h.at < (h.got?.figures ? AGAIN_MS : SOON_MS)) return h.got;
    const next = { at: now, got: h?.got, was: h?.was ?? '' }; held.set(k, next);
    api.aiReplay(t.trader, s.name, s.version).catch(() => null).then(got => { const was = JSON.stringify(got); if (got === null && next.got) return; next.got = got; if (was !== next.was) { next.was = was; again() } });
    return next.got;
  };
}
