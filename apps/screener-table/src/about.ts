/* One stock, seen through every filter there is (UD935, the user 2026-12-27: "WIM ini appear di filter mana saja yang menurut kamu menarik"). What is interesting is not judged here: it is what few stocks have,
   the rarest first. Presets and Radar lists the stock is in, its chart patterns, the signals of its newest day, and the figures on which it stands at the edge of the market. Read from the table; no model. */
import { DAY, unitOf, type Ind } from './keys.ts';
import { dayT } from './idle.ts';
import { CANDLES } from './facts.ts';
import { isPattern, type Pattern } from './patterns.ts';
import type { Ask, Cond, Screener } from './screen.ts';
import { titleOf, wordsOf } from './words.ts';

/** a filter the stock is in, how many stocks are, and the screen that opens it */
export interface Found { k: 'preset' | 'radar'; id: string; n: string; why: string; count: number; ask: Ask }
export interface Near { id: string; n: string; /** the conditions it does not meet */ lacks: string[]; ask: Ask }
export interface Mark { text: string; count: number; ask: Ask }
/** `above`: the percent of stocks with less */
export interface Edge { text: string; sub: string; v: number; unit: string; above: number; ask: Ask }
export interface About { /** its chart patterns alone were asked for: the sentence over them */ says?: { id: string; en: string }; t: string; name: string; sector: string | null; industry: string | null; last: number | null; chg: number | null; d5: number | null; adv: number | null; cap: number | null; line: string; note: string; of: number; filters: Found[]; near: Near[]; patterns: (Pattern & { tf: string; n: string })[]; signals: Mark[]; edges: Edge[] }
const MOST = 6, EDGE = 5;
/** money, shares and how many brokers there are follow the size of the company, not what the stock is doing: they are not an edge */
const SIZE = /^(Rp|shares|lots|brokers)/;

