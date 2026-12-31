/* Mockup v13: the page's answers, made here. The figures of a strategy on past candles are EDGE's own counts of 2026-12-31 (verification/strategy_monitor/ai_setups/more_coins_2026-12-31.txt). */
import type { AiApi, AiCount, AiState, AiStrategy } from '../ai-types.ts';
import type { Api, Settings, Side, State } from '../types.ts';
import counts from './counts.json';
import fix from './fix.json';
import { barsOf, COINS, decimals, judged, lay, NOW, series, STRATEGIES, type AiRow, type Strategy } from './market.ts';

const F = fix as any; lay('HYPE', { t: Array.from({ length: F.bars.n }, (_, i) => F.bars.t0 + i * 300), o: F.bars.o, h: F.bars.h, l: F.bars.l, c: F.bars.c });
export interface Past { since: number | null; all: AiCount; tier: 95 | 80 | 0 | -1 }
export const pastOf = (id: string, coin: string): Past | null => (counts as any)[id.slice(2)]?.coins['CRYPTO:' + coin] ?? null;
export const idOf = (trader: string, key: string) => STRATEGIES.find(s => s.ai === trader && s.key === key)?.id ?? null, ofId = (id: string) => STRATEGIES.find(s => s.id === id)!;
export const allCoins = () => Object.keys((counts as any)['366'].coins).map(t => t.split(':')[1]);
export interface Choice { coins: string[]; name: string; risk: number; mode: 'paper' | 'signals' }
export const chosenOf = new Map<string, Choice>(); const fresh = (s: Strategy): Choice => ({ coins: [...s.coins], name: s.name, risk: s.risk, mode: 'paper' });
export const begin = (full: boolean) => { chosenOf.clear(); if (full) for (const s of STRATEGIES) chosenOf.set(s.id, fresh(s)) };
export const suggestion = (id: string) => fresh(ofId(id));
const off = new Set<string>(), shut = new Set<Side>(); let max_open = 6, revision = 1; const base = F.state as State, own = base.rows.map(r => r.setup), merah: Settings = { ...base.settings, balance: 1000 };
/** coins without a path of their own here follow another's: a mockup, only when one is added by hand */
const known = (c: string) => { if (!COINS[c]) { const p = F.ai.coins.find((q: any) => q.ticker === 'CRYPTO:' + c)?.price ?? 1; COINS[c] = { ...COINS.GRAM, price: p, seed: 100 + c.charCodeAt(0) * 3 + c.length } } return c };
const settings = (): Settings => ({ ...merah, max_open, setups: { ...Object.fromEntries(own.map(k => [k, merah.setups[k]])), ...Object.fromEntries([...chosenOf].map(([k, q]) => [k, { mode: q.mode, risk_pct: q.risk, max_leverage: 3 }])) } });
const rowsNow = (): AiRow[] => [...chosenOf].flatMap(([id, q]) => q.coins.map(c => { const r = judged(ofId(id), known(c)).row, k = `${r.ticker}|${r.setup}`; return { ...r, name: q.name, trade: q.mode === 'paper' && !off.has(k), plan: r.plan && { ...r.plan, size_usd: Math.min(1000 * q.risk / r.plan.dist_pct, 3000), risk_usd: 10 * q.risk } } }));
function state(): State {
  const S = structuredClone(base), A = rowsNow(), s = settings(); S.rows = [...S.rows.map(r => ({ ...r, trade: !off.has(`${r.ticker}|${r.setup}`) })), ...A]; const have = new Set(A.map(r => r.ticker.split(':')[1])); have.delete('HYPE');
  S.tickers = [...S.tickers, ...[...have].map(c => { const b = series(c), p = b.c[b.c.length - 1]; return { ...S.tickers[0], ticker: 'CRYPTO:' + c, symbol: c, name: c, pair: c + 'USDT', decimals: decimals(p), price: p, candle_t: NOW, forming: null } })];
  S.setups = [...S.setups.filter(q => own.includes(q.id)), ...[...chosenOf].map(([id, q]) => ({ id, name: q.name, side: ofId(id).side, overshoot: 1, backtest: null }))]; S.settings = s; S.sides = { long: !shut.has('long'), short: !shut.has('short') }; S.paused = shut.size === 2; S.revision = revision; S.telegram = 'linked'; return S;
}
function ai(): AiState {
  const x = structuredClone(F.ai) as AiState & { coins: any[] }; const h = x.coins.find(c => c.ticker === 'CRYPTO:HYPE'); if (h) { const k = 27.5 / h.price; h.price = 27.5; h.trend = h.trend.map((v: number) => v * k) }
  for (const [c, p, d] of [['RAY', 1.2841, 2.6], ['LIT', .8123, -1.1], ['GRAM', .01794, -.7], ['DATA', .0341, .4], ['CVX', 2.917, -2.6]] as const) if (!x.coins.some(q => q.ticker === 'CRYPTO:' + c)) x.coins.push({ ticker: 'CRYPTO:' + c, price: p, change: d, trend: Array.from({ length: 25 }, (_, i) => p * (1 + d / 100 * (i / 24 - 1) + Math.sin(i * 1.7 + p) * .006)) });
  for (const t of x.traders) { const mine = STRATEGIES.filter(s => s.ai === t.trader), old = t.strategies.filter(s => s.status !== 'active').slice(0, 1).concat(t.strategies.filter(s => s.status === 'active' && !s.launched).slice(0, 1));
    t.strategies = [...mine.map((s): AiStrategy => { const c = (counts as any)[s.id.slice(2)].all as AiCount; return { name: s.key, version: s.version, status: 'active', launched: true, launched_on: null, side: s.side, coins: null, timeframe: s.tf, rules: s.rules, reason: 'Versi yang dihitung EDGE pada 31 Desember 2026.', experiments: [], own: [{ experiment_id: 0, rule: 'A', trades: c[0], win_rate_pct: c[1], average_net_pct: c[4] }], at: NOW - 86400 } }), ...old] }
  return x;
}
const ok = <T,>(v: T) => Promise.resolve(structuredClone(v)), switched = () => ({ settings: settings(), paused: shut.size === 2, sides: { long: !shut.has('long'), short: !shut.has('short') }, revision: ++revision });
export const mock: Api & AiApi = {
  state: () => ok(state()), past: () => ok({ ...F.trades, trades: F.trades.trades }), bars: t => ok(t === 'CRYPTO:HYPE' ? F.bars : barsOf(known(t.split(':')[1]))), chart: (t, s) => ok(s.startsWith('ai') ? judged(ofId(s), known(t.split(':')[1])).chart : F.charts[s] ?? F.charts.merah_a),
  save: s => { max_open = s.max_open; for (const [k, q] of Object.entries(s.setups)) { const c = chosenOf.get(k); if (c) Object.assign(c, { risk: q.risk_pct, mode: q.mode }) } return ok({ settings: settings(), revision: ++revision }) }, pause: (side, p) => { if (p) shut.add(side); else shut.delete(side); return ok(switched()) }, trade: (t, s, on) => { if (on) off.delete(`${t}|${s}`); else off.add(`${t}|${s}`); return ok(switched()) },
  terminal: () => undefined, ask: () => Promise.resolve({ ok: false, status: 0, text: '' }), telegram: () => ok({ available: true, bot: '@edge_strategy_signals_bot', link: null } as any), telegramLink: () => ok({ url: '#', expires_at: '' } as any), telegramTest: () => ok({}), telegramOff: () => ok({ available: true, bot: null, link: null } as any),
  ai: () => ok(ai()), aiBars: (t, tf) => { const c = t.split(':')[1]; return ok(tf === '1h' && F.aibars[c] ? F.aibars[c] : t === 'CRYPTO:HYPE' ? F.bars : barsOf(known(c))) },
  aiReplay: (trader, name) => { const id = idOf(trader, name); if (!id) return ok({ timeframe: null, counted_at: null, wrong: null, figures: null } as any); const c = (counts as any)[id.slice(2)], cs = Object.fromEntries(Object.entries<any>(c.coins).filter(([, q]) => q.all[0]).map(([k, q]) => [k, { since: q.since, all: q.all, own: null, match: null }])); return ok({ timeframe: ofId(id).tf, counted_at: NOW, wrong: null, figures: { test: null, since: Math.min(...Object.values<any>(cs).map(q => q.since)), all: c.all, own: null, match: null, coins: cs } } as any) },
  aiEntry: () => ok({ how: null }), aiPause: () => ok({}), aiLimit: () => ok({}), aiCall: () => ok({ id: 1, due: NOW }), aiUncall: () => ok({}), aiTalk: () => ok({ now: NOW, talks: [], talk: null }), aiSay: () => ok({ talk: 1, id: 1 }), aiTheme: () => ok({}),
};