/** a figure without a unit may follow the size too (a force index, a score of big trades): its larger values are then many times its middle one */
const bySize = (v: Float64Array): boolean => { const xs = v.filter(Number.isFinite).map(Math.abs).sort(), mid = xs[xs.length >> 1]; return xs[Math.floor(xs.length * .95)] > 50 * mid };
/** a condition of a preset, its settings by their words, as a request has it */
export function fromPreset(q: any, i: Ind, id: string): any {
  const at = (k: string, t: string) => i.p.find(p => p.k === k)?.o.findIndex(o => o.t === t) ?? -1; return { id, i: q.i, f: q.f, op: q.op, v: q.v ?? null, v2: q.v2 ?? null, n: q.n ?? (q.op === 'in' || q.op?.[0] === 'x' ? 5 : 1), sh: q.sh ?? 0, p: Object.fromEntries(Object.entries(q.p ?? {}).map(([k, t]) => [k, at(k, t as string)])), ...(q.br ? { br: q.br } : {}), ...(q.two ? { two: at('period', q.two) } : {}), ...(q.pick ? { pick: q.pick } : {}), ...(q.tf ? { tf: q.tf } : {}) };
}
/** what every screen of the Screener starts with: stocks that trade Rp 1 billion a day at Rp 50 or more */
const USUAL = { adv: 1, price: 50 };
/** a preset of the Screener as a screen */
export const presetAsk = (p: any, S: Screener, cat: any) => S.ask({ logic: 'all', conds: p.c.map((q: any, k: number) => fromPreset(q, cat.indicators.find((i: any) => i.id === q.i), `c${k + 1}`)), uni: { ...USUAL, ...(p.u ?? {}) } });
export function about(S: Screener, cat: any, ticker: string): About {
  const inds = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i])), me = S.at(ticker), bare = S.why(ticker, S.ask({ conds: [], uni: {} }))!, called = new Map<string, string>((S.table.file.meta.lists ?? []).map((l: any) => [l.code, l.name])), say = (c: Cond) => wordsOf(c, inds.get(c.i), c.tf !== DAY, called).text;
  const filters: Found[] = [], near: Near[] = [];
  for (const p of cat.presets) { const a = presetAsk(p, S, cat), ok = a.conds.map(c => !!S.column(c).ok[me]), lacks = a.conds.filter((_, k) => !ok[k]); if (!lacks.length) filters.push({ k: 'preset', id: p.id, n: p.n, why: p.why, count: S.count(a), ask: a }); else if (lacks.length === 1 && a.conds.length > 1) near.push({ id: p.id, n: p.n, lacks: lacks.map(say), ask: a }) }
  for (const r of cat.radar) { const l = r.lv.some((x: any) => x[0] === 'Standard') ? 'Standard' : r.lv[0][0], a = S.ask({ conds: [], uni: { radar: { [r.id]: l } } }); if (S.why(ticker, a)!.radar[r.id]) filters.push({ k: 'radar', id: r.id, n: r.n, why: r.why, count: S.count(a), ask: a }) }
  const patterns = Object.entries(S.scans).flatMap(([tf, x]) => x.rows.filter(p => p.t === ticker && ACTIVES.has(p.st)).map(p => ({ ...p, tf, n: inds.get(`cp_${p.k}`)?.n ?? p.k }))).sort((a, b) => STAGE.indexOf(a.st) - STAGE.indexOf(b.st) || TFS.indexOf(a.tf) - TFS.indexOf(b.tf)).slice(0, MOST);
  const signals: Mark[] = [], edges: Edge[] = [];
  for (const i of inds.values()) { if (isPattern(i.id) || i.made /* worked out for every stock when it is asked for: not for a card of one */) continue; const p = Object.fromEntries(i.p.map((q: any) => [q.k, q.d])); if (i.p.some((q: any) => q.o[q.d].b)) continue; for (const f of i.f) {
    const c = { id: 'a', i: i.id, f: f.k, op: f.kind === 'signal' ? 'in' : 'gt', v: 0, v2: null, n: 1, p, sh: 0, br: '', two: 0, pick: '', tf: DAY } as Cond;
    if (f.kind === 'signal' && !f.st && !f.pick) { const { ok } = S.column(c); if (ok[me]) { let n = 0; for (const x of ok) n += x; const day = S.brokerDay(c, ticker); signals.push({ text: day ? say(c).replace(/, today$/, `, on ${dayT(day)}`) : say(c), count: n, ask: S.ask({ conds: [c], uni: USUAL }) }) } }
    else if (f.kind === 'number' && !SIZE.test(unitOf(i, f, p)) && i.id !== 'bars') { const { v } = S.column(c), x = v[me]; if (!Number.isFinite(x)) continue; let n = 0, less = 0, more = 0; for (const y of v) if (Number.isFinite(y)) { n++; if (y < x) less++; else if (y > x) more++ } if (n < 100 || bySize(v)) continue; const above = 100 * less / n, under = 100 * more / n; if (Math.min(100 - above, 100 - under) <= EDGE) edges.push({ text: titleOf(c, i), sub: i.sub, v: Number(x.toPrecision(5)), unit: unitOf(i, f, p), above: Math.round(above * 10) / 10, ask: S.ask({ conds: [], uni: USUAL, rank: { c, dir: above > 50 ? 'high' : 'low', n: 10 } }) }) }
  } }
  // one figure of a kind: ten momentum figures at once say one thing
  const far = (e: Edge) => Math.min(100 - e.above, e.above), kinds = new Set<string>(), best = edges.sort((a, b) => far(a) - far(b)).filter(e => !kinds.has(e.sub) && kinds.add(e.sub)).slice(0, MOST);
  const names = new Set<string>(); return { t: ticker, name: bare.name, sector: bare.sector, industry: bare.industry, last: bare.last, chg: bare.chg, d5: bare.d5, adv: bare.adv, cap: bare.cap, line: bare.line, note: bare.note, of: S.n, filters: filters.sort((a, b) => a.count - b.count), near: near.slice(0, 3), patterns, signals: signals.sort((a, b) => a.count - b.count).filter(x => !names.has(x.text) && names.add(x.text)).slice(0, MOST), edges: best };
}
const STAGE = ['awaiting', 'confirmed', 'forming'], ACTIVES = new Set(STAGE), TFS = [DAY, '4h', '1h', '15m'];

/* ---- its chart patterns alone ("pattern nya ada apa saja yang bullish timeframe 15m dan 1h"): the whole card stood under it, with the daily ones and the bearish, and no word of the candles asked for (the user's picture of 2026-12-31, ERRORS M1942) ---- */
const PATTERN = /\b(?:pola|patterns?|formasi)(?:\s?nya)?\b/i, UP = /\b(?:bullish|naik|up(?:side|ward)?s?)\b/i, DOWN = /\b(?:bearish|turun|down(?:side|ward)?s?)\b/i, ELSE = /\b(?:filter|preset|radar|sinyal|signals?|menarik|kelebihan)\b/i;
/** What such a question asks for, "15m,1h|up": the candles it names (`tfs`) and the direction; what it leaves out is of the answer above, where that was of patterns too. Null: it is about something else */
export function patternsAsked(q: string, tfs: readonly string[], above?: string): string | null {
  const up = UP.test(q), down = DOWN.test(q), way = up === down ? '' : up ? 'up' : 'down'; if (!PATTERN.test(q) && !(above !== undefined && (tfs.length || way)) || ELSE.test(q)) return null; const [t0 = '', w0 = ''] = (above ?? '').split('|'); return `${tfs.length ? tfs.join(',') : t0}|${way || (up && down ? '' : w0)}`;
}
const MOST_PATTERNS = 12;
export function patternsOf(S: Screener, cat: any, ticker: string, over = ''): About {
  const [ts = '', way = ''] = over.split('|'), tfs = ts.split(',').filter(t => t in CANDLES), d = way === 'up' ? 1 : way === 'down' ? -1 : 0, inds = new Map<string, any>(cat.indicators.map((i: any) => [i.id, i])), bare = S.why(ticker, S.ask({ conds: [], uni: {} }))!;
  const all = Object.entries(S.scans).flatMap(([tf, x]) => x.rows.filter(p => p.t === ticker && ACTIVES.has(p.st)).map(p => ({ ...p, tf, n: inds.get(`cp_${p.k}`)?.n ?? p.k }))).sort((a, b) => TFS.indexOf(a.tf) - TFS.indexOf(b.tf) || STAGE.indexOf(a.st) - STAGE.indexOf(b.st)), mine = all.filter(p => (!tfs.length || tfs.includes(p.tf)) && (!d || p.d === d)), others = all.filter(p => !mine.includes(p)), none = tfs.filter(t => !(t in S.scans)), seen = tfs.filter(t => t in S.scans);
  const say = (id: boolean): string => {
    const and = (xs: string[]) => xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${id ? 'dan' : 'and'} ${xs.at(-1)}`, on = (xs: string[]) => xs.length ? id ? ` di candle ${and(xs.map(t => CANDLES[t].id))}` : ` on ${and(xs.map(t => CANDLES[t].en))} candles` : '', kind = d ? d > 0 ? ' bullish' : ' bearish' : '', short = (p: typeof all[number]) => `${p.n} (${p.tf === DAY ? '1D' : p.tf})`, B = `<b>${ticker}</b>`;
    const lost = none.length ? id ? ` Pattern Scan tidak punya hasil${on(none)}.` : ` Pattern Scan has nothing${on(none)}.` : ''; if (tfs.length && !seen.length) return (id ? `${B}: pola chart${on(none)} tidak ada di sini; Pattern Scan membaca${on(TFS.filter(t => t in S.scans))}.` : `${B}: there are no chart patterns${on(none)} here; Pattern Scan reads${on(TFS.filter(t => t in S.scans))}.`).replace(/ (?:di|on) (?=candle)/, ' ');
    if (!mine.length) return `${id ? `${B} sekarang <b>tidak punya pola${kind}</b>${on(seen)}.` : `${B} has <b>no${kind} pattern</b>${on(seen)} now.`}${others.length ? id ? ` Yang ada: ${others.slice(0, 3).map(short).join(', ')}.` : ` What there is: ${others.slice(0, 3).map(short).join(', ')}.` : ''}${lost}`;
    return `${id ? `${B} punya <b>${mine.length} pola${kind}</b>${on(seen)}.` : `${B} has <b>${mine.length}${kind} ${mine.length === 1 ? 'pattern' : 'patterns'}</b>${on(seen)}.`}${lost}`;
  };
  return { says: { id: say(true), en: say(false) }, t: ticker, name: bare.name, sector: bare.sector, industry: bare.industry, last: bare.last, chg: bare.chg, d5: bare.d5, adv: bare.adv, cap: bare.cap, line: bare.line, note: bare.note, of: S.n, filters: [], near: [], patterns: mine.slice(0, MOST_PATTERNS), signals: [], edges: [] };
}
